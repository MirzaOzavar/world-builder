//! Search, and the names offered while typing `@`.
//!
//! The full-text index says which records may fit. Each of those is then read as
//! [`View`] shows it, and only what is found there counts, so a screen cannot show
//! a hidden section by mistake.
//!
//! A record is found when all typed words are somewhere on its page: in its names
//! and texts, but also as its category or as a record it is linked to.

use crate::index;
use crate::model::{Body, Change, Content, Id, Item};
use crate::term::{BEGINS, INFLECTED, Reach, SAME, Term, all_terms, all_words, kind};
use crate::view::{Shown, View, Viewer};
use crate::{Result, turkish};
use rusqlite::OptionalExtension;
use std::cmp::Reverse;
use std::collections::{BTreeSet, HashMap, HashSet};

/// A record that was found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hit {
    pub record: Id,
    pub record_name: String,
    /// The part of the record that fits best. Empty when it is its name.
    pub item: Option<Id>,
    /// The title of that part, and what is written in it.
    pub title: String,
    pub text: String,
    /// The words of the names and texts that were found, as they are written there.
    pub words: Vec<String>,
    /// Every part that has some of the words.
    pub parts: Vec<Id>,
    /// What has the words that its names and texts do not have.
    pub through: Vec<Through>,
    pub place: Place,
    /// Typed words that are nowhere on its page. Only when no record has them all.
    pub missing: Vec<String>,
    /// 0 for the words themselves, 1 for inflections, 2 for words that share a root,
    /// 3 for words that only begin alike, 4 for parts of words, more for slips of the
    /// hand. Summed over the words of the query.
    pub distance: u32,
}

/// Where the typed words are.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Place {
    /// All in one of its names.
    Name,
    Text,
    /// None on the page itself.
    Through,
}

/// Something beside its names and texts that leads to a record.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Through {
    /// It is in this category, or made from this template.
    Category(String),
    /// It is linked to this record.
    Linked(String),
    /// A link or a date that is shown on its page, such as "rival of Orhun".
    Says(String),
}

/// With fewer results than this, words are compared more freely.
const FEW: usize = 8;

/// What a word costs by where it was found, beside its distance. A part of a name
/// comes before the word itself in a text.
const IN_NAME: u32 = 0;
const IN_TITLE: u32 = 9;
const IN_TEXT: u32 = 10;
const LINKED: u32 = 24;
const SAID: u32 = 20;
const IN_CATEGORY: u32 = 30;
/// For each distance.
const STEP: u32 = 2;
/// For each part of the page that the words are scattered over beside the first.
const SCATTERED: u32 = 3;

/// A word that is not in the names and texts of a record itself.
struct Elsewhere {
    term: usize,
    cost: u32,
    by: Through,
}

/// The records that may fit.
#[derive(Default)]
struct Candidates {
    places: HashMap<Id, usize>,
    all: Vec<Candidate>,
}

impl Candidates {
    fn place(&mut self, record: Id) -> usize {
        let next = self.all.len();
        let place = *self.places.entry(record).or_insert(next);
        if place == next {
            self.all.push(Candidate::default());
        }
        place
    }

    fn of(&mut self, record: Id) -> &mut Candidate {
        let place = self.place(record);
        &mut self.all[place]
    }

    fn iter(&self) -> impl Iterator<Item = (&Id, &Candidate)> {
        self.places
            .iter()
            .map(|(id, place)| (id, &self.all[*place]))
    }
}

/// A record that may fit, and why.
#[derive(Default)]
struct Candidate {
    /// The least that each word can cost here.
    costs: Vec<Option<u32>>,
    /// Items that the index found, by number, and others by identity.
    found: Vec<i64>,
    items: BTreeSet<Id>,
    elsewhere: Vec<Elsewhere>,
}

/// What orders the results. Less is better.
type Rank = (usize, u32, bool, usize, Reverse<usize>);

/// Where a word was found on a page.
#[derive(Clone)]
struct Spot {
    cost: u32,
    distance: u32,
    /// Position among the parts of the record.
    part: usize,
}

