//! A backup is one zip: `data.db` plus `images/`. The API key is never included. One is made every day the
//! app is used, and one before anything is restored.
use crate::{
    db::{Db, SCHEMA_VERSION},
    error::{AppError, Result},
};
use rusqlite::{backup::Backup, Connection, OpenFlags};
use serde::Serialize;
use std::{fs, io, path::{Path, PathBuf}, time::{Duration, UNIX_EPOCH}};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

/// The end of a backup's name says why it was made, and how many of those stay.
pub const DAILY: (&str, usize) = (" daily.zip", 7);
pub const BEFORE_RESTORING: (&str, usize) = (" before restoring.zip", 3);

#[derive(Serialize)]
pub struct Saved {
    pub name: String,
    pub at: i64,
    pub size: u64,
}

/// The backups the app made by itself, latest first. Names start with the time, so they sort by it.
pub fn saved(dir: &Path) -> Vec<Saved> {
    let read = |e: fs::DirEntry| {
        let name = e.file_name().into_string().ok().filter(|n| n.ends_with(DAILY.0) || n.ends_with(BEFORE_RESTORING.0))?;
        let m = e.metadata().ok()?;
        let at = m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as i64;
        Some(Saved { name, at, size: m.len() })
    };
    let mut all: Vec<Saved> = fs::read_dir(dir).into_iter().flatten().flatten().filter_map(read).collect();
    all.sort_by(|a, b| b.name.cmp(&a.name));
    all
}

// ponytail: each holds every illustration again. Share them between backups if someone's folder grows into gigabytes.
pub fn keep(db: &Db, images: &Path, dir: &Path, (kind, _): (&str, usize)) -> Result<Option<PathBuf>> {
    let empty = "SELECT NOT EXISTS (SELECT 1 FROM projects) AND NOT EXISTS (SELECT 1 FROM contents) AND NOT EXISTS (SELECT 1 FROM transcripts)";
    let (empty, time): (bool, String) = db.lock().query_row(&format!("SELECT ({empty}), strftime('%Y-%m-%d %H.%M.%f', 'now', 'localtime')"), [], |r| Ok((r.get(0)?, r.get(1)?)))?;
    let today = &time[..10];
    if empty || (kind == DAILY.0 && saved(dir).iter().any(|s| s.name.starts_with(today) && s.name.ends_with(kind))) {
        return Ok(None);
    }
    fs::create_dir_all(dir)?;
    // To the millisecond: under a name already taken, it would replace the very backup about to be restored.
    let file = dir.join(format!("{time}{kind}"));
    create(db, images, &file)?;
    Ok(Some(file))
}

/// Only once a new one is safely there.
pub fn prune(dir: &Path, (kind, many): (&str, usize)) {
    for old in saved(dir).into_iter().filter(|s| s.name.ends_with(kind)).skip(many) {
        let _ = fs::remove_file(dir.join(old.name));
    }
}

pub fn create(db: &Db, images: &Path, dest: &Path) -> Result<()> {
    let tmp = tempfile::tempdir()?;
    let snapshot = tmp.path().join("data.db");
    let file = db.lock().path().filter(|p| !p.is_empty()).map(PathBuf::from);
    match file {
        // Over a connection of its own, so the app is not held up meanwhile.
        Some(f) => Connection::open(f)?.execute("VACUUM INTO ?1", [snapshot.to_string_lossy()])?,
        None => db.lock().execute("VACUUM INTO ?1", [snapshot.to_string_lossy()])?,
    };
    // Written beside the target and renamed, so a failure never leaves a broken backup behind.
    let partial = dest.with_extension("partial");
    let mut zip = ZipWriter::new(fs::File::create(&partial)?);
    let opts = SimpleFileOptions::default();
    zip.start_file("data.db", opts)?;
    io::copy(&mut fs::File::open(&snapshot)?, &mut zip)?;
    for e in fs::read_dir(images)?.flatten().filter(|e| e.path().is_file()) {
        zip.start_file(format!("images/{}", e.file_name().to_string_lossy()), opts)?;
        io::copy(&mut fs::File::open(e.path())?, &mut zip)?;
    }
    zip.finish()?;
    fs::rename(partial, dest)?;
    Ok(())
}

