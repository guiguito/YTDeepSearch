//! What the user deletes stays here for 30 days, row by row, and can be put back exactly as it was.
use crate::{
    db::{new_id, now, Db},
    error::{AppError, Result},
};
use rusqlite::{params, params_from_iter, types::{Value as Sql, ValueRef}, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

const KEPT: i64 = 30 * 86_400_000;

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Document,
    Project,
    Chat,
    Illustration,
}
impl Kind {
    /// Where its rows are, parents first.
    fn rows(self) -> &'static [(&'static str, &'static str)] {
        match self {
            Kind::Document => &[("contents", "id"), ("content_versions", "content_id"), ("images", "content_id")],
            Kind::Project => &[("projects", "id"), ("messages", "project_id")],
            Kind::Chat => &[("messages", "project_id")],
            Kind::Illustration => &[("images", "id")],
        }
    }
    /// What the user will recognise it by.
    fn title(self) -> &'static str {
        match self {
            Kind::Document => "SELECT title FROM contents WHERE id = ?1",
            Kind::Project | Kind::Chat => "SELECT name FROM projects WHERE id = ?1",
            Kind::Illustration => "SELECT c.title FROM images i JOIN contents c ON c.id = i.content_id WHERE i.id = ?1",
        }
    }
    /// What must still be there for it to go back.
    fn home(self) -> Option<(&'static str, &'static str, &'static str)> {
        match self {
            Kind::Chat => Some(("projects", "project_id", "The project this chat was in is deleted. Bring that back first.")),
            Kind::Illustration => Some(("contents", "content_id", "The document this illustration was in is deleted. Bring that back first.")),
            _ => None,
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Deleted {
    id: String,
    kind: String,
    title: String,
    deleted_at: i64,
}

#[derive(Serialize, Deserialize)]
struct Kept {
    rows: Vec<(String, Vec<Map<String, Value>>)>,
    /// Documents of a project, which outlive it, and the document an illustration was the cover of.
    #[serde(default)]
    linked: Vec<String>,
}

fn read(c: &Connection, table: &str, key: &str, id: &str) -> Result<Vec<Map<String, Value>>> {
    let mut s = c.prepare(&format!("SELECT * FROM {table} WHERE {key} = ?1 ORDER BY rowid"))?;
    let names: Vec<String> = s.column_names().map(|n| n.to_string()).collect();
    let rows = s.query_map([id], |r| {
        names.iter().enumerate().map(|(i, n)| {
            let v = match r.get_ref(i)? {
                ValueRef::Integer(n) => json!(n),
                ValueRef::Real(n) => json!(n),
                ValueRef::Text(t) => json!(String::from_utf8_lossy(t)),
                _ => Value::Null,
            };
            Ok((n.clone(), v))
        }).collect()
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

fn sql(v: &Value) -> Sql {
    match v {
        Value::Null => Sql::Null,
        Value::String(s) => Sql::Text(s.clone()),
        v => v.as_i64().map(Sql::Integer).or_else(|| v.as_f64().map(Sql::Real)).unwrap_or(Sql::Null),
    }
}

fn write(c: &Connection, table: &str, row: &Map<String, Value>) -> Result<()> {
    // Only columns that exist: the row may be older than the table, or come from someone else's backup.
    let mut s = c.prepare_cached("SELECT name FROM pragma_table_info(?1)")?;
    let known: Vec<String> = s.query_map([table], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
    let columns: Vec<&String> = known.iter().filter(|n| row.contains_key(*n)).collect();
    let marks = vec!["?"; columns.len()].join(",");
    let names = columns.iter().map(|n| n.as_str()).collect::<Vec<_>>().join(",");
    c.execute(&format!("INSERT INTO {table} ({names}) VALUES ({marks}) ON CONFLICT DO NOTHING"), params_from_iter(columns.iter().map(|n| sql(&row[*n]))))?;
    Ok(())
}

impl Db {
    /// Deletes it, and returns the id to bring it back with.
    pub fn delete(&self, kind: Kind, id: &str) -> Result<String> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        let title: String = tx.query_row(kind.title(), [id], |r| r.get(0))?;
        let mut rows = vec![];
        for (table, key) in kind.rows() {
            rows.push((table.to_string(), read(&tx, table, key, id)?));
        }
        let linked = match kind {
            Kind::Project => "SELECT id FROM contents WHERE project_id = ?1",
            _ => "SELECT id FROM contents WHERE cover_id = ?1",
        };
        let linked = tx.prepare(linked)?.query_map([id], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        let kept = new_id();
        tx.execute(
            "INSERT INTO trash (id, kind, title, data, deleted_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![kept, name(kind)?, title, serde_json::to_string(&Kept { rows, linked })?, now()],
        )?;
        // The first table takes the others along.
        let (table, key) = kind.rows()[0];
        tx.execute(&format!("DELETE FROM {table} WHERE {key} = ?1"), [id])?;
        if kind == Kind::Illustration {
            tx.execute("UPDATE contents SET cover_id = (SELECT i.id FROM images i WHERE i.content_id = contents.id ORDER BY i.created_at LIMIT 1) WHERE cover_id = ?1", [id])?;
        }
        tx.commit()?;
        Ok(kept)
    }

    pub fn deleted(&self) -> Result<Vec<Deleted>> {
        let c = self.lock();
        let mut s = c.prepare_cached("SELECT id, kind, title, deleted_at FROM trash ORDER BY deleted_at DESC, rowid DESC")?;
        let v = s.query_map([], |r| Ok(Deleted { id: r.get(0)?, kind: r.get(1)?, title: r.get(2)?, deleted_at: r.get(3)? }))?.collect::<rusqlite::Result<_>>()?;
        Ok(v)
    }

    pub fn bring_back(&self, id: &str) -> Result<()> {
        let mut c = self.lock();
        let tx = c.transaction()?;
        let (kind, data): (String, String) = tx.query_row("DELETE FROM trash WHERE id = ?1 RETURNING kind, data", [id], |r| Ok((r.get(0)?, r.get(1)?)))?;
        let kind: Kind = serde_json::from_value(json!(kind))?;
        let mut kept: Kept = serde_json::from_str(&data)?;
        let exists = |table: &str, id: &Value| -> Result<bool> {
            Ok(tx.query_row(&format!("SELECT 1 FROM {table} WHERE id = ?1"), [id.as_str()], |_| Ok(())).optional()?.is_some())
        };
        for (table, rows) in &mut kept.rows {
            // The names go into SQL, and a backup can come from anywhere.
            let Some((table, _)) = kind.rows().iter().find(|(t, _)| t == table) else { continue };
            for row in rows {
                if let Some((home, key, gone)) = kind.home() {
                    if !exists(home, row.get(key).unwrap_or(&Value::Null))? {
                        return Err(AppError::new("not_found", gone));
                    }
                }
                if *table == "contents" && !exists("projects", row.get("project_id").unwrap_or(&Value::Null))? {
                    row.insert("project_id".into(), Value::Null);
                }
                write(&tx, table, row)?;
            }
        }
        let itself = kept.rows.first().and_then(|(_, rows)| rows.first()).and_then(|r| r.get("id")?.as_str());
        for document in &kept.linked {
            match kind {
                Kind::Project => tx.execute("UPDATE contents SET project_id = ?2 WHERE id = ?1 AND project_id IS NULL", params![document, itself])?,
                Kind::Illustration => tx.execute("UPDATE contents SET cover_id = ?2 WHERE id = ?1", params![document, itself])?,
                _ => 0,
            };
        }
        tx.commit()?;
        Ok(())
    }

    /// Removes for good what has been here for 30 days, or everything. Returns the image files nothing needs any more.
    pub fn forget_deleted(&self, everything: bool) -> Result<Vec<String>> {
        let c = self.lock();
        let mut s = c.prepare_cached("DELETE FROM trash WHERE deleted_at < ?1 RETURNING data")?;
        let before = if everything { i64::MAX } else { now() - KEPT };
        let gone: Vec<String> = s.query_map([before], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        let mut files = vec![];
        for data in gone {
            let kept: Kept = serde_json::from_str(&data)?;
            let images = kept.rows.into_iter().filter(|(t, _)| t == "images").flat_map(|(_, rows)| rows);
            // A bare name: anything else would point outside the images folder.
            files.extend(images.filter_map(|r| r.get("file").and_then(Value::as_str).filter(|f| !f.is_empty() && !f.starts_with('.') && !f.contains(['/', '\\', ':'])).map(String::from)));
        }
        Ok(files)
    }
}

fn name(kind: Kind) -> Result<String> {
    Ok(serde_json::to_value(kind)?.as_str().unwrap_or_default().into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{Content, Message, NewContent};

    fn db() -> (Db, String, Content) {
        let db = Db::memory();
        let p = db.create_project("Bread", "bread", &json!([{ "id": "a" }])).unwrap().id;
        for (role, content) in [("user", "Why?"), ("assistant", "Because é.")] {
            db.add_message(Message { id: String::new(), project_id: p.clone(), role: role.into(), content: content.into(), sources: json!([]), cost: Some(0.25), model: None, created_at: 0 }).unwrap();
        }
        let d = db.create_content(&NewContent { project_id: Some(p.clone()), type_id: "t".into(), title: "Doc".into(), topic: "x".into(), content: "One".into(), sources: json!([{ "videoId": "a" }]) }).unwrap();
        db.save_version(&d.id, "Two", "Edited").unwrap();
        db.add_image(&d.id, "1.png", "p", "m").unwrap();
        db.add_image(&d.id, "2.png", "p", "m").unwrap();
        // Two made in the same millisecond have no order.
        db.lock().execute("UPDATE images SET created_at = created_at + 5 WHERE file = '2.png'", []).unwrap();
        let d = db.content(&d.id).unwrap();
        (db, p, d)
    }
    fn json_of(db: &Db, id: &str) -> Value {
        serde_json::to_value(db.content(id).unwrap()).unwrap()
    }

    #[test]
    fn everything_comes_back_as_it_was() {
        let (db, p, d) = db();
        let before = (json_of(&db, &d.id), serde_json::to_value(db.messages(&p).unwrap()).unwrap());

        let back = db.delete(Kind::Document, &d.id).unwrap();
        assert!(db.content(&d.id).is_err() && db.contents(None).unwrap().is_empty());
        db.bring_back(&back).unwrap();
        assert_eq!(json_of(&db, &d.id), before.0);

        let back = db.delete(Kind::Project, &p).unwrap();
        assert!(db.projects().unwrap().is_empty() && db.content(&d.id).unwrap().project_id.is_none());
        db.bring_back(&back).unwrap();
        assert_eq!(db.projects().unwrap()[0].videos, json!([{ "id": "a" }]));
        assert_eq!(json_of(&db, &d.id), before.0);

        let back = db.delete(Kind::Chat, &p).unwrap();
        assert!(db.messages(&p).unwrap().is_empty());
        db.bring_back(&back).unwrap();
        assert_eq!(serde_json::to_value(db.messages(&p).unwrap()).unwrap(), before.1);

        let cover = d.cover_id.clone().unwrap();
        let back = db.delete(Kind::Illustration, &cover).unwrap();
        assert_eq!(db.content(&d.id).unwrap().cover_id, Some(d.images[1].id.clone()));
        db.bring_back(&back).unwrap();
        assert_eq!(json_of(&db, &d.id), before.0);
        assert!(db.deleted().unwrap().is_empty());
        assert!(db.bring_back(&back).is_err(), "only once");
    }

    #[test]
    fn a_missing_home_is_explained_and_nothing_is_lost() {
        let (db, p, d) = db();
        let image = db.delete(Kind::Illustration, &d.images[0].id).unwrap();
        let chat = db.delete(Kind::Chat, &p).unwrap();
        let document = db.delete(Kind::Document, &d.id).unwrap();
        let project = db.delete(Kind::Project, &p).unwrap();
        assert!(db.bring_back(&image).unwrap_err().message.contains("Bring that back first"));
        assert!(db.bring_back(&chat).unwrap_err().message.contains("Bring that back first"));
        assert_eq!(db.deleted().unwrap().len(), 4);
        // A document does not need its project.
        db.bring_back(&document).unwrap();
        assert_eq!(db.content(&d.id).unwrap().project_id, None);
        for id in [image, project, chat] {
            db.bring_back(&id).unwrap();
        }
        assert_eq!((db.messages(&p).unwrap().len(), db.content(&d.id).unwrap().images.len()), (2, 2));
    }

    #[test]
    fn leaves_for_good_after_30_days_with_its_files() {
        let (db, _, d) = db();
        db.delete(Kind::Document, &d.id).unwrap();
        assert!(db.forget_deleted(false).unwrap().is_empty());
        db.lock().execute("UPDATE trash SET deleted_at = ?1", [now() - KEPT - 1]).unwrap();
        assert_eq!(db.forget_deleted(false).unwrap(), ["1.png", "2.png"]);
        assert!(db.deleted().unwrap().is_empty());
    }

    #[test]
    fn a_crafted_backup_cannot_smuggle_in_sql_or_paths() {
        let (db, ..) = db();
        let put = |id: &str, rows: Value| {
            db.lock().execute("INSERT INTO trash VALUES (?1, 'document', 't', ?2, 1)", params![id, json!({ "rows": rows }).to_string()]).unwrap();
        };
        put("a", json!([["settings", [{ "key": "app", "value": "{}" }]], ["contents) SELECT 1; --", [{}]], ["images", [{ "id": "z", "file": "../../x", "id) VALUES (1); --": 1 }]]]));
        // The image has no document, so the database refuses it, and nothing else was taken.
        assert!(db.bring_back("a").is_err());
        assert_eq!(db.setting("app").unwrap(), None);
        assert!(db.forget_deleted(true).unwrap().is_empty(), "no path leaves the images folder");
    }
}
