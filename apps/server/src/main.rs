use std::{env, net::SocketAddr, path::PathBuf};

use axum::{Json, Router, extract::Path, http::StatusCode, response::IntoResponse, routing::get};
use hex_drift_game::generate_puzzle;
use serde::Serialize;
use tokio::net::TcpListener;
use tower_http::services::ServeDir;

#[derive(Serialize)]
struct Health {
    status: &'static str,
    runtime: &'static str,
}

#[tokio::main]
async fn main() {
    let port = env::var("PORT")
        .ok()
        .and_then(|value| value.parse().ok())
        .unwrap_or(8787);
    let public_dir = env::var("PUBLIC_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("public"));
    let address = SocketAddr::from(([0, 0, 0, 0], port));

    let app = Router::new()
        .route("/api/health", get(health))
        .route("/api/puzzles/{level}", get(puzzle))
        .fallback_service(ServeDir::new(public_dir).append_index_html_on_directories(true));

    let listener = TcpListener::bind(address)
        .await
        .expect("failed to bind HTTP listener");
    println!("HEX DRIFT listening on http://{address}");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("HTTP server failed");
}

async fn health() -> Json<Health> {
    Json(Health {
        status: "ok",
        runtime: "tokio",
    })
}

async fn puzzle(Path(level): Path<u8>) -> impl IntoResponse {
    if !(1..=20).contains(&level) {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "level must be between 1 and 20" })),
        )
            .into_response();
    }

    Json(generate_puzzle(level)).into_response()
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
}
