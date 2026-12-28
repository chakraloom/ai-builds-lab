//! Read-only readers for the session files that Claude Code, Codex and
//! Antigravity already keep on this computer. Nothing here writes to them.

use rusqlite::{Connection, OpenFlags, Row};
use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MIN: u64 = 60_000;
const HOUR: u64 = 60 * MIN;
const MAX_SESSIONS: usize = 40;
const MAX_SUBS: usize = 12;
const HEAD_BYTES: u64 = 64 * 1024;
const TAIL_BYTES: u64 = 1024 * 1024;

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Working,
    Waiting,
    Quiet,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Sub {
    pub id: String,
    pub name: String,
    pub role: String,
    pub model: String,
    pub status: Status,
    pub brief: String,
    pub last: String,
    pub updated: u64,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Job {
    pub id: String,
    pub title: String,
    pub status: Status,
    pub model: String,
    pub updated: u64,
    pub ask: String,
    pub last: String,
    pub step: String,
    pub files: Vec<String>,
    pub subs: Vec<Sub>,
    pub auto: bool,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Project {
    pub name: String,
    pub path: String,
    pub branch: String,
    pub jobs: Vec<Job>,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Agent {
    pub id: &'static str,
    pub projects: Vec<Project>,
    pub scheduled: Vec<String>,
    /// False when this computer has no data from the tool.
    pub found: bool,
    /// Set when this tool's data could not be read, so the page can say so.
    pub problem: Option<String>,
}

/// What a transcript says about itself, before the clock is taken into account.
#[derive(Clone, Default, Debug)]
struct Log {
    title: String,
    first_ask: String,
    ask: String,
    last: String,
    model: String,
    cwd: String,
    branch: String,
    step: String,
    files: Vec<String>,
    running: bool,
    /// Tool calls that have no result yet: (call id, tool name).
    pending: Vec<(String, String)>,
}

impl Log {
    fn asks_user(&self) -> bool {
        self.pending.iter().any(|(_, n)| {
            matches!(
                n.as_str(),
                "AskUserQuestion" | "ExitPlanMode" | "request_user_input" | "ask_question"
            )
        })
    }

    fn status(&self, age: u64) -> Status {
        if self.asks_user() && age < 48 * HOUR {
            return Status::Waiting;
        }
        // A long command writes nothing until it ends, so allow it more silence.
        let patience = if self.pending.is_empty() { 4 * MIN } else { 20 * MIN };
        if self.running && age < patience {
            Status::Working
        } else {
            Status::Quiet
        }
    }

    fn touch(&mut self, path: &str) -> String {
        let name = path.rsplit(['/', '\\']).next().unwrap_or(path).to_string();
        if !name.is_empty() {
            self.files.retain(|f| f != &name);
            self.files.insert(0, name.clone());
            self.files.truncate(10);
        }
        name
    }
}

type Parser = fn(&mut Log, &Value);

/// Where each tool keeps its data for the person running this app.
#[derive(Clone)]
pub struct Folders {
    claude: PathBuf,
    codex: PathBuf,
    gemini: PathBuf,
}

impl Folders {
    /// The tools' own settings win; otherwise their usual place in the home folder.
    pub fn find(home: &Path, env: impl Fn(&str) -> Option<OsString>) -> Self {
        let pick = |var: &str, usual: &str| {
            env(var).filter(|v| !v.is_empty()).map(PathBuf::from).unwrap_or_else(|| home.join(usual))
        };
        Folders {
            claude: pick("CLAUDE_CONFIG_DIR", ".claude"),
            codex: pick("CODEX_HOME", ".codex"),
            gemini: home.join(".gemini"),
        }
    }
}

/// Codex numbers its database (`state_5.sqlite`) and raises the number over time.
fn codex_db(dir: &Path) -> Option<PathBuf> {
    fs::read_dir(dir)
        .ok()?
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            let n: u32 = name.strip_prefix("state_")?.strip_suffix(".sqlite")?.parse().ok()?;
            Some((n, e.path()))
        })
        .max()
        .map(|(_, p)| p)
}

pub struct Scanner {
    dirs: Folders,
    cache: HashMap<PathBuf, (u64, u64, Log)>,
}

pub fn now_ms() -> u64 {
    ms(SystemTime::now())
}

fn ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64
}

fn mtime(p: &Path) -> u64 {
    fs::metadata(p).and_then(|m| m.modified()).map(ms).unwrap_or(0)
}

fn s<'a>(v: &'a Value, key: &str) -> &'a str {
    v.get(key).and_then(Value::as_str).unwrap_or("")
}

