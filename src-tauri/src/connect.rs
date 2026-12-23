//! Puts this app among the MCP servers of Claude Code and Claude Desktop, so nobody has to edit their files.
//! Claude Code is asked through its own command. Claude Desktop has none, so its settings file is changed,
//! and only our own entry in it.
use crate::{
    assistants::launch,
    db::Db,
    debug_env,
    error::{AppError, Result},
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    env, fs,
    io::Write,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};

const NAME: &str = "yt-deepsearch";
const SEEN: &str = "assistantsSeen";

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "kebab-case")]
pub enum Client {
    ClaudeCode,
    ClaudeDesktop,
}

#[derive(Serialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Setup {
    None,
    Added,
    /// Under our name, but starting something else, such as a copy of the app that has moved.
    Other,
}

#[derive(Serialize)]
pub struct Connection {
    client: Client,
    /// Whether it is on this computer.
    found: bool,
    setup: Setup,
    /// When it last asked this app what it can do.
    seen: Option<i64>,
}

/// Where the settings of other programs are. Test runs get a home of their own, and never see the real one.
struct Places {
    home: PathBuf,
    config: PathBuf,
    /// Set by people who keep Claude Code's settings elsewhere.
    code: Option<PathBuf>,
    /// Where else to look for the `claude` command. Nowhere, in a test.
    search: Vec<PathBuf>,
}
impl Places {
    fn new() -> Option<Self> {
        Some(match debug_env("YDS_DATA_DIR") {
            Some(d) => Self::in_home(&Path::new(&d).join("home")),
            None => Self {
                home: dirs::home_dir()?,
                config: dirs::config_dir()?,
                code: env::var_os("CLAUDE_CONFIG_DIR").map(Into::into),
                search: ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"].map(PathBuf::from).into_iter().chain(env::split_paths(&env::var_os("PATH").unwrap_or_default())).collect(),
            },
        })
    }
    fn in_home(home: &Path) -> Self {
        Self { home: home.into(), config: home.join("config"), code: None, search: vec![] }
    }
    fn file(&self, client: Client) -> PathBuf {
        match client {
            Client::ClaudeCode => self.code.as_ref().unwrap_or(&self.home).join(".claude.json"),
            Client::ClaudeDesktop => self.config.join("Claude").join("claude_desktop_config.json"),
        }
    }
    fn found(&self, client: Client) -> bool {
        match client {
            Client::ClaudeCode => self.file(client).exists() || self.claude().is_some(),
            // Made the first time Claude is opened.
            Client::ClaudeDesktop => self.config.join("Claude").is_dir(),
        }
    }
    /// The `claude` command in the places its installers use. An app is not told the PATH of the user's terminal.
    fn claude(&self) -> Option<PathBuf> {
        let names: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
        let usual = [".local/bin", ".claude/local", ".npm-global/bin", ".volta/bin", ".bun/bin", "AppData/Roaming/npm"].map(|d| self.home.join(d));
        usual.iter().chain(&self.search).flat_map(|d| names.iter().map(move |n| d.join(n))).find(|f| f.is_file())
    }
    fn setup(&self, client: Client, command: &str) -> Setup {
        let ours = read(&self.file(client)).ok().and_then(|v| v.get("mcpServers")?.get(NAME).cloned());
        match ours {
            None => Setup::None,
            Some(s) if s["command"] == json!(command) && s["args"] == json!(["mcp"]) => Setup::Added,
            Some(_) => Setup::Other,
        }
    }
    async fn run_claude(&self, args: &[&str]) -> Result<()> {
        let claude = match self.claude() {
            Some(c) => c,
            None => if self.search.is_empty() { None } else { ask_shell().await }.ok_or_else(|| AppError::new("not_found", "The claude command was not found. Use the command under “Set up by hand” in a terminal instead."))?,
        };
        // Installed with npm, it needs the node beside it.
        let known = env::var_os("PATH").unwrap_or_default();
        let path = claude.parent().map(PathBuf::from).into_iter().chain(env::split_paths(&known));
        let mut cmd = tokio::process::Command::new(&claude);
        cmd.args(args).current_dir(&self.home).env("HOME", &self.home).stdin(Stdio::null()).kill_on_drop(true);
        if let Ok(p) = env::join_paths(path) {
            cmd.env("PATH", p);
        }
        #[cfg(windows)]
        cmd.env("USERPROFILE", &self.home).creation_flags(0x0800_0000); // no console window
        let out = tokio::time::timeout(Duration::from_secs(30), cmd.output()).await.map_err(|_| AppError::new("claude", "Claude Code did not answer. Try again."))??;
        if !out.status.success() {
            let said = String::from_utf8_lossy(if out.stderr.is_empty() { &out.stdout } else { &out.stderr }).trim().chars().take(300).collect::<String>();
            return Err(AppError::new("claude", format!("Claude Code said: {said}")));
        }
        Ok(())
    }
    async fn set(&self, client: Client, command: Option<&str>) -> Result<()> {
        let setup = self.setup(client, command.unwrap_or_default());
        match client {
            Client::ClaudeCode => {
                if setup != Setup::None {
                    self.run_claude(&["mcp", "remove", "--scope", "user", NAME]).await?;
                }
                if let Some(c) = command {
                    self.run_claude(&["mcp", "add", "--transport", "stdio", "--scope", "user", NAME, "--", c, "mcp"]).await?;
                }
            }
            Client::ClaudeDesktop => change(&self.file(client), command)?,
        }
        let want = if command.is_some() { Setup::Added } else { Setup::None };
        if self.setup(client, command.unwrap_or_default()) != want {
            return Err(AppError::new("claude", "Claude did not keep the change. Use “Set up by hand” instead."));
        }
        Ok(())
    }
}

