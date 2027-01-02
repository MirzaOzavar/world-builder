//! The species and the languages that the characters of a world can have: a list of each for
//! every world, in the field of the ready template. Before there was a list of species, each
//! was typed by hand. Such a text stays as it is until the user says what it means.

use crate::defaults::{LANGUAGES, category_id, key_of, template_id};
use crate::index::linked_parts;
use crate::model::{Body, Content, FieldKind, Id, id_for};
use crate::store::Store;
use crate::structure::new_section;
use crate::turkish::{order, words};
use crate::view::{Mark, Named, Scope, Shown, View, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};

/// In a shorter name one letter makes another one: an orc is no orca.
const LONG_ENOUGH: usize = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WordList {
    /// A character has one.
    Species,
    /// A character has any number, each as a value of its own, so that players can know of
    /// one and not of another.
    Languages,
}

impl WordList {
    pub(crate) fn field(self, world: &str) -> Id {
        let key = match self {
            WordList::Species => "species".into(),
            WordList::Languages => key_of(LANGUAGES),
        };
        id_for("field", &template_id(world, "character"), &key)
    }

    /// The category with pages about them.
    fn pages(self) -> &'static str {
        match self {
            WordList::Species => "species_peoples/species_lineages",
            WordList::Languages => "species_peoples/languages_naming_traditions",
        }
    }
}

/// A word of a list, and the characters here that have it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ListWord {
    pub name: String,
    pub records: Vec<Named>,
    /// For one that is not on the list: the one there, or on more pages,
    /// that is probably meant.
    pub like: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct WordListPage {
    /// Nothing if the user deleted it.
    pub field: Option<Id>,
    pub listed: Vec<ListWord>,
    /// What pages say that is not on the list.
    pub written: Vec<ListWord>,
    /// Pages about something that is not on the list.
    pub pages: Vec<String>,
}

