//! A backup is one zip: `data.db` plus `images/`. The API key is never included.
use crate::{
    db::{Db, SCHEMA_VERSION},
    error::{AppError, Result},
};
use rusqlite::{backup::Backup, Connection, OpenFlags};
use std::{fs, io, path::Path, time::Duration};
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

pub fn create(db: &Db, images: &Path, dest: &Path) -> Result<()> {
    let tmp = tempfile::tempdir()?;
    let snapshot = tmp.path().join("data.db");
    db.lock().execute("VACUUM INTO ?1", [snapshot.to_string_lossy()])?;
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
    let bad = |_| AppError::new("backup", "This file is not a YouTube Deep Search backup.");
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
}
