//! Search across records and sections.
//!
//! Visibility and campaign rules are applied here, where data is read, so a
//! screen cannot show a hidden section by mistake.

use crate::Result;
use crate::model::{Body, CampaignMode, Id, Item, Visibility, id_for};
use crate::store::Store;
use crate::turkish;
use rusqlite::{Connection, params};
use std::collections::{BTreeMap, BTreeSet, HashMap};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Viewer {
    Owner,
    /// Sees open sections, and names of records that have one.
    Player,
}

#[derive(Debug, Clone, Copy)]
pub enum Scope<'a> {
    World(&'a str),
    Campaign(&'a str),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hit {
    pub record: Id,
    pub record_name: String,
    /// Empty when the name of the record matched.
    pub section: Option<Id>,
    pub text: String,
    /// 0 for the word itself, 1 for its inflections, 2 for words that share a
    /// root, 3 for words that only start alike. Summed over the query's words.
    pub distance: u32,
}

/// Updates the index for one item. Runs in the same transaction as the change.
pub(crate) fn index(db: &Connection, n: i64, item: &Item) -> Result<()> {
    let text = match &item.body {
        Body::Record { name, .. } => name.clone(),
        Body::Section { title, text, .. } => format!("{title}\n{text}"),
        Body::Difference { text, .. } => text.clone(),
        _ => return Ok(()),
    };
    db.prepare_cached("DELETE FROM fts WHERE rowid = ?1")?
        .execute([n])?;
    if item.deleted {
        return Ok(());
    }
    let words = turkish::words(&without_link_targets(&text));
    db.prepare_cached("INSERT INTO fts (rowid, words) VALUES (?1, ?2)")?
        .execute(params![n, words.join(" ")])?;
    for word in words.iter().collect::<BTreeSet<_>>() {
        if db
            .prepare_cached("INSERT OR IGNORE INTO word VALUES (?1)")?
            .execute([word])?
            == 1
        {
            for stem in turkish::stems(word) {
                db.prepare_cached("INSERT OR IGNORE INTO stem VALUES (?1, ?2)")?
                    .execute([&stem, word])?;
            }
        }
    }
    Ok(())
}

/// Text is stored as Markdown, and a link to a record holds its identity:
/// `[Name](record:…)`. Only the name should be found.
fn without_link_targets(text: &str) -> String {
    let mut parts = text.split("](record:");
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        result.push(' ');
        result.push_str(part.split_once(')').map_or(part, |(_, rest)| rest));
    }
    result
}

impl Store {
    pub fn search(&self, query: &str, scope: Scope, viewer: Viewer) -> Result<Vec<Hit>> {
        let terms: Vec<BTreeMap<String, u32>> = turkish::words(query)
            .iter()
            .map(|w| self.similar_words(w))
            .collect::<Result<_>>()?;
        if terms.is_empty() || terms.iter().any(BTreeMap::is_empty) {
            return Ok(vec![]);
        }
        let expression = terms
            .iter()
            .map(|t| {
                let words: Vec<_> = t.keys().map(|w| format!("\"{w}\"")).collect();
                format!("({})", words.join(" OR "))
            })
            .collect::<Vec<_>>()
            .join(" AND ");
        let mut statement = self.db.prepare_cached(
            "SELECT item.id, fts.words, bm25(fts) FROM fts JOIN item ON item.n = fts.rowid
             WHERE fts MATCH ?1",
        )?;
        let rows = statement.query_map([expression], |r| {
            Ok((
                r.get::<_, Id>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, f64>(2)?,
            ))
        })?;

        let as_typed: Vec<String> = turkish::split(query)
            .iter()
            .map(|w| turkish::lower(w))
            .collect();
        let mut view = View::new(self, scope, viewer)?;
        let mut hits = vec![];
        for row in rows {
            let (id, words, rank) = row?;
            let Some(mut hit) = view.hit(&id)? else {
                continue;
            };
            let words: BTreeSet<&str> = words.split(' ').collect();
            hit.distance = terms
                .iter()
                .map(|t| {
                    let found = t.iter().filter(|(w, _)| words.contains(w.as_str()));
                    found.map(|(_, d)| *d).min().unwrap_or(3)
                })
                .sum();
            // "sınır" before "sinir" when the letters were typed in full.
            let written = turkish::lower(&hit.text);
            let other_letters = !as_typed.iter().all(|w| written.contains(w.as_str()));
            hits.push((
                hit.distance,
                hit.section.is_some(),
                other_letters,
                rank,
                hit,
            ));
        }
        hits.sort_by(|a, b| {
            (a.0, a.1, a.2)
                .cmp(&(b.0, b.1, b.2))
                .then(a.3.total_cmp(&b.3))
                .then_with(|| a.4.record.cmp(&b.4.record))
        });
        Ok(hits.into_iter().map(|h| h.4).collect())
    }