/// Collapse whitespace and cut to `n` characters.
fn trim(text: &str, n: usize) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() <= n {
        return flat;
    }
    flat.chars().take(n - 1).collect::<String>() + "…"
}

/// Drop `<tag>…</tag>` blocks that the apps add around what the person typed.
fn strip_block(text: &str, tag: &str) -> String {
    let (open, close) = (format!("<{tag}"), format!("</{tag}>"));
    let mut out = String::new();
    let mut rest = text;
    while let Some(i) = rest.find(&open) {
        out.push_str(&rest[..i]);
        match rest[i..].find(&close) {
            Some(j) => rest = &rest[i + j + close.len()..],
            None => return out,
        }
    }
    out + rest
}

fn clean_ask(text: &str) -> String {
    let mut t = text.to_string();
    if let (Some(a), Some(b)) = (t.find("<USER_REQUEST>"), t.find("</USER_REQUEST>")) {
        if a < b {
            t = t[a + 14..b].trim().trim_start_matches("/plan ").to_string();
        }
    }
    // A voice call hands over the talk so far; the last thing said is the request.
    if let Some(i) = t.rfind("] user: \"") {
        let said = &t[i + 9..];
        return trim(said.split("\"\n").next().unwrap_or(said).trim_end_matches('"'), 600);
    }
    for tag in [
        "system-reminder",
        "pasted_content",
        "environment_context",
        "ADDITIONAL_METADATA",
        "USER_SETTINGS_CHANGE",
        "voice_instructions",
        "user_instructions",
    ] {
        t = strip_block(&t, tag);
    }
    let t = trim(&t, 600);
    let machine = t.starts_with('<')
        || t.starts_with("[SYSTEM NOTIFICATION")
        || t.starts_with("[Request interrupted")
        || t.starts_with("This session is being continued")
        || t.starts_with("# AGENTS.md")
        || t.starts_with("Caveat:");
    if machine {
        String::new()
    } else {
        t
    }
}

fn text_of(content: &Value) -> String {
    match content {
        Value::String(t) => t.clone(),
        Value::Array(parts) => parts
            .iter()
            .filter(|p| matches!(s(p, "type"), "text" | "input_text" | "output_text"))
            .map(|p| s(p, "text"))
            .collect::<Vec<_>>()
            .join("\n"),
        _ => String::new(),
    }
}

// ---------------------------------------------------------------- Claude Code

fn parse_claude(log: &mut Log, v: &Value) {
    if !s(v, "cwd").is_empty() {
        log.cwd = s(v, "cwd").into();
    }
    if !s(v, "gitBranch").is_empty() {
        log.branch = s(v, "gitBranch").into();
    }
    let truthy = |k: &str| v.get(k).and_then(Value::as_bool).unwrap_or(false);
    match s(v, "type") {
        "custom-title" => log.title = s(v, "customTitle").into(),
        "last-prompt" => {
            let ask = clean_ask(s(v, "lastPrompt"));
            if !ask.is_empty() {
                log.ask = ask;
            }
        }
        "ai-title" if log.title.is_empty() => log.title = s(v, "aiTitle").into(),
        "user" if !truthy("isMeta") && !truthy("isCompactSummary") => {
            let content = &v["message"]["content"];
            let mut had_result = false;
            for part in content.as_array().into_iter().flatten() {
                if s(part, "type") == "tool_result" {
                    had_result = true;
                    log.pending.retain(|(id, _)| id != s(part, "tool_use_id"));
                }
            }
            let text = text_of(content);
            if text.trim_start().starts_with("[Request interrupted") {
                log.running = false;
                log.pending.clear();
                return;
            }
            log.running = true;
            if !had_result {
                log.pending.clear();
                let ask = clean_ask(&text);
                if !ask.is_empty() {
                    if log.first_ask.is_empty() {
                        log.first_ask = ask.clone();
                    }
                    log.ask = ask;
                }
            }
        }
        "assistant" => {
            let m = &v["message"];
            if !s(m, "model").is_empty() && s(m, "model") != "<synthetic>" {
                log.model = s(m, "model").into();
            }
            for part in m["content"].as_array().into_iter().flatten() {
                match s(part, "type") {
                    "text" if !s(part, "text").trim().is_empty() => {
                        log.last = trim(s(part, "text"), 700)
                    }
                    "tool_use" => {
                        let (name, input) = (s(part, "name"), &part["input"]);
                        log.pending.push((s(part, "id").into(), name.into()));
                        let path = [s(input, "file_path"), s(input, "notebook_path")]
                            .into_iter()
                            .find(|p| !p.is_empty())
                            .unwrap_or("");
                        log.step = if !path.is_empty() {
                            let file = if matches!(name, "Edit" | "Write" | "NotebookEdit") {
                                log.touch(path)
                            } else {
                                path.rsplit(['/', '\\']).next().unwrap_or("").into()
                            };
                            format!("{name}: {file}")
                        } else {
                            let what = ["description", "command", "pattern", "query"]
                                .iter()
                                .map(|k| s(input, k))
                                .find(|x| !x.is_empty())
                                .unwrap_or("");
                            let short = name.rsplit("__").next().unwrap_or(name);
                            trim(&format!("{short}: {what}"), 120).trim_end_matches([':', ' ']).into()
                        };
                    }
                    _ => {}
                }
            }
            log.running = !(log.pending.is_empty()
                && matches!(s(m, "stop_reason"), "end_turn" | "stop_sequence" | "refusal"));
        }
        _ => {}
    }
}

