//! The plan of a session as the window shows it, and what is done in it.

use crate::{Answer, App, read, write};
use serde::{Deserialize, Serialize};
use tauri::State;
use world_builder_core::{
    Body, CardChange, CardKind, Content, Error, Id, NewCard, Part, Progress, Result, Scope, Shown,
    StepChange, Store, View, Viewer, in_words,
};

/// Letters of the page of a record that a card shows.
const SAYS: usize = 240;

#[derive(Debug, Serialize)]
pub struct PlanView {
    /// The record of the session.
    pub session: Id,
    pub steps: Vec<StepView>,
    pub cards: Vec<CardView>,
    pub happenings: Vec<HappeningView>,
}

#[derive(Debug, Serialize)]
pub struct StepView {
    pub id: Id,
    /// As it is read.
    pub name: String,
    /// With its links to records.
    pub written: String,
    pub text: String,
    pub level: u8,
    pub progress: Progress,
}

#[derive(Debug, Serialize)]
pub struct CardView {
    pub id: Id,
    pub step: Option<Id>,
    pub what: CardKind,
    pub name: String,
    /// What the user wrote for this session.
    pub about: String,
    /// Nothing if it is only in this session, or if its page was deleted.
    pub record: Option<Id>,
    /// How the text on its page begins.
    pub says: String,
    pub combat: Option<CombatOfCard>,
}

#[derive(Debug, Serialize)]
pub struct CombatOfCard {
    pub id: Id,
    pub players: usize,
    pub enemies: usize,
    pub round: i64,
}

#[derive(Debug, Serialize)]
pub struct HappeningView {
    pub id: Id,
    pub step: Option<Id>,
    pub text: String,
    pub written: i64,
}

/// What the user does in a plan.
#[derive(Debug, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Act {
    Look,
    AddSteps {
        after: Option<Id>,
        steps: Vec<(String, u8)>,
    },
    ChangeStep {
        step: Id,
        change: StepChange,
    },
    MoveStep {
        step: Id,
        after: Option<Id>,
    },
    SetLevel {
        step: Id,
        level: u8,
    },
    DeleteStep {
        step: Id,
    },
    AddCard {
        step: Option<Id>,
        card: NewCard,
    },
    ChangeCard {
        card: Id,
        change: CardChange,
    },
    AddHappening {
        step: Option<Id>,
        text: String,
    },
    ChangeHappening {
        happening: Id,
        text: String,
    },
    /// A card, or a line of what happened.
    Remove {
        id: Id,
    },
    BringBack {
        ids: Vec<Id>,
    },
}

/// The plan as it is then, and what was added or deleted.
#[derive(Debug, Serialize)]
pub struct Done {
    pub plan: PlanView,
    pub ids: Vec<Id>,
}

/// The plan of a session, or the one that a step is in, which the search found.
pub fn plan(store: &Store, campaign: &str, session: &str) -> Result<PlanView> {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner)?;
    let step = view.item(session)?.map(|shown| shown.body);
    let session = match &step {
        Some(Body::Step { session, .. }) => session,
        _ => session,
    };
    // Its page may be in the trash.
    view.name(session)?
        .ok_or(Error::NotFound(format!("session {session}")))?;
    let found = view.plan(session)?;
    let steps = found.steps.into_iter().filter_map(|shown| {
        let Body::Step {
            name,
            text,
            level,
            progress,
            ..
        } = shown.body
        else {
            return None;
        };
        Some(StepView {
            id: shown.id,
            name: in_words(&name),
            written: name,
            text,
            level,
            progress,
        })
    });
    let happenings = found.happenings.into_iter().filter_map(|shown| {
        let Body::Happening {
            step,
            text,
            written,
            ..
        } = shown.body
        else {
            return None;
        };
        // What happened stays when its step is deleted.
        let step = step.filter(|s| matches!(view.item(s), Ok(Some(_))));
        Some(HappeningView {
            id: shown.id,
            step,
            text,
            written,
        })
    });
    Ok(PlanView {
        session: session.into(),
        steps: steps.collect(),
        happenings: happenings.collect(),
        cards: found
            .cards
            .into_iter()
            .filter_map(|c| card(&view, c).transpose())
            .collect::<Result<_>>()?,
    })
}

