//! What the user has gathered across projects: the searchable index of every transcript,
//! highlights, followed channels and topics, and answers worth not paying for twice.
use crate::{
    db::{json, new_id, now, Db},
    error::Result,
    ytdlp::Segment,
};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::Serialize;
use serde_json::{json, Map, Value};

const PASSAGE_SECONDS: f64 = 30.0;
const PASSAGE_CHARS: usize = 500;
const DAY: i64 = 86_400_000;

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Hit {
    pub video_id: String,
    pub start: f64,
    /// Matched words sit between \u{2} and \u{3}.
    pub text: String,
    pub video: Value,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Highlight {
    pub id: String,
    pub video_id: String,
    pub start: f64,
    pub text: String,
    pub note: String,
    pub video: Value,
    pub created_at: i64,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Follow {
    pub id: String,
    /// "channel" or "topic".
    pub kind: String,
    pub name: String,
    /// The channel's address, or the words to search for.
    pub source: String,
    pub created_at: i64,
    pub checked_at: Option<i64>,
    pub error: Option<String>,
    /// Newest first. Each carries `isNew`.
    pub videos: Vec<Value>,
}

/// Lines are too short to find or to understand alone, so they are searched in half-minute pieces.
pub fn passages(segments: &[Segment]) -> Vec<(f64, String)> {
    let mut out: Vec<(f64, String)> = vec![];
    let mut alone = false;
    for s in segments {
        // What was on screen is a find of its own, not part of a sentence.
        let apart = s.shown || std::mem::replace(&mut alone, s.shown);
        match out.last_mut() {
            Some((start, text)) if !apart && s.start - *start < PASSAGE_SECONDS && text.len() < PASSAGE_CHARS => {
                text.push(' ');
                text.push_str(&s.text);
            }
            _ => out.push((s.start, s.text.clone())),
        }
    }
    out
}

pub fn index(c: &Connection, video_id: &str, segments: &[Segment]) -> rusqlite::Result<()> {
    c.execute("DELETE FROM passages WHERE video_id = ?1", [video_id])?;
    let mut s = c.prepare_cached("INSERT INTO passages (text, video_id, start) VALUES (?1, ?2, ?3)")?;
    for (start, text) in passages(segments) {
        s.execute(params![text, video_id, start])?;
    }
    c.execute("UPDATE transcripts SET indexed = 1 WHERE video_id = ?1", [video_id])?;
    Ok(())
}

/// Key moments and verdicts say something about the old words, not the new ones.
pub fn forget_derived(c: &Connection, video_id: &str) -> rusqlite::Result<()> {
    c.execute("DELETE FROM kept WHERE key = 'moments:' || ?1 OR substr(key, 1, length(?1) + 7) = 'check:' || ?1 || ':'", [video_id])?;
    Ok(())
}

/// Transcripts saved before the index existed, or restored from an older backup.
pub fn index_missing(c: &mut Connection) -> Result<()> {
    let tx = c.transaction()?;
    let missing: Vec<(String, String)> = tx
        .prepare("SELECT video_id, segments FROM transcripts WHERE indexed = 0")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<rusqlite::Result<_>>()?;
    for (id, segments) in missing {
        index(&tx, &id, &serde_json::from_str::<Vec<Segment>>(&segments).unwrap_or_default())?;
    }
    tx.commit()?;
    Ok(())
}

/// Turns what someone typed into a query FTS5 cannot misread. Every word is quoted, so its operators are just words.
fn fts_query(input: &str, any: bool) -> Option<String> {
    let words: Vec<&str> = input.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).take(40).collect();
    let last = words.len().checked_sub(1)?;
    let quoted: Vec<String> = words
        .iter()
        .enumerate()
        // The last word may still be being typed.
        .map(|(i, w)| if i == last && !any && w.chars().count() > 1 { format!("\"{w}\"*") } else { format!("\"{w}\"") })
        .collect();
    Some(quoted.join(if any { " OR " } else { " " }))
}

/// Scripts written without spaces: the index sees a whole sentence as one word, so these are searched letter by letter.
fn unspaced(s: &str) -> bool {
    s.chars().any(|c| matches!(c, '\u{0E00}'..='\u{0EFF}' | '\u{1780}'..='\u{17FF}' | '\u{3040}'..='\u{30FF}' | '\u{3400}'..='\u{9FFF}'))
}

/// Enough to show and play a video whose details were never read.
fn video_or_stub(video: Value, id: &str) -> Value {
    if video.is_object() {
        return video;
    }
    json!({
        "id": id, "title": "Untitled video", "description": "", "channelName": "Unknown channel", "channelId": "", "duration": "0:00",
        "viewCount": 0, "thumbnail": format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg"), "url": format!("https://www.youtube.com/watch?v={id}"),
    })
}

fn highlight(r: &Row) -> rusqlite::Result<Highlight> {
    let video_id: String = r.get(1)?;
    Ok(Highlight { id: r.get(0)?, start: r.get(2)?, text: r.get(3)?, note: r.get(4)?, video: video_or_stub(json(r, 5)?, &video_id), created_at: r.get(6)?, video_id })
}

impl Db {
    // --- search ---

    /// Best matches first. With `any`, passages need not contain every word: better for questions than for lookups.
    pub fn search_library(&self, query: &str, any: bool, videos: Option<&[String]>, limit: i64) -> Result<Vec<Hit>> {
        let c = self.lock();
        let only = videos.map(|v| json!(v).to_string());
        let limit = limit.clamp(1, 500);
        let read = |r: &Row| {
            let video_id: String = r.get(0)?;
            Ok(Hit { start: r.get(1)?, text: r.get(2)?, video: video_or_stub(json(r, 3)?, &video_id), video_id })
        };
        const FROM: &str = "FROM passages p JOIN transcripts t ON t.video_id = p.video_id
             WHERE (?2 IS NULL OR p.video_id IN (SELECT value FROM json_each(?2)))";
        if unspaced(query) {
            let words: Vec<String> = query.split_whitespace().map(String::from).collect();
            let sql = format!(
                "SELECT p.video_id, p.start, p.text, t.video {FROM} AND
                 (SELECT COUNT(*) FROM json_each(?1) w WHERE instr(p.text, w.value) > 0) >= ?4 ORDER BY t.fetched_at DESC, p.start LIMIT ?3"
            );
            let need = if any { 1 } else { words.len() as i64 };
            let v = c.prepare_cached(&sql)?.query_map(params![json!(words).to_string(), only, limit, need], read)?.collect::<rusqlite::Result<_>>()?;
            return Ok(v);
        }
        let Some(q) = fts_query(query, any) else { return Ok(vec![]) };
        let sql = format!("SELECT p.video_id, p.start, highlight(passages, 0, char(2), char(3)), t.video {FROM} AND passages MATCH ?1 ORDER BY p.rank LIMIT ?3");
        let v = c.prepare_cached(&sql)?.query_map(params![q, only, limit], read)?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    pub fn library_size(&self) -> Result<i64> {
        Ok(self.lock().query_row("SELECT COUNT(*) FROM transcripts", [], |r| r.get(0))?)
    }

    /// Every video with a transcript, latest first. Only what a list needs.
    pub fn library_videos(&self) -> Result<Vec<Value>> {
        let c = self.lock();
        let mut s = c.prepare_cached("SELECT video_id, json_remove(video, '$.description', '$.chapters', '$.replayed') FROM transcripts ORDER BY fetched_at DESC, rowid DESC")?;
        let v = s.query_map([], |r| Ok(video_or_stub(json(r, 1)?, &r.get::<_, String>(0)?)))?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    /// What YouTube says about a video with a transcript. None without one.
    pub fn details(&self, video_id: &str) -> Result<Option<Value>> {
        Ok(self.lock().query_row("SELECT video FROM transcripts WHERE video_id = ?1", [video_id], |r| json(r, 0)).optional()?)
    }
    pub fn set_details(&self, video_id: &str, video: &Value) -> Result<()> {
        self.lock().execute("UPDATE transcripts SET video = ?2 WHERE video_id = ?1", params![video_id, video.to_string()])?;
        Ok(())
    }

    // --- how far each video was watched ---

    /// By video id: `at` of `length` seconds.
    pub fn watched(&self) -> Result<Map<String, Value>> {
        let c = self.lock();
        let mut s = c.prepare_cached("SELECT video_id, at, length FROM watched")?;
        let v = s.query_map([], |r| Ok((r.get(0)?, json!({ "at": r.get::<_, f64>(1)?, "length": r.get::<_, f64>(2)? }))))?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    pub fn set_watched(&self, video_id: &str, at: f64, length: f64) -> Result<()> {
        self.lock().execute("INSERT OR REPLACE INTO watched (video_id, at, length, updated_at) VALUES (?1, ?2, ?3, ?4)", params![video_id, at, length, now()])?;
        Ok(())
    }

    // --- highlights ---

    pub fn highlights(&self, video_id: Option<&str>) -> Result<Vec<Highlight>> {
        let c = self.lock();
        let mut s = c.prepare_cached(
            "SELECT id, video_id, start, text, note, video, created_at FROM highlights WHERE ?1 IS NULL OR video_id = ?1 ORDER BY created_at DESC, rowid DESC",
        )?;
        let v = s.query_map([video_id], highlight)?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    /// Marking the same line twice keeps the first mark and its note.
    pub fn add_highlight(&self, video_id: &str, start: f64, text: &str) -> Result<Highlight> {
        let c = self.lock();
        let video: Option<String> = c.query_row("SELECT video FROM transcripts WHERE video_id = ?1", [video_id], |r| r.get(0)).optional()?;
        c.execute(
            "INSERT INTO highlights (id, video_id, start, text, note, video, created_at) VALUES (?1,?2,?3,?4,'',?5,?6) ON CONFLICT(video_id, start) DO NOTHING",
            params![new_id(), video_id, start, text, video.unwrap_or("null".into()), now()],
        )?;
        Ok(c.query_row(
            "SELECT id, video_id, start, text, note, video, created_at FROM highlights WHERE video_id = ?1 AND start = ?2",
            params![video_id, start],
            highlight,
        )?)
    }
    pub fn note_highlight(&self, id: &str, note: &str) -> Result<()> {
        self.lock().execute("UPDATE highlights SET note = ?2 WHERE id = ?1", [id, note])?;
        Ok(())
    }
    pub fn delete_highlight(&self, id: &str) -> Result<()> {
        self.lock().execute("DELETE FROM highlights WHERE id = ?1", [id])?;
        Ok(())
    }

    // --- following ---

    pub fn follows(&self) -> Result<Vec<Follow>> {
        let c = self.lock();
        let mut all: Vec<Follow> = c
            .prepare_cached("SELECT id, kind, name, source, created_at, checked_at, error FROM follows ORDER BY name COLLATE NOCASE")?
            .query_map([], |r| {
                Ok(Follow { id: r.get(0)?, kind: r.get(1)?, name: r.get(2)?, source: r.get(3)?, created_at: r.get(4)?, checked_at: r.get(5)?, error: r.get(6)?, videos: vec![] })
            })?
            .collect::<rusqlite::Result<_>>()?;
        let mut s = c.prepare_cached(
            "SELECT video, seen FROM follow_videos WHERE follow_id = ?1 ORDER BY seen, COALESCE(json_extract(video, '$.publishedAt'), found_at) DESC LIMIT 30",
        )?;
        for f in &mut all {
            f.videos = s
                .query_map([&f.id], |r| {
                    let mut v = json(r, 0)?;
                    v["isNew"] = json!(!r.get::<_, bool>(1)?);
                    Ok(v)
                })?
                .collect::<rusqlite::Result<_>>()?;
        }
        Ok(all)
    }
    pub fn follow(&self, id: &str) -> Result<(String, String)> {
        Ok(self.lock().query_row("SELECT kind, source FROM follows WHERE id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?)))?)
    }
    /// Following the same thing twice returns the one already there.
    pub fn add_follow(&self, kind: &str, name: &str, source: &str) -> Result<String> {
        let c = self.lock();
        c.execute(
            "INSERT INTO follows (id, kind, name, source, created_at) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(kind, source) DO NOTHING",
            params![new_id(), kind, name, source, now()],
        )?;
        Ok(c.query_row("SELECT id FROM follows WHERE kind = ?1 AND source = ?2", [kind, source], |r| r.get(0))?)
    }
    /// Records what a check found and returns how many are news. The first check only counts the past
    /// week as new; later ones ignore old videos that YouTube happens to list again.
    pub fn record_check(&self, id: &str, found: &[Value]) -> Result<usize> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        let t = now();
        let first: bool = tx.query_row("SELECT checked_at IS NULL FROM follows WHERE id = ?1", [id], |r| r.get(0))?;
        let recent = t - if first { 7 } else { 30 } * DAY;
        let mut fresh = 0;
        for v in found {
            let is_new = v["publishedAt"].as_i64().map_or(!first, |p| p >= recent);
            // The same video can come from a channel and a topic. Seen in one place is seen.
            let n = tx.execute(
                "INSERT INTO follow_videos (follow_id, video_id, video, found_at, seen)
                 VALUES (?1, ?2, ?3, ?4, ?5 OR EXISTS (SELECT 1 FROM follow_videos WHERE video_id = ?2 AND seen)) ON CONFLICT DO NOTHING",
                params![id, v["id"].as_str().unwrap_or(""), v.to_string(), t, !is_new],
            )?;
            fresh += n * usize::from(is_new);
        }
        tx.execute("UPDATE follows SET checked_at = ?2, error = NULL WHERE id = ?1", params![id, t])?;
        tx.commit()?;
        Ok(fresh)
    }
    /// Keeps `checked_at`, so a failed check is tried again at the next opportunity.
    pub fn fail_check(&self, id: &str, message: &str) -> Result<()> {
        self.lock().execute("UPDATE follows SET error = ?2 WHERE id = ?1", [id, message])?;
        Ok(())
    }
    pub fn mark_seen(&self, video_ids: &[String]) -> Result<()> {
        self.lock().execute("UPDATE follow_videos SET seen = 1 WHERE video_id IN (SELECT value FROM json_each(?1))", [json!(video_ids).to_string()])?;
        Ok(())
    }
    pub fn delete_follow(&self, id: &str) -> Result<()> {
        self.lock().execute("DELETE FROM follows WHERE id = ?1", [id])?;
        Ok(())
    }

    // --- paid answers kept for next time: key moments of a video, verdicts on citations ---

    pub fn kept(&self, keys: &[String]) -> Result<Map<String, Value>> {
        let c = self.lock();
        let mut s = c.prepare_cached("SELECT key, value FROM kept WHERE key IN (SELECT value FROM json_each(?1))")?;
        let v = s.query_map([json!(keys).to_string()], |r| Ok((r.get(0)?, json(r, 1)?)))?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }
    pub fn keep(&self, entries: &Map<String, Value>) -> Result<()> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        for (k, v) in entries {
            tx.execute("INSERT OR REPLACE INTO kept (key, value, created_at) VALUES (?1, ?2, ?3)", params![k, v.to_string(), now()])?;
        }
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ytdlp::Transcript;

    fn save(db: &Db, id: &str, lines: &[&str]) {
        let segments = lines.iter().enumerate().map(|(i, t)| Segment { text: t.to_string(), start: i as f64 * 20.0, duration: 20.0, shown: false }).collect();
        db.save_transcript(&Transcript { video_id: id.into(), language: "en".into(), auto: true, local: false, segments, video: json!({"id": id, "title": id}) }).unwrap();
    }
    fn ids(hits: Vec<Hit>) -> Vec<(String, f64)> {
        hits.into_iter().map(|h| (h.video_id, h.start)).collect()
    }

    #[test]
    fn finds_passages_across_videos_and_marks_the_words() {
        let db = Db::memory();
        save(&db, "a", &["fasting lowers insulin", "they say", "bread is great"]);
        save(&db, "b", &["I disagree about fasting", "completely"]);
        let hits = db.search_library("fasting", false, None, 10).unwrap();
        assert_eq!(hits.len(), 2);
        assert!(hits.iter().any(|h| h.text == "\u{2}fasting\u{3} lowers insulin they say"));
        // Every word must match a lookup, any word is enough for a question.
        assert_eq!(ids(db.search_library("fasting insulin", false, None, 10).unwrap()), [("a".into(), 0.0)]);
        assert_eq!(db.search_library("fasting insulin", true, None, 10).unwrap().len(), 2);
        assert_eq!(ids(db.search_library("bre", false, None, 10).unwrap()), [("a".into(), 40.0)]);
        assert_eq!(ids(db.search_library("fasting", false, Some(&["b".into()]), 10).unwrap()), [("b".into(), 0.0)]);
    }

    #[test]
    fn a_new_transcript_drops_what_was_made_from_the_old_one() {
        let db = Db::memory();
        save(&db, "a_1", &["onzin"]);
        db.add_highlight("a_1", 0.0, "onzin").unwrap();
        let keys = ["moments:a_1", "check:a_1:5:x", "moments:ab1", "check:a_12:5:x"].map(String::from);
        db.keep(&keys.iter().map(|k| (k.clone(), json!(1))).collect()).unwrap();
        save(&db, "a_1", &["sense"]);
        assert_eq!(db.kept(&keys).unwrap().keys().cloned().collect::<Vec<_>>(), ["check:a_12:5:x", "moments:ab1"]);
        assert!(db.search_library("onzin", false, None, 10).unwrap().is_empty());
        assert_eq!(db.highlights(None).unwrap().len(), 1);
    }

    #[test]
    fn typed_text_is_never_a_query_language() {
        let db = Db::memory();
        save(&db, "a", &["the \"near\" miss* of c++ AND not"]);
        for q in ["\"", "a OR", "NEAR(", "text:x", "*", "-", "miss*", "'; DROP TABLE passages"] {
            db.search_library(q, false, None, 10).unwrap();
        }
        assert!(db.search_library("  ?!", false, None, 10).unwrap().is_empty());
        assert_eq!(db.search_library("AND not", false, None, 10).unwrap().len(), 1);
    }

    #[test]
    fn accents_and_languages_without_spaces() {
        let db = Db::memory();
        save(&db, "fr", &["la pâte lève"]);
        save(&db, "ja", &["今日は人工知能について話します"]);
        assert_eq!(db.search_library("pate leve", false, None, 10).unwrap().len(), 1);
        assert_eq!(ids(db.search_library("人工知能", false, None, 10).unwrap()), [("ja".into(), 0.0)]);
        assert!(db.search_library("人工知能 料理", false, None, 10).unwrap().is_empty());
        assert_eq!(db.search_library("人工知能 料理", true, None, 10).unwrap().len(), 1);
    }

    #[test]
    fn saving_a_transcript_again_replaces_its_passages() {
        let db = Db::memory();
        save(&db, "a", &["old words"]);
        save(&db, "a", &["new words"]);
        assert!(db.search_library("old", false, None, 10).unwrap().is_empty());
        assert_eq!((db.search_library("words", false, None, 10).unwrap().len(), db.library_size().unwrap()), (1, 1));
    }

    #[test]
    fn highlights_are_kept_once_with_their_note() {
        let db = Db::memory();
        save(&db, "a", &["x"]);
        let h = db.add_highlight("a", 0.0, "x").unwrap();
        db.note_highlight(&h.id, "why it matters").unwrap();
        let again = db.add_highlight("a", 0.0, "x").unwrap();
        assert_eq!((again.id.as_str(), again.note.as_str(), again.video["title"].as_str()), (h.id.as_str(), "why it matters", Some("a")));
        db.delete_highlight(&h.id).unwrap();
        assert!(db.highlights(None).unwrap().is_empty());
    }

    #[test]
    fn details_can_be_added_later_without_touching_the_words() {
        let db = Db::memory();
        save(&db, "a", &["hello there"]);
        db.set_details("a", &json!({"id": "a", "title": "A", "description": "long", "chapters": [{"start": 1, "title": "c"}], "replayed": [1]})).unwrap();
        assert_eq!(db.library_videos().unwrap(), [json!({"id": "a", "title": "A"})]);
        assert_eq!(db.details("a").unwrap().unwrap()["chapters"][0]["title"], "c");
        assert_eq!(db.details("b").unwrap(), None);
        assert_eq!(db.search_library("hello", false, None, 10).unwrap().len(), 1);
    }

    #[test]
    fn remembers_the_last_place_in_each_video() {
        let db = Db::memory();
        db.set_watched("a", 10.0, 100.0).unwrap();
        db.set_watched("a", 42.5, 100.0).unwrap();
        assert_eq!(Value::Object(db.watched().unwrap()), json!({"a": {"at": 42.5, "length": 100.0}}));
    }

    #[test]
    fn a_check_reports_only_news() {
        let db = Db::memory();
        let v = |id: &str, days: i64| json!({"id": id, "publishedAt": now() - days * DAY});
        let id = db.add_follow("channel", "C", "https://x").unwrap();
        assert_eq!(db.add_follow("channel", "C again", "https://x").unwrap(), id);
        assert_eq!(db.record_check(&id, &[v("old", 20), v("recent", 2)]).unwrap(), 1);
        assert_eq!(db.record_check(&id, &[v("old", 20), v("recent", 2), v("today", 0), v("ancient", 400)]).unwrap(), 1);
        let news = |db: &Db| db.follows().unwrap()[0].videos.iter().filter(|v| v["isNew"] == true).map(|v| v["id"].as_str().unwrap().to_string()).collect::<Vec<_>>();
        assert_eq!(news(&db), ["today", "recent"]);
        db.mark_seen(&["today".into()]).unwrap();
        assert_eq!(news(&db), ["recent"]);
        // Already seen through the channel, so not news when a topic finds it too.
        let topic = db.add_follow("topic", "T", "t").unwrap();
        db.record_check(&topic, &[v("today", 0)]).unwrap();
        assert!(db.follows().unwrap().iter().find(|f| f.id == topic).unwrap().videos.iter().all(|v| v["isNew"] == false));
        db.fail_check(&id, "offline").unwrap();
        assert_eq!(db.follows().unwrap()[0].error.as_deref(), Some("offline"));
    }

    #[test]
    fn older_databases_are_indexed_on_opening() {
        let db = Db::memory();
        save(&db, "a", &["hello there"]);
        db.lock().execute_batch("DELETE FROM passages; UPDATE transcripts SET indexed = 0").unwrap();
        db.upgrade().unwrap();
        assert_eq!(db.search_library("hello", false, None, 10).unwrap().len(), 1);
    }

    #[test]
    fn kept_answers_come_back_by_key() {
        let db = Db::memory();
        db.keep(json!({"k1": {"ok": true}, "k2": 2}).as_object().unwrap()).unwrap();
        db.keep(json!({"k2": 3}).as_object().unwrap()).unwrap();
        assert_eq!(Value::Object(db.kept(&["k2".into(), "nope".into()]).unwrap()), json!({"k2": 3}));
    }
}