impl View<'_> {
    pub fn search(&self, query: &str, limit: usize) -> Result<Vec<Hit>> {
        self.find(query, limit, false)
    }

    /// Records whose name, or another name, fits what was typed after `@`.
    /// Before anything is typed, those changed last.
    pub fn suggest(&self, typed: &str, limit: usize) -> Result<Vec<Hit>> {
        if !turkish::words(typed).is_empty() {
            return self.find(typed, limit, true);
        }
        let mut records = self.records()?;
        records.sort_by_key(|r| -r.at);
        records.truncate(limit);
        let hit = |record: Shown| Hit {
            record_name: name_of(&record.body),
            text: name_of(&record.body),
            record: record.id,
            item: None,
            title: String::new(),
            words: vec![],
            parts: vec![],
            through: vec![],
            place: Place::Name,
            missing: vec![],
            distance: 0,
        };
        Ok(records.into_iter().map(hit).collect())
    }

    fn find(&self, query: &str, limit: usize, names_only: bool) -> Result<Vec<Hit>> {
        let mut terms = all_terms(self.store, query)?;
        if terms.is_empty() || limit == 0 {
            return Ok(vec![]);
        }
        let mut hits = vec![];
        // Records that are not shown here, so that they are looked at only once.
        let mut hidden = HashSet::new();
        for reach in [Reach::Near, Reach::Wide, Reach::Any] {
            if reach == Reach::Wide {
                let all = all_words(self.store)?;
                terms.iter_mut().for_each(|t| t.find_slips(&all));
            }
            let candidates = self.candidates(&terms, reach, names_only)?;
            hits = self.best(&terms, reach, &candidates, limit, &mut hidden)?;
            let complete = hits.iter().filter(|h| h.missing.is_empty()).count();
            let enough = match reach {
                Reach::Near => FEW.min(limit),
                _ => 1,
            };
            if complete >= enough {
                break;
            }
        }
        // Those that lack a word only help while there is none that has them all.
        let fewest = hits.iter().map(|h| h.missing.len()).min();
        hits.retain(|h| Some(h.missing.len()) == fewest);
        Ok(hits)
    }

    // ---- which records may fit ---------------------------------------------------

    fn candidates(&self, terms: &[Term], reach: Reach, names_only: bool) -> Result<Candidates> {
        let mut found = Candidates::default();
        // By the number of the item. A list, because a common word is in very many.
        let mut known = vec![];
        for (n, term) in terms.iter().enumerate() {
            for names in [true, false] {
                if names_only && !names {
                    continue;
                }
                let place = if names { IN_NAME } else { IN_TITLE };
                for (distance, question) in term.questions(names, reach) {
                    self.look_up(&question, &mut known, &mut found, |candidate, item| {
                        candidate.may_cost(n, terms.len(), place + STEP * distance);
                        candidate.found.push(item);
                    })?;
                }
            }
            if !names_only {
                self.in_fields(n, term, terms.len(), &mut found)?;
                self.in_categories(n, terms, &mut found)?;
                self.in_links_and_dates(n, terms, &mut found)?;
            }
        }
        if !names_only {
            self.among_linked(terms, reach, &mut found)?;
        }
        Ok(found)
    }

    /// The items that the index finds, by their numbers, each with its record.
    fn look_up(
        &self,
        question: &str,
        known: &mut Vec<Option<Option<usize>>>,
        found: &mut Candidates,
        mut add: impl FnMut(&mut Candidate, i64),
    ) -> Result<()> {
        let mut statement = self
            .store
            .db
            .prepare_cached("SELECT rowid FROM fts WHERE fts MATCH ?1")?;
        let mut rows = statement.query([question])?;
        while let Some(row) = rows.next()? {
            let n: i64 = row.get(0)?;
            let at = n as usize;
            if known.len() <= at {
                known.resize(at + 1, None);
            }
            let place = match known[at] {
                Some(place) => place,
                None => {
                    let place = self.record_of(n)?.map(|id| found.place(id));
                    known[at] = Some(place);
                    place
                }
            };
            if let Some(place) = place {
                add(&mut found.all[place], n);
            }
        }
        Ok(())
    }

    /// The record that a found item leads to.
    fn record_of(&self, n: i64) -> Result<Option<Id>> {
        // Most are sections, whose record is known without reading them.
        let section = self
            .store
            .db
            .prepare_cached("SELECT parent FROM item WHERE n = ?1 AND kind = 'section'")?
            .query_row([n], |r| r.get(0))
            .optional()?;
        if let Some(record) = section {
            return Ok(record);
        }
        let mut statement = self.store.db.prepare_cached(
            "SELECT id, kind, parent, CASE WHEN kind IN ('pin', 'difference') THEN body END
             FROM item WHERE n = ?1",
        )?;
        let mut rows = statement.query([n])?;
        let Some(row) = rows.next()? else {
            return Ok(None);
        };
        let id: Id = row.get(0)?;
        let kind: String = row.get(1)?;
        let parent: Option<Id> = row.get(2)?;
        let read = |body: String| serde_json::from_str::<Body>(&body);
        let body = row.get::<_, Option<String>>(3)?.map(read).transpose()?;
        let of_map = |map: &str| -> Result<Option<Id>> {
            Ok(match self.placed(map)?.map(|m| m.body) {
                Some(Body::Map { record, .. }) => Some(record),
                _ => None,
            })
        };
        let of_body = |id: Id, body: &Body| match body {
            Body::Record { .. } => Ok(Some(id)),
            Body::Pin {
                record: Some(record),
                ..
            } => Ok(Some(record.clone())),
            Body::Pin { map, .. } | Body::PoliticalMap { map, .. } | Body::Road { map, .. } => {
                of_map(map)
            }
            body => Ok(body.refs().first().map(|(id, _)| (*id).clone())),
        };
        match (body, parent) {
            (
                Some(Body::Difference {
                    item,
                    change: Change::Instead(body),
                    ..
                }),
                _,
            ) => of_body(item, &body),
            (Some(body), _) => of_body(id, &body),
            (None, _) if kind == "record" => Ok(Some(id)),
            (None, Some(map)) if kind == "political_map" || kind == "road" => of_map(&map),
            (None, parent) => Ok(parent),
        }
    }

    /// What a found item is about. A difference stands for the item it changes.
    fn item_of(&self, n: i64) -> Result<Option<Id>> {
        let read = |row: &rusqlite::Row| -> rusqlite::Result<(Id, Option<String>)> {
            Ok((row.get(0)?, row.get(1)?))
        };
        let (id, body) = self
            .store
            .db
            .prepare_cached(
                "SELECT id, CASE kind WHEN 'difference' THEN body END FROM item WHERE n = ?1",
            )?
            .query_row([n], read)?;
        Ok(match body {
            Some(body) => match serde_json::from_str(&body)? {
                Body::Difference { item, .. } => Some(item),
                _ => None,
            },
            None => Some(id),
        })
    }

    /// Items of a kind that a world has few of. By its kind they are found much faster
    /// than among everything that belongs to the world.
    fn of_world(&self, kind: &str) -> Result<Vec<Item>> {
        let mut items = self.store.all(kind)?;
        items.retain(|i| {
            i.body
                .refs()
                .first()
                .is_some_and(|(id, _)| **id == self.world)
        });
        Ok(items)
    }

    /// Values of fields whose name has the word.
    fn in_fields(&self, n: usize, term: &Term, terms: usize, found: &mut Candidates) -> Result<()> {
        for template in self.of_world("template")? {
            for field in self.store.children("field", &template.id)? {
                let Body::Field { name, .. } = &field.body else {
                    continue;
                };
                let Some(distance) = nearest(term, name) else {
                    continue;
                };
                for section in self.store.pointing_to("section", &field.id)? {
                    if let Body::Section { record, .. } = &section.body {
                        let candidate = found.of(record.clone());
                        candidate.may_cost(n, terms, IN_TITLE + STEP * distance);
                        candidate.items.insert(section.id);
                    }
                }
            }
        }
        Ok(())
    }

    /// Records in a category that is called so.
    fn in_categories(&self, n: usize, terms: &[Term], found: &mut Candidates) -> Result<()> {
        // The name of a category can be a secret.
        if self.viewer() == Viewer::Player {
            return Ok(());
        }
        let term = &terms[n];
        if term.optional {
            return Ok(());
        }
        let kind = kind(&term.plain);
        for row in self.categories()? {
            let Body::Category { name, key, .. } = &row.category.body else {
                continue;
            };
            let Some(distance) =
                nearest(term, name).or((kind.is_some() && key.as_deref() == kind).then_some(SAME))
            else {
                continue;
            };
            for record in self.records_in(&row.category.id, true)? {
                let by = Through::Category(name.clone());
                let cost = IN_CATEGORY + distance;
                found
                    .of(record.id)
                    .add(terms.len(), Elsewhere { term: n, cost, by });
            }
        }
        for template in self.of_world("template")? {
            let Body::Template { name, .. } = &template.body else {
                continue;
            };
            let Some(distance) = nearest(term, name) else {
                continue;
            };
            for record in self.store.pointing_to("record", &template.id)? {
                let by = Through::Category(name.clone());
                let cost = IN_CATEGORY + distance;
                found
                    .of(record.id)
                    .add(terms.len(), Elsewhere { term: n, cost, by });
            }
        }
        Ok(())
    }

    /// Records with a link of a type that is called so, and events of a year.
    fn in_links_and_dates(&self, n: usize, terms: &[Term], found: &mut Candidates) -> Result<()> {
        /// More of one type say nothing about each.
        const LINKS: usize = 300;
        let term = &terms[n];
        if term.optional || term.plain.chars().count() < 3 {
            return Ok(());
        }
        let mut say = |record: Id, distance: u32, words: String| {
            let one = Elsewhere {
                term: n,
                cost: SAID + distance,
                by: Through::Says(words),
            };
            found.of(record).add(terms.len(), one);
        };
        for relation in self.of_world("relation")? {
            let Body::Relation { name, inverse, .. } = &relation.body else {
                continue;
            };
            let (there, back) = (nearest(term, name), nearest(term, inverse));
            if there.is_none() && back.is_none() {
                continue;
            }
            let mut links = self.store.pointing_to("link", &relation.id)?;
            links.truncate(LINKS);
            for link in self.shown(links)? {
                let Body::Link { from, to, .. } = link.body else {
                    continue;
                };
                let (Some(a), Some(b)) = (self.name(&from)?, self.name(&to)?) else {
                    continue;
                };
                if let Some(distance) = there {
                    say(from, distance, format!("{name} {b}"));
                }
                if let Some(distance) = back {
                    say(to, distance, format!("{inverse} {a}"));
                }
            }
        }
        if term.plain.chars().any(char::is_numeric) {
            for event in self.shown(self.store.all("event")?)? {
                let Body::Event { record, when, .. } = event.body else {
                    continue;
                };
                let years = when.from.iter().chain(&when.to).map(|d| d.year.to_string());
                if let Some(year) = years.into_iter().find(|y| *y == term.plain) {
                    say(record, SAME, year);
                } else if turkish::words(&when.words).contains(&term.plain) {
                    say(record, SAME, when.words);
                }
            }
        }
        Ok(())
    }

    /// Records that are linked to one whose name has a word.
    fn among_linked(&self, terms: &[Term], reach: Reach, found: &mut Candidates) -> Result<()> {
        /// A word that is in more names than this says too little.
        const NAMES: usize = 40;
        let mut linked = vec![];
        for (n, term) in terms.iter().enumerate().filter(|(_, t)| !t.optional) {
            let cost = |c: &Candidate| c.costs.get(n).copied().flatten();
            let mut named: Vec<(u32, &Id)> = found
                .iter()
                .filter_map(|(id, c)| Some((cost(c).filter(|c| *c < LINKED)?, id)))
                .collect();
            named.sort_unstable();
            let mut names = 0;
            for (_, id) in named {
                // Its cost may come from a title. Only a name counts here.
                let Some(name) = self.name(id)? else {
                    continue;
                };
                let words = turkish::words(&name);
                let distances = words.iter().filter_map(|w| term.distance(w, true, reach));
                let Some(distance) = distances.min() else {
                    continue;
                };
                for record in self.beside(id)? {
                    let cost = LINKED + distance;
                    let by = Through::Linked(name.clone());
                    linked.push((record, Elsewhere { term: n, cost, by }));
                }
                names += 1;
                if names == NAMES {
                    break;
                }
            }
        }
        for (record, one) in linked {
            found.of(record).add(terms.len(), one);
        }
        Ok(())
    }

    /// Records that are one step away: by a link, by a mention in a text, or
    /// because the party came there in a session.
    fn beside(&self, record: &str) -> Result<BTreeSet<Id>> {
        let mut found: BTreeSet<Id> = self.links(record)?.into_iter().map(|l| l.record).collect();
        found.extend(self.mentioned_in(record)?.into_iter().map(|m| m.id));
        for section in self.parts("section", record)? {
            found.extend(index::mentions(&section.body));
        }
        found.extend(self.stops(record)?.into_iter().map(|s| s.place.id));
        for stop in self.shown(self.store.pointing_to("stop", record)?)? {
            if let Body::Stop { session, .. } = stop.body {
                found.insert(session);
            }
        }
        found.remove(record);
        Ok(found)
    }

    // ---- which of them do ----------------------------------------------------------

    fn best(
        &self,
        terms: &[Term],
        reach: Reach,
        candidates: &Candidates,
        limit: usize,
        hidden: &mut HashSet<Id>,
    ) -> Result<Vec<Hit>> {
        let mut order: Vec<_> = candidates
            .iter()
            .map(|(id, c)| {
                let (missing, cost) = c.at_best(terms);
                (missing, cost, Reverse(c.found.len()), id, c)
            })
            .collect();
        order.sort_unstable_by(|a, b| (a.0, a.1, a.2, a.3).cmp(&(b.0, b.1, b.2, b.3)));
        let mut hits: Vec<(Rank, Hit)> = vec![];
        // Some more are read than are asked for, because their order is only known then.
        let enough = limit * 2;
        for (missing, _, _, id, candidate) in order {
            if hits.len() >= enough {
                break;
            }
            // Nothing that is still to come has all the words.
            if missing > 0 && hits.iter().any(|(rank, _)| rank.0 == 0) {
                break;
            }
            if hidden.contains(id) {
                continue;
            }
            if self.name(id)?.is_none() {
                hidden.insert(id.clone());
                continue;
            }
            hits.extend(self.judge(terms, reach, id, candidate)?);
        }
        hits.sort_by_cached_key(|(rank, hit)| {
            (*rank, turkish::order(&hit.record_name), hit.record.clone())
        });
        hits.truncate(limit);
        Ok(hits.into_iter().map(|(_, hit)| hit).collect())
    }

    /// Reads a record as it is shown here.
    fn judge(
        &self,
        terms: &[Term],
        reach: Reach,
        record: &str,
        candidate: &Candidate,
    ) -> Result<Option<(Rank, Hit)>> {
        let Some(record_name) = self.name(record)? else {
            return Ok(None);
        };
        let mut places: Vec<Option<Spot>> = vec![None; terms.len()];
        let mut parts: Vec<Found> = vec![];
        let mut words = BTreeSet::new();
        let mut times = 0;
        let mut items = candidate.items.clone();
        let numbers: BTreeSet<i64> = candidate.found.iter().copied().collect();
        for n in numbers {
            items.extend(self.item_of(n)?);
        }
        for id in &items {
            let Some(shown) = self.item(id)? else {
                continue;
            };
            let is_name = matches!(shown.body, Body::Record { .. } | Body::Name { .. });
            let written = match shown.body {
                Body::Section { .. } => Written::of(&self.titled(shown)?.body),
                body => Written::of(&body),
            };
            // How well this part alone fits: less for each word that it has.
            let mut worth = 0;
            let mut has = BTreeSet::new();
            for (n, term) in terms.iter().enumerate() {
                let mut nearest: Option<Spot> = None;
                for text in &written.0 {
                    let Some((distance, count)) = look_in(term, text, reach, &mut words) else {
                        continue;
                    };
                    times += count;
                    let cost = text.place + STEP * distance;
                    if nearest.as_ref().is_none_or(|p| cost < p.cost) {
                        nearest = Some(Spot {
                            cost,
                            distance,
                            part: parts.len(),
                        });
                    }
                }
                let Some(place) = nearest else {
                    continue;
                };
                has.insert(n);
                if !term.optional {
                    worth += 100 - place.cost.min(99);
                }
                if places[n].as_ref().is_none_or(|p| place.cost < p.cost) {
                    places[n] = Some(place);
                }
            }
            if !has.is_empty() {
                parts.push(Found {
                    item: id.clone(),
                    written,
                    worth,
                    has,
                    is_name,
                });
            }
        }
        let mut through: Vec<Through> = vec![];
        let mut missing = vec![];
        let (mut cost, mut distance, mut found) = (0, 0, 0);
        for (n, term) in terms.iter().enumerate() {
            let best = candidate
                .elsewhere
                .iter()
                .filter(|e| e.term == n)
                .min_by_key(|e| e.cost);
            match (&places[n], best) {
                (Some(place), _) => {
                    // What only asks can help, but not decide.
                    if term.optional {
                        cost = u32::saturating_sub(cost, 1);
                    } else {
                        cost += place.cost;
                        distance += place.distance;
                    }
                    found += 1;
                }
                (None, Some(other)) if !term.optional => {
                    cost += other.cost;
                    found += 1;
                    if !through.contains(&other.by) {
                        through.push(other.by.clone());
                    }
                }
                _ if term.optional => {}
                _ => missing.push(term.typed.clone()),
            }
        }
        if found == 0 || missing.len() == terms.iter().filter(|t| !t.optional).count() {
            return Ok(None);
        }
        // Words that stand together mean more than scattered ones.
        let needed: Vec<usize> = (0..terms.len()).filter(|n| !terms[*n].optional).collect();
        let used: BTreeSet<usize> = needed
            .iter()
            .filter_map(|n| Some(places[*n].as_ref()?.part))
            .collect();
        let together = |p: &&Found| needed.iter().all(|n| p.has.contains(n));
        if !parts.iter().any(|p| together(&p)) {
            cost += SCATTERED * (used.len() as u32).saturating_sub(1);
        } else if parts.iter().any(|p| p.written.has_in_order(terms)) {
            cost = cost.saturating_sub(1);
        }
        let place = match parts.iter().any(|p| p.is_name && together(&p)) {
            true => Place::Name,
            false if used.is_empty() => Place::Through,
            false => Place::Text,
        };
        // The name is shown in any case, and the best of the other parts with it. That
        // part is what the page opens with, unless the name has all the words.
        let is_name = |p: &Found| p.item == record;
        let in_name = parts.iter().any(|p| is_name(p) && together(&p));
        let shown = parts
            .iter()
            .filter(|p| !is_name(p))
            .rev()
            .max_by_key(|p| p.worth);
        // "sınır" before "sinir" when the letters were typed in full.
        let as_written: BTreeSet<String> = words.iter().map(|w| turkish::lower(w)).collect();
        let other_letters = !terms.iter().filter(|t| !t.optional).all(|t| {
            let typed = turkish::lower(&t.typed);
            as_written.iter().any(|w| w.contains(&typed))
        });
        // "Kale" before "Kale Kapısı"
        let extra = match parts.iter().any(is_name) {
            true => turkish::words(&record_name).len(),
            false => 0,
        };
        let rank = (missing.len(), cost, other_letters, extra, Reverse(times));
        let hit = Hit {
            record: record.into(),
            record_name,
            item: shown.filter(|_| !in_name).map(|p| p.item.clone()),
            title: shown.map(|p| p.written.title()).unwrap_or_default(),
            text: shown.map(|p| p.written.text()).unwrap_or_default(),
            words: words.into_iter().collect(),
            parts: parts.iter().map(|p| p.item.clone()).collect(),
            through,
            place,
            missing,
            distance,
        };
        Ok(Some((rank, hit)))
    }
}

