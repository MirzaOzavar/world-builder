//! The random tables that the user wrote, for the window.

use crate::{Answer, App, read, write};
use serde::{Deserialize, Serialize};
use tauri::State;
use world_builder_core::{Body, Error, Folk, Id, Result, Store, Viewer};

/// `id` is not asked for when it is saved.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TableView {
    #[serde(default)]
    pub id: Id,
    pub name: String,
    pub gives: String,
    pub people: String,
    pub entries: String,
}

fn tables(store: &Store, place: &str) -> Result<Vec<TableView>> {
    let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
    let found = view.random_tables()?.into_iter();
    Ok(found
        .filter_map(|shown| match shown.body {
            Body::RandomTable {
                name,
                gives,
                people,
                entries,
                ..
            } => Some(TableView {
                id: shown.id,
                name,
                gives,
                people,
                entries,
            }),
            _ => None,
        })
        .collect())
}

/// The table itself, if it is one of this world.
fn need_table(store: &Store, place: &str, id: &str) -> Result<()> {
    match tables(store, place)?.iter().any(|t| t.id == id) {
        true => Ok(()),
        false => Err(Error::NotFound(format!("random table {id}"))),
    }
}

/// Writes a new table, or `id` anew.
fn put_table(store: &mut Store, place: &str, id: Option<Id>, table: TableView) -> Result<Id> {
    let world = {
        let view = store.view(store.scope_of(place)?, Viewer::Owner)?;
        view.world().to_string()
    };
    let body = Body::RandomTable {
        world,
        name: table.name.trim().into(),
        gives: table.gives,
        people: table.people.trim().into(),
        entries: table.entries.trim().into(),
    };
    match id {
        Some(id) => {
            need_table(store, place, &id)?;
            store.put(&id, &body)?;
            Ok(id)
        }
        None => store.add(body),
    }
}

/// The random tables of this world, by name.
#[tauri::command(async)]
pub fn random_tables(app: State<App>, place: Id) -> Answer<Vec<TableView>> {
    read(&app, |s| tables(s, &place))
}

/// What the generator has to know about the world, and which of its texts stand there already.
#[tauri::command(async)]
pub fn random_world(app: State<App>, place: Id, pieces: Vec<String>) -> Answer<Folk> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?.folk(&pieces)
    })
}

#[tauri::command(async)]
pub fn save_random_table(
    app: State<App>,
    place: Id,
    id: Option<Id>,
    table: TableView,
) -> Answer<Id> {
    write(&app, |s| put_table(s, &place, id, table))
}

#[tauri::command(async)]
pub fn delete_random_table(app: State<App>, place: Id, id: Id) -> Answer<()> {
    write(&app, |s| {
        need_table(s, &place, &id)?;
        s.delete(&id)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Arc;
    use world_builder_core::{CampaignMode, SystemClock};

    #[test]
    fn a_table_belongs_to_its_world_and_all_campaigns_there() {
        let dir = tempfile::tempdir().unwrap();
        let mut store = Store::open(dir.path(), "PC", Arc::new(SystemClock)).unwrap();
        let world = store.create_world("Sample").unwrap();
        let other = store.create_world("Another").unwrap();
        let campaign = store
            .create_campaign(&world, "Road", CampaignMode::KeepDifferences)
            .unwrap();
        let table = TableView {
            id: String::new(),
            name: " Loot ".into(),
            gives: "loot".into(),
            people: String::new(),
            entries: "A cup\n{2d6} coins\n".into(),
        };
        let id = put_table(&mut store, &campaign, None, table.clone()).unwrap();
        let kept = tables(&store, &world).unwrap();
        assert_eq!(kept, tables(&store, &campaign).unwrap());
        assert_eq!((kept[0].name.as_str(), kept.len()), ("Loot", 1));
        assert!(tables(&store, &other).unwrap().is_empty());
        assert!(put_table(&mut store, &other, Some(id.clone()), table.clone()).is_err());
        let nameless = TableView {
            name: " ".into(),
            ..table
        };
        assert!(put_table(&mut store, &world, Some(id), nameless).is_err());
    }
}
