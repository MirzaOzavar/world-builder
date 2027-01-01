//! What is touched when a record is gone: when a person dies, a place is destroyed or an
//! organization falls. It is only looked at here. Nothing is changed.

use crate::index::{in_words, mentions};
use crate::model::{
    Body, CardKind, Content, Date, FieldKind, Id, Part, Period, Progress, Truth, Visibility, When,
};
use crate::today::{Today, days_until};
use crate::view::{Named, Related, Shown, View, Viewer};
use crate::words::{Wanted, has_words};
use crate::{Error, Result, turkish};
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashSet};

/// Shorter names are too often a part of other words.
const SHORTEST_NAME: usize = 3;

/// A record on a page of these.
#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Touched {
    pub record: Id,
    pub name: String,
}

/// A part of a session that is not played yet.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct InPlan {
    /// The record of the session.
    pub session: Id,
    pub number: i64,
    /// Without one it is somewhere in the session.
    pub step: Option<Id>,
    /// Of the step, or of the session.
    pub name: String,
    /// The step above it.
    pub under: String,
    /// Whether nobody else is prepared for this step.
    pub alone: bool,
}

/// What something does not have any more.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Lost {
    Leader,
    Ruler,
    Owner,
    Headquarters,
    Place,
    /// What it is a part of.
    Whole,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Without {
    #[serde(flatten)]
    pub of: Touched,
    pub lost: Lost,
    /// Its other members, or those of its members who live here.
    pub members: Vec<Touched>,
}

/// A secret that the players do not know yet.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Untold {
    #[serde(flatten)]
    pub of: Touched,
    pub section: Id,
    pub title: String,
    pub text: String,
    /// Whether it is written on the page of the record itself.
    pub here: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Quest {
    #[serde(flatten)]
    pub of: Touched,
    /// How it is linked, seen from the quest. Empty if it only names the record.
    pub label: String,
    /// The text that names the record.
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Coming {
    #[serde(flatten)]
    pub of: Touched,
    pub when: When,
    /// Nothing for what is not soon, or has no day.
    pub days: Option<u32>,
}

/// A record with a link to this one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Tied {
    #[serde(flatten)]
    pub to: Touched,
    /// As this one says it, such as "married to". Empty if it is only mentioned.
    pub label: String,
}

/// In the order in which it matters while a session is played.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Depends {
    pub plans: Vec<InPlan>,
    /// Fights that are not over, by their identity.
    pub fights: Vec<(Id, String)>,
    pub without: Vec<Without>,
    pub residents: Vec<Touched>,
    pub members: Vec<Touched>,
    pub worshippers: Vec<Touched>,
    pub secrets: Vec<Untold>,
    pub quests: Vec<Quest>,
    pub coming: Vec<Coming>,
    /// Family and friends.
    pub close: Vec<Tied>,
    /// What is linked in another way, or only mentions it.
    pub others: Vec<Tied>,
}

impl From<Named> for Touched {
    fn from(Named { id, name }: Named) -> Touched {
        Touched { record: id, name }
    }
}

fn touched(link: &Related) -> Touched {
    Touched {
        record: link.record.clone(),
        name: link.name.clone(),
    }
}

/// Whether something lasts. What ended counts as over where nobody says which day it is.
fn lasts(period: &Period, today: Option<Date>) -> bool {
    match (period.to, today) {
        (None, _) => true,
        (Some(_), None) => false,
        (Some(to), Some(today)) => Period {
            from: None,
            to: Some(to),
            note: String::new(),
        }
        .includes(&today),
    }
}

/// What the record is looked for with, and what was found.
struct Seeker<'a> {
    view: &'a View<'a>,
    record: &'a str,
    today: Option<Today>,
    /// Sections and steps that name it.
    naming: Vec<Shown>,
    /// Everything that is a quest.
    quests: BTreeSet<Id>,
}

