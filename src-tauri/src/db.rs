use crate::error::Result;
use rusqlite::{params, params_from_iter, types::Value as Sql, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    path::Path,
    sync::{Mutex, MutexGuard},
    time::{SystemTime, UNIX_EPOCH},
};

/// Append-only. Each entry upgrades the database by one `user_version`.
const MIGRATIONS: &[&str] = &["
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE projects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, topic TEXT NOT NULL,
  videos TEXT NOT NULL DEFAULT '[]', icebreakers TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, opened_at INTEGER NOT NULL);
CREATE TABLE messages (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, sources TEXT NOT NULL DEFAULT '[]',
  cost REAL, model TEXT, created_at INTEGER NOT NULL);
CREATE INDEX messages_project ON messages(project_id, created_at);
CREATE TABLE contents (
  id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  type_id TEXT NOT NULL, title TEXT NOT NULL, topic TEXT NOT NULL, content TEXT NOT NULL,
  sources TEXT NOT NULL DEFAULT '[]', version INTEGER NOT NULL DEFAULT 1, cover_id TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX contents_project ON contents(project_id, updated_at);
CREATE TABLE content_versions (
  content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL, note TEXT NOT NULL, content TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (content_id, version));
CREATE TABLE images (
  id TEXT PRIMARY KEY, content_id TEXT NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
  file TEXT NOT NULL, prompt TEXT NOT NULL, model TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX images_content ON images(content_id, created_at);
CREATE TABLE transcripts (
  video_id TEXT PRIMARY KEY, language TEXT NOT NULL, auto INTEGER NOT NULL,
  segments TEXT NOT NULL, video TEXT NOT NULL, fetched_at INTEGER NOT NULL);
CREATE TABLE searches (query TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE TABLE usage (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, kind TEXT NOT NULL, feature TEXT NOT NULL,
  model TEXT NOT NULL, provider TEXT, project_id TEXT, generation_id TEXT,
  prompt_tokens INTEGER NOT NULL DEFAULT 0, completion_tokens INTEGER NOT NULL DEFAULT 0,
  reasoning_tokens INTEGER NOT NULL DEFAULT 0, cached_tokens INTEGER NOT NULL DEFAULT 0,
  cost REAL NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL, error TEXT);
CREATE INDEX usage_created ON usage(created_at);
", "
ALTER TABLE transcripts ADD COLUMN local INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transcripts ADD COLUMN indexed INTEGER NOT NULL DEFAULT 0;
CREATE VIRTUAL TABLE passages USING fts5(text, video_id UNINDEXED, start UNINDEXED, tokenize = 'unicode61 remove_diacritics 2');
CREATE TABLE highlights (
  id TEXT PRIMARY KEY, video_id TEXT NOT NULL, start REAL NOT NULL, text TEXT NOT NULL,
  note TEXT NOT NULL, video TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE (video_id, start));
CREATE TABLE follows (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, source TEXT NOT NULL,
  created_at INTEGER NOT NULL, checked_at INTEGER, error TEXT, UNIQUE (kind, source));
CREATE TABLE follow_videos (
  follow_id TEXT NOT NULL REFERENCES follows(id) ON DELETE CASCADE, video_id TEXT NOT NULL,
  video TEXT NOT NULL, found_at INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (follow_id, video_id));
CREATE INDEX follow_videos_video ON follow_videos(video_id);
CREATE TABLE kept (key TEXT PRIMARY KEY, value TEXT NOT NULL, created_at INTEGER NOT NULL);
", "
CREATE TABLE watched (video_id TEXT PRIMARY KEY, at REAL NOT NULL, length REAL NOT NULL, updated_at INTEGER NOT NULL);
", "
CREATE TABLE assistant_log (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, client TEXT NOT NULL, tool TEXT NOT NULL, detail TEXT NOT NULL);
", "
CREATE TABLE trash (id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, data TEXT NOT NULL, deleted_at INTEGER NOT NULL);
"];

pub const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

pub fn now() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}
pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

pub struct Db(Mutex<Connection>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub topic: String,
    pub videos: Value,
    pub icebreakers: Value,
    pub created_at: i64,
    pub updated_at: i64,
    pub opened_at: i64,
    pub content_count: i64,
    pub message_count: i64,
    pub cost: f64,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct ProjectPatch {
    pub name: Option<String>,
    pub videos: Option<Value>,
    pub icebreakers: Option<Value>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    #[serde(default)]
    pub id: String,
    pub project_id: String,
    pub role: String,
    pub content: String,
    #[serde(default)]
    pub sources: Value,
    pub cost: Option<f64>,
    pub model: Option<String>,
    #[serde(default)]
    pub created_at: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Image {
    pub id: String,
    pub content_id: String,
    /// File name inside the images folder. The command layer turns it into a full path.
    pub file: String,
    pub prompt: String,
    pub model: String,
    pub created_at: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Version {
    pub version: i64,
    pub note: String,
    pub content: String,
    pub created_at: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Content {
    pub id: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub type_id: String,
    pub title: String,
    pub topic: String,
    /// The full document from `content`, or an excerpt from `contents`.
    pub content: String,
    pub sources: Value,
    pub version: i64,
    pub cover_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
    pub images: Vec<Image>,
    pub versions: Vec<Version>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewContent {
    pub project_id: Option<String>,
    pub type_id: String,
    pub title: String,
    pub topic: String,
    pub content: String,
    pub sources: Value,
}

#[derive(Serialize, Clone, Default, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Usage {
    pub id: String,
    pub created_at: i64,
    pub kind: String,
    pub feature: String,
    pub model: String,
    pub provider: Option<String>,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub generation_id: Option<String>,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub reasoning_tokens: i64,
    pub cached_tokens: i64,
    pub cost: f64,
    pub duration_ms: i64,
    pub status: String,
    pub error: Option<String>,
}

#[derive(Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct UsageFilter {
    pub from: Option<i64>,
    pub to: Option<i64>,
    pub model: Option<String>,
    pub feature: Option<String>,
    pub status: Option<String>,
    pub project_id: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Bucket {
    pub key: String,
    pub label: Option<String>,
    pub cost: f64,
    pub calls: i64,
    pub tokens: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSummary {
    pub cost: f64,
    pub calls: i64,
    pub failed: i64,
    pub prompt_tokens: i64,
    pub completion_tokens: i64,
    pub by_day: Vec<Bucket>,
    pub by_model: Vec<Bucket>,
    pub by_feature: Vec<Bucket>,
    pub by_project: Vec<Bucket>,
}

#[derive(Serialize)]
pub struct UsagePage {
    pub rows: Vec<Usage>,
    pub total: i64,
}

pub fn json(row: &Row, i: usize) -> rusqlite::Result<Value> {
    Ok(serde_json::from_str(&row.get::<_, String>(i)?).unwrap_or(Value::Null))
}

const PROJECT_SQL: &str = "SELECT p.id, p.name, p.topic, p.videos, p.icebreakers, p.created_at, p.updated_at, p.opened_at,
  (SELECT COUNT(*) FROM contents c WHERE c.project_id = p.id),
  (SELECT COUNT(*) FROM messages m WHERE m.project_id = p.id),
  (SELECT COALESCE(SUM(u.cost), 0) FROM usage u WHERE u.project_id = p.id) FROM projects p";

fn project(r: &Row) -> rusqlite::Result<Project> {
    Ok(Project {
        id: r.get(0)?,
        name: r.get(1)?,
        topic: r.get(2)?,
        videos: json(r, 3)?,
        icebreakers: json(r, 4)?,
        created_at: r.get(5)?,
        updated_at: r.get(6)?,
        opened_at: r.get(7)?,
        content_count: r.get(8)?,
        message_count: r.get(9)?,
        cost: r.get(10)?,
    })
}

fn image(r: &Row) -> rusqlite::Result<Image> {
    Ok(Image { id: r.get(0)?, content_id: r.get(1)?, file: r.get(2)?, prompt: r.get(3)?, model: r.get(4)?, created_at: r.get(5)? })
}

fn content(r: &Row) -> rusqlite::Result<Content> {
    Ok(Content {
        id: r.get(0)?,
        project_id: r.get(1)?,
        project_name: r.get(2)?,
        type_id: r.get(3)?,
        title: r.get(4)?,
        topic: r.get(5)?,
        content: r.get(6)?,
        sources: json(r, 7)?,
        version: r.get(8)?,
        cover_id: r.get(9)?,
        created_at: r.get(10)?,
        updated_at: r.get(11)?,
        images: vec![],
        versions: vec![],
    })
}

fn content_sql(body: &str) -> String {
    format!("SELECT c.id, c.project_id, p.name, c.type_id, c.title, c.topic, {body}, c.sources, c.version, c.cover_id, c.created_at, c.updated_at
             FROM contents c LEFT JOIN projects p ON p.id = c.project_id")
}

fn images_of(c: &Connection, id: &str) -> Result<Vec<Image>> {
    let mut s = c.prepare_cached("SELECT id, content_id, file, prompt, model, created_at FROM images WHERE content_id = ?1 ORDER BY created_at")?;
    let v = s.query_map([id], image)?.collect::<rusqlite::Result<_>>()?;
    Ok(v)
}

fn segments(c: &Connection, video_id: &str) -> Result<Option<Vec<crate::ytdlp::Segment>>> {
    let raw: Option<String> = c.query_row("SELECT segments FROM transcripts WHERE video_id = ?1", [video_id], |r| r.get(0)).optional()?;
    Ok(raw.map(|s| serde_json::from_str(&s).unwrap_or_default()))
}

fn migrate(c: &mut Connection) -> Result<()> {
    let have: i64 = c.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(have.max(0) as usize) {
        let tx = c.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", i as i64 + 1)?;
        tx.commit()?;
    }
    crate::library::index_missing(c)
}

impl Db {
    pub fn open(path: &Path) -> Result<Self> {
        let c = Connection::open(path)?;
        c.pragma_update(None, "journal_mode", "WAL")?;
        Self::init(c)
    }
    #[cfg(test)]
    pub fn memory() -> Self {
        Self::init(Connection::open_in_memory().unwrap()).unwrap()
    }
    fn init(mut c: Connection) -> Result<Self> {
        c.pragma_update(None, "foreign_keys", true)?;
        migrate(&mut c)?;
        Ok(Self(Mutex::new(c)))
    }
    /// Runs pending migrations, for example after restoring an older backup.
    pub fn upgrade(&self) -> Result<()> {
        migrate(&mut self.lock())
    }
    pub fn lock(&self) -> MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    // --- settings ---
    pub fn setting(&self, key: &str) -> Result<Option<Value>> {
        let raw: Option<String> =
            self.lock().query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional()?;
        Ok(raw.and_then(|s| serde_json::from_str(&s).ok()))
    }
    pub fn set_setting(&self, key: &str, value: &Value) -> Result<()> {
        self.lock().execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            params![key, value.to_string()],
        )?;
        Ok(())
    }

    // --- projects ---
    pub fn projects(&self) -> Result<Vec<Project>> {
        let c = self.lock();
        let mut s = c.prepare_cached(&format!("{PROJECT_SQL} ORDER BY p.opened_at DESC"))?;
        let v = s.query_map([], project)?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    /// Loads a project and marks it as just opened.
    pub fn open_project(&self, id: &str) -> Result<Project> {
        let c = self.lock();
        c.execute("UPDATE projects SET opened_at = ?2 WHERE id = ?1", params![id, now()])?;
        Ok(c.query_row(&format!("{PROJECT_SQL} WHERE p.id = ?1"), [id], project)?)
    }
    pub fn create_project(&self, name: &str, topic: &str, videos: &Value) -> Result<Project> {
        let id = new_id();
        let t = now();
        self.lock().execute(
            "INSERT INTO projects (id, name, topic, videos, created_at, updated_at, opened_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?5)",
            params![id, name, topic, videos.to_string(), t],
        )?;
        self.open_project(&id)
    }
    pub fn update_project(&self, id: &str, p: &ProjectPatch) -> Result<()> {
        let n = self.lock().execute(
            "UPDATE projects SET name = COALESCE(?2, name), videos = COALESCE(?3, videos),
             icebreakers = COALESCE(?4, icebreakers), updated_at = ?5 WHERE id = ?1",
            params![id, p.name, p.videos.as_ref().map(Value::to_string), p.icebreakers.as_ref().map(Value::to_string), now()],
        )?;
        if n == 0 {
            return Err(rusqlite::Error::QueryReturnedNoRows.into());
        }
        Ok(())
    }
    /// For good. What the user deletes goes through `delete` instead.
    pub fn delete_project(&self, id: &str) -> Result<()> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        tx.execute("DELETE FROM projects WHERE id = ?1", [id])?;
        if id == crate::example::ID {
            crate::example::clear(&tx)?;
        }
        tx.commit()?;
        Ok(())
    }

    // --- chat ---
    pub fn messages(&self, project_id: &str) -> Result<Vec<Message>> {
        let c = self.lock();
        let mut s = c.prepare_cached(
            "SELECT id, project_id, role, content, sources, cost, model, created_at FROM messages WHERE project_id = ?1 ORDER BY created_at, rowid",
        )?;
        let v = s
            .query_map([project_id], |r| {
                Ok(Message {
                    id: r.get(0)?,
                    project_id: r.get(1)?,
                    role: r.get(2)?,
                    content: r.get(3)?,
                    sources: json(r, 4)?,
                    cost: r.get(5)?,
                    model: r.get(6)?,
                    created_at: r.get(7)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    pub fn add_message(&self, mut m: Message) -> Result<Message> {
        m.id = new_id();
        m.created_at = now();
        self.lock().execute(
            "INSERT INTO messages (id, project_id, role, content, sources, cost, model, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            params![m.id, m.project_id, m.role, m.content, m.sources.to_string(), m.cost, m.model, m.created_at],
        )?;
        Ok(m)
    }

    // --- library ---
    pub fn contents(&self, project_id: Option<&str>) -> Result<Vec<Content>> {
        let c = self.lock();
        let sql = format!("{} WHERE ?1 IS NULL OR c.project_id = ?1 ORDER BY c.updated_at DESC", content_sql("substr(c.content, 1, 1000)"));
        let mut items: Vec<Content> =
            c.prepare_cached(&sql)?.query_map([project_id], content)?.collect::<rusqlite::Result<_>>()?;
        for item in &mut items {
            item.images = images_of(&c, &item.id)?;
        }
        Ok(items)
    }
    pub fn content(&self, id: &str) -> Result<Content> {
        let c = self.lock();
        let mut item = c.query_row(&format!("{} WHERE c.id = ?1", content_sql("c.content")), [id], content)?;
        item.images = images_of(&c, id)?;
        let mut s = c.prepare_cached("SELECT version, note, content, created_at FROM content_versions WHERE content_id = ?1 ORDER BY version DESC")?;
        item.versions = s
            .query_map([id], |r| Ok(Version { version: r.get(0)?, note: r.get(1)?, content: r.get(2)?, created_at: r.get(3)? }))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(item)
    }
    pub fn create_content(&self, n: &NewContent) -> Result<Content> {
        let id = new_id();
        let t = now();
        {
            let mut c = self.lock();
            let tx = c.transaction()?;
            tx.execute(
                "INSERT INTO contents (id, project_id, type_id, title, topic, content, sources, created_at, updated_at) VALUES (?1,(SELECT id FROM projects WHERE id = ?2),?3,?4,?5,?6,?7,?8,?8)",
                params![id, n.project_id, n.type_id, n.title, n.topic, n.content, n.sources.to_string(), t],
            )?;
            tx.execute(
                "INSERT INTO content_versions (content_id, version, note, content, created_at) VALUES (?1, 1, 'First draft', ?2, ?3)",
                params![id, n.content, t],
            )?;
            tx.commit()?;
        }
        self.content(&id)
    }
    /// Never overwrites: every save is a new version.
    pub fn save_version(&self, id: &str, body: &str, note: &str) -> Result<Content> {
        self.save_cited(id, body, note, None)
    }
    /// `sources`: when this version cites more than the ones before, whose numbers must stay as they are.
    pub fn save_cited(&self, id: &str, body: &str, note: &str, sources: Option<&Value>) -> Result<Content> {
        {
            let mut c = self.lock();
            let tx = c.transaction()?;
            let t = now();
            let next: i64 = tx.query_row(
                "UPDATE contents SET version = version + 1, content = ?2, updated_at = ?3, sources = COALESCE(?4, sources) WHERE id = ?1 RETURNING version",
                params![id, body, t, sources.map(Value::to_string)],
                |r| r.get(0),
            )?;
            tx.execute(
                "INSERT INTO content_versions (content_id, version, note, content, created_at) VALUES (?1,?2,?3,?4,?5)",
                params![id, next, note, body, t],
            )?;
            tx.commit()?;
        }
        self.content(id)
    }
    pub fn rename_content(&self, id: &str, title: &str) -> Result<()> {
        self.lock().execute("UPDATE contents SET title = ?2, updated_at = ?3 WHERE id = ?1", params![id, title, now()])?;
        Ok(())
    }
    pub fn add_image(&self, content_id: &str, file: &str, prompt: &str, model: &str) -> Result<Image> {
        let img = Image { id: new_id(), content_id: content_id.into(), file: file.into(), prompt: prompt.into(), model: model.into(), created_at: now() };
        let mut c = self.lock();
        let tx = c.transaction()?;
        tx.execute(
            "INSERT INTO images (id, content_id, file, prompt, model, created_at) VALUES (?1,?2,?3,?4,?5,?6)",
            params![img.id, img.content_id, img.file, img.prompt, img.model, img.created_at],
        )?;
        tx.execute("UPDATE contents SET cover_id = COALESCE(cover_id, ?2), updated_at = ?3 WHERE id = ?1", params![content_id, img.id, img.created_at])?;
        tx.commit()?;
        Ok(img)
    }
    pub fn set_cover(&self, content_id: &str, image_id: &str) -> Result<()> {
        self.lock().execute("UPDATE contents SET cover_id = ?2 WHERE id = ?1", params![content_id, image_id])?;
        Ok(())
    }
    pub fn image_file(&self, id: &str) -> Result<String> {
        Ok(self.lock().query_row("SELECT file FROM images WHERE id = ?1", [id], |r| r.get(0))?)
    }

    // --- transcripts ---
    pub fn transcript(&self, id: &str) -> Result<Option<crate::ytdlp::Transcript>> {
        Ok(self
            .lock()
            .query_row("SELECT video_id, language, auto, segments, video, local FROM transcripts WHERE video_id = ?1", [id], |r| {
                Ok(crate::ytdlp::Transcript {
                    video_id: r.get(0)?,
                    language: r.get(1)?,
                    auto: r.get(2)?,
                    segments: serde_json::from_str(&r.get::<_, String>(3)?).unwrap_or_default(),
                    video: json(r, 4)?,
                    local: r.get(5)?,
                })
            })
            .optional()?
            .filter(|t| !t.segments.is_empty()))
    }
    /// New words replace the old ones. What was read from the picture stays: it was paid for, and did not change.
    pub fn save_transcript(&self, t: &crate::ytdlp::Transcript) -> Result<()> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        let mut t = t.clone();
        let mut before = segments(&tx, &t.video_id)?.unwrap_or_default();
        before.retain(|s| s.shown);
        t.segments.append(&mut before);
        t.segments.sort_by(|a, b| a.start.total_cmp(&b.start));
        tx.execute(
            "INSERT OR REPLACE INTO transcripts (video_id, language, auto, segments, video, fetched_at, local) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            params![t.video_id, t.language, t.auto, serde_json::to_string(&t.segments)?, t.video.to_string(), now(), t.local],
        )?;
        crate::library::forget_derived(&tx, &t.video_id)?;
        crate::library::index(&tx, &t.video_id, &t.segments)?;
        tx.commit()?;
        Ok(())
    }
    /// Puts what the picture shows among the words, in place of what was read before. None left takes it out again.
    /// `video` describes a video that has no words saved.
    pub fn save_shown(&self, video_id: &str, shown: Vec<crate::ytdlp::Segment>, video: &Value) -> Result<()> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        let old = segments(&tx, video_id)?;
        let mut all = old.clone().unwrap_or_default();
        all.retain(|s| !s.shown);
        all.extend(shown.into_iter().map(|s| crate::ytdlp::Segment { shown: true, ..s }));
        all.sort_by(|a, b| a.start.total_cmp(&b.start));
        let text = serde_json::to_string(&all)?;
        if all.is_empty() {
            tx.execute("DELETE FROM transcripts WHERE video_id = ?1", [video_id])?;
        } else if old.is_some() {
            tx.execute("UPDATE transcripts SET segments = ?2 WHERE video_id = ?1", params![video_id, text])?;
        } else {
            tx.execute(
                "INSERT INTO transcripts (video_id, language, auto, segments, video, fetched_at, local) VALUES (?1,'',0,?2,?3,?4,0)",
                params![video_id, text, video.to_string(), now()],
            )?;
        }
        crate::library::index(&tx, video_id, &all)?;
        tx.commit()?;
        Ok(())
    }

    // --- search history ---
    pub fn add_search(&self, q: &str) -> Result<()> {
        self.lock().execute(
            "INSERT INTO searches (query, created_at) VALUES (?1, ?2) ON CONFLICT(query) DO UPDATE SET created_at = excluded.created_at",
            params![q, now()],
        )?;
        Ok(())
    }
    pub fn searches(&self) -> Result<Vec<String>> {
        let c = self.lock();
        let mut s = c.prepare_cached("SELECT query FROM searches ORDER BY created_at DESC, rowid DESC LIMIT 10")?;
        let v = s.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    pub fn clear_searches(&self) -> Result<()> {
        self.lock().execute("DELETE FROM searches", [])?;
        Ok(())
    }

    // --- usage ---
    pub fn log_usage(&self, u: &Usage) -> Result<()> {
        self.lock().execute(
            "INSERT INTO usage (id, created_at, kind, feature, model, provider, project_id, generation_id, prompt_tokens, completion_tokens,
             reasoning_tokens, cached_tokens, cost, duration_ms, status, error) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16)",
            params![
                u.id, u.created_at, u.kind, u.feature, u.model, u.provider, u.project_id, u.generation_id, u.prompt_tokens,
                u.completion_tokens, u.reasoning_tokens, u.cached_tokens, u.cost, u.duration_ms, u.status, u.error
            ],
        )?;
        Ok(())
    }
    /// Fills in the bill for a stopped call once OpenRouter has finalised it.
    pub fn settle_usage(&self, id: &str, cost: f64, prompt: i64, completion: i64) -> Result<()> {
        self.lock().execute(
            "UPDATE usage SET cost = ?2, prompt_tokens = ?3, completion_tokens = ?4 WHERE id = ?1",
            params![id, cost, prompt, completion],
        )?;
        Ok(())
    }
    pub fn usage_log(&self, f: &UsageFilter) -> Result<UsagePage> {
        let (clause, args) = usage_where(f);
        let c = self.lock();
        let total = c.query_row(&format!("SELECT COUNT(*) FROM usage u {clause}"), params_from_iter(args.iter()), |r| r.get(0))?;
        let sql = format!(
            "SELECT u.id, u.created_at, u.kind, u.feature, u.model, u.provider, u.project_id, p.name, u.generation_id, u.prompt_tokens,
             u.completion_tokens, u.reasoning_tokens, u.cached_tokens, u.cost, u.duration_ms, u.status, u.error
             FROM usage u LEFT JOIN projects p ON p.id = u.project_id {clause} ORDER BY u.created_at DESC, u.rowid DESC LIMIT {} OFFSET {}",
            f.limit.unwrap_or(50).clamp(1, 100_000),
            f.offset.unwrap_or(0).max(0)
        );
        let rows = c
            .prepare(&sql)?
            .query_map(params_from_iter(args.iter()), |r| {
                Ok(Usage {
                    id: r.get(0)?,
                    created_at: r.get(1)?,
                    kind: r.get(2)?,
                    feature: r.get(3)?,
                    model: r.get(4)?,
                    provider: r.get(5)?,
                    project_id: r.get(6)?,
                    project_name: r.get(7)?,
                    generation_id: r.get(8)?,
                    prompt_tokens: r.get(9)?,
                    completion_tokens: r.get(10)?,
                    reasoning_tokens: r.get(11)?,
                    cached_tokens: r.get(12)?,
                    cost: r.get(13)?,
                    duration_ms: r.get(14)?,
                    status: r.get(15)?,
                    error: r.get(16)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(UsagePage { rows, total })
    }
    pub fn usage_summary(&self, f: &UsageFilter) -> Result<UsageSummary> {
        let (clause, args) = usage_where(f);
        let c = self.lock();
        let group = |key: &str, label: &str, order: &str| -> Result<Vec<Bucket>> {
            let sql = format!(
                "SELECT {key} AS k, {label}, SUM(u.cost), COUNT(*), SUM(u.prompt_tokens + u.completion_tokens)
                 FROM usage u LEFT JOIN projects p ON p.id = u.project_id {clause} GROUP BY k ORDER BY {order}"
            );
            let v = c
                .prepare(&sql)?
                .query_map(params_from_iter(args.iter()), |r| {
                    Ok(Bucket { key: r.get(0)?, label: r.get(1)?, cost: r.get(2)?, calls: r.get(3)?, tokens: r.get(4)? })
                })?
                .collect::<rusqlite::Result<_>>()?;
            Ok(v)
        };
        let (cost, calls, failed, prompt_tokens, completion_tokens) = c.query_row(
            &format!(
                "SELECT COALESCE(SUM(u.cost),0), COUNT(*), COALESCE(SUM(u.status = 'error'),0), COALESCE(SUM(u.prompt_tokens),0),
                 COALESCE(SUM(u.completion_tokens),0) FROM usage u {clause}"
            ),
            params_from_iter(args.iter()),
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)),
        )?;
        Ok(UsageSummary {
            cost,
            calls,
            failed,
            prompt_tokens,
            completion_tokens,
            by_day: group("date(u.created_at / 1000, 'unixepoch', 'localtime')", "NULL", "k")?,
            by_model: group("u.model", "NULL", "3 DESC")?,
            by_feature: group("u.feature", "NULL", "3 DESC")?,
            by_project: group("COALESCE(u.project_id, '')", "MAX(p.name)", "3 DESC")?,
        })
    }
}

fn usage_where(f: &UsageFilter) -> (String, Vec<Sql>) {
    let mut parts = vec![];
    let mut args: Vec<Sql> = vec![];
    let mut add = |sql: &str, v: Option<Sql>| {
        if let Some(v) = v {
            args.push(v);
            parts.push(format!("{sql} ?{}", args.len()));
        }
    };
    add("u.created_at >=", f.from.map(Sql::from));
    add("u.created_at <", f.to.map(Sql::from));
    add("u.model =", f.model.clone().map(Sql::from));
    add("u.feature =", f.feature.clone().map(Sql::from));
    add("u.status =", f.status.clone().map(Sql::from));
    add("u.project_id =", f.project_id.clone().map(Sql::from));
    let clause = if parts.is_empty() { String::new() } else { format!("WHERE {}", parts.join(" AND ")) };
    (clause, args)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn usage(model: &str, cost: f64, status: &str, project: Option<&str>, at: i64) -> Usage {
        Usage {
            id: new_id(),
            created_at: at,
            kind: "text".into(),
            feature: "chat".into(),
            model: model.into(),
            project_id: project.map(Into::into),
            prompt_tokens: 10,
            completion_tokens: 5,
            cost,
            status: status.into(),
            ..Default::default()
        }
    }
    fn draft(project: Option<&str>) -> NewContent {
        NewContent {
            project_id: project.map(Into::into),
            type_id: "blog-post".into(),
            title: "T".into(),
            topic: "t".into(),
            content: "v1".into(),
            sources: json!([]),
        }
    }

    #[test]
    fn migrations_are_idempotent() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.db");
        Db::open(&path).unwrap().set_setting("x", &json!(1)).unwrap();
        assert_eq!(Db::open(&path).unwrap().setting("x").unwrap(), Some(json!(1)));
    }

    #[test]
    fn deleting_a_project_keeps_its_documents_and_bill() {
        let db = Db::memory();
        let p = db.create_project("P", "t", &json!([{"id": "a"}])).unwrap();
        db.add_message(Message { id: String::new(), project_id: p.id.clone(), role: "user".into(), content: "hi".into(), sources: json!([]), cost: None, model: None, created_at: 0 }).unwrap();
        let c = db.create_content(&draft(Some(&p.id))).unwrap();
        db.log_usage(&usage("m", 0.5, "ok", Some(&p.id), now())).unwrap();
        let listed = &db.projects().unwrap()[0];
        assert_eq!((listed.content_count, listed.message_count, listed.cost), (1, 1, 0.5));

        db.delete_project(&p.id).unwrap();
        assert!(db.messages(&p.id).unwrap().is_empty());
        assert_eq!(db.content(&c.id).unwrap().project_id, None);
        // One that was still being written is kept too.
        assert_eq!(db.create_content(&draft(Some(&p.id))).unwrap().project_id, None);
        assert_eq!(db.usage_summary(&UsageFilter::default()).unwrap().cost, 0.5);
    }

    #[test]
    fn project_patch_leaves_other_fields_alone() {
        let db = Db::memory();
        let p = db.create_project("P", "t", &json!([{"id": "a"}])).unwrap();
        db.update_project(&p.id, &ProjectPatch { name: Some("Q".into()), ..Default::default() }).unwrap();
        let p = db.open_project(&p.id).unwrap();
        assert_eq!((p.name.as_str(), p.videos), ("Q", json!([{"id": "a"}])));
        assert_eq!(db.update_project("nope", &ProjectPatch::default()).unwrap_err().code, "not_found");
    }

    #[test]
    fn every_save_is_a_new_version() {
        let db = Db::memory();
        let c = db.create_content(&draft(None)).unwrap();
        let c = db.save_version(&c.id, "v2", "Edited").unwrap();
        assert_eq!((c.version, c.content.as_str()), (2, "v2"));
        assert_eq!(c.versions.iter().map(|v| v.content.as_str()).collect::<Vec<_>>(), ["v2", "v1"]);
        assert_eq!(db.save_version("nope", "x", "").err().unwrap().code, "not_found");
    }

    #[test]
    fn usage_filters_and_totals() {
        let db = Db::memory();
        let t = now();
        db.log_usage(&usage("a", 0.10, "ok", None, t)).unwrap();
        db.log_usage(&usage("b", 0.30, "ok", None, t)).unwrap();
        db.log_usage(&usage("b", 0.0, "error", None, t)).unwrap();
        db.log_usage(&usage("a", 9.0, "ok", None, t - 90 * 86_400_000)).unwrap();
        let s = db.usage_summary(&UsageFilter { from: Some(t - 86_400_000), ..Default::default() }).unwrap();
        assert!((s.cost - 0.4).abs() < 1e-9);
        assert_eq!((s.calls, s.failed, s.prompt_tokens, s.by_day.len()), (3, 1, 30, 1));
        assert_eq!(s.by_model[0].key, "b");
        let page = db.usage_log(&UsageFilter { model: Some("b".into()), limit: Some(1), ..Default::default() }).unwrap();
        assert_eq!((page.rows.len(), page.total), (1, 2));
    }

    #[test]
    fn what_is_shown_sits_among_the_words_and_outlives_them() {
        use crate::ytdlp::{Segment, Transcript};
        let db = Db::memory();
        let line = |text: &str, start: f64| Segment { text: text.into(), start, duration: 5.0, shown: false };
        let words = |all: &[&str]| Transcript { video_id: "v".into(), language: "en".into(), auto: true, local: false, segments: all.iter().enumerate().map(|(i, t)| line(t, i as f64 * 20.0)).collect(), video: Value::Null };
        let texts = || db.transcript("v").unwrap().map(|t| t.segments.into_iter().map(|s| s.text).collect::<Vec<_>>()).unwrap_or_default();
        db.save_transcript(&words(&["one", "two"])).unwrap();
        db.save_shown("v", vec![line("[On screen: 5119 MB/s]", 10.0)], &Value::Null).unwrap();
        assert_eq!(texts(), ["one", "[On screen: 5119 MB/s]", "two"]);
        let hits = db.search_library("5119", false, None, 9).unwrap();
        assert_eq!((hits.len(), hits[0].start, hits[0].text.contains("one")), (1, 10.0, false));
        db.save_transcript(&words(&["better"])).unwrap();
        assert_eq!(texts(), ["better", "[On screen: 5119 MB/s]"]);
        db.save_shown("v", vec![], &Value::Null).unwrap();
        assert_eq!(texts(), ["better"]);
        // Nothing was ever said in this one.
        db.save_shown("w", vec![line("[On screen: 200 g flour]", 3.0)], &serde_json::json!({ "id": "w", "title": "Bread" })).unwrap();
        assert_eq!(db.transcript("w").unwrap().unwrap().video["title"], "Bread");
        db.save_shown("w", vec![], &Value::Null).unwrap();
        assert!(db.transcript("w").unwrap().is_none() && db.search_library("flour", false, None, 9).unwrap().is_empty());
    }
    #[test]
    fn searches_are_unique_and_recent_first() {
        let db = Db::memory();
        for q in ["a", "b", "a"] {
            db.add_search(q).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        assert_eq!(db.searches().unwrap(), ["a", "b"]);
    }
}
