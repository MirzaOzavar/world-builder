//! Taking back what was changed last, step by step, and doing it again.
//!
//! A step is what one command of the window wrote, whatever that was. So a new command
//! can be taken back without knowing about it here. Steps are kept in memory only: after
//! a restart there are the trash and the history.

use crate::model::{Body, Id};
use crate::{Result, Store};
use std::collections::HashSet;

/// A longer list would only be gone through by accident.
const MOST: usize = 200;
/// What is typed without a longer pause is taken back together, but not a whole page.
const TYPING_PAUSE: i64 = 10_000;
const LONGEST_TYPING: i64 = 60_000;
/// From an item to its world it is never this far.
const DEEPEST: usize = 12;

/// How an item is stored.
#[derive(Debug, Clone, PartialEq)]
struct State {
    body: Body,
    deleted: bool,
}

/// What a step did to one item. `before` is missing if the step made it.
#[derive(Debug, Clone)]
struct Change {
    id: Id,
    before: Option<State>,
    after: State,
}

impl Change {
    /// How the item is after this was taken back. What was made goes to the trash.
    fn undone(&self) -> State {
        self.before.clone().unwrap_or(State {
            body: self.after.body.clone(),
            deleted: true,
        })
    }

    fn is_nothing(&self) -> bool {
        self.before.as_ref() == Some(&self.after)
    }

    /// Whether it is no text, although the history keeps it like one: a number or a turn
    /// in a fight, or a step that was ticked. Each of them is a change of its own.
    fn is_chosen(&self) -> bool {
        match (self.before.as_ref().map(|b| &b.body), &self.after.body) {
            (_, Body::Combat { .. } | Body::Fighter { .. }) => true,
            (Some(Body::Step { text: was, .. }), Body::Step { text, .. }) => was == text,
            (Some(Body::Card { about: was, .. }), Body::Card { about, .. }) => was == about,
            _ => false,
        }
    }
}

/// What some work wrote. See [`Store::watched`].
#[derive(Debug, Default)]
pub struct Written {
    changes: Vec<Change>,
    typed: bool,
}

/// What a store notes down while it is watched.
#[derive(Debug, Default)]
pub(crate) struct Watch {
    before: Vec<(Id, Option<State>)>,
    known: HashSet<Id>,
    writes: usize,
    pub(crate) typed: usize,
}

#[derive(Debug)]
struct Step {
    number: u64,
    /// Nothing if it cannot be told.
    world: Option<Id>,
    changes: Vec<Change>,
    /// When it began and was last continued, if it is typed text.
    typed: Option<(i64, i64)>,
}

impl Step {
    /// Without what belongs to something that the same step made. That goes to the trash
    /// with it, as when it is deleted, and so comes back with it too.
    fn by_themselves(&self) -> Vec<&Change> {
        let made: HashSet<&Id> = self
            .changes
            .iter()
            .filter(|c| c.before.is_none())
            .map(|c| &c.id)
            .collect();
        let goes_along = |c: &Change| {
            let refs = c.after.body.refs();
            c.before.is_none() && refs.first().is_some_and(|(owner, _)| made.contains(owner))
        };
        self.changes.iter().filter(|c| !goes_along(c)).collect()
    }

    fn touches(&self, id: &str) -> bool {
        self.changes.iter().any(|c| c.id == id)
    }

    /// Whether `later` leads back to exactly what was there before this step.
    fn is_reversed_by(&self, later: &Step) -> bool {
        self.changes.len() == later.changes.len()
            && self.changes.iter().all(|c| {
                later.changes.iter().any(|l| {
                    l.id == c.id
                        && l.before.as_ref() == Some(&c.after)
                        && c.before.as_ref() == Some(&l.after)
                })
            })
    }

    /// Whether it changed what is painted on a map. The same file as before comes back
    /// only by undoing a stroke.
    fn painted(&self) -> bool {
        self.changes.iter().all(|c| {
            c.before
                .as_ref()
                .is_some_and(|b| files(&b.body) != files(&c.after.body))
        })
    }
}