fn card(view: &View, shown: Shown) -> Result<Option<CardView>> {
    let Body::Card {
        step,
        what,
        mut name,
        about,
        mut record,
        combat,
        ..
    } = shown.body
    else {
        return Ok(None);
    };
    let mut says = String::new();
    if let Some(id) = &record {
        match view.name(id)? {
            Some(now) => {
                name = now;
                says = beginning(view, id)?;
            }
            None => record = None,
        }
    }
    let mut fight = None;
    if let Some(id) = combat
        && view.item(&id)?.is_some()
    {
        let now = view.combat(&id)?;
        let count = |of: Part| {
            let fighters = now.fighters.iter();
            fighters
                .filter(|f| matches!(f.body, Body::Fighter { part, .. } if part == of))
                .count()
        };
        fight = Some(CombatOfCard {
            players: count(Part::Player),
            enemies: count(Part::Enemy),
            round: now.round,
            id,
        });
        name = now.name;
    }
    Ok(Some(CardView {
        id: shown.id,
        step,
        what,
        name,
        about,
        record,
        says,
        combat: fight,
    }))
}

/// The first text on a page, or that of a field if there is no other.
fn beginning(view: &View, record: &str) -> Result<String> {
    let page = view.page(record)?;
    let fields = page.fields.iter().flat_map(|f| &f.values);
    let texts = page.sections.iter().chain(fields);
    let first = texts
        .filter_map(|s| match &s.body {
            Body::Section {
                content: Content::Text(text),
                ..
            } => Some(text.trim()),
            _ => None,
        })
        .find(|text| !text.is_empty());
    Ok(first.unwrap_or_default().chars().take(SAYS).collect())
}

/// What is in this plan, and not in another one.
fn need(store: &Store, campaign: &str, session: &str, id: &str) -> Result<()> {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner)?;
    match view.item(id)?.map(|shown| shown.body) {
        Some(
            Body::Step { session: of, .. }
            | Body::Card { session: of, .. }
            | Body::Happening { session: of, .. },
        ) if of == session => Ok(()),
        _ => Err(Error::NotFound(id.into())),
    }
}

fn act(s: &mut Store, campaign: &str, session: &str, act: Act) -> Result<Vec<Id>> {
    match act {
        Act::Look => {}
        Act::AddSteps { after, steps } => {
            return s.add_steps(campaign, session, after.as_deref(), &steps);
        }
        Act::ChangeStep { step, change } => s.change_step(campaign, &step, change)?,
        Act::MoveStep { step, after } => s.move_step(campaign, &step, after.as_deref())?,
        Act::SetLevel { step, level } => s.set_step_level(campaign, &step, level)?,
        Act::DeleteStep { step } => return s.delete_step(campaign, &step),
        Act::AddCard { step, card } => {
            return Ok(vec![s.add_card(
                campaign,
                session,
                step.as_deref(),
                card,
            )?]);
        }
        Act::ChangeCard { card, change } => s.change_card(campaign, &card, change)?,
        Act::AddHappening { step, text } => {
            return Ok(vec![s.add_happening(
                campaign,
                session,
                step.as_deref(),
                &text,
            )?]);
        }
        Act::ChangeHappening { happening, text } => {
            s.change_happening(campaign, &happening, &text)?;
        }
        Act::Remove { id } => {
            need(s, campaign, session, &id)?;
            s.delete(&id)?;
            return Ok(vec![id]);
        }
        Act::BringBack { ids } => {
            for id in ids {
                s.restore_from_trash(&id)?;
            }
        }
    }
    Ok(vec![])
}