/// A part of a record that has some of the words.
struct Found {
    item: Id,
    written: Written,
    /// More the more words it has and the better they fit.
    worth: u32,
    /// Which words it has.
    has: BTreeSet<usize>,
    is_name: bool,
}

impl Candidate {
    fn may_cost(&mut self, term: usize, terms: usize, cost: u32) {
        self.costs.resize(terms, None);
        let known = &mut self.costs[term];
        *known = Some(known.map_or(cost, |k| k.min(cost)));
    }

    fn add(&mut self, terms: usize, one: Elsewhere) {
        self.may_cost(one.term, terms, one.cost);
        self.elsewhere.push(one);
    }

    /// How many words are missing, and what the others cost at least.
    fn at_best(&self, terms: &[Term]) -> (usize, u32) {
        let costs = || {
            let costs = terms.iter().zip(&self.costs);
            costs.filter(|(t, _)| !t.optional).map(|(_, c)| c)
        };
        let missing = costs().filter(|c| c.is_none()).count();
        (missing, costs().flatten().sum())
    }
}

/// An item with the places in which words can be found.
struct Written(Vec<Text>);

struct Text {
    /// What a word costs here.
    place: u32,
    text: String,
    /// Each word as it is written, and in plain form.
    words: Vec<(String, String)>,
}