/// Finds a `claude` that only the user's terminal knows about, such as one installed with nvm.
async fn ask_shell() -> Option<PathBuf> {
    if cfg!(windows) {
        return None;
    }
    let mut cmd = tokio::process::Command::new(env::var_os("SHELL")?);
    cmd.args(["-ilc", "command -v claude"]).stdin(Stdio::null()).stderr(Stdio::null()).kill_on_drop(true);
    let out = tokio::time::timeout(Duration::from_secs(8), cmd.output()).await.ok()?.ok()?;
    // Its start-up files may print things too.
    String::from_utf8_lossy(&out.stdout).lines().rev().map(PathBuf::from).find(|p| p.is_absolute() && p.is_file())
}

/// A file that is missing or empty has no settings yet. Anything else that is not settings is an error.
fn read(file: &Path) -> Result<Map<String, Value>> {
    let text = match fs::read_to_string(file) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Map::new()),
        r => r?,
    };
    let text = text.trim_start_matches('\u{feff}').trim();
    if text.is_empty() {
        return Ok(Map::new());
    }
    serde_json::from_str(text).map_err(|_| AppError::new("claude", "Claude’s settings file has a mistake in it, so it was left alone. In Claude, open Settings, Developer, Edit Config to correct it."))
}

fn change(file: &Path, command: Option<&str>) -> Result<()> {
    // It may be a link into a folder of settings the user keeps elsewhere.
    let file = &fs::canonicalize(file).unwrap_or_else(|_| file.into());
    let mut all = read(file)?;
    let before = all.clone();
    let servers = all.entry("mcpServers").or_insert_with(|| json!({}));
    let servers = servers.as_object_mut().ok_or_else(|| AppError::new("claude", "Claude’s settings file lists its servers in a way this app does not know, so it was left alone."))?;
    match command {
        Some(c) => servers.insert(NAME.into(), json!({ "command": c, "args": ["mcp"] })),
        None => servers.shift_remove(NAME),
    };
    if all == before {
        return Ok(());
    }
    let dir = file.parent().ok_or_else(|| AppError::new("file", "Claude’s settings folder was not found."))?;
    // Beside it, then in its place: a failure halfway leaves the old file whole.
    let mut new = tempfile::NamedTempFile::new_in(dir)?;
    new.write_all(serde_json::to_string_pretty(&all)?.as_bytes())?;
    new.as_file().sync_all()?;
    if let Ok(m) = fs::metadata(file) {
        fs::set_permissions(new.path(), m.permissions())?;
    }
    new.persist(file).map_err(|e| AppError::from(e.error))?;
    Ok(())
}

/// Remembers that this assistant got through, by the name it gives itself.
pub fn note_seen(db: &Db, name: &str) -> Result<()> {
    let client = match name {
        "claude-code" => Client::ClaudeCode,
        n if n.to_lowercase().starts_with("claude") => Client::ClaudeDesktop,
        _ => return Ok(()),
    };
    let mut seen = db.setting(SEEN)?.unwrap_or(json!({}));
    seen[key(client)?] = json!(crate::db::now());
    db.set_setting(SEEN, &seen)
}
fn key(client: Client) -> Result<String> {
    Ok(serde_json::to_value(client)?.as_str().unwrap_or_default().into())
}

fn places() -> Result<Places> {
    Places::new().ok_or_else(|| AppError::new("file", "Your home folder was not found."))
}

pub fn list(db: &Db) -> Result<Vec<Connection>> {
    let (places, command) = (places()?, launch()?.command);
    let seen = db.setting(SEEN)?.unwrap_or(Value::Null);
    [Client::ClaudeCode, Client::ClaudeDesktop]
        .into_iter()
        .map(|client| Ok(Connection { client, found: places.found(client), setup: places.setup(client, &command), seen: seen[key(client)?].as_i64() }))
        .collect()
}

