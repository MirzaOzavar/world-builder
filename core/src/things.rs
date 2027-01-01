//! Search over everything the user can make: pages, and also what has none, such as
//! fights, notes and categories. From a world its campaigns are searched too.

use crate::index;
use crate::model::{Body, CampaignMode, Id};
use crate::search::{Hit, Place, Through};
use crate::store::Store;
use crate::term::{Reach, Term, all_terms};
use crate::view::{Named, Scope, View, Viewer};
use crate::{Result, turkish};
use std::collections::{BTreeSet, HashSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum MatchKind {
    Record,
    Combat,
    Creature,
    RandomTable,
    Category,
    Campaign,
    Note,
    /// A step of a session with what is written at it, or a session's plan.
    Step,
}

/// Something that was found.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Match {
    pub kind: MatchKind,
    pub id: Id,
    pub name: String,
    /// The part of a page that fits best, with its title.
    pub item: Option<Id>,
    pub title: String,
    pub text: String,
    /// The words that were found, as they are written.
    pub words: Vec<String>,
    pub through: Vec<Through>,
    pub place: Place,
    /// Typed words it does not have. Only when nothing has them all.
    pub missing: Vec<String>,
    pub distance: u32,
    /// The campaign it is in, if that is not the one that is open.
    pub campaign: Option<Named>,
}

impl From<Hit> for Match {
    fn from(hit: Hit) -> Match {
        Match {
            kind: MatchKind::Record,
            id: hit.record,
            name: hit.record_name,
            item: hit.item,
            title: hit.title,
            text: hit.text,
            words: hit.words,
            through: hit.through,
            place: hit.place,
            missing: hit.missing,
            distance: hit.distance,
            campaign: None,
        }
    }
}

impl Store {
    /// Everything of a world or campaign that has the words: first by its name, then
    /// by its text, then what is only linked to such a page.
    pub fn search(
        &self,
        place: &str,
        viewer: Viewer,
        query: &str,
        most: usize,
    ) -> Result<Vec<Match>> {
        let view = self.view(self.scope_of(place)?, viewer)?;
        let terms = all_terms(self, query)?;
        if terms.is_empty() {
            return Ok(vec![]);
        }
        let mut found: Vec<Match> = view
            .search(query, most)?
            .into_iter()
            .map(Match::from)
            .collect();
        if viewer == Viewer::Owner {
            let has_all = |found: &[Match]| found.iter().any(|m| m.missing.is_empty());
            let campaigns = match view.campaign() {
                None => self.campaigns_of(view.world())?,
                Some(_) => vec![],
            };
            found.extend(view.things(&terms, Reach::Near)?);
            for (campaign, _) in &campaigns {
                found.extend(named(&terms, campaign, Reach::Near));
            }
            let here: HashSet<Id> = found.iter().map(|m| m.id.clone()).collect();
            for (campaign, mode) in &campaigns {
                let inside = self.view(Scope::Campaign(&campaign.id), viewer)?;
                let mut theirs = inside.things(&terms, Reach::Near)?;
                for hit in inside.search(query, most)? {
                    // What a campaign copied from the world is there already.
                    let source = match self.get(&hit.record)?.body {
                        Body::Record {
                            copy_of: Some(source),
                            ..
                        } if *mode == CampaignMode::SeparateCopy => source,
                        _ => hit.record.clone(),
                    };
                    if !here.contains(&source) {
                        theirs.push(hit.into());
                    }
                }
                theirs.retain(|m| !here.contains(&m.id));
                for one in &mut theirs {
                    one.campaign = Some(campaign.clone());
                }
                found.extend(theirs);
            }
            if !has_all(&found) {
                found.extend(view.things(&terms, Reach::Any)?);
            }
        }
        let fewest = found.iter().map(|m| m.missing.len()).min();
        found.retain(|m| Some(m.missing.len()) == fewest);
        // Pages stay in their own order among each other, which is that of the distance
        // for those found by their names.
        found.sort_by_key(|m| {
            let distance = if m.place == Place::Name {
                m.distance.min(3)
            } else {
                0
            };
            (m.place, distance, m.campaign.is_some(), m.kind)
        });
        found.truncate(most);
        Ok(found)
    }

    fn campaigns_of(&self, world: &str) -> Result<Vec<(Named, CampaignMode)>> {
        let campaigns = self.children("campaign", world)?.into_iter();
        Ok(campaigns
            .filter_map(|c| match c.body {
                Body::Campaign { name, mode, .. } => Some((Named { id: c.id, name }, mode)),
                _ => None,
            })
            .collect())
    }
}

