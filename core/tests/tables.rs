//! The random tables that the user writes.

mod common;
use common::*;
use world_builder_core::*;

fn table(world: &str, name: &str, entries: &str) -> Body {
    Body::RandomTable {
        world: world.into(),
        name: name.into(),
        gives: "loot".into(),
        people: String::new(),
        entries: entries.into(),
    }
}

fn names(store: &Store, scope: Scope, viewer: Viewer) -> Vec<String> {
    let view = store.view(scope, viewer).unwrap();
    let found = view.random_tables().unwrap().into_iter();
    found
        .map(|t| match t.body {
            Body::RandomTable { name, .. } => name,
            other => panic!("{other:?}"),
        })
        .collect()
}

#[test]
fn tables_belong_to_the_world_are_synchronized_and_hidden_from_players() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let campaign =
        s.pc.create_campaign(&world, "Road", CampaignMode::KeepDifferences)
            .unwrap();
    let elsewhere = s.pc.create_world("Another").unwrap();
    let pockets = s.pc.add(table(&world, "Pockets", "A cup")).unwrap();
    s.pc.add(table(&world, "Chests", "A crown")).unwrap();
    s.pc.add(table(&elsewhere, "Ships", "Rope")).unwrap();
    assert!(s.pc.add(table(&world, " ", "Nothing")).is_err());
    let cloud = FolderTransport::new(&s.dir.path().join("cloud"), s.server.clone()).unwrap();
    done(s.pc.sync(&cloud));
    done(s.mac.sync(&cloud));
    for scope in [Scope::World(&world), Scope::Campaign(&campaign)] {
        assert_eq!(names(&s.mac, scope, Viewer::Owner), ["Chests", "Pockets"]);
        assert!(names(&s.mac, scope, Viewer::Player).is_empty());
    }
    s.mac.delete(&pockets).unwrap();
    assert_eq!(
        names(&s.mac, Scope::World(&world), Viewer::Owner),
        ["Chests"]
    );
    s.mac.restore_from_trash(&pockets).unwrap();
    assert_eq!(names(&s.mac, Scope::World(&world), Viewer::Owner).len(), 2);
}

#[test]
fn tables_are_found_by_their_entries() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let id =
        s.pc.add(table(&world, "Pockets", "A cup\nA brass whistle"))
            .unwrap();
    let found = s.pc.search(&world, Viewer::Owner, "whistle", 50).unwrap();
    assert_eq!(found.len(), 1);
    assert_eq!((found[0].kind, &found[0].id), (MatchKind::RandomTable, &id));
}