pub async fn set(db: &Db, client: Client, on: bool) -> Result<()> {
    let launch = launch()?;
    if on && !launch.lasting {
        return Err(AppError::new("temporary", "Move the app to your Applications folder and open it from there first."));
    }
    places()?.set(client, on.then_some(launch.command.as_str())).await?;
    // Whether it works is only known once it calls again.
    let mut seen = db.setting(SEEN)?.unwrap_or(json!({}));
    seen[key(client)?] = Value::Null;
    db.set_setting(SEEN, &seen)
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: &str = "/Applications/YT DeepSearch.app/Contents/MacOS/yt-deepsearch";

    #[tokio::test]
    async fn claude_desktop_keeps_everything_else() {
        let d = tempfile::tempdir().unwrap();
        let p = Places::in_home(d.path());
        let desktop = Client::ClaudeDesktop;
        assert!(!p.found(desktop));
        fs::create_dir_all(d.path().join("config/Claude")).unwrap();
        assert!(p.found(desktop));
        p.set(desktop, Some(APP)).await.unwrap();
        assert_eq!(p.setup(desktop, APP), Setup::Added);

        let before = r#"{"zeta":{"b":1.5,"a":[true,null]},"mcpServers":{"mine":{"command":"x","env":{"T":"é"}}},"alpha":"last"}"#;
        fs::write(p.file(desktop), format!("\u{feff}{before}")).unwrap();
        p.set(desktop, Some("/old/place")).await.unwrap();
        assert_eq!(p.setup(desktop, APP), Setup::Other);
        p.set(desktop, Some(APP)).await.unwrap();
        assert_eq!(p.setup(desktop, APP), Setup::Added);
        p.set(desktop, None).await.unwrap();
        // The same, in the same order.
        assert_eq!(serde_json::to_string(&read(&p.file(desktop)).unwrap()).unwrap(), before);
        assert_eq!(fs::read_dir(d.path().join("config/Claude")).unwrap().count(), 1, "nothing is left beside it");
    }

    #[tokio::test]
    async fn a_file_it_cannot_read_is_left_alone() {
        let d = tempfile::tempdir().unwrap();
        let p = Places::in_home(d.path());
        fs::create_dir_all(d.path().join("config/Claude")).unwrap();
        for bad in ["{ \"mcpServers\": {}, // mine\n}", "[]", "{\"mcpServers\": []}"] {
            fs::write(p.file(Client::ClaudeDesktop), bad).unwrap();
            assert_eq!(p.set(Client::ClaudeDesktop, Some(APP)).await.unwrap_err().code, "claude", "{bad}");
            assert_eq!(fs::read_to_string(p.file(Client::ClaudeDesktop)).unwrap(), bad);
        }
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn a_linked_settings_file_stays_a_link_with_its_permissions() {
        use std::os::unix::fs::{symlink, PermissionsExt};
        let d = tempfile::tempdir().unwrap();
        let p = Places::in_home(d.path());
        fs::create_dir_all(d.path().join("config/Claude")).unwrap();
        let real = d.path().join("dotfile.json");
        fs::write(&real, "{}").unwrap();
        fs::set_permissions(&real, fs::Permissions::from_mode(0o640)).unwrap();
        symlink(&real, p.file(Client::ClaudeDesktop)).unwrap();
        p.set(Client::ClaudeDesktop, Some(APP)).await.unwrap();
        assert!(fs::symlink_metadata(p.file(Client::ClaudeDesktop)).unwrap().is_symlink());
        assert_eq!(fs::metadata(&real).unwrap().permissions().mode() & 0o777, 0o640);
        assert!(fs::read_to_string(&real).unwrap().contains(NAME));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn claude_code_is_asked_through_its_own_command() {
        use std::os::unix::fs::PermissionsExt;
        let d = tempfile::tempdir().unwrap();
        let p = Places::in_home(d.path());
        let code = Client::ClaudeCode;
        assert!(!p.found(code));
        let bin = d.path().join(".local/bin/claude");
        fs::create_dir_all(bin.parent().unwrap()).unwrap();
        // Writes down what it was asked, and does it.
        fs::write(&bin, r#"#!/bin/sh
printf '%s|' "$@" >> "$HOME/asked"; echo >> "$HOME/asked"
if [ "$2" = remove ]; then echo '{}' > "$HOME/.claude.json"; exit; fi
printf '{"mcpServers":{"yt-deepsearch":{"type":"stdio","command":"%s","args":["mcp"]}}}' "$9" > "$HOME/.claude.json"
"#).unwrap();
        fs::set_permissions(&bin, fs::Permissions::from_mode(0o755)).unwrap();
        assert!(p.found(code));
        p.set(code, Some("/old")).await.unwrap();
        p.set(code, Some(APP)).await.unwrap();
        p.set(code, None).await.unwrap();
        let add = |c: &str| format!("mcp|add|--transport|stdio|--scope|user|yt-deepsearch|--|{c}|mcp|");
        let remove = "mcp|remove|--scope|user|yt-deepsearch|".to_string();
        assert_eq!(fs::read_to_string(d.path().join("asked")).unwrap().lines().collect::<Vec<_>>(), [add("/old"), remove.clone(), add(APP), remove]);

        fs::write(&bin, "#!/bin/sh\necho 'Not today' >&2; exit 1\n").unwrap();
        assert_eq!(p.set(code, Some(APP)).await.unwrap_err().message, "Claude Code said: Not today");
    }

    #[test]
    fn remembers_who_got_through() {
        let db = Db::memory();
        for n in ["claude-code", "claude-ai", "cursor"] {
            note_seen(&db, n).unwrap();
        }
        let seen = db.setting(SEEN).unwrap().unwrap();
        assert_eq!(seen.as_object().unwrap().keys().collect::<Vec<_>>(), ["claude-code", "claude-desktop"]);
    }
}
