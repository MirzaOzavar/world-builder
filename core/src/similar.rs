//! Records that may be the same thing written twice. Joining them is always the
//! user's decision: names that look alike can mean different things.

use crate::model::{Body, Content, Home, Id, Item, Period, Visibility};
use crate::store::Store;
use crate::turkish::{order, plain, words};
use crate::view::{Mark, Named, Scope, Shown, View, Viewer};
use crate::{Error, Result};
use std::collections::{BTreeSet, HashMap};

/// Shorter words are too often one letter apart by chance.
const LONG_ENOUGH: usize = 5;

/// What [`Store::join`] or [`Store::replace_words`] changed, for undoing it.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Joined {
    /// Items as they were, and as joining left them.
    changed: Vec<(Option<Item>, Item)>,
}

/// A name in the form in which it is compared.
struct Written {
    record: usize,
    words: Vec<Vec<char>>,
    /// Without the spaces, so that Ak Kale and Akkale are the same.
    whole: String,
}

impl Written {
    fn new(record: usize, name: &str) -> Written {
        let words = words(name);
        Written {
            record,
            whole: words.concat(),
            words: words.iter().map(|w| without_doubles(w)).collect(),
        }
    }

    fn is_like(&self, other: &Written) -> bool {
        if self.whole == other.whole {
            return !self.whole.is_empty();
        }
        self.words.len() == other.words.len()
            && self.words.iter().zip(&other.words).all(|(a, b)| {
                let countless = |w: &[char]| w.iter().all(|c| !c.is_numeric());
                a == b
                    || a.len().min(b.len()) >= LONG_ENOUGH
                        && countless(a)
                        && countless(b)
                        && one_slip_apart(a, b)
            })
    }
}

/// Which letter is doubled is what people mistake most.
fn without_doubles(word: &str) -> Vec<char> {
    let mut letters: Vec<char> = word.chars().collect();
    // Room 11 is not room 1.
    if letters.iter().all(|c| !c.is_numeric()) {
        letters.dedup();
    }
    letters
}

/// One letter more, less or other, or two neighbours that changed places.
fn one_slip_apart(a: &[char], b: &[char]) -> bool {
    let (a, b) = if a.len() <= b.len() { (a, b) } else { (b, a) };
    if b.len() - a.len() > 1 {
        return false;
    }
    let start = a.iter().zip(b).take_while(|(x, y)| x == y).count();
    let (a, b) = (&a[start..], &b[start..]);
    if a.len() < b.len() {
        return *a == b[1..];
    }
    a.is_empty()
        || a[1..] == b[1..]
        || a.len() > 1 && a[0] == b[1] && a[1] == b[0] && a[2..] == b[2..]
}

fn is_of_world(shown: &Shown) -> bool {
    matches!(shown.mark, Mark::World | Mark::From(_))
}

impl View<'_> {
    /// Pairs of records of the world with names that look alike. Two that are
    /// linked to each other are known to be different.
    pub fn similar(&self) -> Result<Vec<(Named, Named)>> {
        let mut records = vec![];
        let mut names = vec![];
        for record in self.records()?.iter().filter(|r| is_of_world(r)) {
            let Body::Record { name, template, .. } = &record.body else {
                continue;
            };
            let named = Named {
                id: record.id.clone(),
                name: name.clone(),
            };
            names.push(Written::new(records.len(), name));
            records.push((named, template.clone()));
        }
        let places: HashMap<&Id, usize> = records
            .iter()
            .enumerate()
            .map(|(n, (r, _))| (&r.id, n))
            .collect();
        for other in self.shown(self.store.all("name")?)? {
            if let Body::Name { record, name, .. } = &other.body
                && let Some(n) = places.get(record)
            {
                names.push(Written::new(*n, name));
            }
        }
        let mut pairs = BTreeSet::new();
        for (i, a) in names.iter().enumerate() {
            for b in names[i + 1..].iter().filter(|b| b.record != a.record) {
                let (first, second) = (a.record.min(b.record), a.record.max(b.record));
                let template = |n: usize| records[n].1.as_ref();
                // A person and a town are the same only by a slip of a letter.
                let kinds_differ =
                    matches!((template(first), template(second)), (Some(x), Some(y)) if x != y);
                if a.is_like(b) && (!kinds_differ || a.whole == b.whole) {
                    pairs.insert((first, second));
                }
            }
        }
        let mut found = vec![];
        for (a, b) in pairs {
            let (a, b) = (&records[a].0, &records[b].0);
            if self.links(&a.id)?.iter().all(|l| l.record != b.id) {
                found.push((a.clone(), b.clone()));
            }
        }
        found.sort_by_cached_key(|(a, b)| (order(&a.name), order(&b.name)));
        Ok(found)
    }
}