impl View<'_> {
    /// What has no page of its own.
    fn things(&self, terms: &[Term], reach: Reach) -> Result<Vec<Match>> {
        let mut found = vec![];
        let mut add = |kind, id: &Id, name: &str, text: String| {
            found.extend(fits(terms, kind, id, name, text, reach));
        };
        for combat in self.combats()? {
            let Body::Combat { name, .. } = &combat.body else {
                continue;
            };
            let mut fighters = BTreeSet::new();
            for fighter in self.parts("fighter", &combat.id)? {
                let Body::Fighter {
                    name,
                    record,
                    creature,
                    ..
                } = fighter.body
                else {
                    continue;
                };
                if !name.is_empty() {
                    fighters.insert(name);
                } else if let Some(record) = record {
                    fighters.extend(self.name(&record)?);
                } else if let Some(creature) = creature
                    && let Some(Body::Creature { name, .. }) = self.item(&creature)?.map(|c| c.body)
                {
                    fighters.insert(name);
                }
            }
            let fighters: Vec<String> = fighters.into_iter().collect();
            add(MatchKind::Combat, &combat.id, name, fighters.join(", "));
        }
        for session in self.store.all("session")? {
            let Body::Session { record, .. } = &session.body else {
                continue;
            };
            // Only those of this campaign have a name here.
            let Some(name) = self.name(record)? else {
                continue;
            };
            let plan = self.plan(record)?;
            // What is for the whole session is found with its name.
            let mut texts = vec![(record.clone(), name, vec![])];
            for step in plan.steps {
                if let Body::Step { name, text, .. } = step.body {
                    texts.push((step.id, index::in_words(&name), vec![text]));
                }
            }
            for item in plan.cards.into_iter().chain(plan.happenings) {
                let (step, said) = match item.body {
                    Body::Card {
                        step, name, about, ..
                    } => (step, format!("{name}\n{about}")),
                    Body::Happening { step, text, .. } => (step, text),
                    _ => continue,
                };
                let at = texts.iter().position(|(id, ..)| Some(id) == step.as_ref());
                texts[at.unwrap_or(0)].2.push(said);
            }
            for (id, name, said) in texts {
                // The page of the session itself is found as a page.
                if id != *record || !said.is_empty() {
                    let said = index::without_link_targets(&said.join("\n"));
                    add(MatchKind::Step, &id, &name, said);
                }
            }
        }
        // These belong to the whole world, or are searched where they are.
        for creature in self.creatures()? {
            if let Body::Creature {
                name, about, text, ..
            } = &creature.body
            {
                let text = format!("{about}\n{text}");
                add(MatchKind::Creature, &creature.id, name, text);
            }
        }
        for table in self.random_tables()? {
            if let Body::RandomTable {
                name,
                people,
                entries,
                ..
            } = &table.body
            {
                let text = format!("{people}\n{entries}");
                add(MatchKind::RandomTable, &table.id, name, text);
            }
        }
        for row in self.categories()? {
            if let Body::Category { name, .. } = &row.category.body {
                add(MatchKind::Category, &row.category.id, name, String::new());
            }
        }
        for note in self.quick_notes()? {
            if let Body::Note { text, .. } = &note.body {
                add(MatchKind::Note, &note.id, "", text.clone());
            }
        }
        Ok(found)
    }
}

fn named(terms: &[Term], one: &Named, reach: Reach) -> Option<Match> {
    let (id, name) = (&one.id, &one.name);
    fits(terms, MatchKind::Campaign, id, name, String::new(), reach)
}

/// The thing as it was found, if it has every word.
fn fits(
    terms: &[Term],
    kind: MatchKind,
    id: &Id,
    name: &str,
    text: String,
    reach: Reach,
) -> Option<Match> {
    let mut words = BTreeSet::new();
    let mut look = |term: &Term, text: &str| {
        let mut nearest = None;
        for written in turkish::split(text) {
            if let Some(distance) = term.distance_unknown(&turkish::plain(written), reach) {
                nearest = Some(nearest.map_or(distance, |n: u32| n.min(distance)));
                words.insert(written.to_string());
            }
        }
        nearest
    };
    let mut distance = 0;
    let mut place = Place::Name;
    for term in terms {
        let (in_name, in_text) = (look(term, name), look(term, &text));
        if term.optional {
            continue;
        }
        if in_name.is_none() {
            place = Place::Text;
        }
        distance += in_name.or(in_text)?;
    }
    Some(Match {
        kind,
        id: id.clone(),
        name: name.into(),
        item: None,
        title: String::new(),
        text,
        words: words.into_iter().collect(),
        through: vec![],
        place,
        missing: vec![],
        distance,
        campaign: None,
    })
}