fn files(body: &Body) -> [&Option<String>; 3] {
    match body {
        Body::Map {
            relief,
            coast,
            painted,
            ..
        } => [relief, coast, painted],
        Body::PoliticalMap { colors, .. } => [colors, &None, &None],
        _ => [&None; 3],
    }
}

/// What was taken back or done again, to tell the user.
#[derive(Debug, Clone, PartialEq)]
pub struct Moved {
    /// The first item of the step, as it is now.
    pub id: Id,
    pub body: Body,
    pub deleted: bool,
    /// Whether it was in the trash, or not there, before.
    pub came_back: bool,
    /// How many others of the same kind went with it.
    pub others: usize,
    /// Not if all of it was changed elsewhere since.
    pub done: bool,
    /// Something was changed elsewhere since, and stays as it is now.
    pub some_stays: bool,
}

/// The steps of this computer since the application was started.
#[derive(Debug, Default)]
pub struct Steps {
    done: Vec<Step>,
    undone: Vec<Step>,
    counted: u64,
}

#[derive(Clone, Copy, PartialEq)]
enum Way {
    Back,
    Again,
}

impl Steps {
    /// Remembers what was written as one step.
    pub fn record(&mut self, store: &Store, written: Written) -> Result<()> {
        let Written { mut changes, typed } = written;
        changes.retain(|c| !(c.is_nothing() || c.before.is_none() && c.after.deleted));
        // A new world is deleted in the list of worlds, after a question.
        let new_world =
            |c: &Change| c.before.is_none() && matches!(c.after.body, Body::World { .. });
        if changes.is_empty() || changes.iter().any(new_world) {
            return Ok(());
        }
        let typed = typed && !changes.iter().any(Change::is_chosen);
        let now = store.clock.now();
        self.counted += 1;
        let step = Step {
            number: self.counted,
            world: world_of(store, &changes)?,
            changes,
            typed: typed.then_some((now, now)),
        };
        self.undone.retain(|s| s.world != step.world);
        if let Some(last) = self.done.last_mut()
            && last.world == step.world
        {
            if (last.painted() || last.typed.is_some() && step.typed.is_some())
                && last.is_reversed_by(&step)
            {
                self.done.pop();
                return Ok(());
            }
            if let (Some((began, at)), true) = (last.typed, typed)
                && (at..at + TYPING_PAUSE).contains(&now)
                && now < began + LONGEST_TYPING
                && last.changes.len() == step.changes.len()
                && step.changes.iter().all(|c| last.touches(&c.id))
            {
                for change in step.changes {
                    last.take_in(change);
                }
                last.typed = Some((began, now));
                return Ok(());
            }
        }
        self.done.push(step);
        if self.done.len() > MOST {
            self.done.remove(0);
        }
        Ok(())
    }

    /// Something that was written without the user asking for it, such as a pin that finds
    /// its record. It is no step, and is no reason to leave one that came before it.
    pub fn pass_over(&mut self, written: &Written) {
        for change in &written.changes {
            let Some(before) = &change.before else {
                continue;
            };
            let same = |c: &&mut Change| c.id == change.id && c.after == *before;
            let last = self.done.iter_mut().rev().flat_map(|s| &mut s.changes);
            if let Some(known) = last.into_iter().find(same) {
                known.after = change.after.clone();
            }
            for next in self.undone.iter_mut().flat_map(|s| &mut s.changes) {
                if next.id == change.id && next.before.as_ref() == Some(before) {
                    next.before = Some(change.after.clone());
                }
            }
        }
    }

    /// Everything else was put in the place of what there was.
    pub fn forget(&mut self) {
        self.done.clear();
        self.undone.clear();
    }

    /// The number of the last step. Those that come later have a higher one.
    pub fn now(&self) -> u64 {
        self.counted
    }

