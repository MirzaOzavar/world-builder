//! Backups, and going back to one.

use crate::model::{Body, Id};
use crate::store::{Clock, Store};
use crate::{Error, KEEP_MS, Result, model};
use rusqlite::Connection;
use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

const FULL: &str = "full-";
const THIS: &str = "choice-this-";
const OTHER: &str = "choice-other-";
const BEFORE_UPGRADE: &str = "before-upgrade-";
const BEFORE_RETURN: &str = "before-return-";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BackupKind {
    /// The one that is always there.
    Full,
    /// This computer's version from before a choice screen.
    ThisComputer,
    /// The other computer's version from before a choice screen.
    OtherComputer,
    /// What was there before going back to a backup.
    BeforeReturn,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Backup {
    /// The name of its folder.
    pub name: String,
    pub kind: BackupKind,
    /// When it was made, in milliseconds since 1970.
    pub at: i64,
}

impl Store {
    fn backups(&self) -> PathBuf {
        self.dir.join("backups")
    }

    /// Writes one full backup with all data and images, checks it, and only
    /// then removes the previous one.
    pub fn full_backup(&mut self) -> Result<PathBuf> {
        let name = format!("{FULL}{:015}", self.clock.now());
        let part = self.backups().join(format!("{name}.part"));
        let done = self.backups().join(&name);
        if part.exists() {
            fs::remove_dir_all(&part)?;
        }
        fs::create_dir_all(part.join("assets"))?;
        self.copy_database(&part.join("world.db"))?;
        for image in self.images()? {
            fs::write(part.join("assets").join(&image), self.image(&image)?)?;
        }
        self.check_backup(&part)?;
        fs::rename(&part, &done)?;
        for old in self.named(FULL)? {
            if old != done {
                fs::remove_dir_all(old)?;
            }
        }
        self.remove_old_backups()?;
        Ok(done)
    }

    pub fn latest_full_backup(&self) -> Result<Option<PathBuf>> {
        Ok(self
            .named(FULL)?
            .into_iter()
            .rfind(|p| p.extension().is_none()))
    }

    /// Every backup that can be gone back to, newest first.
    pub fn all_backups(&self) -> Result<Vec<Backup>> {
        let mut found = vec![];
        for (prefix, kind) in [
            (FULL, BackupKind::Full),
            (THIS, BackupKind::ThisComputer),
            (OTHER, BackupKind::OtherComputer),
            (BEFORE_RETURN, BackupKind::BeforeReturn),
        ] {
            for dir in self.named(prefix)? {
                let name = dir.file_name().unwrap_or_default().to_string_lossy();
                // An unfinished one has another ending than its time.
                if let Ok(at) = name[prefix.len()..].parse() {
                    found.push(Backup {
                        name: name.into_owned(),
                        kind,
                        at,
                    });
                }
            }
        }
        found.sort_by_key(|b| -b.at);
        Ok(found)
    }

    /// Goes back to a backup of [`Store::all_backups`], after saving what is
    /// there now, so that this can be undone in the same way.
    pub fn return_to(&mut self, name: &str) -> Result<usize> {
        if !self.all_backups()?.iter().any(|b| b.name == name) {
            return Err(Error::NotFound(format!("backup {name}")));
        }
        let mut at = self.clock.now();
        let mut before = self.backups().join(format!("{BEFORE_RETURN}{at:015}"));
        while before.exists() {
            at += 1;
            before = self.backups().join(format!("{BEFORE_RETURN}{at:015}"));
        }
        fs::create_dir_all(&before)?;
        self.copy_database(&before.join("world.db"))?;
        self.restore_backup(&self.backups().join(name))
    }

    /// The two versions from before the last choice screen: this computer's
    /// and the other one's.
    pub fn choice_backups(&self) -> Result<Option<(PathBuf, PathBuf)>> {
        Ok(self.named(THIS)?.pop().zip(self.named(OTHER)?.pop()))
    }

    /// Saves both versions before a choice is applied. Saving only this
    /// computer's would lose the other's when this one is chosen.
    pub(crate) fn backup_both_sides(
        &mut self,
        become_other: impl FnOnce(&mut Store) -> Result<()>,
    ) -> Result<()> {
        let now = self.clock.now();
        let this = self.backups().join(format!("{THIS}{now:015}"));
        let other = self.backups().join(format!("{OTHER}{now:015}"));
        for dir in [&this, &other] {
            if dir.exists() {
                fs::remove_dir_all(dir)?;
            }
            fs::create_dir_all(dir)?;
        }
        self.copy_database(&this.join("world.db"))?;
        fs::copy(this.join("world.db"), other.join("world.db"))?;
        let mut copy = Store::open_db(&other.join("world.db"), &other, self.clock.clone())?;
        become_other(&mut copy)?;
        copy.db.close().map_err(|(_, e)| e)?;
        self.remove_old_backups()
    }

    /// Makes the content equal to a backup. It is done as ordinary changes, so
    /// the other computer follows and nothing in the sync numbering repeats.
    pub fn restore_backup(&mut self, backup: &Path) -> Result<usize> {
        // A copy is read, because opening an old backup would upgrade it.
        let copy = self.backups().join(format!("reading-{}", model::new_id()));
        fs::create_dir_all(&copy)?;
        let result = fs::copy(backup.join("world.db"), copy.join("world.db"))
            .map_err(Error::from)
            .and_then(|_| self.take_over(&copy, backup));
        fs::remove_dir_all(&copy)?;
        result
    }

    fn take_over(&mut self, copy: &Path, backup: &Path) -> Result<usize> {
        let old = Store::open_db(&copy.join("world.db"), backup, self.clock.clone())?;
        for image in old.images()? {
            if !self.has_image(&image) {
                self.save_image(&old.image(&image)?)?;
            }
        }
        let then = old.content()?;
        old.db.close().map_err(|(_, e)| e)?;
        let ids: BTreeSet<&Id> = then.iter().map(|(id, ..)| id).collect();
        self.atomically(|s| {
            let mut changed = 0;
            for (id, body, deleted) in s.content()? {
                if !deleted && !ids.contains(&id) {
                    s.write(&id, &body, true)?;
                    changed += 1;
                }
            }
            for (id, body, deleted) in &then {
                let now = s.get_any(id)?;
                if now.is_none_or(|n| n.body != *body || n.deleted != *deleted) {
                    s.write(id, body, *deleted)?;
                    changed += 1;
                }
            }
            Ok(changed)
        })
    }

    /// Opens a full backup on a computer that lost its data. It gets a new
    /// device identity, because continuing the old one would give new changes
    /// the numbers of batches that were already sent.
    pub fn open_from_backup(
        backup: &Path,
        dir: &Path,
        device_name: &str,
        clock: Arc<dyn Clock>,
    ) -> Result<Store> {
        if dir.join("world.db").exists() {
            return Err(Error::NotAllowed("there is already data here".into()));
        }
        fs::create_dir_all(dir.join("assets"))?;
        for image in fs::read_dir(backup.join("assets"))? {
            let image = image?;
            fs::copy(image.path(), dir.join("assets").join(image.file_name()))?;
        }
        fs::copy(backup.join("world.db"), dir.join("world.db"))?;
        let mut store = Store::open(dir, device_name, clock)?;
        let new_id = model::new_id();
        store.atomically(|s| {
            // Changes that were never sent now belong to the new device.
            s.db.execute(
                "UPDATE change SET device = ?1, batch = NULL WHERE device = ?2 AND
                 (batch IS NULL OR batch IN (SELECT seq FROM batch WHERE device = ?2 AND NOT sent))",
                [&new_id, &s.device],
            )?;
            s.db.execute(
                "DELETE FROM batch WHERE device = ?1 AND NOT sent",
                [&s.device],
            )?;
            s.db.execute(
                "DELETE FROM meta WHERE key IN ('status', 'received_by_all', 'must_send')",
                [],
            )?;
            s.set_meta("device", &new_id)
        })?;
        store.device = new_id;
        Ok(store)
    }

    /// Keeps the database as an earlier version of the application left it.
    pub(crate) fn backup_before_upgrade(&self, version: u32) -> Result<()> {
        let now = self.clock.now();
        let dir = self.backups().join(format!("{BEFORE_UPGRADE}{now:015}"));
        if self.backups().exists() && !dir.exists() {
            fs::create_dir_all(&dir)?;
            fs::write(dir.join("data-version.txt"), version.to_string())?;
            self.copy_database(&dir.join("world.db"))?;
        }
        Ok(())
    }

    fn copy_database(&self, to: &Path) -> Result<()> {
        self.db.execute("VACUUM INTO ?1", [to.to_string_lossy()])?;
        Ok(())
    }

    /// Reads the backup back and compares it with the current data.
    fn check_backup(&self, dir: &Path) -> Result<()> {
        let bad = |what: &str| Error::Damaged(format!("backup: {what}"));
        let db = Connection::open(dir.join("world.db"))?;
        let ok: String = db.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
        db.close().map_err(|(_, e)| e)?;
        if ok != "ok" {
            return Err(bad(&ok));
        }
        let copy = Store::open_db(&dir.join("world.db"), dir, self.clock.clone())?;
        if copy.content()? != self.content()? {
            return Err(bad("content differs"));
        }
        for image in copy.images()? {
            copy.image(&image)?;
        }
        copy.db.close().map_err(|(_, e)| e)?;
        Ok(())
    }

    /// All images in use, including those in the trash and in the history.
    fn images(&self) -> Result<BTreeSet<String>> {
        let mut query = self.db.prepare(
            "SELECT body FROM item WHERE kind IN ('map', 'political_map', 'picture', 'difference')
             UNION SELECT body FROM change WHERE kind IN ('map', 'political_map', 'picture', 'difference')",
        )?;
        let mut images = BTreeSet::new();
        for body in query.query_map([], |r| r.get::<_, String>(0))? {
            let body: Body = serde_json::from_str(&body?)?;
            images.extend(body.images().into_iter().map(String::from));
        }
        Ok(images)
    }

    fn remove_old_backups(&self) -> Result<()> {
        let oldest = self.clock.now() - KEEP_MS;
        for prefix in [THIS, OTHER, BEFORE_UPGRADE, BEFORE_RETURN] {
            for dir in self.named(prefix)? {
                let name = dir.file_name().unwrap_or_default().to_string_lossy();
                let made: Option<i64> = name[prefix.len()..].parse().ok();
                if made.is_some_and(|at| at < oldest) {
                    fs::remove_dir_all(&dir)?;
                }
            }
        }
        Ok(())
    }

    /// Backup folders whose name starts with `prefix`, oldest first.
    fn named(&self, prefix: &str) -> Result<Vec<PathBuf>> {
        let mut found = vec![];
        for entry in fs::read_dir(self.backups())? {
            let entry = entry?;
            if entry.file_name().to_string_lossy().starts_with(prefix) {
                found.push(entry.path());
            }
        }
        found.sort();
        Ok(found)
    }
}
