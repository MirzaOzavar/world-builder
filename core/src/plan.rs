//! The plan of a session: its steps, whom and what the party may meet in them, and
//! what happened when it was played.
//!
//! All of it belongs to the session alone. A card with a new name is no record: the
//! campaign and its world stay as they are, whatever is written here.

use crate::model::{Body, CardKind, DEEPEST_STEP, Id, Progress};
use crate::store::Store;
use crate::view::{Scope, Shown, View, Viewer};
use crate::{Error, Result};
use serde::Deserialize;

/// Far more than an evening has.
const MOST_STEPS: usize = 500;

/// Everything that was prepared for a session and written down while it was played.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Plan {
    /// In order. None stands deeper than one level under the step before it.
    pub steps: Vec<Shown>,
    pub cards: Vec<Shown>,
    /// The first one first.
    pub happenings: Vec<Shown>,
}

/// What the user does to a step.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "what", content = "to", rename_all = "snake_case")]
pub enum StepChange {
    Name(String),
    Text(String),
    Progress(Progress),
}

/// What the user does to a card.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "what", content = "to", rename_all = "snake_case")]
pub enum CardChange {
    Name(String),
    About(String),
    Kind(CardKind),
    /// The step it is for, or none for the whole session.
    Step(Option<Id>),
    /// The record it turned out to be.
    Record(Id),
}

/// Something to put in a plan.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "add", content = "to", rename_all = "snake_case")]
pub enum NewCard {
    /// A name that no record has.
    Named(CardKind, String),
    Record(Id),
    Combat(Id),
}

fn level_of(step: &Shown) -> u8 {
    match step.body {
        Body::Step { level, .. } => level,
        _ => 0,
    }
}

/// Where the steps end that stand under the one at `at`.
fn end_of(steps: &[Shown], at: usize) -> usize {
    let level = level_of(&steps[at]);
    let below = steps[at + 1..].iter().take_while(|s| level_of(s) > level);
    at + 1 + below.count()
}

impl View<'_> {
    pub fn plan(&self, session: &str) -> Result<Plan> {
        let mut steps = self.parts("step", session)?;
        // The one above it may have been moved or deleted.
        let mut deepest = 0;
        for step in &mut steps {
            if let Body::Step { level, .. } = &mut step.body {
                *level = deepest.min(*level);
                deepest = *level + 1;
            }
        }
        let mut happenings = self.shown(self.store.children("happening", session)?)?;
        happenings.sort_by_key(|h| match h.body {
            Body::Happening { written, .. } => written,
            _ => 0,
        });
        Ok(Plan {
            steps,
            cards: self.parts("card", session)?,
            happenings,
        })
    }

    /// What a record is in a plan, as far as its template and categories tell.
    pub fn card_kind(&self, record: &str) -> Result<CardKind> {
        if let Body::Record {
            template: Some(template),
            ..
        } = self.need(record)?.body
            && let Some(Body::Template { key: Some(key), .. }) =
                self.item(&template)?.map(|t| t.body)
        {
            match key.as_str() {
                "character" | "deity" => return Ok(CardKind::Person),
                "settlement" => return Ok(CardKind::Place),
                "encounter" => return Ok(CardKind::Encounter),
                "organization" => return Ok(CardKind::Other),
                _ => {}
            }
        }
        for category in self.categories_of(record)? {
            let mut keys = self
                .path(&category)?
                .into_iter()
                .filter_map(|c| match c.body {
                    Body::Category { key, .. } => key,
                    _ => None,
                });
            let Some(key) = keys.next() else { continue };
            let main = key.split('/').next().unwrap_or_default();
            return Ok(match (main, key.as_str()) {
                (_, "dm_workshop/encounters" | "dm_workshop/puzzles") => CardKind::Encounter,
                (_, "campaign_archive/artifacts") | (_, "party_management/treasure_resources") => {
                    CardKind::Item
                }
                (_, "campaign_archive/secrets" | "party_investigations/clues") => CardKind::Clue,
                (_, "dm_workshop/dungeons" | "party_management/headquarters") => CardKind::Place,
                (_, "world_systems_phenomena/special_materials_artifacts") => CardKind::Item,
                ("characters" | "characters_npcs" | "player_characters", _) => CardKind::Person,
                ("world_atlas" | "geography_environment" | "campaign_locations", _) => {
                    CardKind::Place
                }
                _ => continue,
            });
        }
        Ok(CardKind::Other)
    }

    /// The session, or an error if it is none of this campaign.
    fn need_session(&self, session: &str) -> Result<()> {
        self.need(session)?;
        match self.parts("session", session)?.is_empty() {
            true => Err(Error::NotFound(format!("session {session}"))),
            false => Ok(()),
        }
    }
}