    /// Makes one step of those after `from`, for what takes the window several commands.
    /// With `kinds` only of those that changed nothing else, because something else may
    /// have been done meanwhile.
    pub fn join(&mut self, from: u64, kinds: &[String]) {
        let fits = |step: &Step| {
            step.number > from
                && (kinds.is_empty()
                    || step
                        .changes
                        .iter()
                        .all(|c| kinds.iter().any(|k| k == c.after.body.kind())))
        };
        let Some(first) = self.done.iter().position(fits) else {
            return;
        };
        let mut rest = self.done.split_off(first).into_iter();
        let Some(mut joined) = rest.next() else {
            return;
        };
        for step in rest {
            if fits(&step) && step.world == joined.world {
                step.changes.into_iter().for_each(|c| joined.take_in(c));
                joined.typed = None;
            } else {
                self.done.push(step);
            }
        }
        joined.changes.retain(|c| !c.is_nothing());
        if !joined.changes.is_empty() {
            self.done.insert(first, joined);
        }
    }

    /// The user took something back in another way, for example with the button that was
    /// offered after it, which wrote the steps after `from`. What they undid is no longer
    /// there to be taken back, but can be done again.
    pub fn taken_back(&mut self, store: &Store, from: u64) -> Result<()> {
        let later = |s: &Step| s.number > from;
        let ids: Vec<Id> = self
            .done
            .iter()
            .filter(|s| later(s))
            .flat_map(|s| s.changes.iter().map(|c| c.id.clone()))
            .collect();
        let mut gone = vec![];
        for (at, step) in self.done.iter().enumerate().rev() {
            if later(step) || !ids.iter().any(|id| step.touches(id)) {
                continue;
            }
            if !step.is_undone(store)? {
                break;
            }
            gone.push(at);
        }
        if gone.is_empty() {
            return Ok(());
        }
        let covered = |s: &Step, done: &[Step]| {
            s.changes
                .iter()
                .all(|c| gone.iter().any(|at| done[*at].touches(&c.id)))
        };
        let mut drop: Vec<usize> = (0..self.done.len())
            .filter(|at| later(&self.done[*at]) && covered(&self.done[*at], &self.done))
            .collect();
        // From the end, so that the places of the others stay right.
        drop.reverse();
        for at in drop {
            self.done.remove(at);
        }
        for at in gone {
            let step = self.done.remove(at);
            self.undone.push(step);
        }
        Ok(())
    }

    /// Takes back the last step in a world. Nothing if there is none.
    pub fn undo(&mut self, store: &mut Store, world: &str) -> Result<Option<Moved>> {
        self.go(store, world, Way::Back)
    }

    /// Does again what was taken back last.
    pub fn redo(&mut self, store: &mut Store, world: &str) -> Result<Option<Moved>> {
        self.go(store, world, Way::Again)
    }

    fn go(&mut self, store: &mut Store, world: &str, way: Way) -> Result<Option<Moved>> {
        loop {
            let (from, to) = match way {
                Way::Back => (&mut self.done, &mut self.undone),
                Way::Again => (&mut self.undone, &mut self.done),
            };
            let here = |s: &Step| s.world.as_deref().is_none_or(|w| w == world);
            let Some(at) = from.iter().rposition(here) else {
                return Ok(None);
            };
            let (wrote, stays) = store.atomically(|s| from[at].go(s, way))?;
            let mut step = from.remove(at);
            let moved = step.tell(store, way, (wrote, stays))?;
            if wrote {
                // What is typed after this is a step of its own.
                step.typed = None;
                to.push(step);
                return Ok(Some(moved));
            }
            if stays {
                return Ok(Some(moved));
            }
            // It had been taken back already.
        }
    }
}

impl Step {
    /// Adds a later change of the same step.
    fn take_in(&mut self, change: Change) {
        match self.changes.iter_mut().find(|c| c.id == change.id) {
            Some(known) => known.after = change.after,
            None => self.changes.push(change),
        }
    }

