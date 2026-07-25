use hex_drift_game::generate_puzzle;
use worker::{Context, Env, Request, Response, Result, event};

#[event(fetch)]
async fn fetch(request: Request, _env: Env, _context: Context) -> Result<Response> {
    let path = request.path();

    if path == "/api/health" {
        return Response::from_json(&serde_json::json!({
            "status": "ok",
            "runtime": "cloudflare-worker"
        }));
    }

    if let Some(value) = path.strip_prefix("/api/puzzles/") {
        let level = value.parse::<u8>().ok();
        if let Some(level @ 1..=20) = level {
            return Response::from_json(&generate_puzzle(level));
        }
        return Response::error("level must be between 1 and 20", 400);
    }

    Response::error("not found", 404)
}
