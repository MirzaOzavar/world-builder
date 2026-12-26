//! What the window shows of the fights of a campaign, and what is done in them.

use crate::view::Named;
use crate::{Answer, App, read, write};
use serde::{Deserialize, Serialize};
use tauri::State;
use world_builder_core::{
    Body, Condition, Error, FighterChange, Id, Part, Result, Scope, Store, Viewer,
};

/// A fight in the list of them.
#[derive(Debug, Serialize)]
pub struct CombatRow {
    pub id: Id,
    pub name: String,
    pub round: i64,
    pub players: usize,
    pub enemies: usize,
}

#[derive(Debug, Serialize)]
pub struct CombatView {
    pub id: Id,
    pub name: String,
    pub round: i64,
    pub turn: Option<Id>,
    pub fighters: Vec<FighterView>,
    /// Player characters who are not in it yet, by name.
    pub players: Vec<Named>,
}

#[derive(Debug, Serialize)]
pub struct FighterView {
    pub id: Id,
    pub part: Part,
    /// Its page, if there is one.
    pub record: Option<Id>,
    pub name: String,
    pub number: Option<u32>,
    pub initiative: Option<i64>,
    pub armor: Option<i64>,
    pub hp: Option<i64>,
    pub max_hp: Option<i64>,
    pub temp_hp: i64,
    pub conditions: Vec<Condition>,
}

/// What the user does in a fight.
#[derive(Debug, Deserialize)]
#[serde(tag = "do", rename_all = "snake_case")]
pub enum Step {
    Look,
    Rename { name: String },
    AddPlayers { records: Vec<Id> },
    AddEnemies { count: usize },
    AddLair { name: String },
    Change { fighter: Id, change: FighterChange },
    Move { fighter: Id, after: Option<Id> },
    Remove { fighter: Id },
    BringBack { fighter: Id },
    NextTurn,
    PreviousTurn,
    StartOver,
}

pub fn list(store: &Store, campaign: &str) -> Result<Vec<CombatRow>> {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner)?;
    let combats = view.combats()?.into_iter();
    combats
        .map(|row| {
            let combat = view.combat(&row.id)?;
            let count = |of: Part| {
                let fighters = combat.fighters.iter();
                fighters
                    .filter(|f| matches!(f.body, Body::Fighter { part, .. } if part == of))
                    .count()
            };
            Ok(CombatRow {
                players: count(Part::Player),
                enemies: count(Part::Enemy),
                id: combat.id,
                name: combat.name,
                round: combat.round,
            })
        })
        .collect()
}

pub fn combat(store: &Store, campaign: &str, id: &str) -> Result<CombatView> {
    let view = store.view(Scope::Campaign(campaign), Viewer::Owner)?;
    let combat = view.combat(id)?;
    let mut fighters = vec![];
    let mut there = vec![];
    for shown in combat.fighters {
        let Body::Fighter {
            part,
            record,
            name,
            number,
            initiative,
            armor,
            hp,
            max_hp,
            temp_hp,
            conditions,
            ..
        } = shown.body
        else {
            continue;
        };
        there.extend(record.clone());
        let record = match record {
            Some(id) => view.name(&id)?.map(|_| id),
            None => None,
        };
        fighters.push(FighterView {
            id: shown.id,
            part,
            record,
            name,
            number,
            initiative,
            armor,
            hp,
            max_hp,
            temp_hp,
            conditions,
        });
    }
    let mut players = view.player_characters()?;
    players.retain(|p| !there.contains(&p.id));
    Ok(CombatView {
        id: combat.id,
        name: combat.name,
        round: combat.round,
        turn: combat.turn,
        fighters,
        players: players.into_iter().map(Named::from).collect(),
    })
}

fn take(s: &mut Store, campaign: &str, combat: &str, step: Step) -> Result<()> {
    match step {
        Step::Look => Ok(()),
        Step::Rename { name } => s.rename_combat(campaign, combat, &name),
        Step::AddPlayers { records } => s.add_players(campaign, combat, &records),
        Step::AddEnemies { count } => s.add_enemies(campaign, combat, count).map(drop),
        Step::AddLair { name } => s.add_lair(campaign, combat, &name).map(drop),
        Step::Change { fighter, change } => s.change_fighter(campaign, &fighter, change),
        Step::Move { fighter, after } => {
            s.arrange(Scope::Campaign(campaign), &fighter, after.as_deref())
        }
        Step::Remove { fighter } => s.remove_fighter(campaign, &fighter),
        Step::BringBack { fighter } => s.restore_from_trash(&fighter),
        Step::NextTurn => s.next_turn(campaign, combat),
        Step::PreviousTurn => s.previous_turn(campaign, combat),
        Step::StartOver => s.start_over(campaign, combat),
    }
}

