use axum::{Json, Router, routing::get};
use serde::Serialize;
use tokio::net::TcpListener;

#[derive(Serialize)]
struct HelloResponse {
    message: &'static str,
}

async fn hello() -> Json<HelloResponse> {
    Json(HelloResponse {
        message: "Hello, World!",
    })
}

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let app = Router::new().route("/api/hello", get(hello));
    let listener = TcpListener::bind("127.0.0.1:3000").await?;
    println!(
        "GameWiki API listening on http://{}",
        listener.local_addr()?
    );

    axum::serve(listener, app).await
}
