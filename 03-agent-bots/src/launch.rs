//! Starts a new chat in one of the tools, using that tool's own program.
//! Programs are run directly, never through a shell, so the prompt is only text.

use serde::{Deserialize, Serialize};
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
const CREATE_NO_WINDOW: u32 = 0x0800_0000;
static NEXT: AtomicU64 = AtomicU64::new(1);
pub const IN_WINDOW: &str = "--run-in-window";
const MAX_PROMPT: usize = 8000;

#[derive(Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// A terminal window: the tool asks there before it changes anything.
    Window,
    /// No window: the tool may read the project but not change it.
    Background,
}

#[derive(Deserialize, Debug)]
pub struct Request {
    pub agent: String,
    pub path: String,
    pub prompt: String,
    pub mode: Mode,
}

#[derive(Serialize, Clone, PartialEq, Debug)]
pub struct Launch {
    pub id: String,
    pub agent: String,
    pub prompt: String,
    pub started: u64,
    /// "running", "opened", "done" or "failed"
    pub state: &'static str,
    pub error: String,
}

pub type Launches = Arc<Mutex<Vec<Launch>>>;

fn on_path(name: &str) -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?).map(|d| d.join(name)).find(|p| p.is_file())
}

/// The program itself, its npm script, or the place its own installer uses.
fn find(name: &str, base: &str, usual: &str) -> Option<PathBuf> {
    on_path(&format!("{name}.exe")).or_else(|| on_path(&format!("{name}.cmd"))).or_else(|| {
        let p = PathBuf::from(std::env::var_os(base)?).join(usual);
        p.is_file().then_some(p)
    })
}

/// npm installs `codex` as a script; the real program sits inside the package.
fn codex_exe() -> Option<PathBuf> {
    on_path("codex.exe").or_else(|| {
        let pkg = on_path("codex.cmd")?.parent()?.join("node_modules/@openai/codex/node_modules/@openai");
        std::fs::read_dir(pkg).ok()?.flatten().find_map(|e| {
            std::fs::read_dir(e.path().join("vendor"))
                .ok()?
                .flatten()
                .map(|v| v.path().join("bin/codex.exe"))
                .find(|p| p.is_file())
        })
    })
    .or_else(|| on_path("codex.cmd"))
}

fn build(req: &Request, prompt: &str) -> Result<(Command, bool), String> {
    let missing = |what: &str| format!("{what} was not found on this computer.");
    let window = req.mode == Mode::Window;
    // `true` means the prompt goes in through stdin instead of an argument.
    Ok(match (req.agent.as_str(), window) {
        ("claude", _) => {
            let mut c = Command::new(find("claude", "USERPROFILE", ".local/bin/claude.exe").ok_or_else(|| missing("Claude Code"))?);
            c.args(["--permission-mode", "manual"]);
            if window {
                c.arg(prompt);
            } else {
                c.arg("--print");
            }
            (c, !window)
        }
        ("codex", _) => {
            let mut c = Command::new(codex_exe().ok_or_else(|| missing("Codex"))?);
            if window {
                c.arg(prompt);
            } else {
                c.args(["exec", "--sandbox", "read-only", "--skip-git-repo-check", "-"]);
            }
            (c, !window)
        }
        ("anti", _) => {
            let mut c = Command::new(find("agy", "LOCALAPPDATA", "agy/bin/agy.exe").ok_or_else(|| missing("Antigravity"))?);
            if window {
                c.args(["--prompt-interactive", prompt]);
            } else {
                c.args(["--mode", "plan", "--print", prompt]);
            }
            (c, false)
        }
        _ => return Err("Unknown agent.".into()),
    })
}

/// Runs inside the new window. This app's own input and output may be a file or
/// another console, so the tool is tied to the new window explicitly.
pub fn run_in_window(args: &[String]) -> i32 {
    let console = |name: &str| std::fs::File::options().read(true).write(true).open(name);
    let run = || -> std::io::Result<std::process::ExitStatus> {
        let out = console("CONOUT$")?;
        Command::new(&args[0])
            .args(&args[1..])
            .stdin(console("CONIN$")?)
            .stdout(out.try_clone()?)
            .stderr(out)
            .status()
    };
    let problem = match run() {
        Ok(s) if s.success() => return 0,
        Ok(s) => format!("The tool stopped with {s}."),
        Err(e) => format!("The tool could not be started: {e}"),
    };
    // Keep the window open, so the reason can be read.
    if let (Ok(mut out), Ok(input)) = (console("CONOUT$"), console("CONIN$")) {
        let _ = write!(out, "\r\n{problem} Press Enter to close this window.");
        let _ = std::io::BufRead::read_line(&mut std::io::BufReader::new(input), &mut String::new());
    }
    1
}

