//! Local storage: one SQLite database per computer, image files beside it.

use crate::model::{self, Body, Id, Item, Truth, Visibility, Writing};
use crate::{DATA_VERSION, Error, KEEP_MS, Result, search};
use rusqlite::{Connection, OptionalExtension, Row, params};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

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
}

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- The current state. `n` is explicit because VACUUM may renumber hidden row
-- numbers, and the search index refers to them.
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
CREATE INDEX IF NOT EXISTS item_parent ON item (parent);

-- Every change, own and received, in the order it was applied here.
-- `batch` is empty until the change is packed for sending.
CREATE TABLE IF NOT EXISTS change (
    n INTEGER PRIMARY KEY AUTOINCREMENT,
    item TEXT NOT NULL,
    body TEXT NOT NULL,
    deleted INTEGER NOT NULL,
    at INTEGER NOT NULL,
    clock_fixed INTEGER NOT NULL,
    device TEXT NOT NULL,
    batch INTEGER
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

CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(words, tokenize = 'unicode61 remove_diacritics 0');
CREATE TABLE IF NOT EXISTS word (word TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS stem (stem TEXT, word TEXT, PRIMARY KEY (stem, word)) WITHOUT ROWID;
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

    pub(crate) fn open_db(file: &Path, dir: &Path, clock: Arc<dyn Clock>) -> Result<Store> {
        let db = Connection::open(file)?;
        let version: u32 = db.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        if version > DATA_VERSION {
            return Err(Error::UpdateRequired { needed: version });
        }
        // Every finished change is on disk before the user sees it as saved.
        db.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;")?;
        db.execute_batch(SCHEMA)?;
        db.pragma_update(None, "user_version", DATA_VERSION)?;
        let mut store = Store {
            db,
            dir: dir.to_path_buf(),
            clock,
            device: String::new(),
        };
        store.device = store.meta("device")?.unwrap_or_default();
        Ok(store)
    }

    /// For tests that save tens of thousands of times: stops waiting until each
    /// change is on disk. A power cut could then lose the latest changes.
    pub fn do_not_wait_for_disk(&self) -> Result<()> {
        self.db.execute_batch("PRAGMA synchronous = OFF")?;
        Ok(())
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

    /// The version another computer requires, if this one is too old to write.
    pub fn needs_update(&self) -> Result<Option<u32>> {
        Ok(self
            .meta("needs_version")?
            .and_then(|v| v.parse().ok())
            .filter(|v| *v > DATA_VERSION))
    }

    // ---- writing -------------------------------------------------------

    pub fn put(&mut self, id: &str, body: &Body) -> Result<()> {
        self.write(id, body, false)
    }

    pub fn add(&mut self, body: Body) -> Result<Id> {
        let id = model::new_id();
        self.put(&id, &body)?;
        Ok(id)
    }

    /// Moves an item to the trash. What refers to it stays, so that restoring
    /// brings back its links, pins and campaign notes too.
    pub fn delete(&mut self, id: &str) -> Result<()> {
        let item = self.get(id)?;
        self.write(id, &item.body, true)
    }

    pub fn restore_from_trash(&mut self, id: &str) -> Result<()> {
        let item = self.get_any(id)?.ok_or(Error::NotFound(id.into()))?;
        self.write(id, &item.body, false)
    }

    pub(crate) fn write(&mut self, id: &str, body: &Body, deleted: bool) -> Result<()> {
        self.atomically(|s| {
            let at = s.clock.now();
            s.write_at(id, body, deleted, at, false)
        })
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
        let body = serde_json::to_string(&item.body)?;
        self.db.prepare_cached(
            "INSERT INTO change (item, body, deleted, at, clock_fixed, device, batch) VALUES (?1,?2,?3,?4,?5,?6,?7)",
        )?
        .execute(params![item.id, body, item.deleted, item.at, clock_fixed, item.device, batch])?;
        let kind: serde_json::Value = serde_json::from_str(&body)?;
        let n: i64 = self.db.prepare_cached(
            "INSERT INTO item (id, kind, parent, body, deleted, at, device) VALUES (?1,?2,?3,?4,?5,?6,?7)
             ON CONFLICT (id) DO UPDATE SET kind=?2, parent=?3, body=?4, deleted=?5, at=?6, device=?7
             RETURNING n",
        )?
        .query_row(
            params![item.id, kind["kind"].as_str(), parent(&item.body), body, item.deleted, item.at, item.device],
            |r| r.get(0),
        )?;
        search::index(&self.db, n, item)
    }

    // ---- reading -------------------------------------------------------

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

    /// Items of a kind that belong to `parent`, for example a record's sections.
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

    /// Everything visible to the user, for comparing two computers.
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

    // ---- shortcuts for common items --------------------------------------

    pub fn add_world(&mut self, name: &str) -> Result<Id> {
        self.add(Body::World { name: name.into() })
    }

    pub fn add_record(&mut self, world: &str, name: &str) -> Result<Id> {
        self.add(Body::Record {
            world: world.into(),
            name: name.into(),
            campaign: None,
            canon: true,
            copy_of: None,
        })
    }

    pub fn add_section(&mut self, record: &str, title: &str, text: &str) -> Result<Id> {
        self.add(Body::Section {
            record: record.into(),
            title: title.into(),
            text: text.into(),
            visibility: Visibility::default(),
            truth: Truth::default(),
            writing: Writing::default(),
        })
    }

    pub fn set_text(&mut self, section: &str, new_text: &str) -> Result<()> {
        let mut body = self.get(section)?.body;
        match &mut body {
            Body::Section { text, .. } => *text = new_text.into(),
            _ => return Err(Error::NotFound(format!("section {section}"))),
        }
        self.put(section, &body)
    }

    pub fn set_visibility(&mut self, section: &str, to: Visibility) -> Result<()> {
        let mut body = self.get(section)?.body;
        match &mut body {
            Body::Section { visibility, .. } => *visibility = to,
            _ => return Err(Error::NotFound(format!("section {section}"))),
        }
        self.put(section, &body)
    }

    pub fn text(&self, section: &str) -> Result<String> {
        match self.get(section)?.body {
            Body::Section { text, .. } => Ok(text),
            _ => Err(Error::NotFound(format!("section {section}"))),
        }
    }

    pub fn set_category(&mut self, record: &str, category: &str, member: bool) -> Result<()> {
        let body = Body::Membership {
            record: record.into(),
            category: category.into(),
        };
        self.write(
            &model::id_for("membership", record, category),
            &body,
            !member,
        )
    }

    pub fn add_map(&mut self, world: &str, name: &str, image: &[u8]) -> Result<Id> {
        let image = self.save_image(image)?;
        self.add(Body::Map {
            world: world.into(),
            name: name.into(),
            image,
        })
    }

    // ---- images ----------------------------------------------------------

    /// Images are named after their content, so a file never changes and a
    /// damaged one is noticed.
    pub(crate) fn save_image(&self, bytes: &[u8]) -> Result<String> {
        let name = model::sha256(bytes);
        let file = self.dir.join("assets").join(&name);
        if !file.exists() {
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

fn parent(body: &Body) -> Option<&Id> {
    match body {
        // Listed by campaign, not by section.
        Body::Difference { campaign, .. } => Some(campaign),
        _ => body.refs().first().copied(),
    }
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
