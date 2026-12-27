//! Two-way synchronization.
//!
//! Each computer uploads its changes as numbered batches and reads the other's.
//! A batch says which batches its sender already had (`seen`). That, and not a
//! clock, decides whether two computers changed things without knowing of each
//! other. Clocks are used only to find the newest text inside a merge.
//!
//! It is made for two computers in use. A third may join (a replacement,
//! for example) and receives everything, but if the first two still have an
//! open question between them it waits for the answer.
//!
//! The user can keep writing meanwhile, through another [`Store`] of the same
//! folder. No step here holds the database while it waits for the network. Only
//! one synchronization may run at a time.

use crate::model::{Body, Home, Id, Item, Standing};
use crate::store::Store;
use crate::transport::{FileKind, Transport};
use crate::{DATA_VERSION, DAY_MS, Error, KEEP_MS, Result, model, upgrade};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};

/// Highest batch number known, per device.
type Seen = BTreeMap<String, i64>;

/// Batches that every computer has are replaced by a snapshot when there are
/// this many.
pub(crate) const SHORTEN_AT: usize = 200;
/// A file that is missing longer than this was removed. Before that, the list
/// is probably only late.
const MISSING_MS: i64 = 10 * 60 * 1000;

/// The content of a batch file. A snapshot is one too: its changes are the
/// current state of every item, and it replaces all batches in `seen` together
/// with its sender's own up to `seq`.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Batch {
    data_version: u32,
    device: String,
    device_name: String,
    seq: i64,
    seen: Seen,
    changes: Vec<Change>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Change {
    item: Id,
    body: Body,
    deleted: bool,
    at: i64,
    /// Who wrote it, if not the sender of the file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    device: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Status {
    data_version: u32,
    device: String,
    device_name: String,
    seen: Seen,
}

/// Read before anything else, because the rest may be unknown to this version.
#[derive(Deserialize)]
struct VersionOnly {
    data_version: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Choice {
    /// Continue with this computer's version.
    ThisComputer,
    /// Continue with the other computer's version.
    OtherComputer,
    Merge,
}

/// One line of the choice screen.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Side {
    pub device_name: String,
    pub last_update: i64,
    pub changed_items: usize,
}

/// Both computers changed something while offline.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Question {
    pub this: Side,
    pub other: Side,
    /// Items changed differently on both.
    pub changed_on_both: Vec<Id>,
    /// Identifies the situation the user was asked about.
    situation: String,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Outcome {
    Done {
        sent: usize,
        received: usize,
    },
    /// Nothing was changed or sent. Call [`Store::answer`] with the choice.
    Ask(Box<Question>),
    /// Two other computers have an open question; it must be answered there.
    WaitForOthers,
}

/// One that takes part in the synchronization.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Computer {
    pub id: String,
    pub name: String,
    pub this: bool,
    /// Whether it has received all changes sent from this computer.
    pub has_everything: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct SyncStatus {
    /// Changes on this computer that have not been sent.
    pub unsent: usize,
    /// Whether every other computer has received all of this one's changes.
    /// Then it is safe to switch computers.
    pub others_have_everything: bool,
}

/// An item as one side has it.
#[derive(Debug, Clone)]
struct Version {
    body: Body,
    deleted: bool,
    at: i64,
    device: String,
}

impl Batch {
    /// Unlike a batch, a computer can write several with the same number, each
    /// with more from the others. A new one never takes the place of an old one.
    fn snapshot_name(&self) -> String {
        let mut seen = self.seen.clone();
        seen.insert(self.device.clone(), self.seq);
        let total: i64 = seen.values().sum();
        format!("{}_{total:08}", file_name(&self.device, self.seq))
    }

    /// The text with its checksum in front.
    fn to_file(&self) -> Result<Vec<u8>> {
        let json = serde_json::to_string(self)?;
        Ok(format!("{}\n{json}", model::sha256(json.as_bytes())).into_bytes())
    }
}

impl Version {
    fn same_as(&self, other: &Version) -> bool {
        self.body == other.body && self.deleted == other.deleted
    }
}

fn same(a: &Option<Version>, b: &Option<Version>) -> bool {
    match (a, b) {
        (Some(a), Some(b)) => a.same_as(b),
        // An item that was made and thrown away is as good as never made.
        (Some(v), None) | (None, Some(v)) => v.deleted,
        (None, None) => true,
    }
}

/// One item touched since the computers last agreed.
struct Touched {
    id: Id,
    base: Option<Version>,
    mine: Option<Version>,
    theirs: Option<Version>,
    touched_here: bool,
    touched_there: bool,
}

impl Touched {
    fn changed_here(&self) -> bool {
        !same(&self.base, &self.mine)
    }
    fn changed_there(&self) -> bool {
        !same(&self.base, &self.theirs)
    }
    fn conflicts(&self) -> bool {
        self.changed_here() && self.changed_there() && !same(&self.mine, &self.theirs)
    }
}

impl Store {
    /// Sends and receives changes. Asks when both sides changed.
    pub fn sync(&mut self, cloud: &dyn Transport) -> Result<Outcome> {
        self.sync_with(cloud, None)
    }

    /// Continues a synchronization that returned [`Outcome::Ask`]. If anything
    /// changed since the question was shown, it is asked again.
    pub fn answer(
        &mut self,
        cloud: &dyn Transport,
        question: &Question,
        choice: Choice,
    ) -> Result<Outcome> {
        self.sync_with(cloud, Some((question, choice)))
    }