impl Store {
    /// All steps of the session of a step, with the place of this one.
    fn beside_step(&self, campaign: &str, step: &str) -> Result<(Vec<Shown>, usize)> {
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let Body::Step { session, .. } = view.need(step)?.body else {
            return Err(Error::NotFound(format!("step {step}")));
        };
        let steps = view.plan(&session)?.steps;
        let at = steps.iter().position(|s| s.id == step);
        Ok((steps, at.ok_or(Error::NotFound(step.into()))?))
    }

    /// Adds steps with their levels, at the end or after a step and what stands under it.
    pub fn add_steps(
        &mut self,
        campaign: &str,
        session: &str,
        after: Option<&str>,
        new: &[(String, u8)],
    ) -> Result<Vec<Id>> {
        self.atomically(|s| {
            let there = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.need_session(session)?;
                view.plan(session)?.steps
            };
            if there.len() + new.len() > MOST_STEPS {
                return Err(Error::NotAllowed(
                    "this plan has as many steps as it can have".into(),
                ));
            }
            let mut before = match after {
                None => None,
                Some(after) => {
                    let at = there.iter().position(|s| s.id == after);
                    let at = at.ok_or(Error::NotFound(format!("step {after}")))?;
                    Some(there[end_of(&there, at) - 1].id.clone())
                }
            };
            let mut added = vec![];
            for (name, level) in new {
                let mut body = Body::Step {
                    session: session.into(),
                    name: name.trim().into(),
                    text: String::new(),
                    level: (*level).min(DEEPEST_STEP),
                    progress: Progress::Planned,
                    position: 0,
                };
                let end = s.next_position(&body)?;
                body.position_mut().into_iter().for_each(|p| *p = end);
                let id = s.add(body)?;
                if let Some(before) = &mut before {
                    s.arrange(Scope::Campaign(campaign), &id, Some(before))?;
                    *before = id.clone();
                }
                added.push(id);
            }
            Ok(added)
        })
    }

    pub fn change_step(&mut self, campaign: &str, step: &str, change: StepChange) -> Result<()> {
        self.beside_step(campaign, step)?;
        let mut body = self.get(step)?.body;
        if let Body::Step {
            name,
            text,
            progress,
            ..
        } = &mut body
        {
            match change {
                StepChange::Name(to) => *name = to.trim().into(),
                StepChange::Text(to) => *text = to,
                StepChange::Progress(to) => *progress = to,
            }
        }
        self.put_while_typing(step, &body)
    }

    /// Moves a step with all that stands under it, to just after another step or to
    /// the start.
    pub fn move_step(&mut self, campaign: &str, step: &str, after: Option<&str>) -> Result<()> {
        self.atomically(|s| {
            let (steps, at) = s.beside_step(campaign, step)?;
            let block = &steps[at..end_of(&steps, at)];
            if block.iter().any(|b| Some(b.id.as_str()) == after) {
                return Err(Error::NotAllowed(
                    "a step cannot be moved under itself".into(),
                ));
            }
            let mut before = after.map(String::from);
            for one in block {
                s.arrange(Scope::Campaign(campaign), &one.id, before.as_deref())?;
                before = Some(one.id.clone());
            }
            Ok(())
        })
    }

    /// Puts a step under the one before it, or takes it out again. What stands under it
    /// goes along.
    pub fn set_step_level(&mut self, campaign: &str, step: &str, to: u8) -> Result<()> {
        self.atomically(|s| {
            let (steps, at) = s.beside_step(campaign, step)?;
            let highest = match at.checked_sub(1) {
                Some(before) => level_of(&steps[before]) + 1,
                None => 0,
            };
            let from = level_of(&steps[at]);
            let to = to.min(highest).min(DEEPEST_STEP);
            for one in &steps[at..end_of(&steps, at)] {
                let mut body = s.get(&one.id)?.body;
                if let Body::Step { level, .. } = &mut body {
                    *level = (level_of(one) - from + to).min(DEEPEST_STEP);
                }
                s.put(&one.id, &body)?;
            }
            Ok(())
        })
    }

    /// Deletes a step with all that stands under it. The answer is what was deleted.
    pub fn delete_step(&mut self, campaign: &str, step: &str) -> Result<Vec<Id>> {
        self.atomically(|s| {
            let (steps, at) = s.beside_step(campaign, step)?;
            let gone: Vec<Id> = steps[at..end_of(&steps, at)]
                .iter()
                .map(|s| s.id.clone())
                .collect();
            for id in &gone {
                s.delete(id)?;
            }
            Ok(gone)
        })
    }

    // ---- cards -------------------------------------------------------------------------

    /// Puts something in the plan. What is there already is not added twice.
    pub fn add_card(
        &mut self,
        campaign: &str,
        session: &str,
        step: Option<&str>,
        new: NewCard,
    ) -> Result<Id> {
        self.atomically(|s| {
            let mut body = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.need_session(session)?;
                if let Some(step) = step {
                    view.need(step)?;
                }
                let (what, name, record, combat) = match new {
                    NewCard::Named(what, name) => (what, name.trim().to_string(), None, None),
                    NewCard::Record(id) => {
                        let name = view.name(&id)?.ok_or(Error::NotFound(id.clone()))?;
                        (view.card_kind(&id)?, name, Some(id), None)
                    }
                    NewCard::Combat(id) => {
                        let name = view.combat(&id)?.name;
                        (CardKind::Encounter, name, None, Some(id))
                    }
                };
                if record.is_some() || combat.is_some() {
                    let known = view.plan(session)?.cards.into_iter().find(|c| {
                        matches!(&c.body, Body::Card { step: of, record: r, combat: c, .. }
                            if of.as_deref() == step && *r == record && *c == combat)
                    });
                    if let Some(known) = known {
                        return Ok(known.id);
                    }
                }
                Body::Card {
                    session: session.into(),
                    step: step.map(String::from),
                    what,
                    name,
                    about: String::new(),
                    record,
                    combat,
                    position: 0,
                }
            };
            let end = s.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = end);
            s.add(body)
        })
    }

    pub fn change_card(&mut self, campaign: &str, card: &str, change: CardChange) -> Result<()> {
        let mut body = {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            let mut body = view.need(card)?.body;
            let Body::Card {
                step,
                what,
                name,
                about,
                record,
                combat,
                ..
            } = &mut body
            else {
                return Err(Error::NotFound(format!("card {card}")));
            };
            match change {
                CardChange::Name(to) => *name = to.trim().into(),
                CardChange::About(to) => *about = to,
                CardChange::Kind(to) => *what = to,
                CardChange::Step(to) => {
                    if let Some(to) = &to {
                        view.need(to)?;
                    }
                    *step = to;
                }
                CardChange::Record(to) => {
                    *name = view.name(&to)?.ok_or(Error::NotFound(to.clone()))?;
                    *combat = None;
                    *record = Some(to);
                }
            }
            body
        };
        // Without a name it could not be found again.
        if let Body::Card { name, .. } = &mut body
            && name.is_empty()
        {
            return Err(Error::NotAllowed("a name is needed".into()));
        }
        self.put_while_typing(card, &body)
    }

    // ---- what happened -------------------------------------------------------------------

    /// Writes down one line, at the step that is open.
    pub fn add_happening(
        &mut self,
        campaign: &str,
        session: &str,
        step: Option<&str>,
        text: &str,
    ) -> Result<Id> {
        self.atomically(|s| {
            let last = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                view.need_session(session)?;
                if let Some(step) = step {
                    view.need(step)?;
                }
                view.plan(session)?.happenings.pop()
            };
            // Two lines in the same moment keep their order.
            let after = match last.map(|l| l.body) {
                Some(Body::Happening { written, .. }) => written + 1,
                _ => 0,
            };
            let written = s.clock.now().max(after);
            s.add(Body::Happening {
                session: session.into(),
                step: step.map(String::from),
                text: text.trim().into(),
                written,
                left_out: false,
            })
        })
    }

    pub fn change_happening(&mut self, campaign: &str, id: &str, to: &str) -> Result<()> {
        {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            view.need(id)?;
        }
        let mut body = self.get(id)?.body;
        let Body::Happening { text, .. } = &mut body else {
            return Err(Error::NotFound(format!("happening {id}")));
        };
        *text = to.trim().into();
        self.put(id, &body)
    }
}
