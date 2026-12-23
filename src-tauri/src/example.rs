//! A finished project to look around in before getting a key. Its videos are NASA's, which are free to use.
//! Made with the app itself: see eval/example.eval.ts.
use crate::{
    db::{now, Db},
    error::Result,
    library,
    ytdlp::Transcript,
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{Map, Value};

pub const ID: &str = "example";
const REPORT: &str = "example-report";
const HIGHLIGHT: &str = "example-highlight";

#[derive(Deserialize)]
struct Example {
    name: String,
    topic: String,
    videos: Value,
    icebreakers: Value,
    transcripts: Vec<Transcript>,
    messages: Vec<Message>,
    report: Report,
    highlight: Highlight,
    kept: Map<String, Value>,
}
#[derive(Deserialize)]
struct Message {
    role: String,
    content: String,
    sources: Value,
    model: Option<String>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    type_id: String,
    title: String,
    content: String,
    sources: Value,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Highlight {
    video_id: String,
    start: f64,
    text: String,
    note: String,
}

fn read() -> Result<Example> {
    Ok(serde_json::from_str(include_str!("example.json"))?)
}

/// Puts the example among the projects, unless it is there already. What the user already has is never touched.
pub fn add(db: &Db) -> Result<&'static str> {
    let mut c = db.lock();
    if c.query_row("SELECT 1 FROM projects WHERE id = ?1", [ID], |_| Ok(())).optional()?.is_some() {
        return Ok(ID);
    }
    let e = read()?;
    let t = now();
    let tx = c.transaction()?;
    tx.execute(
        "INSERT INTO projects (id, name, topic, videos, icebreakers, created_at, updated_at, opened_at) VALUES (?1,?2,?3,?4,?5,?6,?6,?6)",
        params![ID, e.name, e.topic, e.videos.to_string(), e.icebreakers.to_string(), t],
    )?;
    for x in &e.transcripts {
        let new = tx.execute(
            "INSERT OR IGNORE INTO transcripts (video_id, language, auto, segments, video, fetched_at, local) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            params![x.video_id, x.language, x.auto, serde_json::to_string(&x.segments)?, x.video.to_string(), t, x.local],
        )?;
        if new > 0 {
            library::index(&tx, &x.video_id, &x.segments)?;
        }
    }
    for (i, m) in e.messages.iter().enumerate() {
        tx.execute(
            "INSERT INTO messages (id, project_id, role, content, sources, model, created_at) VALUES (?1,?2,?3,?4,?5,?6,?7)",
            params![format!("{ID}-{i}"), ID, m.role, m.content, m.sources.to_string(), m.model, t + i as i64],
        )?;
    }
    // A report the user edited outlives the project, and comes back to it.
    let fresh = tx.execute(
        "INSERT INTO contents (id, project_id, type_id, title, topic, content, sources, created_at, updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?8)
         ON CONFLICT(id) DO NOTHING",
        params![REPORT, ID, e.report.type_id, e.report.title, e.topic, e.report.content, e.report.sources.to_string(), t],
    )?;
    if fresh > 0 {
        tx.execute("INSERT INTO content_versions (content_id, version, note, content, created_at) VALUES (?1, 1, 'First draft', ?2, ?3)", params![REPORT, e.report.content, t])?;
    } else {
        tx.execute("UPDATE contents SET project_id = ?2 WHERE id = ?1", [REPORT, ID])?;
    }
    let h = &e.highlight;
    tx.execute(
        "INSERT OR IGNORE INTO highlights (id, video_id, start, text, note, video, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, video, ?6 FROM transcripts WHERE video_id = ?2",
        params![HIGHLIGHT, h.video_id, h.start, h.text, h.note, t],
    )?;
    for (k, v) in &e.kept {
        tx.execute("INSERT OR IGNORE INTO kept (key, value, created_at) VALUES (?1, ?2, ?3)", params![k, v.to_string(), t])?;
    }
    tx.commit()?;
    Ok(ID)
}

/// Takes everything the example brought along with it, except what the user changed or uses elsewhere.
pub fn clear(c: &Connection) -> Result<()> {
    let e = read()?;
    c.execute("DELETE FROM contents WHERE id = ?1 AND version = 1 AND NOT EXISTS (SELECT 1 FROM images WHERE content_id = ?1)", [REPORT])?;
    c.execute("DELETE FROM highlights WHERE id = ?1 AND note = ?2", [HIGHLIGHT, &e.highlight.note])?;
    for x in &e.transcripts {
        let gone = c.execute(
            "DELETE FROM transcripts WHERE video_id = ?1
             AND NOT EXISTS (SELECT 1 FROM highlights WHERE video_id = ?1)
             AND NOT EXISTS (SELECT 1 FROM projects p, json_each(p.videos) v WHERE p.id <> ?2 AND json_extract(v.value, '$.id') = ?1)",
            [&x.video_id, ID],
        )?;
        if gone > 0 {
            c.execute("DELETE FROM passages WHERE video_id = ?1", [&x.video_id])?;
            c.execute("DELETE FROM watched WHERE video_id = ?1", [&x.video_id])?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::UsageFilter;
    use serde_json::json;

    #[test]
    fn is_complete_and_leaves_nothing_behind() {
        let db = Db::memory();
        assert_eq!(add(&db).unwrap(), ID);
        assert_eq!(add(&db).unwrap(), ID);
        let p = db.open_project(ID).unwrap();
        let videos = p.videos.as_array().unwrap().len() as i64;
        assert!(videos >= 3 && p.message_count >= 4 && p.content_count == 1);
        assert_eq!(db.library_size().unwrap(), videos);
        for v in p.videos.as_array().unwrap() {
            assert!(v["channelName"].as_str().unwrap().starts_with("NASA"), "only NASA's videos may be shipped");
            let id = v["id"].as_str().unwrap();
            assert!(db.transcript(id).unwrap().unwrap().segments.len() > 10);
            assert!(db.kept(&[format!("moments:{id}")]).unwrap().len() == 1);
        }
        assert!(!db.search_library("corona", false, None, 10).unwrap().is_empty());
        assert_eq!(db.highlights(None).unwrap().len(), 1);
        assert_eq!(db.usage_summary(&UsageFilter::default()).unwrap().calls, 0);

        db.delete_project(ID).unwrap();
        assert!(db.contents(None).unwrap().is_empty() && db.highlights(None).unwrap().is_empty());
        assert_eq!(db.library_size().unwrap(), 0);
        assert!(db.search_library("corona", false, None, 10).unwrap().is_empty());
    }

    #[test]
    fn deleting_it_keeps_what_the_user_made_of_it() {
        let db = Db::memory();
        add(&db).unwrap();
        let first = db.open_project(ID).unwrap().videos[0].clone();
        db.create_project("Mine", "sun", &json!([first])).unwrap();
        db.save_version(REPORT, "My own words", "Edited").unwrap();
        db.note_highlight(HIGHLIGHT, "My note").unwrap();
        db.delete_project(ID).unwrap();
        assert_eq!(db.content(REPORT).unwrap().content, "My own words");
        assert_eq!(db.highlights(None).unwrap()[0].note, "My note");
        assert!(db.transcript(first["id"].as_str().unwrap()).unwrap().is_some());

        add(&db).unwrap();
        let report = db.content(REPORT).unwrap();
        assert_eq!((report.content.as_str(), report.project_id.as_deref()), ("My own words", Some(ID)));
        assert_eq!(db.highlights(None).unwrap()[0].note, "My note");
    }
}