    fn sync_with(
        &mut self,
        cloud: &dyn Transport,
        answer: Option<(&Question, Choice)>,
    ) -> Result<Outcome> {
        crate::diag("begin");
        self.fix_clock(cloud.server_time()?)?;
        crate::diag("clock");
        let sent_before = self.last_sent()?;
        let statuses = self.read_statuses(cloud)?;
        let listed = numbered(cloud.list(FileKind::Batch)?);
        let incoming = self.download(cloud, &listed, &statuses)?;
        crate::diag("download");
        if self.others_disagree(&incoming, &statuses)? {
            return Ok(Outcome::WaitForOthers);
        }
        let received = incoming.iter().map(|b| b.changes.len()).sum();

        while !incoming.is_empty() {
            // Also for what was written since the synchronization began.
            self.fix_clock(self.corrected_now()?)?;
            let last_change = self.last_change()?;
            let touched = self.compare(&incoming)?;
            let both_changed = touched.iter().any(Touched::changed_here)
                && touched.iter().any(Touched::changed_there);
            let agree = touched.iter().all(|t| same(&t.mine, &t.theirs));
            let choice = if both_changed && !agree {
                let question = self.question(&touched, &incoming, last_change)?;
                match answer {
                    Some((asked, choice)) if asked.situation == question.situation => Some(choice),
                    _ => return Ok(Outcome::Ask(Box::new(question))),
                }
            } else {
                None
            };
            if choice.is_some() {
                self.backup_both_sides(|other| {
                    let last_change = other.last_change()?;
                    other.settle(
                        &incoming,
                        &touched,
                        Some(Choice::OtherComputer),
                        last_change,
                    )?;
                    Ok(())
                })?;
            }
            // If the user wrote something since, it is compared again.
            if self.settle(&incoming, &touched, choice, last_change)? {
                break;
            }
        }

        let sent = self.upload(cloud)?;
        crate::diag("upload");
        self.publish_status(cloud, &statuses)?;
        crate::diag("status");
        self.shorten(cloud, sent_before, &listed, &statuses)?;
        crate::diag("shorten");
        self.forget_old_history()?;
        crate::diag("history");
        if let Some(old) = self.meta("replaces")? {
            self.retire_computer(cloud, &old)?;
            self.db
                .execute("DELETE FROM meta WHERE key = 'replaces'", [])?;
        }
        Ok(Outcome::Done { sent, received })
    }

    pub fn sync_status(&self) -> Result<SyncStatus> {
        let unsent = self.db.query_row(
            "SELECT count(*) FROM change c LEFT JOIN batch b ON b.device = c.device AND b.seq = c.batch
             WHERE c.device = ?1 AND (c.batch IS NULL OR NOT b.sent)",
            [&self.device],
            |r| r.get::<_, i64>(0),
        )? as usize;
        let last = self.seen()?.get(&self.device).copied().unwrap_or(0);
        Ok(SyncStatus {
            unsent,
            others_have_everything: unsent == 0
                && self.received_by_all()?.is_some_and(|n| n >= last),
        })
    }

    // ---- clock and versions ----------------------------------------------

    /// Shifts the times of changes not sent yet by the difference between this
    /// computer's clock and the server's. No change can be from the future.
    fn fix_clock(&mut self, server: i64) -> Result<()> {
        let offset = server - self.clock.now();
        self.set_meta("clock_offset", &offset.to_string())?;
        self.atomically(|s| {
            s.db.execute(
                "UPDATE item SET at = min(at + ?1, ?2) WHERE id IN
                 (SELECT item FROM change c WHERE NOT clock_fixed AND n =
                    (SELECT max(n) FROM change WHERE item = c.item))",
                [offset, server],
            )?;
            s.db.execute(
                "UPDATE change SET at = min(at + ?1, ?2), clock_fixed = 1 WHERE NOT clock_fixed",
                [offset, server],
            )?;
            Ok(())
        })
    }

    /// Reads what every computer has, and notes how much of this one's work the
    /// others received.
    fn read_statuses(&self, cloud: &dyn Transport) -> Result<Vec<Status>> {
        let mut statuses = vec![];
        for device in cloud.list(FileKind::Status)? {
            let bytes = match cloud.get(FileKind::Status, &device) {
                // Just retired by another computer.
                Err(Error::NotFound(_)) => continue,
                other => other?,
            };
            self.require_version(serde_json::from_slice::<VersionOnly>(&bytes)?.data_version)?;
            statuses.push(serde_json::from_slice::<Status>(&bytes)?);
        }
        let received = statuses
            .iter()
            .filter(|s| s.device != self.device)
            .map(|s| number(&s.seen, &self.device))
            .min();
        if let Some(n) = received {
            self.set_meta("received_by_all", &n.to_string())?;
        }
        Ok(statuses)
    }

    fn require_version(&self, needed: u32) -> Result<()> {
        if needed > DATA_VERSION {
            self.set_meta("needs_version", &needed.to_string())?;
            return Err(Error::UpdateRequired { needed });
        }
        Ok(())
    }

    fn last_sent(&self) -> Result<i64> {
        Ok(self.db.query_row(
            "SELECT coalesce(max(seq), 0) FROM batch WHERE device = ?1 AND sent",
            [&self.device],
            |r| r.get(0),
        )?)
    }

    /// Highest own batch that all other computers have, if there are any.
    fn received_by_all(&self) -> Result<Option<i64>> {
        Ok(self
            .meta("received_by_all")?
            .and_then(|value| value.parse().ok()))
    }

