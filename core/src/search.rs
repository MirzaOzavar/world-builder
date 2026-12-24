//! Search, and the names offered while typing `@`.
//!
//! What may be found is decided by [`View`], so a screen cannot show a hidden
//! section by mistake.

use crate::index::searchable;
use crate::model::{Body, Id};
use crate::store::Store;
use crate::view::{Mark, Shown, View, Viewer};
use crate::{Result, turkish};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hit {
    pub record: Id,
    pub record_name: String,
    /// The part of the record that matched. Empty when it was its name.
    pub item: Option<Id>,
    pub text: String,
    /// 0 for the word itself, 1 for its inflections, 2 for words that share a
    /// root, 3 for words that only start alike. Summed over the query's words.
    pub distance: u32,
}

/// Words in the data that one typed word should find, with their distance.
type Term = BTreeMap<String, u32>;

impl View<'_> {
    pub fn search(&self, query: &str, limit: usize) -> Result<Vec<Hit>> {
        self.find(query, limit, false)
    }

    /// Records whose name, or another name, fits what was typed after `@`.
    /// Before anything is typed, those changed last.
    pub fn suggest(&self, typed: &str, limit: usize) -> Result<Vec<Hit>> {
        if !turkish::words(typed).is_empty() {
            let mut hits = self.find(typed, limit * 2, true)?;
            let mut seen = BTreeSet::new();
            hits.retain(|h| seen.insert(h.record.clone()));
            hits.truncate(limit);
            return Ok(hits);
        }
        let mut records = self.records()?;
        records.sort_by_key(|r| -r.at);
        records.truncate(limit);
        let mut hits = vec![];
        for record in records {
            hits.extend(self.hit(&record)?);
        }
        Ok(hits)
    }

    fn find(&self, query: &str, limit: usize, names_only: bool) -> Result<Vec<Hit>> {
        let terms: Vec<Term> = turkish::words(query)
            .iter()
            .map(|w| self.store.similar_words(w))
            .collect::<Result<_>>()?;
        if terms.is_empty() || limit == 0 {
            return Ok(vec![]);
        }
        let as_typed: Vec<String> = turkish::split(query)
            .iter()
            .map(|w| turkish::lower(w))
            .collect();
        // The nearest words first. Looking further is only needed while there
        // are too few results.
        let enough = limit.saturating_mul(4);
        let mut seen = BTreeSet::new();
        let mut hits = vec![];
        for furthest in 0..=3 {
            if hits.len() >= enough {
                break;
            }
            let Some(mut expression) = expression(&terms, furthest) else {
                continue;
            };
            if names_only {
                expression = format!("names : ({expression})");
            }
            let mut statement = self.store.db.prepare_cached(
                "SELECT item.id, item.body, coalesce(fts.names, fts.words), bm25(fts)
                 FROM fts CROSS JOIN item ON item.n = fts.rowid
                 WHERE fts MATCH ?1 ORDER BY fts.names IS NULL, bm25(fts), item.id",
            )?;
            let mut rows = statement.query([expression])?;
            while let Some(row) = rows.next()?
                && hits.len() < enough
            {
                let mut id: Id = row.get(0)?;
                if let Body::Difference { item, .. } =
                    serde_json::from_str(&row.get::<_, String>(1)?)?
                {
                    id = item;
                }
                if !seen.insert(id.clone()) {
                    continue;
                }
                let Some(shown) = self.item(&id)? else {
                    continue;
                };
                // The index knows the world's full text. What this viewer sees
                // can be something else, and only that may be found.
                let words = if shown.mark == Mark::Differs || self.viewer() == Viewer::Player {
                    turkish::words(&searchable(&shown.body).unwrap_or_default())
                } else {
                    row.get::<_, String>(2)?
                        .split(' ')
                        .map(String::from)
                        .collect()
                };
                let Some(distance) = distance(&terms, &words) else {
                    continue;
                };
                let Some(mut hit) = self.hit(&shown)? else {
                    continue;
                };
                hit.distance = distance;
                // "sınır" before "sinir" when the letters were typed in full.
                let written = turkish::lower(&hit.text);
                let other_letters = !as_typed.iter().all(|w| written.contains(w.as_str()));
                let rank: f64 = row.get(3)?;
                hits.push(((distance, hit.item.is_some(), other_letters), rank, hit));
            }
        }
        hits.sort_by(|a, b| {
            a.0.cmp(&b.0)
                .then(a.1.total_cmp(&b.1))
                .then_with(|| a.2.record.cmp(&b.2.record))
        });
        hits.truncate(limit);
        Ok(hits.into_iter().map(|h| h.2).collect())
    }

    /// Which record a found item leads to.
    fn hit(&self, shown: &Shown) -> Result<Option<Hit>> {
        let (record, item) = match &shown.body {
            Body::Record { .. } => (shown.id.clone(), None),
            Body::Name { record, .. }
            | Body::Section { record, .. }
            | Body::Map { record, .. }
            | Body::Picture { record, .. }
            | Body::Link { from: record, .. }
            | Body::Pin {
                record: Some(record),
                ..
            } => (record.clone(), Some(shown.id.clone())),
            Body::Pin { map, .. } => match self.item(map)?.map(|m| m.body) {
                Some(Body::Map { record, .. }) => (record, Some(shown.id.clone())),
                _ => return Ok(None),
            },
            _ => return Ok(None),
        };
        Ok(self.name(&record)?.map(|record_name| Hit {
            record,
            record_name,
            item,
            text: searchable(&shown.body).unwrap_or_default(),
            distance: 0,
        }))
    }
}

/// The question for the full-text index, with words up to a distance.
fn expression(terms: &[Term], furthest: u32) -> Option<String> {
    let mut parts = vec![];
    for term in terms {
        let words: Vec<_> = term
            .iter()
            .filter(|(_, distance)| **distance <= furthest)
            .map(|(word, _)| format!("\"{word}\""))
            .collect();
        if words.is_empty() {
            return None;
        }
        parts.push(format!("({})", words.join(" OR ")));
    }
    Some(parts.join(" AND "))
}

/// Summed distance of the nearest match of every term, if all occur.
fn distance(terms: &[Term], words: &[String]) -> Option<u32> {
    terms
        .iter()
        .map(|term| words.iter().filter_map(|w| term.get(w)).min().copied())
        .sum()
}

impl Store {
    fn similar_words(&self, word: &str) -> Result<Term> {
        let mut found = Term::new();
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
