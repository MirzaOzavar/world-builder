//! The species that the characters of a world can have: one list for each world, in the
//! field of the ready template. Before there was a list, each was typed by hand. Such a
//! text stays as it is until the user says what it means.

use crate::defaults::{SPECIES_PAGES, category_id, template_id};
use crate::index::linked_parts;
use crate::model::{Body, Content, FieldKind, Id, id_for};
use crate::store::Store;
use crate::turkish::{order, words};
use crate::view::{Mark, Named, Scope, Shown, View, Viewer};
use crate::{Error, Result};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};

/// In a shorter name one letter makes another one: an orc is no orca.
const LONG_ENOUGH: usize = 5;

/// A species, and the characters here that have it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Species {
    pub name: String,
    pub records: Vec<Named>,
    /// For one that is not on the list: the one there, or on more pages,
    /// that is probably meant.
    pub like: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct SpeciesPage {
    /// Nothing if the user deleted it.
    pub field: Option<Id>,
    pub listed: Vec<Species>,
    /// What pages say that is not on the list.
    pub written: Vec<Species>,
    /// Pages about a species that is not on the list.
    pub pages: Vec<String>,
}

/// A name as it is read: without the target of a link, and without spare spaces.
fn clean(text: &str) -> String {
    let read: String = linked_parts(text)
        .into_iter()
        .map(|(words, _)| words)
        .collect();
    read.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The same for "Half-Elf", "half elf" and "HALFELF".
fn key(name: &str) -> String {
    words(name).concat()
}

/// Whether one letter more, less or different, or two that changed places, is all.
fn one_slip(a: &str, b: &str) -> bool {
    let [a, b]: [Vec<char>; 2] = [a, b].map(|s| s.chars().collect());
    if a.len().min(b.len()) < LONG_ENOUGH {
        return false;
    }
    let same = a.iter().zip(&b).take_while(|(a, b)| a == b).count();
    let (a, b) = (&a[same..], &b[same..]);
    let without = |s: &[char], n: usize| s.get(n..).unwrap_or_default().to_vec();
    without(a, 1) == b
        || without(b, 1) == a
        || without(a, 1) == without(b, 1)
        || (a.len() > 1 && b.len() > 1 && a[0] == b[1] && a[1] == b[0] && a[2..] == b[2..])
}

/// Which one of the list is probably meant. Nothing for one that only contains another: a
/// sea elf is more than an elf.
fn like(name: &str, listed: &[String]) -> Option<String> {
    let typed = key(name);
    let find = |fits: &dyn Fn(&str) -> bool| listed.iter().find(|l| fits(&key(l))).cloned();
    find(&|l| l == typed).or_else(|| find(&|l| one_slip(l, &typed)))
}

fn add_to(list: &mut Vec<String>, names: &[String]) {
    let mut known: HashSet<String> = list.iter().map(|l| key(l)).collect();
    for name in names.iter().map(|n| clean(n)) {
        if !key(&name).is_empty() && known.insert(key(&name)) {
            list.push(name);
        }
    }
}

impl View<'_> {
    /// What stands in a field, on all pages.
    fn said_in(&self, field: &str) -> Result<Vec<Shown>> {
        self.shown(self.store.pointing_to("section", field)?)
    }

    /// The field for the species, if the user did not delete it, and its list.
    pub fn species_list(&self) -> Result<Option<(Id, Vec<String>)>> {
        let template = template_id(self.world(), "character");
        let field = id_for("field", &template, "species");
        // The template can be in the trash, with a field that is not.
        if self.item(&template)?.is_none() {
            return Ok(None);
        }
        let Some(Body::Field { expects, .. }) = self.item(&field)?.map(|f| f.body) else {
            return Ok(None);
        };
        let mut listed = match expects {
            FieldKind::Choice { options } => options,
            _ => vec![],
        };
        listed.sort_by_cached_key(|l| order(l));
        Ok(Some((field, listed)))
    }

    /// What the pages of records say about their species.
    pub fn species(&self) -> Result<HashMap<Id, String>> {
        let Some((field, _)) = self.species_list()? else {
            return Ok(HashMap::new());
        };
        let mut found = HashMap::new();
        for section in self.said_in(&field)? {
            if let Body::Section {
                record,
                content: Content::Text(text),
                ..
            } = section.body
                && !clean(&text).is_empty()
            {
                found.entry(record).or_insert_with(|| clean(&text));
            }
        }
        Ok(found)
    }

    /// The list, and what is not on it. A campaign tells only of what is its own.
    pub fn species_page(&self) -> Result<SpeciesPage> {
        let Some((field, listed)) = self.species_list()? else {
            return Ok(SpeciesPage::default());
        };
        let names: HashMap<Id, String> = self
            .records()?
            .into_iter()
            .filter_map(|r| match r.body {
                Body::Record { name, .. } => Some((r.id, name)),
                _ => None,
            })
            .collect();
        let mut of: BTreeMap<String, Vec<Named>> = BTreeMap::new();
        for section in self.said_in(&field)? {
            let own = self.campaign().is_none() || section.mark != Mark::World;
            if let Body::Section {
                record,
                content: Content::Text(text),
                ..
            } = section.body
                && own
                && let Some(name) = names.get(&record)
            {
                let species = clean(&text);
                let name = name.clone();
                let here = of.entry(species).or_default();
                if here.iter().all(|r| r.id != record) {
                    here.push(Named { id: record, name });
                }
            }
        }
        of.remove("");
        for records in of.values_mut() {
            records.sort_by_cached_key(|r| order(&r.name));
        }
        let mut pages = vec![];
        let about = category_id(self.world(), SPECIES_PAGES);
        if self.item(&about)?.is_some() {
            let known: HashSet<String> = listed.iter().map(|l| key(l)).collect();
            for record in self.records_in(&about, true)? {
                if let Some(name) = names.get(&record.id)
                    && !known.contains(&key(name))
                {
                    pages.push(name.clone());
                }
            }
        }
        let all = listed
            .iter()
            .map(|name| Species {
                records: of.remove(name).unwrap_or_default(),
                name: name.clone(),
                like: None,
            })
            .collect();
        // Those that most characters have come first.
        let mut written: Vec<Species> = of
            .into_iter()
            .map(|(name, records)| Species {
                like: None,
                name,
                records,
            })
            .collect();
        written.sort_by_cached_key(|s| (usize::MAX - s.records.len(), order(&s.name)));
        // Without a list, the spelling that most of them have is taken to be right.
        let mut right = listed;
        for species in &mut written {
            species.like = like(&species.name, &right);
            if species.like.is_none() {
                right.push(species.name.clone());
            }
        }
        Ok(SpeciesPage {
            field: Some(field),
            listed: all,
            written,
            pages,
        })
    }
}