    // ---- receiving ---------------------------------------------------------

    fn seen(&self) -> Result<Seen> {
        let mut query = self
            .db
            .prepare_cached("SELECT device, max(seq) FROM batch GROUP BY device")?;
        let rows = query.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Fetches unknown batches, in an order where each comes after those its
    /// sender had seen. A batch that arrives before an earlier one is left for
    /// next time.
    fn download(
        &self,
        cloud: &dyn Transport,
        listed: &[(String, i64)],
        statuses: &[Status],
    ) -> Result<Vec<Batch>> {
        let mut seen = self.seen()?;
        let own_last = number(&seen, &self.device);
        let known_there = statuses.iter().map(|s| number(&s.seen, &self.device));
        let there = listed.iter().filter(|(d, _)| *d == self.device);
        if known_there
            .chain(there.map(|(_, n)| *n))
            .any(|n| n > own_last)
        {
            return Err(old_copy());
        }
        let snapshot = self.needed_snapshot(cloud, &seen, listed, statuses)?;
        if let Some(snapshot) = &snapshot {
            cover(&mut seen, &snapshot.seen);
        }
        let mut waiting = vec![];
        for (device, seq) in listed {
            if *device != self.device && *seq > number(&seen, device) {
                let name = file_name(device, *seq);
                let bytes = arrived(cloud.get(FileKind::Batch, &name))?;
                waiting.push(self.open_batch(&bytes, device, *seq)?);
            }
        }
        let mut ready: Vec<Batch> = snapshot.into_iter().collect();
        while let Some(i) = waiting.iter().position(|b| {
            b.seq == seen.get(&b.device).copied().unwrap_or(0) + 1
                && b.seen
                    .iter()
                    .all(|(d, n)| *d == b.device || seen.get(d).copied().unwrap_or(0) >= *n)
        }) {
            let batch = waiting.remove(i);
            seen.insert(batch.device.clone(), batch.seq);
            ready.push(batch);
        }
        for image in ready
            .iter()
            .flat_map(|b| &b.changes)
            .flat_map(|c| c.body.images())
        {
            if !self.has_image(image) {
                let bytes = arrived(cloud.get(FileKind::Image, image))?;
                if model::sha256(&bytes) != image {
                    return Err(Error::Damaged(format!("image {image}")));
                }
                self.save_image(&bytes)?;
            }
        }
        Ok(ready)
    }

    fn open_batch(&self, bytes: &[u8], device: &str, seq: i64) -> Result<Batch> {
        let damaged = || Error::Damaged(format!("batch {seq} of {device}"));
        let text = std::str::from_utf8(bytes).map_err(|_| damaged())?;
        let (sum, json) = text.split_once('\n').ok_or_else(damaged)?;
        if model::sha256(json.as_bytes()) != sum {
            return Err(damaged());
        }
        let version = serde_json::from_str::<VersionOnly>(json)?.data_version;
        self.require_version(version)?;
        let batch: Batch = if version == DATA_VERSION {
            serde_json::from_str(json)?
        } else {
            let mut old: serde_json::Value = serde_json::from_str(json)?;
            for change in old["changes"].as_array_mut().ok_or_else(damaged)? {
                upgrade::body(&mut change["body"], version);
            }
            serde_json::from_value(old)?
        };
        if batch.device != device || batch.seq != seq {
            return Err(damaged());
        }
        Ok(batch)
    }

    /// Whether two other computers changed things without knowing of each other
    /// and nobody has settled it yet.
    fn others_disagree(&self, incoming: &[Batch], statuses: &[Status]) -> Result<bool> {
        if incoming.is_empty() {
            return Ok(false);
        }
        let mut query = self
            .db
            .prepare_cached("SELECT device, seq, seen FROM batch")?;
        let rows = query.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, String>(2)?,
            ))
        })?;
        let mut knowledge: Vec<Seen> = vec![];
        for row in rows {
            let (device, seq, seen) = row?;
            let mut seen: Seen = serde_json::from_str(&seen)?;
            seen.insert(device, seq);
            knowledge.push(seen);
        }
        for batch in incoming {
            let mut seen = batch.seen.clone();
            seen.insert(batch.device.clone(), batch.seq);
            knowledge.push(seen);
        }
        let mut latest = Seen::new();
        for (device, seq) in knowledge.iter().flatten() {
            if *device != self.device {
                let n = latest.entry(device.clone()).or_default();
                *n = (*n).max(*seq);
            }
        }
        // Two that wrote the same had nothing to settle, so no batch tells it.
        // Their status does, unless it speaks of a batch that is not here yet.
        let has_all = |seen: &Seen| {
            let mut others = seen.iter().filter(|(d, _)| **d != self.device);
            others.all(|(d, n)| number(&latest, d) >= *n)
        };
        let agreed = statuses.iter().map(|s| s.seen.clone()).filter(has_all);
        knowledge.extend(agreed);
        // Settled when somebody has seen the latest of everyone.
        Ok(!knowledge
            .iter()
            .any(|k| latest.iter().all(|(d, n)| k.get(d).unwrap_or(&0) >= n)))
    }

    // ---- comparing -----------------------------------------------------------

    /// Highest own batch that the senders of `incoming` had seen.
    fn known_to_others(&self, incoming: &[Batch]) -> Result<i64> {
        let mut query = self
            .db
            .prepare_cached("SELECT seen FROM batch WHERE device <> ?1")?;
        let rows = query.query_map([&self.device], |r| r.get::<_, String>(0))?;
        let mut known = 0;
        for row in rows {
            let seen: Seen = serde_json::from_str(&row?)?;
            known = known.max(seen.get(&self.device).copied().unwrap_or(0));
        }
        for batch in incoming {
            known = known.max(batch.seen.get(&self.device).copied().unwrap_or(0));
        }
        Ok(known)
    }

    fn compare(&self, incoming: &[Batch]) -> Result<Vec<Touched>> {
        let known = self.known_to_others(incoming)?;
        let mut here = BTreeSet::new();
        let mut query = self.db.prepare_cached(
            "SELECT DISTINCT item FROM change WHERE device = ?1 AND (batch IS NULL OR batch > ?2)",
        )?;
        for id in query.query_map(params![self.device, known], |r| r.get::<_, Id>(0))? {
            here.insert(id?);
        }
        let mut there: HashMap<&Id, Version> = HashMap::new();
        for batch in incoming {
            for c in &batch.changes {
                there.insert(
                    &c.item,
                    Version {
                        body: c.body.clone(),
                        deleted: c.deleted,
                        at: c.at,
                        device: c.device.as_ref().unwrap_or(&batch.device).clone(),
                    },
                );
            }
        }
        let ids: BTreeSet<&Id> = here.iter().chain(there.keys().copied()).collect();
        ids.into_iter()
            .map(|id| {
                let mine = self.get_any(id)?.map(version);
                let touched_here = here.contains(id);
                // What the other computer has, if it did not touch the item:
                // the last version here that it knows about.
                let base = if touched_here {
                    self.version_known_to_others(id, known)?
                } else {
                    mine.clone()
                };
                let theirs = there.get(id).cloned().or_else(|| base.clone());
                Ok(Touched {
                    id: id.clone(),
                    base,
                    mine,
                    theirs,
                    touched_here,
                    touched_there: there.contains_key(id),
                })
            })
            .collect()
    }

    fn version_known_to_others(&self, id: &str, known: i64) -> Result<Option<Version>> {
        let mut found = self.items(
            "SELECT item, body, deleted, at, device FROM change
             WHERE item = ?1 AND NOT (device = ?2 AND (batch IS NULL OR batch > ?3))
             ORDER BY n DESC LIMIT 1",
            &[&id, &self.device, &known],
        )?;
        Ok(found.pop().map(version))
    }

    /// Grows with everything that is written here.
    fn last_change(&self) -> Result<i64> {
        Ok(self
            .db
            .query_row("SELECT coalesce(max(n), 0) FROM change", [], |r| r.get(0))?)
    }

    fn question(
        &self,
        touched: &[Touched],
        incoming: &[Batch],
        last_change: i64,
    ) -> Result<Question> {
        let side = |name: String, here: bool| {
            let changed = touched.iter().filter(|t| {
                if here {
                    t.changed_here()
                } else {
                    t.changed_there()
                }
            });
            let versions: Vec<_> = changed
                .filter_map(|t| {
                    if here {
                        t.mine.as_ref()
                    } else {
                        t.theirs.as_ref()
                    }
                })
                .collect();
            Side {
                device_name: name,
                last_update: versions.iter().map(|v| v.at).max().unwrap_or(0),
                changed_items: versions.len(),
            }
        };
        let last = incoming.last().expect("a question needs incoming changes");
        let heads: Vec<String> = incoming
            .iter()
            .map(|b| format!("{}:{}", b.device, b.seq))
            .collect();
        Ok(Question {
            this: side(self.device_name()?, true),
            other: side(last.device_name.clone(), false),
            changed_on_both: touched
                .iter()
                .filter(|t| t.conflicts())
                .map(|t| t.id.clone())
                .collect(),
            situation: format!("{last_change}|{}", heads.join(",")),
        })
    }

    // ---- settling ------------------------------------------------------------

    /// Takes in the other side's batches and writes the agreed result. Without
    /// a choice at most one side changed any given item, or both changed it
    /// alike, so merging loses nothing.
    ///
    /// Gives `false` and does nothing if `touched` is out of date, because
    /// something was written here after `last_change`.
    fn settle(
        &mut self,
        incoming: &[Batch],
        touched: &[Touched],
        choice: Option<Choice>,
        last_change: i64,
    ) -> Result<bool> {
        let kept = match choice.unwrap_or(Choice::Merge) {
            Choice::Merge => self.kept_because_used(touched)?,
            _ => BTreeSet::new(),
        };
        let now = self.corrected_now()?;
        self.atomically(|s| {
            if s.last_change()? != last_change {
                return Ok(false);
            }
            for batch in incoming {
                s.db.execute(
                    "INSERT INTO batch VALUES (?1, ?2, ?3, 1)
                     ON CONFLICT DO UPDATE SET seen = ?3",
                    params![batch.device, batch.seq, serde_json::to_string(&batch.seen)?],
                )?;
                // A snapshot brings the work of several computers at once.
                let before = s.seen()?;
                for (device, seq) in &batch.seen {
                    if *device != s.device && *seq > number(&before, device) {
                        s.db.execute(
                            "INSERT INTO batch VALUES (?1, ?2, '{}', 1)",
                            params![device, seq],
                        )?;
                    }
                }
                for c in &batch.changes {
                    let item = Item {
                        id: c.item.clone(),
                        body: c.body.clone(),
                        deleted: c.deleted,
                        at: c.at,
                        device: c.device.as_ref().unwrap_or(&batch.device).clone(),
                    };
                    s.record_change(&item, Some(batch.seq), true)?;
                }
            }
            for t in touched {
                let result = match choice {
                    Some(Choice::ThisComputer) => t.mine.clone(),
                    Some(Choice::OtherComputer) => t.theirs.clone(),
                    Some(Choice::Merge) | None => merged(t, kept.contains(&t.id)),
                };
                // The chosen side never had it: it goes to the trash.
                let result = result.or_else(|| {
                    let v = t.mine.clone().or(t.theirs.clone())?;
                    Some(Version { deleted: true, ..v })
                });
                let Some(result) = result else { continue };
                let is = |v: &Option<Version>| v.as_ref().is_some_and(|v| v.same_as(&result));
                let known_already = (is(&t.mine) && is(&t.theirs))
                    || (is(&t.mine) && !t.touched_there)
                    || (is(&t.theirs) && !t.touched_here);
                if known_already {
                    // Both wrote the same: both keep the later time, so a later
                    // merge comes out alike whichever computer does it.
                    if let (Some(mine), Some(theirs)) = (&t.mine, &t.theirs)
                        && mine.same_as(theirs)
                    {
                        let later = if (mine.at, &mine.device) >= (theirs.at, &theirs.device) {
                            mine
                        } else {
                            theirs
                        };
                        s.db.execute(
                            "UPDATE item SET at = ?2, device = ?3 WHERE id = ?1",
                            params![t.id, later.at, later.device],
                        )?;
                    }
                } else {
                    // A merge keeps the time of the text; a choice is new.
                    let at = match choice {
                        Some(Choice::Merge) | None => result.at,
                        _ => now,
                    };
                    s.write_at(&t.id, &result.body, result.deleted, at, true)?;
                }
            }
            if choice.is_some() {
                // Tells the other computer that the question is settled, even
                // when the answer changed nothing.
                s.set_meta("must_send", "1")?;
            }
            Ok(true)
        })
    }

    /// Items one side deleted while the other side changed something that needs
    /// them, such as a new section of a deleted record. They are kept.
    fn kept_because_used(&self, touched: &[Touched]) -> Result<BTreeSet<Id>> {
        let by_id: HashMap<&Id, &Touched> = touched.iter().map(|t| (&t.id, t)).collect();
        let mut kept = BTreeSet::new();
        for here in [true, false] {
            let version_of = |t: &Touched| {
                if here {
                    t.mine.clone()
                } else {
                    t.theirs.clone()
                }
            };
            let changed = |t: &Touched| {
                if here {
                    t.changed_here()
                } else {
                    t.changed_there()
                }
            };
            let mut to_visit: Vec<Id> = touched
                .iter()
                .filter(|t| changed(t))
                .filter_map(|t| version_of(t).filter(|v| !v.deleted))
                .flat_map(|v| targets(&v.body))
                .collect();
            let mut visited = BTreeSet::new();
            while let Some(id) = to_visit.pop() {
                if !visited.insert(id.clone()) {
                    continue;
                }
                let needed = match by_id.get(&id) {
                    Some(t) => version_of(t),
                    None => self.get_any(&id)?.map(version),
                };
                if let Some(v) = needed.filter(|v| !v.deleted) {
                    to_visit.extend(targets(&v.body));
                    kept.insert(id);
                }
            }
        }
        Ok(kept)
    }

    // ---- sending ---------------------------------------------------------------

    fn upload(&mut self, cloud: &dyn Transport) -> Result<usize> {
        self.pack()?;
        let pending: Vec<(i64, String)> = {
            let mut query = self.db.prepare_cached(
                "SELECT seq, seen FROM batch WHERE device = ?1 AND NOT sent ORDER BY seq",
            )?;
            let rows = query.query_map([&self.device], |r| Ok((r.get(0)?, r.get(1)?)))?;
            rows.collect::<rusqlite::Result<_>>()?
        };
        let mut sent = 0;
        for (seq, seen) in pending {
            let changes: Vec<Change> = self
                .items(
                    "SELECT item, body, deleted, at, device FROM change
                     WHERE device = ?1 AND batch = ?2 ORDER BY n",
                    &[&self.device, &seq],
                )?
                .into_iter()
                .map(|i| Change {
                    item: i.id,
                    body: i.body,
                    deleted: i.deleted,
                    at: i.at,
                    device: None,
                })
                .collect();
            // Images first, so nobody reads about an image that is not there.
            for image in changes.iter().flat_map(|c| c.body.images()) {
                if !cloud.has(FileKind::Image, image)? {
                    cloud.put(FileKind::Image, image, &self.image(image)?)?;
                }
            }
            let batch = Batch {
                data_version: DATA_VERSION,
                device: self.device.clone(),
                device_name: self.meta(&format!("batch_name_{seq}"))?.unwrap_or_default(),
                seq,
                seen: serde_json::from_str(&seen)?,
                changes,
            };
            let name = file_name(&self.device, seq);
            match cloud.put(FileKind::Batch, &name, &batch.to_file()?) {
                Err(Error::NotAllowed(why)) if !self.arrived_before(cloud, &batch)? => {
                    return Err(Error::NotAllowed(why));
                }
                Err(e) if !matches!(e, Error::NotAllowed(_)) => return Err(e),
                _ => {}
            }
            self.db.execute(
                "UPDATE batch SET sent = 1 WHERE device = ?1 AND seq = ?2",
                params![self.device, seq],
            )?;
            self.db.execute(
                "DELETE FROM meta WHERE key = ?1",
                [format!("batch_name_{seq}")],
            )?;
            sent += batch.changes.len();
        }
        Ok(sent)
    }

    /// Whether this batch is already there, only written by an earlier version of
    /// the application: its answer was lost, and then came the update.
    fn arrived_before(&self, cloud: &dyn Transport, batch: &Batch) -> Result<bool> {
        let there = cloud.get(FileKind::Batch, &file_name(&self.device, batch.seq))?;
        let there = self.open_batch(&there, &self.device, batch.seq)?;
        Ok(there.changes == batch.changes && there.seen == batch.seen)
    }

    /// Gives new changes a batch number before sending. If the connection drops
    /// halfway, the same batch is sent again with the same content. What the user
    /// wrote after the clock was compared with the server's waits for next time,
    /// because its time may still be corrected.
    fn pack(&mut self) -> Result<()> {
        let name = self.device_name()?;
        self.atomically(|s| {
            let new: i64 = s.db.query_row(
                "SELECT count(*) FROM change WHERE device = ?1 AND batch IS NULL AND clock_fixed",
                [&s.device],
                |r| r.get(0),
            )?;
            if new == 0 && s.meta("must_send")?.is_none() {
                return Ok(());
            }
            let seen = s.seen()?;
            let seq = seen.get(&s.device).copied().unwrap_or(0) + 1;
            s.db.execute(
                "INSERT INTO batch VALUES (?1, ?2, ?3, 0)",
                params![s.device, seq, serde_json::to_string(&seen)?],
            )?;
            s.db.execute(
                "UPDATE change SET batch = ?2 WHERE device = ?1 AND batch IS NULL AND clock_fixed",
                params![s.device, seq],
            )?;
            s.set_meta(&format!("batch_name_{seq}"), &name)?;
            s.db.execute("DELETE FROM meta WHERE key = 'must_send'", [])?;
            Ok(())
        })
    }

    fn publish_status(&self, cloud: &dyn Transport, there: &[Status]) -> Result<()> {
        let listed = there.iter().any(|s| s.device == self.device);
        let status = serde_json::to_string(&Status {
            data_version: DATA_VERSION,
            device: self.device.clone(),
            device_name: self.device_name()?,
            seen: self.seen()?,
        })?;
        if !listed || self.meta("status")?.as_deref() != Some(&status) {
            cloud.put(FileKind::Status, &self.device, status.as_bytes())?;
            self.set_meta("status", &status)?;
        }
        Ok(())
    }

    // ---- keeping the cloud folder short ----------------------------------------

    fn snapshots(&self, cloud: &dyn Transport) -> Result<Vec<Batch>> {
        let mut found = vec![];
        for name in cloud.list(FileKind::Snapshot)? {
            let mut parts = name.split('_');
            let (Some(device), Some(Ok(seq))) = (parts.next(), parts.next().map(str::parse)) else {
                continue;
            };
            match cloud.get(FileKind::Snapshot, &name) {
                // Another computer is just replacing it.
                Err(Error::NotFound(_)) => {}
                bytes => match self.open_batch(&bytes?, device, seq) {
                    // The others do not depend on it, and a good one replaces it.
                    Err(Error::Damaged(_)) => {}
                    snapshot => found.push(snapshot?),
                },
            }
        }
        for snapshot in &mut found {
            snapshot.seen.insert(snapshot.device.clone(), snapshot.seq);
        }
        Ok(found)
    }

    /// The snapshot to start from when batches are missing that this computer
    /// does not have: on a new computer, or one that was retired or set back.
    /// Its changes are reduced to those that are new here.
    fn needed_snapshot(
        &self,
        cloud: &dyn Transport,
        seen: &Seen,
        listed: &[(String, i64)],
        statuses: &[Status],
    ) -> Result<Option<Batch>> {
        let next_is_missing = |device: &String, last: i64| {
            let next = number(seen, device) + 1;
            *device != self.device && last >= next && !listed.contains(&(device.clone(), next))
        };
        let known = statuses.iter().flat_map(|s| &s.seen);
        if !known
            .chain(listed.iter().map(|(d, n)| (d, n)))
            .any(|(d, n)| next_is_missing(d, *n))
        {
            return Ok(None);
        }
        let mut best: Option<Batch> = None;
        for snapshot in self.snapshots(cloud)? {
            if number(&snapshot.seen, &self.device) > number(seen, &self.device) {
                return Err(old_copy());
            }
            // One that lacks something already known here would undo it.
            let has_all = seen
                .iter()
                .all(|(d, n)| *d == self.device || number(&snapshot.seen, d) >= *n);
            let has_more = snapshot.seen.iter().any(|(d, n)| *n > number(seen, d));
            let total = |b: &Batch| b.seen.values().sum::<i64>();
            if has_all && has_more && best.as_ref().is_none_or(|b| total(b) < total(&snapshot)) {
                best = Some(snapshot);
            }
        }
        let Some(mut snapshot) = best else {
            return Ok(None);
        };
        let known = number(&snapshot.seen, &self.device);
        let mut new = vec![];
        for mut change in snapshot.changes {
            change.device = change.device.filter(|d| *d != self.device);
            let here = self.version_known_to_others(&change.item, known)?;
            if here.is_none_or(|v| v.body != change.body || v.deleted != change.deleted) {
                new.push(change);
            }
        }
        snapshot.changes = new;
        Ok(Some(snapshot))
    }

    /// Replaces old batches by one snapshot, once every computer has them. A
    /// batch is removed only when a snapshot that contains it has been read
    /// back, so a computer that nobody knew of can still start from there.
    ///
    /// If somebody removed files by hand, a snapshot takes their place too.
    fn shorten(
        &mut self,
        cloud: &dyn Transport,
        sent_before: i64,
        listed: &[(String, i64)],
        statuses: &[Status],
    ) -> Result<()> {
        let seen = self.seen()?;
        let received = |device: &str| {
            let known = statuses.iter().map(|s| number(&s.seen, device)).min();
            known.unwrap_or(0).min(number(&seen, device))
        };
        // The last batch of each computer always stays. If this one's is gone,
        // or one the others still need, somebody removed it.
        let old: Vec<_> = listed
            .iter()
            .filter(|(d, n)| *n <= received(d) && *n < number(&seen, d))
            .collect();
        let is_there = |n| listed.contains(&(self.device.clone(), n));
        let first_needed = (received(&self.device) + 1).min(sent_before).max(1);
        let gone = !(first_needed..=sent_before).all(is_there);
        if self.is_missing_long(gone)? && !self.snapshot_has(cloud, sent_before)? {
            return self.write_snapshot(cloud);
        }
        if old.len() < self.shorten_at {
            return Ok(());
        }
        let names = cloud.list(FileKind::Snapshot)?;
        let snapshots = self.snapshots(cloud)?;
        let newest = snapshots.iter().find(|s| {
            old.iter().all(|(d, n)| number(&s.seen, d) >= *n)
                && snapshots.iter().all(|other| {
                    let mut has = other.seen.iter();
                    has.all(|(d, n)| number(&s.seen, d) >= *n)
                })
        });
        let Some(newest) = newest else {
            // The next synchronization reads it back and removes the batches.
            return self.write_snapshot(cloud);
        };
        for (device, seq) in old {
            cloud.remove(FileKind::Batch, &file_name(device, *seq))?;
        }
        for name in names {
            if name != newest.snapshot_name() {
                cloud.remove(FileKind::Snapshot, &name)?;
            }
        }
        Ok(())
    }

    fn is_missing_long(&self, gone: bool) -> Result<bool> {
        if !gone {
            self.db
                .execute("DELETE FROM meta WHERE key = 'missing_since'", [])?;
            return Ok(false);
        }
        let now = self.corrected_now()?;
        let since = self.meta("missing_since")?.and_then(|t| t.parse().ok());
        if since.is_none() {
            self.set_meta("missing_since", &now.to_string())?;
        }
        Ok(now - since.unwrap_or(now) >= MISSING_MS)
    }

    /// Whether a snapshot holds this computer's work up to `seq`. The answer is
    /// remembered by name, so that a long one is not read every time.
    fn snapshot_has(&self, cloud: &dyn Transport, seq: i64) -> Result<bool> {
        let names = cloud.list(FileKind::Snapshot)?;
        if let Some(known) = self.meta("snapshot")?
            && let Some((n, name)) = known.split_once(' ')
            && n.parse().is_ok_and(|n: i64| n >= seq)
            && names.iter().any(|listed| listed == name)
        {
            return Ok(true);
        }
        for snapshot in self.snapshots(cloud)? {
            let n = number(&snapshot.seen, &self.device);
            if n >= seq {
                let name = snapshot.snapshot_name();
                self.set_meta("snapshot", &format!("{n} {name}"))?;
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Sends the current state of everything. It must be exactly that of the
    /// batches seen, so while something waits to be sent it is left for later.
    fn write_snapshot(&self, cloud: &dyn Transport) -> Result<()> {
        // Everything read below is from one moment.
        let moment = self.db.unchecked_transaction()?;
        if self.sync_status()?.unsent > 0 {
            return Ok(());
        }
        let seen = self.seen()?;
        let changes: Vec<Change> = self
            .items(
                "SELECT id, body, deleted, at, device FROM item ORDER BY n",
                &[],
            )?
            .into_iter()
            .map(|i| Change {
                item: i.id,
                body: i.body,
                deleted: i.deleted,
                at: i.at,
                device: Some(i.device),
            })
            .collect();
        moment.commit()?;
        let there: BTreeSet<String> = cloud.list(FileKind::Image)?.into_iter().collect();
        let used: BTreeSet<&str> = changes.iter().flat_map(|c| c.body.images()).collect();
        for image in used.into_iter().filter(|i| !there.contains(*i)) {
            cloud.put(FileKind::Image, image, &self.image(image)?)?;
        }
        let snapshot = Batch {
            data_version: DATA_VERSION,
            device: self.device.clone(),
            device_name: self.device_name()?,
            seq: number(&seen, &self.device),
            seen,
            changes,
        };
        let name = snapshot.snapshot_name();
        match cloud.put(FileKind::Snapshot, &name, &snapshot.to_file()?) {
            // The same state, written before this computer got another name, or
            // a damaged file. Only that one may be replaced.
            Err(Error::NotAllowed(_)) => {
                let there = cloud.get(FileKind::Snapshot, &name)?;
                match self.open_batch(&there, &self.device, snapshot.seq) {
                    Err(Error::Damaged(_)) => {
                        cloud.remove(FileKind::Snapshot, &name)?;
                        cloud.put(FileKind::Snapshot, &name, &snapshot.to_file()?)
                    }
                    other => other.map(drop),
                }
            }
            other => other,
        }
    }

    // ---- computers ---------------------------------------------------------------

    /// The computers that take part in the synchronization.
    pub fn computers(&self, cloud: &dyn Transport) -> Result<Vec<Computer>> {
        let own = number(&self.seen()?, &self.device);
        let computers = self.read_statuses(cloud)?.into_iter().map(|s| Computer {
            this: s.device == self.device,
            has_everything: number(&s.seen, &self.device) >= own,
            name: s.device_name,
            id: s.device,
        });
        Ok(computers.collect())
    }

    /// Stops waiting for a computer that is no longer used. Until then, history
    /// and change files it has not received are kept. Its work stays, and it may
    /// come back: it then starts from the snapshot and asks if both changed.
    pub fn retire_computer(&mut self, cloud: &dyn Transport, id: &str) -> Result<()> {
        if id == self.device {
            return Err(Error::NotAllowed("this is the computer in use".into()));
        }
        cloud.remove(FileKind::Status, id)?;
        self.db
            .execute("DELETE FROM meta WHERE key = 'received_by_all'", [])?;
        self.read_statuses(cloud)?;
        Ok(())
    }

    // ---- history -----------------------------------------------------------------

    /// Deletes changes older than 30 days, except the current version of each
    /// item and the version the other computer may still have. Without the
    /// second one, a computer that was off for two months could not be compared.
    pub fn forget_old_history(&mut self) -> Result<usize> {
        // With no other computer yet, only the current version is needed.
        let received = self.received_by_all()?.unwrap_or(i64::MAX);
        // Whole days, so this does not search the log at every synchronization.
        let cutoff = (self.clock.now() - KEEP_MS) / DAY_MS * DAY_MS;
        if self.meta("history_from")?.as_deref() == Some(&format!("{cutoff}/{received}")) {
            return Ok(0);
        }
        let removed = self.db.execute(
            "DELETE FROM change WHERE at < ?1 AND n < (
                 SELECT max(k.n) FROM change k WHERE k.item = change.item
                 AND (k.device <> ?2 OR ifnull(k.batch, ?4) <= ?3))",
            params![cutoff, self.device, received, i64::MAX],
        )?;
        self.set_meta("history_from", &format!("{cutoff}/{received}"))?;
        Ok(removed)
    }
}

fn number(seen: &Seen, device: &str) -> i64 {
    seen.get(device).copied().unwrap_or(0)
}

fn cover(seen: &mut Seen, more: &Seen) {
    for (device, n) in more {
        let known = seen.entry(device.clone()).or_default();
        *known = (*known).max(*n);
    }
}

fn file_name(device: &str, seq: i64) -> String {
    format!("{device}_{seq:08}")
}

/// Device and number of batches, in order and without repeats.
fn numbered(names: Vec<String>) -> Vec<(String, i64)> {
    let parsed = names.iter().filter_map(|name| {
        let (device, seq) = name.split_once('_')?;
        Some((device.to_string(), seq.parse().ok()?))
    });
    parsed.collect::<BTreeSet<_>>().into_iter().collect()
}

/// The list can be ahead of the files or behind them. What is missing now is
/// there at the next synchronization.
fn arrived(file: Result<Vec<u8>>) -> Result<Vec<u8>> {
    file.map_err(|e| match e {
        Error::NotFound(name) => Error::Offline(format!("{name} has not arrived there yet")),
        other => other,
    })
}

fn old_copy() -> Error {
    Error::NotAllowed(
        "the cloud has newer changes from this same computer; \
         an old copy of the database must be opened as a new computer"
            .into(),
    )
}

/// What an item needs to be shown. Something that became part of the world does not
/// need the campaign it came from.
fn targets(body: &Body) -> Vec<Id> {
    if let Body::Difference {
        campaign,
        item,
        change,
        ..
    } = body
    {
        let mut needed = vec![campaign.clone(), item.clone()];
        if let model::Change::Instead(instead) = change {
            needed.extend(targets(instead));
        }
        return needed;
    }
    let of_world = matches!(
        body.home(),
        Some(Home::Campaign {
            standing: Standing::Canon,
            ..
        })
    );
    let refs = body.refs().into_iter();
    refs.filter(|(_, kind)| !(of_world && *kind == "campaign"))
        .map(|(id, _)| id.clone())
        .collect()
}

fn version(item: Item) -> Version {
    Version {
        body: item.body,
        deleted: item.deleted,
        at: item.at,
        device: item.device,
    }
}

fn merged(t: &Touched, kept: bool) -> Option<Version> {
    let (mine, theirs) = match (&t.mine, &t.theirs) {
        (Some(mine), Some(theirs)) => (mine, theirs),
        (mine, theirs) => return mine.clone().or(theirs.clone()),
    };
    let result = match (t.changed_here(), t.changed_there()) {
        (_, false) => mine,
        (false, true) => theirs,
        // Deleted on one side and edited on the other: the edit is kept.
        (true, true) if mine.deleted != theirs.deleted => {
            if mine.deleted {
                theirs
            } else {
                mine
            }
        }
        // The newest text wins. The device name only makes a tie come out the
        // same on both computers.
        (true, true) => {
            if (mine.at, &mine.device) >= (theirs.at, &theirs.device) {
                mine
            } else {
                theirs
            }
        }
    };
    if result.deleted && kept {
        let live = [mine, theirs].into_iter().find(|v| !v.deleted);
        return Some(live.unwrap_or(result).clone());
    }
    Some(result.clone())
}