/// Does one thing in the plan of a session and shows what it is like then.
#[tauri::command(async)]
pub fn act_in_session(app: State<App>, place: Id, session: Id, act: Act) -> Answer<Done> {
    let look = |s: &Store, ids| {
        Ok(Done {
            plan: plan(s, &place, &session)?,
            ids,
        })
    };
    if matches!(act, Act::Look) {
        return read(&app, |s| look(s, vec![]));
    }
    write(&app, |s| {
        s.atomically(|s| {
            let ids = self::act(s, &place, &session, act)?;
            look(s, ids)
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::view::trash;
    use serde_json::{Value, json};
    use std::sync::Arc;
    use world_builder_core::{CampaignMode, SystemClock};

    #[test]
    fn the_window_plans_and_plays_a_session() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = store.create_world("Sample World").unwrap();
        let mode = CampaignMode::KeepDifferences;
        let campaign = store
            .create_campaign(&world, "The Salt Road", mode)
            .unwrap();
        let session = store
            .create_session(&campaign, "The harbour lights")
            .unwrap();
        let inn = crate::new_record(&mut store, &world, "Grey Inn", None).unwrap();
        let about = Content::Text("Warm and loud.".into());
        let about = crate::new_section(&inn, "About", about);
        store.create(Scope::World(&world), about, false).unwrap();
        let fight = store.add_combat(&campaign, "On the pier").unwrap();
        store.add_enemies(&campaign, &fight, 2).unwrap();
        let act = |store: &mut Store, what: Value| -> Done {
            let what = serde_json::from_value(what).unwrap();
            let ids = super::act(store, &campaign, &session, what).unwrap();
            let plan = plan(store, &campaign, &session).unwrap();
            Done { plan, ids }
        };
        let steps = act(
            &mut store,
            json!({"do": "add_steps", "after": null,
            "steps": [["The dark lighthouse", 0], ["Arrive", 1], ["The end", 0]]}),
        )
        .ids;
        let (first, second, last) = (&steps[0], &steps[1], &steps[2]);
        act(
            &mut store,
            json!({"do": "change_step", "step": second, "change": {"what": "progress", "to": "happened"}}),
        );
        act(
            &mut store,
            json!({"do": "change_step", "step": first, "change": {"what": "text", "to": "It is dark."}}),
        );
        act(
            &mut store,
            json!({"do": "move_step", "step": last, "after": null}),
        );
        let now = act(
            &mut store,
            json!({"do": "set_level", "step": last, "level": 1}),
        )
        .plan;
        let seen: Vec<_> = now
            .steps
            .iter()
            .map(|s| (s.name.as_str(), s.level))
            .collect();
        assert_eq!(
            seen,
            [("The end", 0), ("The dark lighthouse", 0), ("Arrive", 1)]
        );
        assert_eq!(now.steps[1].text, "It is dark.");
        assert_eq!(now.steps[2].progress, Progress::Happened);
        let name = format!("Meet at the [Inn](record:{inn})");
        let change = json!({"what": "name", "to": name});
        let named = json!({"do": "change_step", "step": second, "change": change});
        let now = act(&mut store, named).plan;
        assert_eq!(now.steps[2].name, "Meet at the Grey Inn");
        let written = format!("Meet at the [Grey Inn](record:{inn})");
        assert_eq!(now.steps[2].written, written);

        let add = |card| json!({"do": "add_card", "step": first, "card": card});
        act(&mut store, add(json!({"add": "record", "to": inn})));
        act(&mut store, add(json!({"add": "combat", "to": fight})));
        let kerem = act(
            &mut store,
            add(json!({"add": "named", "to": ["person", "Old Kerem"]})),
        );
        let id = &kerem.ids[0];
        act(
            &mut store,
            json!({"do": "change_card", "card": id, "change": {"what": "about", "to": "Half blind"}}),
        );
        act(
            &mut store,
            json!({"do": "add_happening", "step": first, "text": "They drank"}),
        );
        let now = act(&mut store, json!({"do": "look"})).plan;
        let [of_inn, of_fight, of_kerem] = &now.cards[..] else {
            panic!("{now:?}")
        };
        assert_eq!(
            (of_inn.name.as_str(), of_inn.says.as_str()),
            ("Grey Inn", "Warm and loud.")
        );
        assert_eq!(of_fight.combat.as_ref().unwrap().enemies, 2);
        assert!(of_kerem.record.is_none() && of_kerem.about == "Half blind");
        assert_eq!(now.happenings[0].step.as_ref(), Some(first));
        // A step leads to its session.
        let found = plan(&store, &campaign, first).unwrap();
        assert_eq!((found.session, found.steps.len()), (session.clone(), 3));

        // Its cards are not seen without the step, and what happened stays.
        let gone = act(&mut store, json!({"do": "delete_step", "step": first}));
        assert_eq!(gone.ids, [first.clone(), second.clone()]);
        assert!(gone.plan.cards.is_empty());
        assert!(gone.plan.happenings[0].step.is_none());
        let back = act(&mut store, json!({"do": "bring_back", "ids": gone.ids})).plan;
        assert_eq!((back.steps.len(), back.cards.len()), (3, 3));

        let line = &back.happenings[0].id;
        act(&mut store, json!({"do": "remove", "id": line}));
        act(&mut store, json!({"do": "remove", "id": id}));
        let mut found: Vec<_> = trash(&store, &campaign)
            .unwrap()
            .into_iter()
            .map(|d| (d.kind, d.name))
            .collect();
        found.sort();
        assert_eq!(
            found,
            [
                ("card", "The harbour lights, Old Kerem".to_string()),
                ("happening", "The harbour lights, They drank".to_string())
            ]
        );
        assert!(trash(&store, &world).unwrap().is_empty());
        // Nothing else is deleted from here, and nothing of a deleted session is shown.
        assert!(super::act(&mut store, &campaign, &session, Act::Remove { id: inn }).is_err());
        store.delete(&session).unwrap();
        assert!(plan(&store, &campaign, &session).is_err());
    }
}