impl Store {
    /// Makes two records of the world one. Everything of `gone` moves to `keep`,
    /// also what campaigns say about it, and whatever led to it leads to `keep`.
    /// Its name becomes another name. `gone` is then in the trash.
    pub fn join(&mut self, world: &str, keep: &str, gone: &str) -> Result<Joined> {
        self.atomically(|s| {
            let name = s.can_join(world, keep, gone)?;
            let mut joined = Joined::default();
            let mut items = s.items(
                "SELECT id, body, deleted, at, device FROM item
                 WHERE id != ?1 AND instr(body, ?1) ORDER BY n",
                &[&gone],
            )?;
            // Sections and pictures keep the order the user gave them.
            items.sort_by_key(|i| i.body.position());
            for item in &items {
                s.lead_to(keep, gone, item, &mut joined)?;
            }
            let record = s.get(gone)?;
            s.take_template(keep, &record.body, &mut joined)?;
            s.join_change(&mut joined, gone, &record.body, true)?;
            if name.1 != name.0 {
                let other = Body::Name {
                    record: keep.into(),
                    name: name.1,
                    note: String::new(),
                    period: Period::default(),
                    visibility: Visibility::Private,
                    home: Home::World,
                };
                s.join_change(&mut joined, &crate::model::new_id(), &other, false)?;
            }
            Ok(joined)
        })
    }

    /// Undoes [`Store::join`] or [`Store::replace_words`]. What was changed since then stays as it is.
    pub fn separate(&mut self, joined: &Joined) -> Result<()> {
        self.atomically(|s| {
            // The record comes back before what belongs to it.
            for (before, after) in joined.changed.iter().rev() {
                let now = s.get_any(&after.id)?.map(|i| (i.body, i.deleted));
                if now != Some((after.body.clone(), after.deleted)) {
                    continue;
                }
                match before {
                    Some(before) => s.write(&before.id, &before.body, before.deleted)?,
                    None => s.write(&after.id, &after.body, true)?,
                }
            }
            Ok(())
        })
    }

    /// Both names, if these two can be joined.
    fn can_join(&self, world: &str, keep: &str, gone: &str) -> Result<(String, String)> {
        let no = |why: &str| Err(Error::NotAllowed(why.into()));
        if keep == gone {
            return no("a record cannot be joined with itself");
        }
        let view = self.view(Scope::World(world), Viewer::Owner)?;
        let mut names = vec![];
        for id in [keep, gone] {
            let record = view.need(id)?;
            match &record.body {
                Body::Record { name, .. } if is_of_world(&record) => names.push(name.clone()),
                Body::Record { .. } => return no("this record is not part of the world yet"),
                _ => return Err(Error::NotFound(format!("record {id}"))),
            }
            if !self.children("session", id)?.is_empty() {
                return no("a session cannot be joined with another record");
            }
        }
        let gone = names.pop().unwrap_or_default();
        Ok((names.pop().unwrap_or_default(), gone))
    }