    /// Words in the data that a typed word should find, with their distance.
    fn similar_words(&self, word: &str) -> Result<BTreeMap<String, u32>> {
        let mut found: BTreeMap<String, u32> = BTreeMap::new();
        let mut add = |sql: &str, arg: &str, distance: u32| -> Result<()> {
            let mut query = self.db.prepare_cached(sql)?;
            for w in query.query_map([arg], |r| r.get::<_, String>(0))? {
                let d = found.entry(w?).or_insert(distance);
                *d = (*d).min(distance);
            }
            Ok(())
        };
        add("SELECT word FROM word WHERE word = ?1", word, 0)?;
        add("SELECT word FROM stem WHERE stem = ?1", word, 1)?;
        for stem in turkish::stems(word) {
            add("SELECT word FROM word WHERE word = ?1", &stem, 1)?;
            if stem.len() >= 3 {
                add("SELECT word FROM stem WHERE stem = ?1", &stem, 2)?;
            }
        }
        if word.chars().count() >= 2 {
            add(
                "SELECT word FROM word WHERE word >= ?1 AND word < ?1 || char(1114111)",
                word,
                3,
            )?;
        }
        Ok(found)
    }
}

/// What one viewer may find in one world or campaign.
struct View<'a> {
    store: &'a Store,
    viewer: Viewer,
    world: Id,
    campaign: Option<(Id, CampaignMode)>,
    /// Name per record, or nothing if the record is out of view.
    records: HashMap<Id, Option<String>>,
}

impl<'a> View<'a> {
    fn new(store: &'a Store, scope: Scope, viewer: Viewer) -> Result<Self> {
        let (world, campaign) = match scope {
            Scope::World(id) => (id.to_string(), None),
            Scope::Campaign(id) => match store.get(id)?.body {
                Body::Campaign { world, mode, .. } => (world, Some((id.to_string(), mode))),
                _ => return Err(crate::Error::NotFound(format!("campaign {id}"))),
            },
        };
        Ok(View {
            store,
            viewer,
            world,
            campaign,
            records: HashMap::new(),
        })
    }

    fn hit(&mut self, id: &str) -> Result<Option<Hit>> {
        let Ok(item) = self.store.get(id) else {
            return Ok(None);
        };
        let (section, found_text) = match &item.body {
            Body::Record { .. } => {
                let shown = self.record_name(id)?.is_some()
                    && (self.viewer == Viewer::Owner || self.has_open_section(id)?);
                let name = self.record_name(id)?.unwrap_or_default();
                return Ok(shown.then(|| Hit {
                    record: id.into(),
                    record_name: name.clone(),
                    section: None,
                    text: name,
                    distance: 0,
                }));
            }
            Body::Section { title, text, .. } => {
                // The campaign's own text stands in for this one.
                if let Some((campaign, _)) = &self.campaign
                    && self.store.get(&id_for("difference", campaign, id)).is_ok()
                {
                    return Ok(None);
                }
                (item.clone(), format!("{title}\n{text}"))
            }
            Body::Difference {
                campaign,
                section,
                text,
                ..
            } => {
                if self.campaign.as_ref().map(|c| &c.0) != Some(campaign) {
                    return Ok(None);
                }
                match self.store.get(section) {
                    Ok(section) => (section, text.clone()),
                    Err(_) => return Ok(None),
                }
            }
            _ => return Ok(None),
        };
        let Body::Section {
            record, visibility, ..
        } = &section.body
        else {
            return Ok(None);
        };
        if self.viewer == Viewer::Player && *visibility != Visibility::Open {
            return Ok(None);
        }
        Ok(self.record_name(record)?.map(|name| Hit {
            record: record.clone(),
            record_name: name,
            section: Some(section.id.clone()),
            text: found_text,
            distance: 0,
        }))
    }

    fn has_open_section(&self, record: &str) -> Result<bool> {
        Ok(self
            .store
            .children("section", record)?
            .iter()
            .any(|s| matches!(&s.body, Body::Section { visibility, .. } if *visibility == Visibility::Open)))
    }

    fn record_name(&mut self, id: &str) -> Result<Option<String>> {
        if let Some(known) = self.records.get(id) {
            return Ok(known.clone());
        }
        let name = match self.store.get(id).map(|i| i.body) {
            Ok(Body::Record {
                world,
                name,
                campaign,
                canon,
                copy_of,
            }) if world == self.world => {
                let shown = match &self.campaign {
                    None => copy_of.is_none(),
                    Some((own, mode)) => {
                        campaign.as_ref() == Some(own)
                            || (canon && *mode != CampaignMode::SeparateCopy)
                    }
                };
                shown.then_some(name)
            }
            _ => None,
        };
        self.records.insert(id.into(), name.clone());
        Ok(name)
    }
}