// ---------------------------------------------------------------------- Codex

fn parse_codex(log: &mut Log, v: &Value) {
    let p = &v["payload"];
    if !s(p, "model").is_empty() {
        log.model = s(p, "model").into();
    }
    match s(p, "type") {
        "task_started" => log.running = true,
        "task_complete" | "turn_aborted" => {
            log.running = false;
            log.pending.clear();
        }
        "user_message" => {
            let ask = clean_ask(s(p, "message"));
            if !ask.is_empty() {
                log.ask = ask;
            }
        }
        "agent_message" => {
            let text = s(p, "message");
            if !text.trim().is_empty() && !text.starts_with("[external_agent") {
                log.last = trim(text, 700);
            }
        }
        // Chats started with `codex exec` keep their text only in this form.
        "message" => {
            let text = text_of(&p["content"]);
            if s(p, "role") == "user" {
                let ask = clean_ask(&text);
                if !ask.is_empty() {
                    log.ask = ask;
                }
            } else if s(p, "role") == "assistant"
                && !text.trim().is_empty()
                && !text.starts_with("[external_agent")
            {
                log.last = trim(&text, 700);
            }
        }
        "function_call" | "custom_tool_call" => {
            let name = s(p, "name");
            log.pending.push((s(p, "call_id").into(), name.into()));
            log.step = format!("Using {name}");
            let body = if s(p, "input").is_empty() { s(p, "arguments") } else { s(p, "input") };
            for mark in ["*** Update File: ", "*** Add File: "] {
                for piece in body.split(mark).skip(1) {
                    let path = piece.split(['\n', '"']).next().unwrap_or("");
                    let path = path.split("\\n").next().unwrap_or("").trim();
                    let file = log.touch(path);
                    log.step = format!("Editing {file}");
                }
            }
        }
        "function_call_output" | "custom_tool_call_output" => {
            log.pending.retain(|(id, _)| id != s(p, "call_id"))
        }
        _ => {}
    }
}

// ---------------------------------------------------------------- Antigravity

fn parse_antigravity(log: &mut Log, v: &Value) {
    if !s(v, "model").is_empty() {
        log.model = s(v, "model").into();
    }
    match s(v, "type") {
        "USER_INPUT" => {
            let ask = clean_ask(s(v, "content"));
            if !ask.is_empty() {
                log.ask = ask;
            }
            log.running = true;
            log.pending.clear();
        }
        "PLANNER_RESPONSE" => {
            if !s(v, "content").trim().is_empty() {
                log.last = trim(s(v, "content"), 700);
            }
            let calls = v["tool_calls"].as_array();
            log.running = calls.is_some_and(|c| !c.is_empty()) && s(v, "status") != "CANCELED";
            log.pending.clear();
            for call in calls.into_iter().flatten() {
                let (name, args) = (s(call, "name"), &call["args"]);
                log.pending.push((String::new(), name.into()));
                let path = s(args, "Path").trim_matches('"');
                if !path.is_empty() {
                    if !path.contains(".gemini") {
                        if let Some(dir) = Path::new(path).parent() {
                            log.cwd = dir.to_string_lossy().into();
                        }
                    }
                    let file = if matches!(name, "edit_file" | "write_file") {
                        log.touch(path)
                    } else {
                        path.rsplit(['/', '\\']).next().unwrap_or("").into()
                    };
                    log.step = format!("{name}: {file}");
                } else {
                    let what = ["toolSummary", "query", "Role", "intention"]
                        .iter()
                        .map(|k| s(args, k))
                        .find(|x| !x.is_empty())
                        .unwrap_or("");
                    log.step = trim(&format!("{name}: {}", what.trim_matches('"')), 120)
                        .trim_end_matches([':', ' '])
                        .into();
                }
            }
        }
        "GENERIC" if s(v, "status") != "RUNNING" => {
            log.pending.clear();
            log.running = true;
        }
        _ => {}
    }
}