/// A name as it is read: without the target of a link, and without spare spaces.
pub(crate) fn clean(text: &str) -> String {
    let read: String = linked_parts(text)
        .into_iter()
        .map(|(words, _)| words)
        .collect();
    read.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The same for "Half-Elf", "half elf" and "HALFELF".
pub(crate) fn key(name: &str) -> String {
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
    pub(crate) fn said_in(&self, field: &str) -> Result<Vec<Shown>> {
        self.shown(self.store.pointing_to("section", field)?)
    }

    /// The field for it, if the user did not delete it, and its list.
    pub fn word_list(&self, which: WordList) -> Result<Option<(Id, Vec<String>)>> {
        let template = template_id(self.world(), "character");
        let field = which.field(self.world());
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
        let Some((field, _)) = self.word_list(WordList::Species)? else {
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
    pub fn word_list_page(&self, which: WordList) -> Result<WordListPage> {
        let Some((field, listed)) = self.word_list(which)? else {
            return Ok(WordListPage::default());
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
        let about = category_id(self.world(), which.pages());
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
            .map(|name| ListWord {
                records: of.remove(name).unwrap_or_default(),
                name: name.clone(),
                like: None,
            })
            .collect();
        // Those that most characters have come first.
        let mut written: Vec<ListWord> = of
            .into_iter()
            .map(|(name, records)| ListWord {
                like: None,
                name,
                records,
            })
            .collect();
        written.sort_by_cached_key(|s| {
            (
                usize::MAX - s.records.len(),
                !s.name.starts_with(char::is_uppercase),
                order(&s.name),
            )
        });
        // Without a list, the spelling that most of them have is taken to be right.
        let mut right = listed;
        for species in &mut written {
            species.like = like(&species.name, &right);
            if species.like.is_none() {
                right.push(species.name.clone());
            }
        }
        Ok(WordListPage {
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
    pub fn change_word_list(
        &mut self,
        scope: Scope,
        which: WordList,
        add: &[String],
        remove: &[String],
        changes: &[(String, String)],
    ) -> Result<usize> {
        self.atomically(|s| {
            let gone = || Error::NotFound("the field for the list".into());
            let (field, parts) = {
                let view = s.view(scope, Viewer::Owner)?;
                let (field, _) = view.word_list(which)?.ok_or_else(gone)?;
                let mut parts = view.said_in(&field)?;
                parts.retain(|p| view.campaign().is_none() || p.mark != Mark::World);
                (field, parts)
            };
            s.write_list(&field, add, remove)?;
            // What each record has, so that it does not get the same language twice.
            let mut has: HashSet<(Id, String)> = parts.iter().filter_map(said).collect();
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
                let (Some(before), Some(after)) = (said(&part), said_by(&new)) else {
                    continue;
                };
                if before == after {
                    continue;
                }
                has.remove(&before);
                if has.insert(after) {
                    s.edit(scope, &part.id, &part.body, &new)?;
                } else {
                    s.remove(scope, &part.id)?;
                }
                changed += 1;
            }
            Ok(changed)
        })
    }

    /// Puts words on a list and takes others off it.
    pub(crate) fn write_list(
        &mut self,
        field: &str,
        add: &[String],
        remove: &[String],
    ) -> Result<()> {
        if add.is_empty() && remove.is_empty() {
            return Ok(());
        }
        let mut body = self.get(field)?.body;
        let before = body.clone();
        let Body::Field { expects, .. } = &mut body else {
            return Err(Error::NotFound(format!("field {field}")));
        };
        let mut list = match expects {
            FieldKind::Choice { options } => std::mem::take(options),
            _ => vec![],
        };
        list.retain(|l| !remove.contains(l));
        add_to(&mut list, add);
        *expects = FieldKind::Choice { options: list };
        if body == before {
            return Ok(());
        }
        self.put(field, &body)
    }

    /// Gives a character these languages, in the spelling of the list. What is not on the
    /// list yet is put there. Nothing for what the character has already. Answers how many
    /// are new to it.
    pub fn add_languages(&mut self, scope: Scope, record: &str, names: &[String]) -> Result<usize> {
        self.atomically(|s| {
            let gone = || Error::NotFound("the field for the languages".into());
            let (field, _) = s
                .view(scope, Viewer::Owner)?
                .word_list(WordList::Languages)?
                .ok_or_else(gone)?;
            s.write_list(&field, names, &[])?;
            let (listed, mut has) = {
                let view = s.view(scope, Viewer::Owner)?;
                let (_, listed) = view.word_list(WordList::Languages)?.ok_or_else(gone)?;
                let parts = view.parts("section", record)?;
                let has: HashSet<String> = parts
                    .iter()
                    .filter(
                        |p| matches!(&p.body, Body::Section { field: Some(f), .. } if *f == field),
                    )
                    .filter_map(said)
                    .map(|(_, name)| key(&name))
                    .collect();
                (listed, has)
            };
            let mut added = 0;
            for name in names {
                let name = key(&clean(name));
                let Some(listed) = listed.iter().find(|l| key(l) == name) else {
                    continue;
                };
                if !has.insert(name) {
                    continue;
                }
                let mut body = new_section(record, "", Content::Text(listed.clone()));
                if let Body::Section { field: of, .. } = &mut body {
                    *of = Some(field.clone());
                }
                s.create(scope, body, false)?;
                added += 1;
            }
            Ok(added)
        })
    }

    /// Whether the characters of this world never had the field for languages. It is not
    /// missed by who deleted it, or made one of their own.
    pub fn misses_languages(&self, world: &str) -> Result<bool> {
        let template = template_id(world, "character");
        let has_template = self.get_any(&template)?.is_some_and(|t| !t.deleted);
        if !has_template || self.get_any(&WordList::Languages.field(world))?.is_some() {
            return Ok(false);
        }
        let own = [
            "languages",
            "language",
            "knownlanguages",
            "spokenlanguages",
            "diller",
            "bildigidiller",
        ];
        Ok(!self.children("field", &template)?.iter().any(
            |f| matches!(&f.body, Body::Field { name, .. } if own.contains(&key(name).as_str())),
        ))
    }

    /// Gives the characters of an older world the field that new worlds have. Made on two
    /// computers, it is the same.
    pub fn add_languages_field(&mut self, world: &str) -> Result<()> {
        if !self.misses_languages(world)? {
            return Ok(());
        }
        self.atomically(|s| {
            let template = template_id(world, "character");
            let id = WordList::Languages.field(world);
            let mut body = Body::Field {
                template: template.clone(),
                name: LANGUAGES.into(),
                key: Some(key_of(LANGUAGES)),
                expects: FieldKind::Choice { options: vec![] },
                position: 0,
            };
            let end = s.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = end);
            s.put(&id, &body)?;
            // Where a new world has it, if that is still there.
            let before = id_for("field", &template, "title_or_occupation");
            if s.children("field", &template)?
                .iter()
                .any(|f| f.id == before)
            {
                s.move_after(&id, Some(&before))?;
            }
            Ok(())
        })
    }
}

/// The record and the word that stands there.
fn said(part: &Shown) -> Option<(Id, String)> {
    said_by(&part.body)
}

fn said_by(body: &Body) -> Option<(Id, String)> {
    match body {
        Body::Section {
            record,
            content: Content::Text(text),
            ..
        } => Some((record.clone(), clean(text))),
        _ => None,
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