    /// Changes one item that speaks of `gone` so that it speaks of `keep`.
    fn lead_to(&mut self, keep: &str, gone: &str, item: &Item, joined: &mut Joined) -> Result<()> {
        // Identities are not found in anything else, so this reaches links in
        // texts and what campaigns say too.
        let text = serde_json::to_string(&item.body)?.replace(gone, keep);
        let mut body: Body = serde_json::from_str(&text)?;
        if item.deleted {
            return self.join_change(joined, &item.id, &body, true);
        }
        let drop =
            |s: &mut Store, joined: &mut Joined| s.join_change(joined, &item.id, &item.body, true);
        match &item.body {
            // What a campaign says about the record itself: its name there.
            Body::Difference { item: of, .. } if of == gone => return drop(self, joined),
            Body::Membership { category, .. } => {
                drop(self, joined)?;
                let id = crate::model::id_for("membership", keep, category);
                return self.join_change(joined, &id, &body, false);
            }
            Body::Star { campaign, .. } => {
                drop(self, joined)?;
                let place = campaign.as_deref().unwrap_or_default();
                let id = crate::model::id_for("star", keep, place);
                return self.join_change(joined, &id, &body, false);
            }
            Body::Heading { campaign, .. } => {
                drop(self, joined)?;
                let id = crate::headings::heading_id(keep, campaign.as_deref());
                return match self.get_any(&id)?.is_some_and(|i| !i.deleted) {
                    true => Ok(()),
                    false => self.join_change(joined, &id, &body, false),
                };
            }
            Body::Event { record, .. }
                if record == gone && !self.children("event", keep)?.is_empty() =>
            {
                return drop(self, joined);
            }
            Body::Link { .. } if self.is_link_known(&body)? => return drop(self, joined),
            Body::Section { record, .. } if record == gone => {
                let campaigns_say = !self.pointing_to("difference", &item.id)?.is_empty()
                    || !self.pointing_to("secret", &item.id)?.is_empty()
                    || !self.pointing_to("shown_to", &item.id)?.is_empty();
                if !campaigns_say && self.says_nothing_new(keep, &body)? {
                    return drop(self, joined);
                }
                if let Some(empty) = self.empty_one_like(keep, &body)? {
                    let place = empty.body.position().unwrap_or_default();
                    self.join_change(joined, &empty.id, &empty.body, true)?;
                    body.position_mut().into_iter().for_each(|p| *p = place);
                    return self.join_change(joined, &item.id, &body, false);
                }
            }
            _ => {}
        }
        let belongs = item.body.refs().first().is_some_and(|(of, _)| *of == gone);
        if belongs && item.body.position().is_some() {
            // After what is there.
            let to = self.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = to);
        }
        self.join_change(joined, &item.id, &body, false)
    }

    fn is_link_known(&self, new: &Body) -> Result<bool> {
        let Body::Link {
            from, to, relation, ..
        } = new
        else {
            return Ok(false);
        };
        if from == to {
            return Ok(true);
        }
        let mutual = matches!(
            self.get_any(relation)?.map(|r| r.body),
            Some(Body::Relation { name, inverse, .. }) if name == inverse
        );
        let turned = {
            let mut turned = new.clone();
            if let Body::Link { from, to, .. } = &mut turned {
                std::mem::swap(from, to);
            }
            turned
        };
        // Two links that say something else, such as other years, both stay.
        let same = |a: &Body, b: &Body| {
            let mut a = a.clone();
            if let (Body::Link { visibility: a, .. }, Body::Link { visibility: b, .. }) =
                (&mut a, b)
            {
                *a = *b;
            }
            a == *b
        };
        let known = self.pointing_to("link", from)?;
        Ok(known
            .iter()
            .any(|k| same(&k.body, new) || mutual && same(&k.body, &turned)))
    }

    /// Whether a section is empty, or says in a field what is there already.
    fn says_nothing_new(&self, keep: &str, new: &Body) -> Result<bool> {
        let Body::Section { field, content, .. } = new else {
            return Ok(false);
        };
        if is_empty(content) {
            return Ok(true);
        }
        let there = self.children("section", keep)?;
        Ok(field.is_some()
            && there.iter().any(|t| {
                matches!(&t.body, Body::Section { field: f, content: c, .. } if f == field && c == content)
            }))
    }

    /// An empty section with this heading, which the new one can stand in for.
    fn empty_one_like(&self, keep: &str, new: &Body) -> Result<Option<Item>> {
        let Body::Section {
            field, title, home, ..
        } = new
        else {
            return Ok(None);
        };
        for there in self.children("section", keep)? {
            if let Body::Section {
                field: f,
                title: t,
                content,
                home: h,
                ..
            } = &there.body
                && (f, h) == (field, home)
                && plain(t) == plain(title)
                && is_empty(content)
                && self.pointing_to("difference", &there.id)?.is_empty()
                && self.pointing_to("secret", &there.id)?.is_empty()
                && self.pointing_to("shown_to", &there.id)?.is_empty()
            {
                return Ok(Some(there));
            }
        }
        Ok(None)
    }

    /// The fields of `gone` come along if `keep` has none of its own.
    fn take_template(&mut self, keep: &str, gone: &Body, joined: &mut Joined) -> Result<()> {
        let mut body = self.get(keep)?.body;
        if let (
            Body::Record { template, .. },
            Body::Record {
                template: Some(new),
                ..
            },
        ) = (&mut body, gone)
            && template.is_none()
        {
            *template = Some(new.clone());
            self.join_change(joined, keep, &body, false)?;
        }
        Ok(())
    }

    pub(crate) fn join_change(
        &mut self,
        joined: &mut Joined,
        id: &str,
        to: &Body,
        deleted: bool,
    ) -> Result<()> {
        let before = self.get_any(id)?;
        if deleted {
            self.write(id, to, true)?;
        } else {
            self.put(id, to)?;
        }
        let after = self.get_any(id)?.ok_or(Error::NotFound(id.into()))?;
        joined.changed.push((before, after));
        Ok(())
    }
}

fn is_empty(content: &Content) -> bool {
    match content {
        Content::Text(text) | Content::Number(text) => text.trim().is_empty(),
        Content::YesNo(_) => false,
        Content::Date(when) => *when == crate::When::default(),
    }
}