#[tauri::command(async)]
pub fn combats(app: State<App>, place: Id) -> Answer<Vec<CombatRow>> {
    read(&app, |s| list(s, &place))
}

#[tauri::command(async)]
pub fn add_combat(app: State<App>, place: Id, name: String) -> Answer<Id> {
    write(&app, |s| s.add_combat(&place, &name))
}

#[tauri::command(async)]
pub fn delete_combat(app: State<App>, place: Id, combat: Id) -> Answer<()> {
    write(&app, |s| {
        match s
            .view(Scope::Campaign(&place), Viewer::Owner)?
            .item(&combat)?
        {
            Some(shown) if matches!(shown.body, Body::Combat { .. }) => {}
            _ => return Err(Error::NotFound(combat.clone())),
        }
        s.delete(&combat)
    })
}

/// Does one step and shows what the fight is like then.
#[tauri::command(async)]
pub fn step_combat(app: State<App>, place: Id, combat: Id, step: Step) -> Answer<CombatView> {
    if matches!(step, Step::Look) {
        return read(&app, |s| self::combat(s, &place, &combat));
    }
    write(&app, |s| {
        s.atomically(|s| {
            take(s, &place, &combat, step)?;
            self::combat(s, &place, &combat)
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::view::trash;
    use serde_json::json;
    use std::sync::Arc;
    use world_builder_core::{CampaignMode, SystemClock};

    #[test]
    fn the_window_plays_a_fight() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = store.create_world("Sample World").unwrap();
        let mode = CampaignMode::KeepDifferences;
        let campaign = store
            .create_campaign(&world, "The Salt Road", mode)
            .unwrap();
        let fight = store.add_combat(&campaign, "At the ferry").unwrap();
        let mut act = |step: serde_json::Value| {
            let step = serde_json::from_value(step).unwrap();
            take(&mut store, &campaign, &fight, step).unwrap();
            combat(&store, &campaign, &fight).unwrap()
        };
        act(json!({"do": "add_lair", "name": "Lair Action"}));
        let wolves = act(json!({"do": "add_enemies", "count": 2})).fighters;
        let wolf = wolves[1].id.clone();
        for change in [
            json!({"what": "name", "to": "Wolf"}),
            json!({"what": "initiative", "to": 21}),
            json!({"what": "max_hp", "to": 11}),
            json!({"what": "hurt", "to": 4}),
            json!({"what": "add_condition", "to": "Exhaustion"}),
            json!({"what": "level", "to": ["Exhaustion", 2]}),
        ] {
            act(json!({"do": "change", "fighter": wolf, "change": change}));
        }
        let now = act(json!({"do": "next_turn"}));
        assert_eq!((now.round, now.turn), (1, Some(wolf.clone())));
        let names: Vec<_> = now.fighters.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["Wolf 1", "Wolf 2", "Lair Action"]);
        assert_eq!(now.fighters[0].hp, Some(7));
        assert_eq!(now.fighters[1].hp, Some(11));
        assert_eq!(now.fighters[0].conditions[0].level, Some(2));
        let after = act(json!({"do": "move", "fighter": wolf, "after": now.fighters[2].id}));
        assert_eq!(after.fighters[2].id, wolf);
        act(json!({"do": "remove", "fighter": wolf}));
        let names = |store: &Store, place: &str| -> Vec<_> {
            let found = trash(store, place).unwrap().into_iter();
            found.map(|d| (d.kind, d.name)).collect()
        };
        assert_eq!(
            names(&store, &campaign),
            [("fighter", "At the ferry, Wolf 1".to_string())]
        );
        let row = list(&store, &campaign).unwrap().remove(0);
        // The wolf was the last one of the round, and it was its turn.
        assert_eq!((row.players, row.enemies, row.round), (0, 1, 2));
        store.delete(&fight).unwrap();
        // With the fight gone there is nothing to bring the wolf back to.
        assert_eq!(
            names(&store, &campaign),
            [("combat", "At the ferry".to_string())]
        );
        assert!(names(&store, &world).is_empty());
    }
}
