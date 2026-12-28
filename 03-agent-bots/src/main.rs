//! Agent Bots: a local page that shows what your coding agents are doing.
//! It only listens on 127.0.0.1 and never calls a model itself.

mod launch;
mod sessions;

use axum::extract::{Query, Request, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use launch::Launches;
use serde::Deserialize;
use serde_json::json;
use sessions::{now_ms, Agent, Folders, Scanner};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::watch;

const CSP: &str = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; \
                   connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

type Snapshot = (u64, Arc<String>);

#[derive(Clone)]
struct App {
    snapshot: watch::Receiver<Snapshot>,
    folders: Arc<Mutex<Vec<String>>>,
    launches: Launches,
    last_seen: Arc<AtomicU64>,
    port: u16,
}

fn folders_of(agents: &[Agent]) -> Vec<String> {
    let mut all: Vec<(u64, String)> = agents
        .iter()
        .flat_map(|a| &a.projects)
        .filter(|p| !p.path.is_empty() && std::path::Path::new(&p.path).is_dir())
        .map(|p| (p.jobs.iter().map(|j| j.updated).max().unwrap_or(0), p.path.clone()))
        .collect();
    all.sort_by(|a, b| b.0.cmp(&a.0));
    let mut out: Vec<String> = Vec::new();
    for (_, p) in all {
        if !out.contains(&p) {
            out.push(p);
        }
    }
    out
}

/// Rescan every two seconds while a page is open; do nothing when none is.
fn watch_sessions(tx: watch::Sender<Snapshot>, app: App) {
    let home = std::path::PathBuf::from(std::env::var_os("USERPROFILE").expect("USERPROFILE is not set"));
    let mut scanner = Scanner::new(Folders::find(&home, |k| std::env::var_os(k)));
    let mut previous = String::new();
    loop {
        if now_ms().saturating_sub(app.last_seen.load(Ordering::Relaxed)) < 45_000 {
            let agents = scanner.scan();
            let folders = folders_of(&agents);
            let launches = app.launches.lock().unwrap().clone();
            let body = json!({ "agents": agents, "folders": folders, "launches": launches }).to_string();
            *app.folders.lock().unwrap() = folders;
            if body != previous {
                previous = body.clone();
                tx.send_modify(|s| *s = (s.0 + 1, Arc::new(body)));
            }
        }
        std::thread::sleep(Duration::from_secs(2));
    }
}

#[derive(Deserialize)]
struct Since {
    #[serde(default)]
    v: u64,
}

/// Answers at once when there is something newer than `v`, otherwise waits for it.
async fn agents(State(app): State<App>, Query(q): Query<Since>) -> Response {
    app.last_seen.store(now_ms(), Ordering::Relaxed);
    let mut rx = app.snapshot.clone();
    let wait = rx.wait_for(|s| s.0 != 0 && s.0 != q.v);
    let newer = match tokio::time::timeout(Duration::from_secs(25), wait).await {
        Ok(Ok(s)) => Some(format!("{{\"v\":{},\"data\":{}}}", s.0, s.1)),
        _ => None,
    };
    match newer {
        Some(body) => ([(header::CONTENT_TYPE, "application/json")], body).into_response(),
        None => StatusCode::NO_CONTENT.into_response(),
    }
}

async fn new_chat(State(app): State<App>, headers: HeaderMap, Json(req): Json<launch::Request>) -> Response {
    // A browser page from another site cannot send this header or this origin.
    let origin = headers.get(header::ORIGIN).and_then(|o| o.to_str().ok()).unwrap_or("");
    let ours = [format!("http://127.0.0.1:{}", app.port), format!("http://localhost:{}", app.port)];
    if !ours.iter().any(|o| o == origin) || !headers.contains_key("x-agent-bots") {
        return StatusCode::FORBIDDEN.into_response();
    }
    app.last_seen.store(now_ms(), Ordering::Relaxed);
    let folders = app.folders.lock().unwrap().clone();
    let launches = app.launches.clone();
    match tokio::task::spawn_blocking(move || launch::start(req, &folders, &launches)).await {
        Ok(Ok(l)) => Json(l).into_response(),
        Ok(Err(e)) => (StatusCode::BAD_REQUEST, Json(json!({ "error": e }))).into_response(),
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

/// Refuse other host names, so a web page cannot reach us by pointing its own name here.
async fn guard(State(app): State<App>, req: Request, next: Next) -> Response {
    let host = req.headers().get(header::HOST).and_then(|h| h.to_str().ok()).unwrap_or("");
    if host != format!("127.0.0.1:{}", app.port) && host != format!("localhost:{}", app.port) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut res = next.run(req).await;
    let h = res.headers_mut();
    h.insert(header::CONTENT_SECURITY_POLICY, CSP.parse().unwrap());
    h.insert(header::X_CONTENT_TYPE_OPTIONS, "nosniff".parse().unwrap());
    h.insert(header::CACHE_CONTROL, "no-store".parse().unwrap());
    h.insert("cross-origin-resource-policy", "same-origin".parse().unwrap());
    res
}

fn file(kind: &'static str, body: &'static str) -> impl IntoResponse {
    ([(header::CONTENT_TYPE, kind)], body)
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|a| a == launch::IN_WINDOW) && args.len() > 1 {
        std::process::exit(launch::run_in_window(&args[1..]));
    }
    let port = args
        .iter()
        .position(|a| a == "--port")
        .and_then(|i| args.get(i + 1))
        .map(|p| p.parse().expect("--port needs a number"))
        .unwrap_or(8799);
    let url = format!("http://127.0.0.1:{port}/");

    let listener = match tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("Cannot use port {port}: {e}\nIs Agent Bots already open at {url} ? Otherwise try --port 8800");
            std::process::exit(1);
        }
    };
    let (tx, rx) = watch::channel((0, Arc::new(String::new())));
    let app = App {
        snapshot: rx,
        folders: Default::default(),
        launches: Default::default(),
        last_seen: Arc::new(AtomicU64::new(now_ms())),
        port,
    };
    let for_scan = app.clone();
    std::thread::spawn(move || watch_sessions(tx, for_scan));

    let router = Router::new()
        .route("/", get(|| async { file("text/html; charset=utf-8", include_str!("../web/index.html")) }))
        .route("/app.js", get(|| async { file("text/javascript; charset=utf-8", include_str!("../web/app.js")) }))
        .route("/three.min.js", get(|| async { file("text/javascript; charset=utf-8", include_str!("../web/vendor/three.min.js")) }))
        .route("/api/agents", get(agents))
        .route("/api/chat", post(new_chat))
        .layer(middleware::from_fn_with_state(app.clone(), guard))
        .with_state(app);

    println!("Agent Bots is open at {url}  (Ctrl+C to stop)");
    if !args.iter().any(|a| a == "--no-open") {
        let _ = std::process::Command::new("explorer.exe").arg(&url).spawn();
    }
    axum::serve(listener, router).await.expect("server stopped");
}