impl View<'_> {
    /// What is touched when this record is gone. For the owner only.
    pub fn depends_on(&self, record: &str) -> Result<Depends> {
        if self.viewer() != Viewer::Owner {
            return Ok(Depends::default());
        }
        let Body::Record { name, .. } = self.need(record)?.body else {
            return Err(Error::NotFound(format!("record {record}")));
        };
        let mut names = vec![name];
        for other in self.parts("name", record)? {
            if let Body::Name { name, .. } = other.body {
                names.push(name);
            }
        }
        let seeker = Seeker {
            view: self,
            record,
            today: self.today()?,
            naming: self.naming(record, &names)?,
            quests: self.quest_records()?,
        };
        seeker.look(&names)
    }

    /// The sections and steps in which a record is linked or called by one of its names.
    fn naming(&self, record: &str, names: &[String]) -> Result<Vec<Shown>> {
        let mut candidates = BTreeSet::new();
        for kind in ["section", "step", "difference"] {
            for item in self.store.pointing_to(kind, record)? {
                candidates.insert(match item.body {
                    Body::Difference { item, .. } => item,
                    _ => item.id,
                });
            }
        }
        let wanted: Vec<Wanted> = names
            .iter()
            .filter(|n| n.trim().chars().count() >= SHORTEST_NAME)
            .map(|name| Wanted {
                words: name.clone(),
                whole: true,
                any_case: false,
            })
            .collect();
        candidates.extend(self.store.sections_and_steps_with(&wanted)?);
        let mut found = vec![];
        for id in candidates {
            let Some(mut shown) = self.item(&id)? else {
                continue;
            };
            if matches!(shown.body, Body::Section { .. } | Body::Step { .. })
                && (mentions(&shown.body).iter().any(|m| m == record)
                    || wanted.iter().any(|w| has_words(&mut shown.body, w)))
            {
                found.push(shown);
            }
        }
        Ok(found)
    }

    /// What is in a campaign's categories of quests.
    fn quest_records(&self) -> Result<BTreeSet<Id>> {
        let mut found = BTreeSet::new();
        for row in self.categories()? {
            if let Body::Category { key: Some(key), .. } = &row.category.body
                && matches!(
                    key.as_str(),
                    "quests_objectives" | "party_management/questboard"
                )
            {
                let records = self.records_in(&row.category.id, true)?;
                found.extend(records.into_iter().map(|r| r.id));
            }
        }
        Ok(found)
    }
}

