use axum::{Json, Router, routing::get};
use serde::Serialize;
use sqlx::postgres::PgPoolOptions;
use std::{io, path::PathBuf, time::Duration};
use tokio::net::TcpListener;

mod documents;
mod games;

// Serde 根据结构体的字段名生成 JSON，前端读取其中的 message。
#[derive(Serialize)]
struct HelloResponse {
    // 字符串字面量在整个程序运行期间都有效，因此可以直接借用。
    message: &'static str,
}

async fn hello() -> Json<HelloResponse> {
    Json(HelloResponse {
        message: "Hello, World!",
    })
}

// 启动 Tokio 运行时，让程序入口可以使用 async/await。
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let database_url = std::env::var("DATABASE_URL").map_err(|_| {
        io::Error::new(
            io::ErrorKind::InvalidInput,
            "请设置 PostgreSQL DATABASE_URL",
        )
    })?;

    let host = std::env::var("GAMEWIKI_API_HOST").unwrap_or_else(|_| "127.0.0.1".into());
    let port = std::env::var("GAMEWIKI_API_PORT").unwrap_or_else(|_| "3000".into());
    let listener = TcpListener::bind(format!("{host}:{port}")).await?;

    // 可复用的数据库连接池
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(5))
        .connect(&database_url)
        .await?;

    // 迁移成功后再启动 HTTP 服务，避免请求碰到尚未建立的表。
    // sqlx::migrate!() 在编译时嵌入 backend/migrations/ 下的迁移
    // .run(&pool).await 在启动时连接目标数据库并执行尚未应用的迁移
    sqlx::migrate!().run(&pool).await?;

    let storage_dir = std::env::var_os("GAMEWIKI_STORAGE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("storage/documents"));
    tokio::fs::create_dir_all(&storage_dir).await?;
    let app = Router::new()
        .route("/api/hello", get(hello))
        .merge(games::routes(pool.clone()))
        .merge(documents::routes(pool, storage_dir));
    println!(
        "GameWiki API listening on http://{}",
        listener.local_addr()?
    );

    axum::serve(listener, app).await?;
    Ok(())
}