impl Written {
    fn of(body: &Body) -> Written {
        let texts = match body {
            Body::Record { name, .. } => vec![(IN_NAME, name.clone())],
            Body::Name { name, note, .. } => {
                vec![(IN_NAME, name.clone()), (IN_TEXT, note.clone())]
            }
            Body::Section {
                title,
                content,
                believed_by,
                ..
            } => {
                let content = match content {
                    Content::Text(text) | Content::Number(text) => text.clone(),
                    Content::Date(when) => when.words.clone(),
                    Content::YesNo(_) => String::new(),
                };
                vec![
                    (IN_TITLE, title.clone()),
                    (IN_TEXT, index::without_link_targets(&content)),
                    (IN_TEXT, believed_by.clone()),
                ]
            }
            Body::Pin { title, note, .. } => {
                vec![(IN_TITLE, title.clone()), (IN_TEXT, note.clone())]
            }
            Body::Map { name, .. } | Body::PoliticalMap { name, .. } | Body::Road { name, .. } => {
                vec![(IN_TITLE, name.clone())]
            }
            Body::Link { note, .. } => vec![(IN_TEXT, note.clone())],
            Body::Picture { caption, .. } => vec![(IN_TEXT, caption.clone())],
            _ => vec![],
        };
        Written::with(texts)
    }