/// The same command, started through `run_in_window` in a new console.
fn windowed(cmd: Command) -> Result<Command, String> {
    let me = std::env::current_exe().map_err(|e| e.to_string())?;
    let mut c = Command::new(me);
    c.arg(IN_WINDOW).arg(cmd.get_program()).args(cmd.get_args());
    c.creation_flags(CREATE_NEW_CONSOLE).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
    Ok(c)
}

pub fn start(req: Request, folders: &[String], launches: &Launches) -> Result<Launch, String> {
    let text = req.prompt.trim();
    if text.is_empty() {
        return Err("Write what you want done first.".into());
    }
    if text.len() > MAX_PROMPT || text.contains('\0') {
        return Err(format!("That is too long. The limit is {MAX_PROMPT} characters."));
    }
    // Only folders already seen in your sessions, so the page cannot name any path.
    if !folders.contains(&req.path) || !Path::new(&req.path).is_dir() {
        return Err("Choose a project from the list.".into());
    }
    // A leading dash would be read as an option.
    let prompt = if text.starts_with('-') { format!(" {text}") } else { text.to_string() };
    let window = req.mode == Mode::Window;
    let (mut cmd, by_stdin) = build(&req, &prompt)?;
    if window {
        cmd = windowed(cmd)?;
    }
    cmd.current_dir(&req.path);
    // If this app was itself started from an agent, do not pass that session on.
    for (k, _) in std::env::vars_os() {
        let k = k.to_string_lossy().to_uppercase();
        if (k.starts_with("CLAUDE") && k != "CLAUDE_CONFIG_DIR" && k != "CLAUDE_CODE_GIT_BASH_PATH")
            || (k.starts_with("CODEX_") && k != "CODEX_HOME")
            || k.starts_with("ANTIGRAVITY_")
        {
            cmd.env_remove(&k);
        }
    }
    if !window {
        cmd.creation_flags(CREATE_NO_WINDOW)
            .stdin(if by_stdin { Stdio::piped() } else { Stdio::null() })
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
    }
    let mut child = cmd.spawn().map_err(|e| format!("It could not be started: {e}"))?;
    let launch = Launch {
        id: format!("chat-{}", NEXT.fetch_add(1, Ordering::Relaxed)),
        agent: req.agent,
        prompt: text.to_string(),
        started: crate::sessions::now_ms(),
        state: if window { "opened" } else { "running" },
        error: String::new(),
    };
    {
        let mut all = launches.lock().unwrap();
        all.insert(0, launch.clone());
        all.truncate(20);
    }
    if !window {
        let (list, id) = (launches.clone(), launch.id.clone());
        std::thread::spawn(move || {
            if let Some(mut stdin) = child.stdin.take() {
                let _ = stdin.write_all(prompt.as_bytes());
            }
            let (state, error) = match child.wait_with_output() {
                Ok(o) if o.status.success() => ("done", String::new()),
                Ok(o) => {
                    let raw = if o.stderr.is_empty() { o.stdout } else { o.stderr };
                    let all = String::from_utf8_lossy(&raw).trim().to_string();
                    let skip = all.chars().count().saturating_sub(400);
                    ("failed", all.chars().skip(skip).collect())
                }
                Err(e) => ("failed", e.to_string()),
            };
            if let Some(l) = list.lock().unwrap().iter_mut().find(|l| l.id == id) {
                l.state = state;
                l.error = error;
            }
        });
    }
    Ok(launch)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn try_start(prompt: &str, path: &str, known: &[String]) -> Result<Launch, String> {
        let req = Request {
            agent: "nobody".into(),
            path: path.into(),
            prompt: prompt.into(),
            mode: Mode::Background,
        };
        start(req, known, &Launches::default())
    }

    #[test]
    fn refuses_bad_requests_before_running_anything() {
        let here = std::env::temp_dir().to_string_lossy().into_owned();
        let known = [here.clone()];
        assert!(try_start("  ", &here, &known).unwrap_err().contains("Write what"));
        assert!(try_start("hi", "C:/Windows", &known).unwrap_err().contains("Choose a project"));
        assert!(try_start(&"x".repeat(9000), &here, &known).unwrap_err().contains("too long"));
        assert_eq!(try_start("hi", &here, &known).unwrap_err(), "Unknown agent.");
    }
}