    fn is_undone(&self, store: &Store) -> Result<bool> {
        for change in self.by_themselves() {
            if state(store, &change.id)? != Some(change.undone()) {
                return Ok(false);
            }
        }
        Ok(true)
    }

    /// Tells whether anything was written, and whether anything stays because it was
    /// changed elsewhere since.
    fn go(&self, store: &mut Store, way: Way) -> Result<(bool, bool)> {
        let (mut wrote, mut stays) = (false, false);
        let mut changes: Vec<&Change> = match way {
            Way::Back => self.by_themselves(),
            Way::Again => self.changes.iter().collect(),
        };
        if way == Way::Back {
            changes.reverse();
        }
        for change in changes {
            let (from, to) = match way {
                Way::Back => (change.after.clone(), change.undone()),
                Way::Again => (change.undone(), change.after.clone()),
            };
            let now = state(store, &change.id)?;
            if now.as_ref() == Some(&to) {
                continue;
            }
            if now != Some(from) {
                stays = true;
                continue;
            }
            store.write(&change.id, &to.body, to.deleted)?;
            wrote = true;
        }
        Ok((wrote, stays))
    }

    fn tell(&self, store: &Store, way: Way, (done, some_stays): (bool, bool)) -> Result<Moved> {
        // A step is never empty.
        let first = &self.changes[0];
        let (before, after) = match way {
            Way::Back => (Some(&first.after), first.undone()),
            Way::Again => (first.before.as_ref(), first.after.clone()),
        };
        let came_back = before.is_none_or(|b| b.deleted) && !after.deleted;
        let now = state(store, &first.id)?.unwrap_or(after);
        let kind = first.after.body.kind();
        let same = |c: &&Change| c.after.body.kind() == kind && c.id != first.id;
        Ok(Moved {
            id: first.id.clone(),
            body: now.body,
            deleted: now.deleted,
            came_back,
            others: self.by_themselves().into_iter().filter(same).count(),
            done,
            some_stays,
        })
    }
}

fn state(store: &Store, id: &str) -> Result<Option<State>> {
    Ok(store.get_any(id)?.map(|i| State {
        body: i.body,
        deleted: i.deleted,
    }))
}

/// The world in which something was changed, found over what each item belongs to.
fn world_of(store: &Store, changes: &[Change]) -> Result<Option<Id>> {
    for change in changes {
        let mut id = change.id.clone();
        for _ in 0..DEEPEST {
            let Some(item) = store.get_any(&id)? else {
                break;
            };
            if matches!(item.body, Body::World { .. }) {
                return Ok(Some(id));
            }
            match item.body.refs().first() {
                Some((owner, _)) => id = (*owner).clone(),
                None => break,
            }
        }
    }
    Ok(None)
}

impl Store {
    /// Runs `work` and tells what it wrote, for [`Steps`].
    pub fn watched<T>(
        &mut self,
        work: impl FnOnce(&mut Store) -> Result<T>,
    ) -> Result<(T, Written)> {
        self.watch = Some(Watch::default());
        let result = work(self);
        let watch = self.watch.take().unwrap_or_default();
        let value = result?;
        let mut changes = vec![];
        for (id, before) in watch.before {
            // What was written and then rolled back is not there.
            if let Some(after) = state(self, &id)? {
                changes.push(Change { id, before, after });
            }
        }
        let typed = watch.typed > 0 && watch.typed == watch.writes;
        Ok((value, Written { changes, typed }))
    }

    /// Called before an item is written here.
    pub(crate) fn note_before(&mut self, id: &str) -> Result<()> {
        let Some(mut watch) = self.watch.take() else {
            return Ok(());
        };
        watch.writes += 1;
        if watch.known.insert(id.into()) {
            watch.before.push((id.into(), state(self, id)?));
        }
        self.watch = Some(watch);
        Ok(())
    }
}