impl Seeker<'_> {
    fn look(&self, names: &[String]) -> Result<Depends> {
        let mut found = Depends {
            fights: self.fights(names)?,
            plans: self.plans()?,
            secrets: self.secrets()?,
            ..Default::default()
        };
        let mut left: Vec<Related> = vec![];
        for link in self.links(self.record)? {
            let key = self.key(&link)?;
            if self.quests.contains(&link.record) {
                left.push(link);
                continue;
            }
            match (key.as_deref(), link.inverse) {
                (Some("leads"), false) => {
                    self.without(&mut found, &mut left, link, Lost::Leader)?
                }
                (Some("governs"), false) => {
                    self.without(&mut found, &mut left, link, Lost::Ruler)?
                }
                (Some("owns"), false) => self.without(&mut found, &mut left, link, Lost::Owner)?,
                (Some("located_in"), true) => {
                    let lost = match self.template(&link.record)?.as_deref() {
                        Some("organization") => Lost::Headquarters,
                        _ => Lost::Place,
                    };
                    self.without(&mut found, &mut left, link, lost)?;
                }
                (Some("part_of"), true) => {
                    self.without(&mut found, &mut left, link, Lost::Whole)?
                }
                (Some("lives_in"), true) => found.residents.push(touched(&link)),
                (Some("member_of"), true) => found.members.push(touched(&link)),
                (Some("worships"), true) => found.worshippers.push(touched(&link)),
                (
                    Some("parent_of" | "sibling_of" | "married_to" | "friend_of" | "teacher_of"),
                    _,
                )
                | (Some("serves"), true) => found.close.push(Tied {
                    to: touched(&link),
                    label: link.label,
                }),
                _ => left.push(link),
            }
        }
        found.coming = self.coming(&left)?;
        found.quests = self.find_quests(&left)?;
        found.without.sort_by_key(|w| w.lost);
        for list in [
            &mut found.residents,
            &mut found.members,
            &mut found.worshippers,
        ] {
            let mut seen = HashSet::new();
            list.retain(|t| seen.insert(t.record.clone()));
        }
        found.others = self.others(&found, left)?;
        Ok(found)
    }

    /// The links of a record that still hold.
    fn links(&self, record: &str) -> Result<Vec<Related>> {
        let today = self.today.map(|t| t.date);
        let mut links = self.view.links(record)?;
        links.retain(|l| match &l.link.body {
            Body::Link { period, truth, .. } => *truth != Truth::False && lasts(period, today),
            _ => false,
        });
        Ok(links)
    }

    fn key(&self, link: &Related) -> Result<Option<String>> {
        Ok(
            match self.view.store.get_any(&link.relation)?.map(|r| r.body) {
                Some(Body::Relation { key, .. }) => key,
                _ => None,
            },
        )
    }

    fn template(&self, record: &str) -> Result<Option<String>> {
        let Body::Record {
            template: Some(template),
            ..
        } = self.view.need(record)?.body
        else {
            return Ok(None);
        };
        Ok(match self.view.item(&template)?.map(|t| t.body) {
            Some(Body::Template { key, .. }) => key,
            _ => None,
        })
    }

    /// Whether the status of a character says so.
    fn is_dead(&self, record: &str) -> Result<bool> {
        for section in self.view.parts("section", record)? {
            if let Body::Section {
                field: Some(field),
                content: Content::Text(text),
                ..
            } = section.body
                && text == "Dead"
                && let Some(Body::Field {
                    key: Some(key),
                    expects: FieldKind::Choice { .. },
                    ..
                }) = self.view.item(&field)?.map(|f| f.body)
                && key == "status"
            {
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Something loses what it has from the record, unless it has the same from another.
    fn without(
        &self,
        found: &mut Depends,
        left: &mut Vec<Related>,
        link: Related,
        lost: Lost,
    ) -> Result<()> {
        let mut members = vec![];
        for other in self.links(&link.record)? {
            if other.record == self.record || self.is_dead(&other.record)? {
                continue;
            }
            if other.relation == link.relation && other.inverse != link.inverse {
                left.push(link);
                return Ok(());
            }
            if other.inverse && self.key(&other)?.as_deref() == Some("member_of") {
                members.push(touched(&other));
            }
        }
        match lost {
            Lost::Leader | Lost::Ruler => {}
            Lost::Headquarters => {
                let mut here = vec![];
                for member in members {
                    for home in self.links(&member.record)? {
                        if home.record == self.record
                            && !home.inverse
                            && self.key(&home)?.as_deref() == Some("lives_in")
                        {
                            here.push(member.clone());
                        }
                    }
                }
                members = here;
            }
            _ => members.clear(),
        }
        let mut seen = HashSet::new();
        members.retain(|m| seen.insert(m.record.clone()));
        found.without.push(Without {
            of: touched(&link),
            lost,
            members,
        });
        Ok(())
    }

    /// The fights it takes part in, but for those in which every enemy fell.
    fn fights(&self, names: &[String]) -> Result<Vec<(Id, String)>> {
        let mut found = vec![];
        for shown in self.view.combats()? {
            let combat = self.view.combat(&shown.id)?;
            let mut takes_part = false;
            let (mut enemies, mut fallen) = (0, 0);
            for fighter in &combat.fighters {
                let Body::Fighter {
                    part,
                    record,
                    name,
                    hp,
                    ..
                } = &fighter.body
                else {
                    continue;
                };
                // An enemy is only known by the name it was given.
                takes_part |= match record {
                    Some(record) => record == self.record,
                    None => *part == Part::Enemy && names.iter().any(|n| n.trim() == name.trim()),
                };
                if *part == Part::Enemy {
                    enemies += 1;
                    fallen += usize::from(*hp == Some(0));
                }
            }
            if takes_part && (enemies == 0 || fallen < enemies) {
                found.push((combat.id, combat.name));
            }
        }
        Ok(found)
    }

    fn plans(&self) -> Result<Vec<InPlan>> {
        if self.view.campaign().is_none() {
            return Ok(vec![]);
        }
        let linked: HashSet<Id> = self
            .links(self.record)?
            .into_iter()
            .map(|l| l.record)
            .collect();
        let mut sessions = vec![];
        for shown in self.view.shown(self.view.store.all("session")?)? {
            if let Body::Session {
                record,
                number,
                progress: Progress::Planned,
                ..
            } = shown.body
                && let Some(name) = self.view.name(&record)?
            {
                sessions.push((number, record, name));
            }
        }
        sessions.sort();
        let mut found = vec![];
        for (number, session, name) in sessions {
            let plan = self.view.plan(&session)?;
            let before = found.len();
            let mut whole = linked.contains(&session)
                || self
                    .naming
                    .iter()
                    .any(|n| matches!(&n.body, Body::Section { record, .. } if *record == session));
            let mut cards: BTreeMap<&Id, (bool, usize)> = BTreeMap::new();
            for card in &plan.cards {
                let Body::Card {
                    step, record, what, ..
                } = &card.body
                else {
                    continue;
                };
                let ours = record.as_deref() == Some(self.record);
                let Some(step) = step else {
                    whole |= ours;
                    continue;
                };
                let on = cards.entry(step).or_default();
                on.0 |= ours;
                on.1 += usize::from(!ours && *what == CardKind::Person);
            }
            // The name of the step above, for each level.
            let mut above: Vec<String> = vec![];
            for step in &plan.steps {
                let Body::Step {
                    name,
                    level,
                    progress,
                    ..
                } = &step.body
                else {
                    continue;
                };
                let name = in_words(name);
                above.truncate((*level).into());
                let under = above.last().cloned().unwrap_or_default();
                above.push(name.clone());
                let (ours, others) = cards.get(&step.id).copied().unwrap_or_default();
                if *progress != Progress::Planned
                    || !ours && self.naming.iter().all(|n| n.id != step.id)
                {
                    continue;
                }
                found.push(InPlan {
                    session: session.clone(),
                    number,
                    step: Some(step.id.clone()),
                    name,
                    under,
                    alone: ours && others == 0 && self.is_person()?,
                });
            }
            if whole && found.len() == before {
                found.push(InPlan {
                    session,
                    number,
                    step: None,
                    name,
                    under: String::new(),
                    alone: false,
                });
            }
        }
        Ok(found)
    }

    fn is_person(&self) -> Result<bool> {
        Ok(self.view.card_kind(self.record)? == CardKind::Person)
    }

    fn secrets(&self) -> Result<Vec<Untold>> {
        let mut found = vec![];
        for secret in self.view.secrets()? {
            let here = secret.record.id == self.record;
            if secret.learned_in.is_some()
                || !here && self.naming.iter().all(|n| n.id != secret.section.id)
            {
                continue;
            }
            if let Body::Section {
                title,
                content: Content::Text(text),
                visibility: Visibility::Private,
                ..
            } = secret.section.body
            {
                found.push(Untold {
                    of: secret.record.into(),
                    section: secret.section.id,
                    title,
                    text,
                    here,
                });
            }
        }
        // What is written nowhere else comes first.
        found.sort_by_key(|s| !s.here);
        Ok(found)
    }

    /// The text of a record that names this one.
    fn text_in(&self, other: &str) -> Option<&str> {
        self.naming.iter().find_map(|n| match &n.body {
            Body::Section {
                record,
                content: Content::Text(text),
                ..
            } if record == other => Some(text.as_str()),
            _ => None,
        })
    }

    fn find_quests(&self, links: &[Related]) -> Result<Vec<Quest>> {
        let mut found = vec![];
        for id in &self.quests {
            let link = links.iter().find(|l| l.record == *id);
            let text = self.text_in(id);
            if id == self.record || link.is_none() && text.is_none() {
                continue;
            }
            let Some(name) = self.view.name(id)? else {
                continue;
            };
            let label = match link {
                Some(link) => link.label.clone(),
                None => String::new(),
            };
            found.push(Quest {
                of: Touched {
                    record: id.clone(),
                    name,
                },
                label,
                text: text.unwrap_or_default().into(),
            });
        }
        found.sort_by_cached_key(|q| turkish::order(&q.of.name));
        Ok(found)
    }

    /// Events that are still to come, or going on, and are linked to the record or name it.
    fn coming(&self, links: &[Related]) -> Result<Vec<Coming>> {
        let months = self.view.store.calendar(self.view.world())?;
        let mut found = vec![];
        for row in self.view.timeline()? {
            let Body::Event { when, progress, .. } = &row.event.body else {
                continue;
            };
            let end = when.to.or(when.from);
            let ahead = match (end, self.today) {
                (Some(end), Some(today)) => end >= today.date || end.is_about(&today.date),
                _ => false,
            };
            let to_come = match progress {
                Progress::Cancelled => false,
                Progress::Planned => true,
                Progress::Happened => ahead,
            };
            let about =
                links.iter().any(|l| l.record == row.record) || self.text_in(&row.record).is_some();
            if row.record == self.record || !to_come || !about {
                continue;
            }
            found.push(Coming {
                days: self
                    .today
                    .and_then(|today| days_until(when, &today.date, &months)),
                when: when.clone(),
                of: Touched {
                    record: row.record,
                    name: row.name,
                },
            });
        }
        Ok(found)
    }

    /// Everything that no other list has.
    fn others(&self, found: &Depends, links: Vec<Related>) -> Result<Vec<Tied>> {
        let close = found.close.iter().map(|t| &t.to);
        let told = (found.without.iter().map(|w| &w.of)).chain(close);
        let told = told
            .chain(found.residents.iter().chain(&found.members))
            .chain(&found.worshippers)
            .chain(found.secrets.iter().map(|s| &s.of))
            .chain(found.quests.iter().map(|q| &q.of))
            .chain(found.coming.iter().map(|c| &c.of))
            .map(|t| &t.record)
            .chain(found.plans.iter().map(|p| &p.session));
        let mut known: HashSet<Id> = told.cloned().collect();
        known.insert(self.record.into());
        let mut others: BTreeMap<Id, Tied> = BTreeMap::new();
        for link in links.iter().filter(|l| !known.contains(&l.record)) {
            let tied = others.entry(link.record.clone()).or_insert_with(|| Tied {
                to: touched(link),
                label: String::new(),
            });
            if tied.label.is_empty() {
                tied.label.clone_from(&link.label);
            } else if !tied.label.split(", ").any(|l| l == link.label) {
                tied.label = format!("{}, {}", tied.label, link.label);
            }
        }
        for shown in &self.naming {
            let (Body::Section { record, .. }
            | Body::Step {
                session: record, ..
            }) = &shown.body
            else {
                continue;
            };
            if known.contains(record) || others.contains_key(record) {
                continue;
            }
            if let Some(name) = self.view.name(record)? {
                let to = Touched {
                    record: record.clone(),
                    name,
                };
                let label = String::new();
                others.insert(record.clone(), Tied { to, label });
            }
        }
        let mut others: Vec<_> = others.into_values().collect();
        others.sort_by_cached_key(|t| (t.label.is_empty(), turkish::order(&t.to.name)));
        Ok(others)
    }
}