impl Store {
    /// Changes the list: takes `remove` off it, and puts `add` on it unless they are there.
    /// `changes` says what characters have in place of another species. In a campaign these
    /// are only its own. Says how many pages changed.
    pub fn change_species(
        &mut self,
        scope: Scope,
        add: &[String],
        remove: &[String],
        changes: &[(String, String)],
    ) -> Result<usize> {
        self.atomically(|s| {
            let gone = || Error::NotFound("the field for the species".into());
            let (field, parts) = {
                let view = s.view(scope, Viewer::Owner)?;
                let (field, _) = view.species_list()?.ok_or_else(gone)?;
                let mut parts = view.said_in(&field)?;
                parts.retain(|p| view.campaign().is_none() || p.mark != Mark::World);
                (field, parts)
            };
            let mut body = s.get(&field)?.body;
            let before = body.clone();
            let Body::Field { expects, .. } = &mut body else {
                return Err(gone());
            };
            let mut list = match expects {
                FieldKind::Choice { options } => std::mem::take(options),
                _ => vec![],
            };
            list.retain(|l| !remove.contains(l));
            add_to(&mut list, add);
            *expects = FieldKind::Choice { options: list };
            if (!add.is_empty() || !remove.is_empty()) && body != before {
                s.put(&field, &body)?;
            }
            let mut changed = 0;
            for part in parts {
                let mut new = part.body.clone();
                let Body::Section {
                    content: Content::Text(text),
                    ..
                } = &mut new
                else {
                    continue;
                };
                let now = clean(text);
                let Some((_, to)) = changes.iter().find(|(from, _)| *from == now) else {
                    continue;
                };
                *text = clean(to);
                if new != part.body {
                    s.edit(scope, &part.id, &part.body, &new)?;
                    changed += 1;
                }
            }
            Ok(changed)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_another_spelling_is_taken_for_one_of_the_list() {
        let listed = ["Human", "Elf", "Half-Elf", "Tiefling", "Orc"].map(String::from);
        for (typed, meant) in [
            ("human", Some("Human")),
            ("HUMAN", Some("Human")),
            ("Humans", Some("Human")),
            ("half elf", Some("Half-Elf")),
            ("Halfelf", Some("Half-Elf")),
            ("Tieflng", Some("Tiefling")),
            ("Teifling", Some("Tiefling")),
            ("TİEFLİNG", Some("Tiefling")),
            // Each of these is another one.
            ("Sea Elf", None),
            ("Human Vampire", None),
            ("Orca", None),
            ("Elk", None),
            ("?", None),
        ] {
            assert_eq!(like(typed, &listed).as_deref(), meant, "{typed}");
        }
    }
}