// --------------------------------------------------------------------- Shared

/// The folder a person would call "the project": the git root, or a numbered
/// folder such as `03-agent-bots` when the repository is a lab of several.
fn project_of(cwd: &str) -> (String, String) {
    // Some logs hold escaped paths such as C:\\\\work, so join the parts afresh.
    let raw: String = cwd
        .trim_start_matches(r"\\?\")
        .split(['/', '\\'])
        .filter(|x| !x.is_empty())
        .collect::<Vec<_>>()
        .join("/");
    let dir = Path::new(&raw);
    let lower = raw.to_lowercase();
    if raw.is_empty()
        || ["/scratch-workspaces/", "/.gemini/", "/appdata/", "/.codex/"]
            .iter()
            .any(|x| format!("{lower}/").contains(x))
    {
        return ("Quick chats".into(), String::new());
    }
    let name = |p: &Path| p.file_name().map(|n| n.to_string_lossy().into_owned());
    let nice = |p: &Path| p.to_string_lossy().replace('\\', "/");
    if let Some(root) = dir.ancestors().find(|a| a.join(".git").exists()) {
        if let Some(first) = dir.strip_prefix(root).ok().and_then(|r| r.iter().next()) {
            let f = first.to_string_lossy().into_owned();
            let b = f.as_bytes();
            if b.len() > 3 && b[0].is_ascii_digit() && b[1].is_ascii_digit() && b[2] == b'-' {
                return (f, nice(&root.join(first)));
            }
        }
        return (name(root).unwrap_or_else(|| nice(root)), nice(root));
    }
    (name(dir).unwrap_or_else(|| nice(dir)), nice(dir))
}

fn add_job(projects: &mut Vec<Project>, cwd: &str, branch: &str, job: Job) {
    let (name, path) = project_of(cwd);
    match projects.iter_mut().find(|p| p.path == path && p.name == name) {
        Some(p) => {
            if p.branch.is_empty() {
                p.branch = branch.into();
            }
            p.jobs.push(job)
        }
        None => projects.push(Project { name, path, branch: branch.into(), jobs: vec![job] }),
    }
}

fn sort_projects(projects: &mut [Project]) {
    let rank = |s: Status| match s {
        Status::Waiting => 0,
        Status::Working => 1,
        Status::Quiet => 2,
    };
    for p in projects.iter_mut() {
        p.jobs.sort_by_key(|j| (j.auto, rank(j.status), u64::MAX - j.updated));
    }
    projects.sort_by_key(|p| {
        let j = &p.jobs[0];
        (j.auto, rank(j.status), u64::MAX - j.updated)
    });
}

fn first_of(options: &[&str]) -> String {
    options.iter().find(|x| !x.trim().is_empty()).map(|x| x.to_string()).unwrap_or_default()
}

fn open_db(path: &Path) -> rusqlite::Result<Connection> {
    let con = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    con.busy_timeout(Duration::from_millis(500))?;
    Ok(con)
}

fn txt(r: &Row, i: usize) -> String {
    r.get::<_, Option<String>>(i).ok().flatten().unwrap_or_default()
}

fn int(r: &Row, i: usize) -> i64 {
    r.get::<_, Option<i64>>(i).ok().flatten().unwrap_or(0)
}

fn folder_names(dir: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().is_dir())
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .filter(|n| !n.starts_with('.'))
        .collect();
    names.sort();
    names
}

fn find_meta(dir: &Path, depth: u8, out: &mut Vec<PathBuf>) {
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let p = e.path();
        if p.is_dir() && depth > 0 {
            find_meta(&p, depth - 1, out);
        } else if p.to_string_lossy().ends_with(".meta.json") {
            out.push(p);
        }
    }
}

impl Scanner {
    pub fn new(dirs: Folders) -> Self {
        Scanner { dirs, cache: HashMap::new() }
    }

    pub fn scan(&mut self) -> Vec<Agent> {
        let agents = vec![self.claude(), self.codex(), self.antigravity()];
        if self.cache.len() > 600 {
            self.cache.clear();
        }
        agents
    }

