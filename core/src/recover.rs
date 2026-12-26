//! What happens when the data on this computer cannot be read any more: a file
//! was damaged, cut off by a power failure, or is gone.

use crate::backup::kind_and_time;
use crate::store::{Clock, Store};
use crate::transport::{FileKind, Transport};
use crate::{BackupKind, Error, Result, model};
use rusqlite::{Connection, ErrorCode, OpenFlags};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

const DATABASE: &str = "world.db";
/// SQLite keeps its latest changes in the second one.
const FILES: [&str; 3] = [DATABASE, "world.db-wal", "world.db-shm"];
pub(crate) const DAMAGED: &str = "damaged-";

/// Tells that the data had to be replaced.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recovered {
    /// When the backup was made that is used now. Without one the application
    /// begins empty, and receives what was sent to the cloud.
    pub backup: Option<i64>,
    /// Where the damaged files are kept for 30 days.
    pub kept_in: PathBuf,
}

impl Store {
    /// Like [`Store::open`]. If the data here is damaged it is put aside, and
    /// the newest backup that can be read takes its place, under a new device
    /// identity.
    ///
    /// Any other trouble, such as a full disk, is an error and changes nothing.
    pub fn open_or_recover(
        dir: &Path,
        device_name: &str,
        clock: Arc<dyn Clock>,
    ) -> Result<(Store, Option<Recovered>)> {
        let backups = backups_in(dir)?;
        let file = dir.join(DATABASE);
        let size = match fs::metadata(&file) {
            Ok(file) => file.len(),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => 0,
            Err(e) => return Err(e.into()),
        };
        // SQLite takes an empty file for a new database.
        let is_lost = size == 0 && !backups.is_empty();
        if !is_lost {
            let opened = Store::open(dir, device_name, clock.clone());
            match opened.and_then(|s| s.check_health().map(|()| s)) {
                Ok(store) => return Ok((store, None)),
                Err(e) if is_damage(&e) => {}
                Err(e) => return Err(e),
            }
        }
        let mut at = clock.now();
        let kept_in = loop {
            let dir = dir.join("backups").join(format!("{DAMAGED}{at:015}"));
            if !dir.exists() {
                break dir;
            }
            at += 1;
        };
        fs::create_dir_all(&kept_in)?;
        let old_device = device_in(&file);
        // The database goes last: until then the next start finds it and tries again.
        for name in FILES.iter().rev() {
            let file = dir.join(name);
            if file.exists() {
                fs::rename(&file, kept_in.join(name))?;
            }
        }
        for (made, backup) in backups {
            match Store::open_from_backup(&backup, dir, device_name, clock.clone()) {
                Ok(store) => {
                    let backup = Some(made);
                    return Ok((store, Some(Recovered { backup, kept_in })));
                }
                Err(e) if is_damage(&e) || is_unreadable(&e) => {}
                Err(e) => return Err(e),
            }
        }
        let store = Store::open(dir, device_name, clock)?;
        if let Some(old) = old_device {
            store.set_meta("replaces", &old)?;
        }
        let backup = None;
        Ok((store, Some(Recovered { backup, kept_in })))
    }

    /// Reads through the whole database.
    pub(crate) fn check_health(&self) -> Result<()> {
        let found: String = self
            .db
            .query_row("PRAGMA quick_check(1)", [], |r| r.get(0))?;
        match found.as_str() {
            "ok" => Ok(()),
            _ => Err(Error::Damaged(format!("database: {found}"))),
        }
    }

    /// Replaces images that are missing or damaged here, from the full backup or
    /// the cloud. Gives how many could not be found.
    pub fn mend_images(&self, cloud: Option<&dyn Transport>) -> Result<usize> {
        let backup = self.latest_full_backup()?;
        let mut lost = 0;
        for name in self.images()? {
            if self.image(&name).is_ok() {
                continue;
            }
            let good = |bytes: &Vec<u8>| model::sha256(bytes) == name;
            let kept = backup.as_ref().map(|b| b.join("assets").join(&name));
            let mut found = kept.and_then(|file| fs::read(file).ok()).filter(good);
            if let (None, Some(cloud)) = (&found, cloud) {
                found = match cloud.get(FileKind::Image, &name) {
                    Err(Error::NotFound(_)) => None,
                    bytes => Some(bytes?).filter(good),
                };
            }
            match found {
                Some(bytes) => drop(self.save_image(&bytes)?),
                None => lost += 1,
            }
        }
        Ok(lost)
    }
}

/// Whether the file itself is bad. A full disk or a missing permission is not.
fn is_damage(e: &Error) -> bool {
    match e {
        Error::Damaged(_) => true,
        Error::Sql(e) => matches!(
            e.sqlite_error_code(),
            Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase)
        ),
        _ => false,
    }
}

/// Also true for a backup in which something is missing or makes no sense. In the
/// application's own data the same could be a mistake of a new version, for which
/// nothing may be put aside.
fn is_unreadable(e: &Error) -> bool {
    match e {
        Error::Json(_) => true,
        Error::Io(e) => e.kind() == std::io::ErrorKind::NotFound,
        _ => false,
    }
}

/// Backups with when they were made: the full one, then the others from the
/// newest on.
fn backups_in(dir: &Path) -> Result<Vec<(i64, PathBuf)>> {
    let there = match fs::read_dir(dir.join("backups")) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
        there => there?,
    };
    let mut found = vec![];
    for entry in there {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if let Some((kind, at)) = kind_and_time(&name) {
            let is_full = kind == BackupKind::Full;
            // The other computer's is what the user may have decided against.
            if kind != BackupKind::OtherComputer {
                found.push((is_full, at, entry.path()));
            }
        }
    }
    found.sort_by_key(|(is_full, at, _)| (!is_full, -at));
    Ok(found.into_iter().map(|(_, at, dir)| (at, dir)).collect())
}

/// The identity this computer had, if the damaged file still tells it.
fn device_in(file: &Path) -> Option<String> {
    let db = Connection::open_with_flags(file, OpenFlags::SQLITE_OPEN_READ_ONLY).ok()?;
    let device = db.query_row("SELECT value FROM meta WHERE key = 'device'", [], |r| {
        r.get(0)
    });
    device.ok()
}
