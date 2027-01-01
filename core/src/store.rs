//! Local storage: one SQLite database per computer, image files beside it.

use crate::combat::MOST;
use crate::model::{self, Body, Id, Item, Month, PIN_RANGE, Week};
use crate::sync::SHORTEN_AT;
use crate::timeline::check_dates;
use crate::undo::Watch;
use crate::{DATA_VERSION, Error, KEEP_MS, Result, index, upgrade};
use rusqlite::{Connection, OptionalExtension, Row, params};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

/// The computer's own clock, which may be wrong.
pub trait Clock: Send + Sync {
    fn now(&self) -> i64;
}

pub struct SystemClock;

impl Clock for SystemClock {
    fn now(&self) -> i64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_millis() as i64)
    }
}

pub struct Store {
    pub(crate) db: Connection,
    pub(crate) dir: PathBuf,
    pub(crate) clock: Arc<dyn Clock>,
    pub(crate) device: String,
    pub(crate) shorten_at: usize,
    /// Set while it is watched what somebody writes.
    pub(crate) watch: Option<Watch>,
}

const MINUTE: i64 = 60_000;
/// Automatic saves become one entry of the history until the user pauses this
/// long, or has been writing for `LONGEST_SITTING`.
const PAUSE: i64 = 10 * MINUTE;
const LONGEST_SITTING: i64 = 60 * MINUTE;
/// For the database, while another connection writes. A first download of a very
/// large world on a slow disk takes some tens of seconds.
const LONGEST_WAIT: Duration = Duration::from_secs(120);

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- The current state. `n` is explicit because VACUUM may renumber hidden row
-- numbers, and other tables refer to them.
CREATE TABLE IF NOT EXISTS item (
    n INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    parent TEXT,
    body TEXT NOT NULL,
    deleted INTEGER NOT NULL,
    at INTEGER NOT NULL,
    device TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS item_kind ON item (kind);
-- With the kind, since a world is the parent of thousands of records and of
-- only a few campaigns.
DROP INDEX IF EXISTS item_parent;
CREATE INDEX IF NOT EXISTS item_parent_kind ON item (parent, kind, n);

-- Every change, own and received, in the order it was applied here.
-- `batch` is empty until the change is packed for sending. `typing` holds the
-- start of the sitting, on changes the editor saved by itself.
CREATE TABLE IF NOT EXISTS change (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    item TEXT NOT NULL,
    kind TEXT NOT NULL,
    body TEXT NOT NULL,
    deleted INTEGER NOT NULL,
    at INTEGER NOT NULL,
    clock_fixed INTEGER NOT NULL,
    device TEXT NOT NULL,
    batch INTEGER,
    typing INTEGER
);
CREATE INDEX IF NOT EXISTS change_item ON change (item, n);
CREATE INDEX IF NOT EXISTS change_batch ON change (device, batch);

-- Packed groups of changes. `seen` says what the sender already had.
CREATE TABLE IF NOT EXISTS batch (
    device TEXT NOT NULL,
    seq INTEGER NOT NULL,
    seen TEXT NOT NULL,
    sent INTEGER NOT NULL,
    PRIMARY KEY (device, seq)
);
";

impl Store {
    pub fn open(dir: &Path, device_name: &str, clock: Arc<dyn Clock>) -> Result<Store> {
        fs::create_dir_all(dir.join("assets"))?;
        fs::create_dir_all(dir.join("backups"))?;
        let mut store = Store::open_db(&dir.join("world.db"), dir, clock)?;
        if store.device.is_empty() {
            store.device = model::new_id();
            store.set_meta("device", &store.device)?;
        }
        store.set_meta("device_name", device_name)?;
        Ok(store)
    }

    /// Opens a database and brings it up to the current data version. A copy of
    /// an older one is put with the backups first.
    pub(crate) fn open_db(file: &Path, dir: &Path, clock: Arc<dyn Clock>) -> Result<Store> {
        let db = Connection::open(file)?;
        // The window and the synchronization each have a connection, and one
        // waits while the other writes.
        db.busy_timeout(LONGEST_WAIT)?;
        let version: u32 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if version > DATA_VERSION {
            return Err(Error::UpdateRequired { needed: version });
        }
        // Every finished change is on disk before the user sees it as saved.
        db.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;")?;
        let mut store = Store {
            db,
            dir: dir.to_path_buf(),
            clock,
            device: String::new(),
            shorten_at: SHORTEN_AT,
            watch: None,
        };
        if version > 0 && version < DATA_VERSION {
            store.backup_before_upgrade(version)?;
        }
        store.atomically(|s| {
            s.db.execute_batch(SCHEMA)?;
            if version > 0 {
                upgrade::database(&s.db, version)?;
            }
            s.db.pragma_update(None, "user_version", DATA_VERSION)?;
            Ok(())
        })?;
        store.prepare_index()?;
        store.device = store.meta("device")?.unwrap_or_default();
        Ok(store)
    }

    /// For tests that save tens of thousands of times: stops waiting until each
    /// change is on disk. A power cut could then lose the latest changes.
    pub fn do_not_wait_for_disk(&self) -> Result<()> {
        self.db.execute_batch("PRAGMA synchronous = OFF")?;
        Ok(())
    }

    /// For tests: shortens the cloud folder at another number of old files.
    pub fn shorten_at(&mut self, files: usize) {
        self.shorten_at = files;
    }

    pub fn device_id(&self) -> &str {
        &self.device
    }

    pub fn device_name(&self) -> Result<String> {
        Ok(self.meta("device_name")?.unwrap_or_default())
    }

    pub(crate) fn meta(&self, key: &str) -> Result<Option<String>> {
        Ok(self
            .db
            .query_row("SELECT value FROM meta WHERE key = ?1", [key], |r| r.get(0))
            .optional()?)
    }

    pub(crate) fn set_meta(&self, key: &str, value: &str) -> Result<()> {
        self.db.execute(
            "INSERT INTO meta VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2",
            [key, value],
        )?;
        Ok(())
    }

    /// Runs `work` completely or not at all, also if the computer loses power.
    pub fn atomically<T>(&mut self, work: impl FnOnce(&mut Store) -> Result<T>) -> Result<T> {
        if !self.db.is_autocommit() {
            return work(self);
        }
        self.db.execute_batch("BEGIN IMMEDIATE")?;
        match work(self) {
            Ok(value) => {
                self.db.execute_batch("COMMIT")?;
                Ok(value)
            }
            Err(e) => {
                self.db.execute_batch("ROLLBACK")?;
                Err(e)
            }
        }
    }

    /// Tells what `work` would do, without doing it: nothing it writes stays.
    pub fn tried<T>(&mut self, work: impl FnOnce(&mut Store) -> Result<T>) -> Result<T> {
        if !self.db.is_autocommit() {
            return Err(Error::NotAllowed("something is being written".into()));
        }
        self.db.execute_batch("BEGIN IMMEDIATE")?;
        let result = work(self);
        self.db.execute_batch("ROLLBACK")?;
        result
    }

    /// Reads everything in `work` from one moment, whatever is written meanwhile.
    pub fn at_one_moment<T>(&self, work: impl FnOnce(&Store) -> Result<T>) -> Result<T> {
        if !self.db.is_autocommit() {
            return work(self);
        }
        let moment = self.db.unchecked_transaction()?;
        let result = work(self);
        moment.rollback()?;
        result
    }

    /// New changes stand in a log next to the database. After this, a change made
    /// here never stops to bring that log in; somebody else has to call
    /// [`Store::bring_in_the_log`] now and then.
    pub fn leave_the_log(&self) -> Result<()> {
        self.db.pragma_update(None, "wal_autocheckpoint", 0)?;
        Ok(())
    }

    /// Brings the log of changes into the database, as far as possible without
    /// anybody waiting for it.
    pub fn bring_in_the_log(&self) -> Result<()> {
        self.db
            .query_row("PRAGMA wal_checkpoint(PASSIVE)", [], |_| Ok(()))?;
        Ok(())
    }

    /// The version another computer requires, if this one is too old to write.
    pub fn needs_update(&self) -> Result<Option<u32>> {
        Ok(self
            .meta("needs_version")?
            .and_then(|v| v.parse().ok())
            .filter(|v| *v > DATA_VERSION))
    }

    // ---- writing -------------------------------------------------------

    pub fn put(&mut self, id: &str, body: &Body) -> Result<()> {
        self.check(id, body)?;
        self.write(id, body, false)
    }

    pub fn add(&mut self, body: Body) -> Result<Id> {
        let id = model::new_id();
        self.put(&id, &body)?;
        Ok(id)
    }

    /// Saves what the editor sends while the user is typing. The saves of one
    /// sitting become one entry of the history. What was there before the
    /// sitting always keeps its own entry.
    pub fn put_while_typing(&mut self, id: &str, body: &Body) -> Result<()> {
        self.check(id, body)?;
        self.atomically(|s| {
            let now = s.clock.now();
            if s.is_current(id, body, false)? {
                return Ok(());
            }
            let last: Option<(i64, Option<i64>, i64)> =
                s.db.prepare_cached(
                    "SELECT n, typing, at FROM change WHERE item = ?1 AND n =
                       (SELECT max(n) FROM change WHERE item = ?1)
                     AND device = ?2 AND batch IS NULL AND NOT clock_fixed",
                )?
                .query_row([id, &s.device], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .optional()?;
            let began = match last {
                Some((n, Some(began), at))
                    if (at..at + PAUSE).contains(&now) && now < began + LONGEST_SITTING =>
                {
                    // Replaced instead of updated, so that it gets a new number
                    // and an open sync question notices that something changed.
                    s.db.execute("DELETE FROM change WHERE n = ?1", [n])?;
                    began
                }
                _ => now,
            };
            s.write_at(id, body, false, now, false)?;
            if let Some(watch) = &mut s.watch {
                watch.typed += 1;
            }
            s.db.execute(
                "UPDATE change SET typing = ?2 WHERE item = ?1 AND n =
                   (SELECT max(n) FROM change WHERE item = ?1)",
                params![id, began],
            )?;
            Ok(())
        })
    }

    /// Moves an item to the trash. What refers to it stays, so that restoring
    /// brings back its links, pins and campaign notes too.
    ///
    /// That holds for a whole world or campaign as well. While a campaign is in
    /// the trash, [`View`](crate::View) shows nothing of it in its world but what
    /// became part of the world.
    pub fn delete(&mut self, id: &str) -> Result<()> {
        let item = self.get(id)?;
        self.write(id, &item.body, true)
    }

    pub fn restore_from_trash(&mut self, id: &str) -> Result<()> {
        let item = self.get_any(id)?.ok_or(Error::NotFound(id.into()))?;
        self.write(id, &item.body, false)
    }

    /// What the trash shows, newest first.
    pub fn trash(&self) -> Result<Vec<Item>> {
        self.items(
            "SELECT id, body, deleted, at, device FROM item WHERE deleted ORDER BY at DESC, id",
            &[],
        )
    }

    pub(crate) fn write(&mut self, id: &str, body: &Body, deleted: bool) -> Result<()> {
        self.atomically(|s| {
            if s.is_current(id, body, deleted)? {
                return Ok(());
            }
            let at = s.clock.now();
            s.write_at(id, body, deleted, at, false)
        })
    }

    /// The time, as far as known without the mistake of this computer's clock.
    pub(crate) fn corrected_now(&self) -> Result<i64> {
        let offset = self.meta("clock_offset")?;
        Ok(self.clock.now() + offset.and_then(|o| o.parse().ok()).unwrap_or(0))
    }

    fn is_current(&self, id: &str, body: &Body, deleted: bool) -> Result<bool> {
        Ok(self
            .get_any(id)?
            .is_some_and(|i| i.body == *body && i.deleted == deleted))
    }

    pub(crate) fn write_at(
        &mut self,
        id: &str,
        body: &Body,
        deleted: bool,
        at: i64,
        clock_fixed: bool,
    ) -> Result<()> {
        if let Some(needed) = self.needs_update()? {
            return Err(Error::UpdateRequired { needed });
        }
        let item = Item {
            id: id.into(),
            body: body.clone(),
            deleted,
            at,
            device: self.device.clone(),
        };
        self.atomically(|s| s.record_change(&item, None, clock_fixed))
    }

    /// Adds a change to the log and makes it the current state.
    pub(crate) fn record_change(
        &mut self,
        item: &Item,
        batch: Option<i64>,
        clock_fixed: bool,
    ) -> Result<()> {
        self.note_before(&item.id)?;
        let body = serde_json::to_string(&item.body)?;
        let kind = item.body.kind();
        self.db
            .prepare_cached(
                "INSERT INTO change (item, kind, body, deleted, at, clock_fixed, device, batch)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8)",
            )?
            .execute(params![
                item.id,
                kind,
                body,
                item.deleted,
                item.at,
                clock_fixed,
                item.device,
                batch
            ])?;
        let parent = item.body.refs().first().map(|(id, _)| (*id).clone());
        let n: i64 = self
            .db
            .prepare_cached(
                "INSERT INTO item (id, kind, parent, body, deleted, at, device)
                 VALUES (?1,?2,?3,?4,?5,?6,?7) ON CONFLICT (id) DO UPDATE SET
                 kind=?2, parent=?3, body=?4, deleted=?5, at=?6, device=?7 RETURNING n",
            )?
            .query_row(
                params![
                    item.id,
                    kind,
                    parent,
                    body,
                    item.deleted,
                    item.at,
                    item.device
                ],
                |r| r.get(0),
            )?;
        index::update(&self.db, n, item)
    }

    /// Refuses data that could not be shown later. Only for what is written
    /// here: what another computer sent was checked there.
    pub(crate) fn check(&self, id: &str, body: &Body) -> Result<()> {
        let no = |why: &str| Err(Error::NotAllowed(why.into()));
        if let Some(old) = self.get_any(id)?
            && old.body.kind() != body.kind()
        {
            return no("an item cannot become another kind of item");
        }
        if let Some(Item {
            body: Body::Campaign { world, mode, .. },
            ..
        }) = self.get_any(id)?
            && !matches!(body, Body::Campaign { world: w, mode: m, .. } if *w == world && *m == mode)
        {
            return no("the world and the mode of a campaign stay as they were chosen");
        }
        for (target, kind) in body.refs() {
            match self.get_any(target)? {
                Some(item) if item.body.kind() == kind => {}
                _ => return Err(Error::NotFound(format!("{kind} {target}"))),
            }
        }
        for image in body.images() {
            if !self.has_image(image) {
                return Err(Error::NotFound(format!("image {image}")));
            }
        }
        match body {
            Body::World { name }
            | Body::Category { name, .. }
            | Body::Relation { name, .. }
            | Body::Template { name, .. }
            | Body::Field { name, .. }
            | Body::Campaign { name, .. }
            | Body::Record { name, .. }
            | Body::Name { name, .. }
            | Body::PoliticalMap { name, .. }
            | Body::Creature { name, .. }
            | Body::RandomTable { name, .. }
            | Body::Combat { name, .. }
            | Body::Step { name, .. }
                if name.trim().is_empty() =>
            {
                no("a name is needed")
            }
            Body::Creature {
                armor,
                hp,
                initiative,
                ..
            } if [armor, hp]
                .into_iter()
                .flatten()
                .any(|n| !(0..=MOST).contains(n))
                || initiative.is_some_and(|n| n.abs() > MOST) =>
            {
                no("this number is too large or too small")
            }
            Body::Calendar { months, week, .. } => {
                check_months(months)?;
                check_week(week)
            }
            Body::Today { date, .. } => crate::today::check_today(date),
            Body::Event { .. } | Body::Section { .. } | Body::Name { .. } | Body::Link { .. } => {
                check_dates(body)
            }
            Body::Pin { x, y, .. } if *x > PIN_RANGE || *y > PIN_RANGE => {
                no("a pin must be on the map")
            }
            Body::Party { x, y, .. } if *x > PIN_RANGE || *y > PIN_RANGE => {
                no("the party must be on the map")
            }
            Body::Road { from, to, .. } if from == to => no("a road needs two pins"),
            Body::Road { points, joints, .. }
                if !(2..=model::LONGEST_ROAD).contains(&points.len())
                    || joints.iter().flatten().count() > model::MOST_JOINTS
                    || points
                        .iter()
                        .chain(joints.iter().flatten())
                        .flatten()
                        .any(|n| *n > PIN_RANGE) =>
            {
                no("a road must be on the map")
            }
            Body::Road { map, from, to, .. } => {
                for pin in [from, to] {
                    if !matches!(self.get_any(pin)?.map(|p| p.body), Some(Body::Pin { map: of, .. }) if of == *map)
                    {
                        return no("a road joins pins of its own map");
                    }
                }
                Ok(())
            }
            Body::Stop { session, .. } if self.children("session", session)?.is_empty() => {
                no("only a session has stops")
            }
            Body::Step { session, .. }
            | Body::Card { session, .. }
            | Body::Happening { session, .. }
                if self.children("session", session)?.is_empty() =>
            {
                no("only a session has a plan")
            }
            Body::Step { level, .. } if *level > model::DEEPEST_STEP => {
                no("a step cannot stand that deep")
            }
            Body::Card {
                name,
                record: None,
                combat: None,
                ..
            } if name.trim().is_empty() => no("a name is needed"),
            Body::Happening { text, .. } if text.trim().is_empty() => no("a text is needed"),
            Body::Card {
                session,
                step: Some(step),
                ..
            }
            | Body::Happening {
                session,
                step: Some(step),
                ..
            } if !matches!(self.get_any(step)?.map(|s| s.body), Some(Body::Step { session: of, .. }) if of == *session) => {
                no("the step is of another session")
            }
            Body::Secret {
                learned_in: Some(session),
                ..
            } if self.children("session", session)?.is_empty() => {
                no("a secret is learned in a session")
            }
            Body::Difference {
                change: model::Change::Instead(instead),
                world_version,
                ..
            } if instead.kind() != world_version.kind() => {
                no("a campaign's version must be of the same kind")
            }
            _ => Ok(()),
        }
    }

    // ---- reading -------------------------------------------------------

    /// Differs from an earlier answer if anything was written since, by this
    /// or by another connection to the same database.
    pub fn revision(&self) -> Result<(i64, u64)> {
        let others = self.db.query_row("PRAGMA data_version", [], |r| r.get(0))?;
        Ok((others, self.db.total_changes()))
    }

    /// The item, unless it is in the trash.
    pub fn get(&self, id: &str) -> Result<Item> {
        self.get_any(id)?
            .filter(|i| !i.deleted)
            .ok_or(Error::NotFound(id.into()))
    }

    pub fn get_any(&self, id: &str) -> Result<Option<Item>> {
        self.db
            .prepare_cached("SELECT id, body, deleted, at, device FROM item WHERE id = ?1")?
            .query_row([id], item_row)
            .optional()?
            .transpose()
    }

    /// Everything that is not in the trash, of one kind (`"record"`, …).
    pub fn all(&self, kind: &str) -> Result<Vec<Item>> {
        self.items(
            "SELECT id, body, deleted, at, device FROM item WHERE kind = ?1 AND NOT deleted ORDER BY id",
            &[&kind],
        )
    }

    /// Items of a kind that belong to `parent`, for example a record's
    /// sections, in the order they were made.
    pub fn children(&self, kind: &str, parent: &str) -> Result<Vec<Item>> {
        self.items(
            "SELECT id, body, deleted, at, device FROM item
             WHERE parent = ?2 AND kind = ?1 AND NOT deleted ORDER BY n",
            &[&kind, &parent],
        )
    }

    pub(crate) fn items(&self, sql: &str, args: &[&dyn rusqlite::ToSql]) -> Result<Vec<Item>> {
        let mut query = self.db.prepare_cached(sql)?;
        let rows = query.query_map(args, item_row)?;
        rows.map(|r| r?).collect()
    }

    /// Earlier versions of an item, newest first, for the last 30 days.
    pub fn history(&self, id: &str) -> Result<Vec<Item>> {
        self.items(
            "SELECT item, body, deleted, at, device FROM change WHERE item = ?1 AND at >= ?2 ORDER BY n DESC",
            &[&id, &(self.clock.now() - KEEP_MS)],
        )
    }

    /// Makes an earlier version current again. It is a new change, so it
    /// reaches the other computer like any other edit.
    pub fn go_back_to(&mut self, version: &Item) -> Result<()> {
        self.write(&version.id, &version.body, version.deleted)
    }

    /// Everything there is, the trash included, for comparing two computers.
    pub fn content(&self) -> Result<Vec<(Id, Body, bool)>> {
        let items = self.items(
            "SELECT id, body, deleted, at, device FROM item ORDER BY id",
            &[],
        )?;
        Ok(items
            .into_iter()
            .map(|i| (i.id, i.body, i.deleted))
            .collect())
    }

    // ---- images ----------------------------------------------------------

    /// Stores an image and returns its name. Images are named after their
    /// content, so a file never changes and a damaged one is noticed.
    pub fn save_image(&self, bytes: &[u8]) -> Result<String> {
        let name = model::sha256(bytes);
        let file = self.dir.join("assets").join(&name);
        // One that was damaged since is replaced.
        if !fs::read(&file).is_ok_and(|there| there == bytes) {
            write_whole_file(&file, bytes)?;
        }
        Ok(name)
    }

    pub fn image(&self, name: &str) -> Result<Vec<u8>> {
        let bytes = fs::read(self.dir.join("assets").join(name))?;
        if model::sha256(&bytes) != name {
            return Err(Error::Damaged(format!("image {name}")));
        }
        Ok(bytes)
    }

    pub(crate) fn has_image(&self, name: &str) -> bool {
        self.dir.join("assets").join(name).exists()
    }
}

fn check_months(months: &[Month]) -> Result<()> {
    if months.is_empty() || months.len() > 1000 || months.iter().any(|m| m.days == 0) {
        return Err(Error::NotAllowed(
            "a calendar needs at least one month, and every month a day".into(),
        ));
    }
    Ok(())
}

fn check_week(week: &Week) -> Result<()> {
    let known = week.days.is_empty() && week.first == 0;
    if !known && usize::from(week.first) >= week.days.len()
        || week.days.len() > 100
        || week.days.iter().any(|d| d.trim().is_empty())
    {
        return Err(Error::NotAllowed("every weekday needs a name".into()));
    }
    Ok(())
}

/// Writes beside the target first, so a half-written file never has its name.
pub(crate) fn write_whole_file(file: &Path, bytes: &[u8]) -> Result<()> {
    let part = file.with_extension(format!("{}.part", model::new_id()));
    let mut out = fs::File::create(&part)?;
    std::io::Write::write_all(&mut out, bytes)?;
    out.sync_all()?;
    drop(out);
    fs::rename(&part, file)?;
    Ok(())
}

fn item_row(row: &Row) -> rusqlite::Result<Result<Item>> {
    let body: String = row.get(1)?;
    let (id, deleted, at, device) = (row.get(0)?, row.get(2)?, row.get(3)?, row.get(4)?);
    Ok(serde_json::from_str(&body)
        .map(|body| Item {
            id,
            body,
            deleted,
            at,
            device,
        })
        .map_err(Error::from))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A world is the parent of thousands of records. Looking for its few
    /// campaigns must not read them all, which made proposals take seconds.
    #[test]
    fn one_kind_of_a_large_world_is_found_without_reading_the_rest() {
        let dir = tempfile::tempdir().unwrap();
        // As a version before 0.37.0 left it.
        drop(Store::open(dir.path(), "PC", Arc::new(crate::SystemClock)).unwrap());
        let old = Connection::open(dir.path().join("world.db")).unwrap();
        old.execute_batch(
            "DROP INDEX item_parent_kind; CREATE INDEX item_parent ON item (parent);",
        )
        .unwrap();
        drop(old);
        let store = Store::open(dir.path(), "PC", Arc::new(crate::SystemClock)).unwrap();
        let plan: String = store
            .db
            .query_row(
                "EXPLAIN QUERY PLAN SELECT id FROM item
                 WHERE parent = ?2 AND kind = ?1 AND NOT deleted ORDER BY n",
                ["campaign", "a world"],
                |row| row.get("detail"),
            )
            .unwrap();
        assert!(
            plan.contains("item_parent_kind (parent=? AND kind=?)"),
            "{plan}"
        );
    }
}
