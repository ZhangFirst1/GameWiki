use crate::games::{ApiError, Document, database_error, not_found};
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Multipart, Path, State, multipart::MultipartError},
    http::{StatusCode, header},
    routing::{get, post},
};
use serde::Serialize;
use sqlx::PgPool;
use std::{io, path::PathBuf};
use tokio::{
    fs,
    io::{AsyncReadExt, AsyncWriteExt},
};
use uuid::Uuid;

const MAX_FILE_BYTES: usize = 1024 * 1024;
const FILE_TOO_LARGE: ApiError = ApiError(StatusCode::PAYLOAD_TOO_LARGE, "文件不能超过 1 MiB。");
const BAD_FORM: ApiError = ApiError(StatusCode::BAD_REQUEST, "请选择一份文档上传。");
const MISSING_FILE: ApiError = ApiError(
    StatusCode::NOT_FOUND,
    "找不到文档原文件，演示记录也无法预览。",
);

#[derive(Clone)]
struct DocumentState {
    pool: PgPool,
    storage_dir: PathBuf,
}

#[derive(Serialize)]
struct Preview {
    original_name: String,
    content: String,
}

pub fn routes(pool: PgPool, storage_dir: PathBuf) -> Router {
    Router::new()
        .route(
            "/api/games/{id}/documents",
            post(upload).layer(DefaultBodyLimit::max(MAX_FILE_BYTES + 16 * 1024)),
        )
        .route(
            "/api/games/{id}/documents/{document_id}/preview",
            get(preview),
        )
        .with_state(DocumentState { pool, storage_dir })
}

fn multipart_error(error: MultipartError) -> ApiError {
    if error.status() == StatusCode::PAYLOAD_TOO_LARGE {
        FILE_TOO_LARGE
    } else {
        ApiError(StatusCode::BAD_REQUEST, "无法读取上传表单。")
    }
}

fn storage_error(error: io::Error) -> ApiError {
    eprintln!("GameWiki document storage error: {error}");
    ApiError(StatusCode::INTERNAL_SERVER_ERROR, "暂时无法访问文档存储。")
}

async fn upload(
    State(state): State<DocumentState>,
    Path(game_id): Path<i32>,
    multipart: Result<Multipart, axum::extract::multipart::MultipartRejection>,
) -> Result<(StatusCode, Json<Document>), ApiError> {
    let mut multipart = multipart
        .map_err(|_| ApiError(StatusCode::BAD_REQUEST, "上传请求必须是 multipart 表单。"))?;
    let field = multipart
        .next_field()
        .await
        .map_err(multipart_error)?
        .ok_or(BAD_FORM)?;
    if field.name() != Some("file") {
        return Err(BAD_FORM);
    }
    let name = field.file_name().unwrap_or_default().trim();
    if name.is_empty()
        || name.len() > 255
        || name.contains(['/', '\\'])
        || name.chars().any(char::is_control)
    {
        return Err(ApiError(StatusCode::BAD_REQUEST, "文件名不合法或过长。"));
    }
    let extension = name
        .rsplit_once('.')
        .map(|(stem, ext)| (!stem.is_empty(), ext));
    if !matches!(extension, Some((true, ext))
        if ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("txt"))
    {
        return Err(ApiError(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "只支持 .md 和 .txt 文件。",
        ));
    }
    let name = name.to_owned();
    let contents = field.bytes().await.map_err(multipart_error)?;
    if contents.len() > MAX_FILE_BYTES {
        return Err(FILE_TOO_LARGE);
    }
    if contents.is_empty() || contents.contains(&0) || std::str::from_utf8(&contents).is_err() {
        return Err(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "请上传非空的 UTF-8 文本文件。",
        ));
    }
    if multipart
        .next_field()
        .await
        .map_err(multipart_error)?
        .is_some()
    {
        return Err(BAD_FORM);
    }
    // 请求断开后，让已经开始的“落盘 + 写元数据”继续完成，避免中途取消留下半份文档。
    let document = tokio::spawn(async move { save(state, game_id, name, &contents).await })
        .await
        .map_err(|error| storage_error(io::Error::other(error)))??;
    Ok((StatusCode::CREATED, Json(document)))
}

async fn save(
    state: DocumentState,
    game_id: i32,
    original_name: String,
    contents: &[u8],
) -> Result<Document, ApiError> {
    // 文件路径只使用服务端生成的键；原文件名仅用于展示，同名文档也不会覆盖。
    let key = Uuid::new_v4().to_string();
    let path = state.storage_dir.join(&key);
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .await
        .map_err(storage_error)?;
    let write = async {
        file.write_all(contents).await?;
        file.sync_all().await
    }
    .await;
    drop(file);
    if let Err(error) = write {
        remove_failed_upload(&path).await;
        return Err(storage_error(error));
    }

    let inserted = sqlx::query_as::<_, (i32, String, i64)>(
        "INSERT INTO documents (game_id, original_name, storage_key, size_bytes)
         VALUES ($1, $2, $3, $4) RETURNING id, original_name, size_bytes",
    )
    .bind(game_id)
    .bind(original_name)
    .bind(&key)
    .bind(contents.len() as i64)
    .fetch_one(&state.pool)
    .await;
    match inserted {
        Ok((id, original_name, size_bytes)) => Ok(Document {
            id,
            original_name,
            size_bytes,
        }),
        Err(error) => {
            if let Some(db) = error.as_database_error() {
                // 数据库明确拒绝写入时才清理。若连接在提交时断开，结果不确定，
                // 保留文件以免删掉刚刚提交成功的文档原件。
                remove_failed_upload(&path).await;
                if db.constraint() == Some("documents_game_id_fkey") {
                    return Err(not_found());
                }
            }
            Err(database_error(error))
        }
    }
}

async fn remove_failed_upload(path: &std::path::Path) {
    if let Err(error) = fs::remove_file(path).await {
        eprintln!("GameWiki failed to clean up document {path:?}: {error}");
    }
}

async fn preview(
    State(state): State<DocumentState>,
    Path((game_id, document_id)): Path<(i32, i32)>,
) -> Result<([(header::HeaderName, &'static str); 1], Json<Preview>), ApiError> {
    let (original_name, key) = sqlx::query_as::<_, (String, String)>(
        "SELECT original_name, storage_key FROM documents WHERE game_id = $1 AND id = $2",
    )
    .bind(game_id)
    .bind(document_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(database_error)?
    .ok_or(ApiError(StatusCode::NOT_FOUND, "此知识库没有该文档。"))?;
    // 旧的演示记录没有原件，也不允许将数据库里的任意字符串拼为磁盘路径。
    let key = Uuid::parse_str(&key).map_err(|_| MISSING_FILE)?.to_string();
    let file = fs::File::open(state.storage_dir.join(key))
        .await
        .map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                MISSING_FILE
            } else {
                storage_error(error)
            }
        })?;
    let mut bytes = Vec::new();
    file.take((MAX_FILE_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .await
        .map_err(storage_error)?;
    if bytes.len() > MAX_FILE_BYTES {
        return Err(FILE_TOO_LARGE);
    }
    let content = String::from_utf8(bytes).map_err(|_| {
        ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "原文件不是有效的 UTF-8 文本。",
        )
    })?;
    Ok((
        [(header::CACHE_CONTROL, "no-store")],
        Json(Preview {
            original_name,
            content,
        }),
    ))
}
