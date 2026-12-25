use axum::{
    Json, Router,
    extract::{Path, State, rejection::JsonRejection},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
};
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool, types::Json as DbJson};

// 一条知识库记录
#[derive(FromRow, Serialize)]
struct Game {
    id: i32,
    name: String,
    description: String,
}

// 只公开列表需要的元数据，不暴露内部文件存储键。
#[derive(Deserialize, Serialize)]
pub(crate) struct Document {
    pub(crate) id: i32,
    pub(crate) original_name: String,
    pub(crate) size_bytes: i64,
}

// 新增请求格式
#[derive(Deserialize)]
struct CreateGame {
    name: String,
    // 没传描述时使用默认值空字符串
    #[serde(default)]
    description: String,
}

// 编辑请求的格式
#[derive(Deserialize)]
struct UpdateGame {
    name: Option<String>,
    description: Option<String>,
}

// 返回给前端的错误格式
#[derive(Serialize)]
struct ErrorBody {
    message: &'static str,
}

// 状态码，描述
pub(crate) struct ApiError(pub(crate) StatusCode, pub(crate) &'static str);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(ErrorBody { message: self.1 })).into_response()
    }
}

// 注册接口
pub fn routes(pool: PgPool) -> Router {
    Router::new()
        .route("/api/games", get(list_games).post(create_game))
        .route(
            "/api/games/{id}",
            axum::routing::patch(update_game).delete(delete_game),
        )
        .route("/api/games/{id}/documents", get(list_documents))
        // 给这组路由配置一个共享数据库连接池
        .with_state(pool)
}

pub(crate) fn database_error(error: sqlx::Error) -> ApiError {
    eprintln!("GameWiki database error: {error}");
    ApiError(StatusCode::INTERNAL_SERVER_ERROR, "暂时无法访问知识库。")
}

// 同时服务新增和编辑，新增时 T 是 CreateGame，编辑时 T 是 UpdateGame
fn read_json<T>(body: Result<Json<T>, JsonRejection>) -> Result<T, ApiError> {
    // |Json(input)| 是闭包参数上的模式解构，把里面的数据绑定到 input，再直接返回 input
    body.map(|Json(input)| input)
        .map_err(|error| ApiError(error.status(), "请求内容不符合接口要求。"))
}

fn validate_name(name: &str) -> Result<String, ApiError> {
    let name = name.trim();
    if name.is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "知识库名称不能为空。"));
    }
    Ok(name.to_owned())
}

pub(crate) fn not_found() -> ApiError {
    ApiError(
        StatusCode::NOT_FOUND,
        "该知识库已不存在，请刷新列表后重试。",
    )
}

async fn list_games(State(pool): State<PgPool>) -> Result<Json<Vec<Game>>, ApiError> {
    // 告诉 SQLx 把数据库返回的每一行映射成 Game，其中_让编译器推断数据库类型
    sqlx::query_as::<_, Game>("SELECT id, name, description FROM games ORDER BY id")
        .fetch_all(&pool)
        .await // 异步执行查询，结果类型是 Result<Vec<Game>, sqlx::Error>
        .map(Json) // 把 Vec<Game> 包进 Axum 的 Json
        .map_err(database_error) // 把SQLx的错误转换成自定义的ApiError
}

async fn create_game(
    State(pool): State<PgPool>,
    body: Result<Json<CreateGame>, JsonRejection>,
) -> Result<(StatusCode, Json<Game>), ApiError> {
    let input = read_json(body)?;
    let name = validate_name(&input.name)?;
    // ID 由 PostgreSQL 生成，RETURNING 直接拿到实际写入的记录。
    let game = sqlx::query_as::<_, Game>(
        "INSERT INTO games (name, description) VALUES ($1, $2) RETURNING id, name, description",
    )
    .bind(name) // 按顺序给 SQL 中的 $1、$2 等占位符传值
    .bind(input.description.trim())
    .fetch_one(&pool)
    .await
    .map_err(database_error)?;
    Ok((StatusCode::CREATED, Json(game)))
}

async fn update_game(
    State(pool): State<PgPool>,
    Path(id): Path<i32>,
    body: Result<Json<UpdateGame>, JsonRejection>,
) -> Result<Json<Game>, ApiError> {
    let input = read_json(body)?;
    // input.name 是 Option<String>; as_deref() 把它借用成 Option<&str>
    // .map(validate_name) 只在 Some 时校验名称，得到 Option<Result<String, ApiError>>
    // .transpose() 把两层类型换个位置，变成 Result<Option<String>, ApiError>
    let name = input.name.as_deref().map(validate_name).transpose()?;
    // 缺省的字段绑定为 NULL，保留列的原值；空字符串不等于 NULL。
    let game = sqlx::query_as::<_, Game>(
        "UPDATE games SET name = COALESCE($2, name), description = COALESCE($3, description)
         WHERE id = $1 RETURNING id, name, description",
    )
    .bind(id)
    .bind(name)
    .bind(input.description.as_deref().map(str::trim))
    .fetch_optional(&pool)
    .await
    .map_err(database_error)?
    .ok_or_else(not_found)?;
    Ok(Json(game))
}

async fn delete_game(
    State(pool): State<PgPool>,
    Path(id): Path<i32>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM games WHERE id = $1")
        .bind(id)
        .execute(&pool)
        .await
        .map_err(|error| {
            // 让外键原子地阻止删库，不用“先查文档再删除”，避免并发间隙。
            if error.as_database_error().and_then(|db| db.constraint())
                == Some("documents_game_id_fkey")
            {
                ApiError(StatusCode::CONFLICT, "该知识库仍有文档，不能删除。")
            } else {
                database_error(error)
            }
        })?;
    if result.rows_affected() == 0 {
        return Err(not_found());
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn list_documents(
    State(pool): State<PgPool>,
    Path(id): Path<i32>,
) -> Result<Json<Vec<Document>>, ApiError> {
    // 在同一条 SQL 中区分“库不存在”和“库存在但为空”，避免两次查询之间状态变化。
    let documents = sqlx::query_scalar::<_, DbJson<Vec<Document>>>(
        "SELECT COALESCE(
            (SELECT jsonb_agg(jsonb_build_object(
                'id', d.id, 'original_name', d.original_name, 'size_bytes', d.size_bytes
            ) ORDER BY d.id) FROM documents d WHERE d.game_id = g.id),
            '[]'::jsonb
         ) FROM games g WHERE g.id = $1",
    )
    .bind(id)
    .fetch_optional(&pool)
    .await
    .map_err(database_error)?
    .ok_or_else(not_found)?;
    Ok(Json(documents.0))
}