    /// Parse the start and the end of a transcript; unchanged files are not re-read.
    fn log(&mut self, path: &Path, parse: Parser) -> Option<Log> {
        let meta = fs::metadata(path).ok()?;
        let (len, at) = (meta.len(), meta.modified().map(ms).unwrap_or(0));
        if let Some((l, m, log)) = self.cache.get(path) {
            if (*l, *m) == (len, at) {
                return Some(log.clone());
            }
        }
        let mut f = File::open(path).ok()?;
        let mut log = Log::default();
        let feed = |bytes: &[u8], skip_first: bool, log: &mut Log| {
            for line in bytes.split(|b| *b == b'\n').skip(skip_first as usize) {
                if let Ok(v) = serde_json::from_slice::<Value>(line) {
                    parse(log, &v);
                }
            }
        };
        let mut buf = Vec::new();
        if len > HEAD_BYTES + TAIL_BYTES {
            f.by_ref().take(HEAD_BYTES).read_to_end(&mut buf).ok()?;
            feed(&buf, false, &mut log);
            log.pending.clear();
            buf.clear();
            f.seek(SeekFrom::Start(len - TAIL_BYTES)).ok()?;
            f.take(TAIL_BYTES).read_to_end(&mut buf).ok()?;
            feed(&buf, true, &mut log);
        } else {
            f.read_to_end(&mut buf).ok()?;
            feed(&buf, false, &mut log);
        }
        self.cache.insert(path.into(), (len, at, log.clone()));
        Some(log)
    }

    fn claude(&mut self) -> Agent {
        let base = self.dirs.claude.join("projects");
        let mut files: Vec<(u64, PathBuf)> = Vec::new();
        for dir in fs::read_dir(&base).into_iter().flatten().flatten() {
            for f in fs::read_dir(dir.path()).into_iter().flatten().flatten() {
                let p = f.path();
                if p.extension().is_some_and(|x| x == "jsonl") {
                    files.push((mtime(&p), p));
                }
            }
        }
        files.sort_by(|a, b| b.0.cmp(&a.0));
        let mut projects = Vec::new();
        let now = now_ms();
        for (at, path) in files.into_iter().take(MAX_SESSIONS) {
            let Some(log) = self.log(&path, parse_claude) else { continue };
            if log.ask.is_empty() && log.last.is_empty() {
                continue;
            }
            let id = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            let subs = self.claude_subs(&path.with_extension("").join("subagents"), now);
            // A parent that waits for its helpers writes nothing itself.
            let mut status = log.status(now.saturating_sub(at));
            if status == Status::Quiet && subs.iter().any(|x| x.status == Status::Working) {
                status = Status::Working;
            }
            let job = Job {
                id,
                title: trim(&first_of(&[&log.title, &log.first_ask, &log.ask]), 80),
                status,
                model: log.model.clone(),
                updated: at,
                ask: log.ask.clone(),
                last: log.last.clone(),
                step: if status == Status::Quiet { String::new() } else { log.step.clone() },
                files: log.files.clone(),
                subs,
                auto: false,
            };
            let branch = if log.branch == "HEAD" { "" } else { &log.branch };
            add_job(&mut projects, &log.cwd, branch, job);
        }
        sort_projects(&mut projects);
        Agent {
            id: "claude",
            projects,
            scheduled: folder_names(&self.dirs.claude.join("scheduled-tasks")),
            found: base.is_dir(),
            problem: None,
        }
    }