/// Replaces all local data. Everything is validated before anything is touched.
pub fn restore(db: &Db, images: &Path, src: &Path) -> Result<()> {
    let bad = |_| AppError::new("backup", "This file is not a YT DeepSearch backup.");
    let mut zip = ZipArchive::new(fs::File::open(src)?).map_err(bad)?;
    let tmp = tempfile::tempdir()?;
    let snapshot = tmp.path().join("data.db");
    io::copy(&mut zip.by_name("data.db").map_err(bad)?, &mut fs::File::create(&snapshot)?)?;
    let from = Connection::open_with_flags(&snapshot, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let not_db = |_| AppError::new("backup", "The database in this backup is damaged.");
    let ok: String = from.query_row("PRAGMA quick_check", [], |r| r.get(0)).map_err(not_db)?;
    let version: i64 = from.query_row("PRAGMA user_version", [], |r| r.get(0)).map_err(not_db)?;
    if ok != "ok" || version < 1 {
        return Err(AppError::new("backup", "The database in this backup is damaged."));
    }
    if version > SCHEMA_VERSION {
        return Err(AppError::new("backup", "This backup comes from a newer version of the app. Update the app first."));
    }
    for i in 0..zip.len() {
        let mut f = zip.by_index(i)?;
        let Some(name) = f.name()?.strip_prefix("images/").map(String::from) else { continue };
        // A crafted archive must not write outside the images folder.
        if name.is_empty() || name.starts_with('.') || name.contains(['/', '\\', ':']) {
            continue;
        }
        io::copy(&mut f, &mut fs::File::create(images.join(name))?)?;
    }
    let mut live = db.lock();
    Backup::new(&from, &mut live)?.run_to_completion(256, Duration::from_millis(1), None)?;
    drop(live);
    db.upgrade()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::Write;

    #[test]
    fn round_trip_restores_data_and_images() {
        let d = tempfile::tempdir().unwrap();
        let (a, b) = (d.path().join("a"), d.path().join("b"));
        fs::create_dir_all(&a).unwrap();
        fs::create_dir_all(&b).unwrap();
        fs::write(a.join("x.png"), "img").unwrap();
        let db = Db::memory();
        db.create_project("Kept", "t", &json!([])).unwrap();
        let file = d.path().join("backup.zip");
        create(&db, &a, &file).unwrap();

        let other = Db::memory();
        other.create_project("Replaced", "t", &json!([])).unwrap();
        restore(&other, &b, &file).unwrap();
        assert_eq!(other.projects().unwrap().iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Kept"]);
        assert_eq!(fs::read_to_string(b.join("x.png")).unwrap(), "img");
    }

    #[test]
    fn hostile_or_wrong_files_change_nothing() {
        let d = tempfile::tempdir().unwrap();
        let images = d.path().join("images");
        fs::create_dir_all(&images).unwrap();
        let db = Db::memory();
        db.create_project("Mine", "t", &json!([])).unwrap();
        let file = d.path().join("x.zip");
        fs::write(&file, "nope").unwrap();
        assert_eq!(restore(&db, &images, &file).unwrap_err().code, "backup");

        create(&db, &images, &file).unwrap();
        let mut z = ZipWriter::new_append(fs::File::options().read(true).write(true).open(&file).unwrap()).unwrap();
        z.start_file("images/../escaped.png", SimpleFileOptions::default()).unwrap();
        z.write_all(b"x").unwrap();
        z.finish().unwrap();
        restore(&db, &images, &file).unwrap();
        assert!(!d.path().join("escaped.png").exists());
        assert_eq!(db.projects().unwrap().len(), 1);
    }

    #[test]
    fn one_a_day_and_the_latest_seven_stay() {
        let d = tempfile::tempdir().unwrap();
        let (images, dir) = (d.path().join("images"), d.path().join("backups"));
        fs::create_dir_all(&images).unwrap();
        let db = Db::open(&d.path().join("data.db")).unwrap();
        assert!(keep(&db, &images, &dir, DAILY).unwrap().is_none(), "nothing to keep yet");
        db.create_project("Kept", "t", &json!([])).unwrap();
        for day in 1..=9 {
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join(format!("2020-01-0{day} 10.00.00 daily.zip")), "old").unwrap();
        }
        fs::write(dir.join("mine.zip"), "not ours").unwrap();
        let today = keep(&db, &images, &dir, DAILY).unwrap().unwrap();
        assert!(keep(&db, &images, &dir, DAILY).unwrap().is_none(), "once is enough");
        let first = keep(&db, &images, &dir, BEFORE_RESTORING).unwrap().unwrap();
        assert_ne!(first, keep(&db, &images, &dir, BEFORE_RESTORING).unwrap().unwrap(), "two in a row are two files");
        prune(&dir, DAILY);
        let names: Vec<_> = saved(&dir).into_iter().map(|s| s.name).collect();
        assert_eq!(names.len(), 9);
        assert!(names.contains(&"2020-01-04 10.00.00 daily.zip".into()) && !names.contains(&"2020-01-03 10.00.00 daily.zip".into()));
        assert!(dir.join("mine.zip").exists());

        db.create_project("Later", "t", &json!([])).unwrap();
        restore(&db, &images, &today).unwrap();
        assert_eq!(db.projects().unwrap().iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Kept"]);
    }
}
