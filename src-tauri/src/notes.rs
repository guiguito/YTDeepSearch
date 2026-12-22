//! A folder of Markdown files the user chose, such as an Obsidian vault. The UI names notes, never paths.
use crate::{
    db::Db,
    error::{AppError, Result},
};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    fs,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize, Default)]
struct Folder {
    dir: PathBuf,
    /// What was written for each document, to tell the user's own edits apart.
    #[serde(default)]
    files: HashMap<String, Written>,
}
#[derive(Serialize, Deserialize, Clone)]
struct Written {
    name: String,
    hash: String,
}

#[derive(Deserialize)]
pub struct Note {
    /// The same key updates the same file.
    pub key: String,
    pub title: String,
    pub text: String,
}
#[derive(Serialize)]
pub struct Saved {
    pub name: String,
    /// The earlier file was changed by hand, so it was left alone and this is a new one.
    pub beside: bool,
}

fn hash(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// A file name every system accepts. Obsidian cannot link to names with # ^ [ ].
fn safe_name(title: &str) -> String {
    let clean: String = title.chars().map(|c| if "/\\:*?\"<>|#^[]".contains(c) || c.is_control() { ' ' } else { c }).collect();
    let words = clean.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut name = words.trim_matches(['.', ' ']).to_string();
    while name.len() > 120 {
        name.pop();
    }
    let name = name.trim_end().to_string();
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.as_bytes()[3].is_ascii_digit());
    if name.is_empty() || reserved { format!("Note {name}").trim_end().into() } else { name }
}

fn folder(db: &Db) -> Result<Option<Folder>> {
    Ok(db.setting("notes")?.and_then(|v| serde_json::from_value(v).ok()))
}

pub fn dir(db: &Db) -> Result<Option<PathBuf>> {
    Ok(folder(db)?.map(|f| f.dir))
}

/// Choosing the same folder again keeps track of what is already in it.
pub fn choose(db: &Db, dir: PathBuf) -> Result<()> {
    let files = folder(db)?.filter(|f| f.dir == dir).map(|f| f.files).unwrap_or_default();
    db.set_setting("notes", &json!(Folder { dir, files }))
}

/// Writes through a temporary file, so a full disk never leaves half a note.
fn replace(path: &Path, text: &str) -> Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().unwrap_or(Path::new(".")))?;
    tmp.write_all(text.as_bytes())?;
    tmp.persist(path).map_err(|e| e.error)?;
    Ok(())
}

pub fn save(db: &Db, notes: &[Note]) -> Result<Vec<Saved>> {
    let Some(mut folder) = folder(db)? else { return Err(AppError::new("no_folder", "Choose a notes folder first.")) };
    if !folder.dir.is_dir() {
        return Err(AppError::new("no_folder", "The notes folder is not there any more. Choose it again."));
    }
    let mut out = vec![];
    for note in notes {
        let before = folder.files.get(&note.key).cloned();
        let current = before.as_ref().map(|w| (folder.dir.join(&w.name), &w.hash)).and_then(|(p, h)| fs::read(p).ok().map(|b| hash(&b) == *h));
        let name = match (current, &before) {
            (Some(true), Some(w)) => {
                replace(&folder.dir.join(&w.name), &note.text)?;
                w.name.clone()
            }
            _ => add(&folder.dir, &safe_name(&note.title), &note.text)?,
        };
        folder.files.insert(note.key.clone(), Written { name: name.clone(), hash: hash(note.text.as_bytes()) });
        // After each one: what is on disk must be known even if the next note fails.
        db.set_setting("notes", &json!(folder))?;
        out.push(Saved { name, beside: current == Some(false) });
    }
    Ok(out)
}

/// Never replaces a file that is already there.
fn add(dir: &Path, name: &str, text: &str) -> Result<String> {
    for n in 1..1000 {
        let file = if n == 1 { format!("{name}.md") } else { format!("{name} {n}.md") };
        match fs::OpenOptions::new().write(true).create_new(true).open(dir.join(&file)) {
            Ok(mut f) => {
                if let Err(e) = f.write_all(text.as_bytes()) {
                    let _ = fs::remove_file(dir.join(&file));
                    return Err(e.into());
                }
                return Ok(file);
            }
            Err(e) if e.kind() == ErrorKind::AlreadyExists => {}
            Err(e) => return Err(e.into()),
        }
    }
    Err(AppError::new("file", "There are too many notes with this name."))
}

/// Where a saved note is, to show it in the file manager.
pub fn path(db: &Db, key: &str) -> Result<PathBuf> {
    folder(db)?
        .and_then(|f| f.files.get(key).map(|w| f.dir.join(&w.name)))
        .filter(|p| p.is_file())
        .ok_or_else(|| AppError::new("not_found", "That note is not in the folder any more."))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn note(title: &str, text: &str) -> Vec<Note> {
        vec![Note { key: "doc:1".into(), title: title.into(), text: text.into() }]
    }

    #[test]
    fn updates_its_own_file_but_never_one_the_user_changed() {
        let d = tempfile::tempdir().unwrap();
        let db = Db::memory();
        assert_eq!(save(&db, &note("Bread", "1")).err().unwrap().code, "no_folder");
        choose(&db, d.path().into()).unwrap();
        fs::write(d.path().join("Bread.md"), "mine").unwrap();

        let read = |n: &str| fs::read_to_string(d.path().join(n)).unwrap();
        let one = save(&db, &note("Bread", "1")).unwrap();
        assert_eq!((one[0].name.as_str(), one[0].beside), ("Bread 2.md", false));
        assert_eq!(save(&db, &note("Renamed", "2")).unwrap()[0].name, "Bread 2.md");
        assert_eq!((read("Bread.md"), read("Bread 2.md")), ("mine".into(), "2".into()));

        fs::write(d.path().join("Bread 2.md"), "2 and my thoughts").unwrap();
        let three = save(&db, &note("Bread", "3")).unwrap();
        assert_eq!((three[0].name.as_str(), three[0].beside), ("Bread 3.md", true));
        assert_eq!(read("Bread 2.md"), "2 and my thoughts");
        assert_eq!(path(&db, "doc:1").unwrap(), d.path().join("Bread 3.md"));

        // Deleted by hand: written again. Choosing the same folder again forgets nothing.
        choose(&db, d.path().into()).unwrap();
        fs::remove_file(d.path().join("Bread 3.md")).unwrap();
        assert_eq!(path(&db, "doc:1").err().unwrap().code, "not_found");
        let four = save(&db, &note("Bread", "4")).unwrap();
        assert_eq!((four[0].name.as_str(), four[0].beside), ("Bread 3.md", false));

        choose(&db, d.path().join("gone")).unwrap();
        assert_eq!(save(&db, &note("Bread", "5")).err().unwrap().code, "no_folder");
    }

    #[test]
    fn titles_become_names_inside_the_folder() {
        for (title, name) in [
            ("../../etc/passwd", "etc passwd"),
            ("What: is [this]? #1", "What is this 1"),
            (" ...", "Note"),
            ("con", "Note con"),
            ("Pain à la bière", "Pain à la bière"),
        ] {
            assert_eq!(safe_name(title), name);
        }
        assert!(safe_name(&"é".repeat(300)).len() <= 120);
    }
}