    fn claude_subs(&mut self, dir: &Path, now: u64) -> Vec<Sub> {
        let mut metas = Vec::new();
        find_meta(dir, 3, &mut metas);
        let mut subs = Vec::new();
        for path in metas {
            let Some(m) = fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok())
            else {
                continue;
            };
            let transcript = PathBuf::from(path.to_string_lossy().replace(".meta.json", ".jsonl"));
            let updated = mtime(&transcript).max(mtime(&path));
            let log = self.log(&transcript, parse_claude).unwrap_or_default();
            let done = m.get("finished").and_then(Value::as_bool).unwrap_or(false);
            let fresh = now.saturating_sub(updated) < 10 * MIN;
            subs.push(Sub {
                id: path.file_name().unwrap_or_default().to_string_lossy().replace(".meta.json", ""),
                name: trim(&first_of(&[s(&m, "description"), s(&m, "agentType"), "Helper"]), 60),
                role: s(&m, "agentType").into(),
                model: first_of(&[&log.model, s(&m, "model")]),
                status: if !done && fresh { Status::Working } else { Status::Quiet },
                brief: trim(&first_of(&[&log.first_ask, s(&m, "description")]), 400),
                last: trim(&log.last, 500),
                updated,
            });
        }
        subs.sort_by_key(|x| (x.status != Status::Working, u64::MAX - x.updated));
        subs.truncate(MAX_SUBS);
        subs
    }

    fn codex(&mut self) -> Agent {
        let mut agent = Agent {
            id: "codex",
            projects: Vec::new(),
            scheduled: folder_names(&self.dirs.codex.join("automations")),
            found: false,
            problem: None,
        };
        let Some(db) = codex_db(&self.dirs.codex) else { return agent };
        agent.found = true;
        match self.codex_projects(&db) {
            Ok(p) => agent.projects = p,
            Err(e) => agent.problem = Some(format!("Codex data could not be read: {e}")),
        }
        agent
    }

    fn codex_projects(&mut self, db: &Path) -> rusqlite::Result<Vec<Project>> {
        struct Thread {
            id: String,
            title: String,
            ask: String,
            cwd: String,
            model: String,
            rollout: String,
            branch: String,
            source: String,
            nick: String,
            updated: u64,
        }
        let con = open_db(db)?;
        let mut q = con.prepare(
            "SELECT id, COALESCE(NULLIF(name,''), title), first_user_message, cwd, model,
                    rollout_path, git_branch, COALESCE(thread_source,'') || ' ' || source,
                    agent_nickname, updated_at_ms
             FROM threads WHERE archived = 0 ORDER BY updated_at_ms DESC LIMIT 150",
        )?;
        let threads: Vec<Thread> = q
            .query_map([], |r| {
                Ok(Thread {
                    id: txt(r, 0),
                    title: txt(r, 1),
                    ask: txt(r, 2),
                    cwd: txt(r, 3),
                    model: txt(r, 4),
                    rollout: txt(r, 5),
                    branch: txt(r, 6),
                    source: txt(r, 7),
                    nick: txt(r, 8),
                    updated: int(r, 9) as u64,
                })
            })?
            .flatten()
            .collect();
        let mut q = con.prepare("SELECT parent_thread_id, child_thread_id FROM thread_spawn_edges")?;
        let edges: Vec<(String, String)> =
            q.query_map([], |r| Ok((txt(r, 0), txt(r, 1))))?.flatten().collect();

        let now = now_ms();
        let mut projects = Vec::new();
        let (mut shown, mut reviews) = (0, 0);
        for t in &threads {
            let auto = t.source.contains("guardian");
            if (!auto && t.source.contains("subagent")) || edges.iter().any(|e| e.1 == t.id) {
                continue;
            }
            let count = if auto { &mut reviews } else { &mut shown };
            *count += 1;
            if *count > if auto { 10 } else { MAX_SESSIONS } {
                continue;
            }
            let path = PathBuf::from(&t.rollout);
            let log = self.log(&path, parse_codex).unwrap_or_default();
            let updated = t.updated.max(if log.running { mtime(&path) } else { 0 });
            let mut subs = Vec::new();
            for (_, child) in edges.iter().filter(|e| e.0 == t.id).take(MAX_SUBS) {
                let Some(c) = threads.iter().find(|x| &x.id == child) else { continue };
                let cp = PathBuf::from(&c.rollout);
                let cl = self.log(&cp, parse_codex).unwrap_or_default();
                let at = c.updated.max(if cl.running { mtime(&cp) } else { 0 });
                subs.push(Sub {
                    id: c.id.clone(),
                    name: first_of(&[&c.nick, "Helper"]),
                    role: "Codex helper thread".into(),
                    model: first_of(&[&cl.model, &c.model]),
                    status: cl.status(now.saturating_sub(at)),
                    brief: trim(&first_of(&[&clean_ask(&c.ask), &c.title]), 400),
                    last: trim(&cl.last, 500),
                    updated: at,
                });
            }
            let status = log.status(now.saturating_sub(updated));
            let first = clean_ask(&t.ask);
            let title = if auto {
                "Automatic review".into()
            } else {
                trim(&first_of(&[&clean_ask(&t.title), &first, "Codex chat"]), 80)
            };
            let job = Job {
                id: t.id.clone(),
                title,
                status,
                model: first_of(&[&log.model, &t.model]),
                updated,
                ask: first_of(&[&log.ask, &first]),
                last: log.last.clone(),
                step: if status == Status::Quiet { String::new() } else { log.step.clone() },
                files: log.files.clone(),
                subs,
                auto,
            };
            add_job(&mut projects, &t.cwd, &t.branch, job);
        }
        sort_projects(&mut projects);
        Ok(projects)
    }

    fn antigravity(&mut self) -> Agent {
        let mut agent = Agent {
            id: "anti",
            projects: Vec::new(),
            scheduled: folder_names(&self.dirs.gemini.join("antigravity/sidecars")),
            found: false,
            problem: None,
        };
        // The app and the `agy` command line tool each keep their own folder.
        for folder in ["antigravity", "antigravity-cli"] {
            let dir = self.dirs.gemini.join(folder);
            if !dir.join("conversation_summaries.db").exists() {
                continue;
            }
            agent.found = true;
            if let Err(e) = self.antigravity_projects(&dir, &mut agent.projects) {
                agent.problem = Some(format!("Antigravity data could not be read: {e}"));
            }
        }
        sort_projects(&mut agent.projects);
        agent
    }

    fn antigravity_projects(&mut self, dir: &Path, projects: &mut Vec<Project>) -> rusqlite::Result<()> {
        struct Chat {
            id: String,
            parent: String,
            title: String,
            preview: String,
            agent: String,
            workspace: String,
            running: bool,
            busy: bool,
            waiting: bool,
            updated: u64,
        }
        let con = open_db(&dir.join("conversation_summaries.db"))?;
        let mut q = con.prepare(
            "SELECT conversation_id, parent_conversation_id, title, preview, agent_name, workspace_uris,
                    status, not_fully_idle, has_waiting_steps,
                    CAST((julianday(last_modified_time) - 2440587.5) * 86400000 AS INTEGER)
             FROM conversation_summaries ORDER BY last_modified_time DESC LIMIT 150",
        )?;
        let chats: Vec<Chat> = q
            .query_map([], |r| {
                Ok(Chat {
                    id: txt(r, 0),
                    parent: txt(r, 1),
                    title: txt(r, 2),
                    preview: txt(r, 3),
                    agent: txt(r, 4),
                    workspace: txt(r, 5),
                    running: txt(r, 6).ends_with("_RUNNING"),
                    busy: int(r, 7) != 0,
                    waiting: int(r, 8) != 0,
                    updated: int(r, 9).max(0) as u64,
                })
            })?
            .flatten()
            .collect();

        let now = now_ms();
        let transcript = |id: &str| {
            dir.join("brain").join(id).join(".system_generated/logs/transcript.jsonl")
        };
        let state = |c: &Chat, log: &Log, at: u64| {
            let age = now.saturating_sub(at);
            if (c.waiting || log.asks_user()) && age < 48 * HOUR {
                Status::Waiting
            } else if (c.running && age < 20 * MIN)
                || (c.busy && log.running && age < 5 * MIN)
                || log.status(age) == Status::Working
            {
                Status::Working
            } else {
                Status::Quiet
            }
        };
        for c in chats.iter().filter(|c| c.parent.is_empty()).take(MAX_SESSIONS) {
            let path = transcript(&c.id);
            let log = self.log(&path, parse_antigravity).unwrap_or_default();
            if c.title.is_empty() && log.ask.is_empty() && log.last.is_empty() {
                continue;
            }
            let updated = c.updated.max(mtime(&path));
            let mut subs = Vec::new();
            for k in chats.iter().filter(|k| k.parent == c.id).take(MAX_SUBS) {
                let kp = transcript(&k.id);
                let kl = self.log(&kp, parse_antigravity).unwrap_or_default();
                let at = k.updated.max(mtime(&kp));
                subs.push(Sub {
                    id: k.id.clone(),
                    name: trim(&first_of(&[&k.title, &k.agent, "Helper"]), 60),
                    role: first_of(&[&k.agent, "helper"]),
                    model: kl.model.clone(),
                    status: state(k, &kl, at),
                    brief: trim(&first_of(&[&kl.ask, &k.title]), 400),
                    last: trim(&first_of(&[&kl.last, &k.preview]), 500),
                    updated: at,
                });
            }
            let status = state(c, &log, updated);
            // Antigravity often leaves the workspace empty; the files it opened tell us.
            let uri = c.workspace.trim_matches(['[', ']', '"']).split(['"', ',']).next().unwrap_or("");
            let folder = uri.trim_start_matches("file:///").replace("%20", " ").replace("%3A", ":");
            let job = Job {
                id: c.id.clone(),
                title: trim(&first_of(&[&c.title, &log.ask, "Antigravity chat"]), 80),
                status,
                model: log.model.clone(),
                updated,
                ask: log.ask.clone(),
                last: first_of(&[&log.last, &trim(&c.preview, 700)]),
                step: if status == Status::Quiet { String::new() } else { log.step.clone() },
                files: log.files.clone(),
                subs,
                auto: false,
            };
            add_job(projects, &first_of(&[&folder, &log.cwd]), "", job);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_each_tool_and_copes_without_it() {
        let home = std::env::temp_dir().join(format!("agent-bots-test-{}", std::process::id()));
        fs::create_dir_all(home.join("other/projects")).unwrap();
        for n in ["state_5.sqlite", "state_12.sqlite", "state_x.sqlite", "logs_99.sqlite"] {
            fs::write(home.join("other").join(n), "").unwrap();
        }
        assert_eq!(codex_db(&home.join("other")).unwrap().file_name().unwrap(), "state_12.sqlite");

        let none = Scanner::new(Folders::find(&home, |_| None)).scan();
        let empty = |a: &Agent| !a.found && a.problem.is_none() && a.projects.is_empty();
        assert!(none.iter().all(empty), "{none:?}");

        let moved = home.join("other").into_os_string();
        let dirs = Folders::find(&home, |k| (k == "CLAUDE_CONFIG_DIR").then(|| moved.clone()));
        let found: Vec<bool> = Scanner::new(dirs).scan().iter().map(|a| a.found).collect();
        assert_eq!(found, [true, false, false]);
        fs::remove_dir_all(&home).unwrap();
    }
    use serde_json::json;

    fn run(parse: Parser, lines: &[Value]) -> Log {
        let mut log = Log::default();
        lines.iter().for_each(|v| parse(&mut log, v));
        log
    }

    #[test]
    fn claude_turn_goes_from_working_to_finished() {
        let ask = json!({"type":"user","cwd":"C:/x","message":{"content":"Fix the login page"}});
        let tool = json!({"type":"assistant","message":{"model":"m","stop_reason":"tool_use","content":[
            {"type":"tool_use","id":"t1","name":"Edit","input":{"file_path":"C:/x/login.rs"}}]}});
        let result = json!({"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1"}]}});
        let done = json!({"type":"assistant","message":{"stop_reason":"end_turn","content":[{"type":"text","text":"Fixed."}]}});
        let log = run(parse_claude, &[ask.clone(), tool.clone()]);
        assert_eq!(log.status(MIN), Status::Working);
        assert_eq!(log.status(HOUR), Status::Quiet, "a session that died is not working for ever");
        assert_eq!((log.files[0].as_str(), log.step.as_str()), ("login.rs", "Edit: login.rs"));
        let log = run(parse_claude, &[ask, tool, result, done]);
        assert_eq!(log.status(0), Status::Quiet);
        assert_eq!((log.ask.as_str(), log.last.as_str()), ("Fix the login page", "Fixed."));
    }

    #[test]
    fn an_open_question_means_waiting_for_the_user() {
        let q = json!({"type":"assistant","message":{"stop_reason":"tool_use","content":[
            {"type":"tool_use","id":"q","name":"AskUserQuestion","input":{}}]}});
        assert_eq!(run(parse_claude, &[q]).status(2 * HOUR), Status::Waiting);
    }

    #[test]
    fn codex_and_antigravity_turns() {
        let ev = |t: &str| json!({"type":"event_msg","payload":{"type":t}});
        assert_eq!(run(parse_codex, &[ev("task_started")]).status(MIN), Status::Working);
        assert_eq!(run(parse_codex, &[ev("task_started"), ev("task_complete")]).status(0), Status::Quiet);
        let msg = |role: &str, t: &str| json!({"payload":{"type":"message","role":role,"content":[{"type":"output_text","text":t}]}});
        let log = run(parse_codex, &[msg("user", "Say OK"), msg("assistant", "OK")]);
        assert_eq!((log.ask.as_str(), log.last.as_str()), ("Say OK", "OK"));
        let ask = json!({"type":"USER_INPUT","content":"<USER_REQUEST>Draw a cat</USER_REQUEST><X>y</X>"});
        let end = json!({"type":"PLANNER_RESPONSE","status":"DONE","content":"Here it is."});
        let log = run(parse_antigravity, &[ask.clone()]);
        assert_eq!((log.ask.as_str(), log.status(MIN)), ("Draw a cat", Status::Working));
        assert_eq!(run(parse_antigravity, &[ask, end]).status(0), Status::Quiet);
    }

    #[test]
    fn text_the_apps_add_is_not_shown_as_a_request() {
        assert_eq!(clean_ask("<system-reminder>x</system-reminder> Hello"), "Hello");
        assert_eq!(clean_ask("[SYSTEM NOTIFICATION - NOT USER INPUT] x"), "");
        assert_eq!(trim("né né né", 5), "né n…");
    }
}