    pub fn with(texts: Vec<(u32, String)>) -> Written {
        let split = |(place, text): (u32, String)| {
            let words = turkish::split(&text).into_iter();
            let words = words.map(|w| (w.to_string(), turkish::plain(w))).collect();
            Text { place, text, words }
        };
        Written(texts.into_iter().map(split).collect())
    }

    fn title(&self) -> String {
        let titles = self.0.iter().filter(|t| t.place != IN_TEXT);
        titles.map(|t| t.text.as_str()).collect()
    }

    fn text(&self) -> String {
        let texts = self.0.iter().filter(|t| t.place == IN_TEXT);
        let texts: Vec<_> = texts.map(|t| t.text.trim()).collect();
        texts.join("\n").trim().to_string()
    }

    /// Whether the words follow each other somewhere as they were typed.
    fn has_in_order(&self, terms: &[Term]) -> bool {
        let near = |(term, (_, word)): (&Term, &(String, String))| {
            let distance = term.distance(word, false, Reach::Near);
            distance.is_some_and(|d| d < BEGINS)
        };
        terms.len() > 1
            && self.0.iter().any(|text| {
                let mut runs = text.words.windows(terms.len());
                runs.any(|run| terms.iter().zip(run).all(near))
            })
    }
}

/// How near a text comes to a word, and how often. Adds what was found as it is written.
fn look_in(
    term: &Term,
    text: &Text,
    reach: Reach,
    found: &mut BTreeSet<String>,
) -> Option<(u32, usize)> {
    let mut nearest: Option<u32> = None;
    let mut times = 0;
    for (n, (written, word)) in text.words.iter().enumerate() {
        let distance = term.distance(word, text.place == IN_NAME, reach);
        let next = text.words.get(n + 1);
        let next = next.filter(|(_, next)| term.is_apart(word, next));
        let Some(distance) = distance.into_iter().chain(next.map(|_| INFLECTED)).min() else {
            continue;
        };
        nearest = Some(nearest.map_or(distance, |n| n.min(distance)));
        times += 1;
        found.insert(written.clone());
        found.extend(next.map(|(written, _)| written.clone()));
    }
    nearest.map(|n| (n, times))
}

/// How near the name of a field or category comes to a word.
fn nearest(term: &Term, name: &str) -> Option<u32> {
    let long = term.plain.chars().count() >= 3;
    let words = turkish::words(name);
    let distances = words
        .iter()
        .filter_map(|w| term.distance_unknown(w, Reach::Near));
    distances
        .filter(|d| *d <= INFLECTED || long && *d <= BEGINS)
        .min()
}

fn name_of(body: &Body) -> String {
    match body {
        Body::Record { name, .. } => name.clone(),
        _ => String::new(),
    }
}
