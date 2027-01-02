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

#[test]
fn the_generator_learns_who_lives_in_a_world_and_what_is_written_there() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let record = |id: &str, fields: [(&str, Content); 2], text: &str| DraftRecord {
        id: id.into(),
        name: id.into(),
        template: Some("character".into()),
        category: None,
        other_names: vec![],
        fields: fields.map(|(key, value)| (key.into(), value)).into(),
        sections: vec![("Background".into(), text.into())],
        tabs: vec![],
    };
    let text = |words: &str| Content::Text(words.into());
    let draft = Draft {
        records: vec![
            record(
                "odda",
                [("species", text(" Dwarf ")), ("status", text("Dead"))],
                "She keeps **every promise**, and therefore makes very few. Her son left.",
            ),
            record(
                "pell",
                [("species", text("Elf")), ("status", text("Alive"))],
                "He knows her, and she knows him.",
            ),
        ],
        links: vec![],
    };
    s.pc.add_draft(Scope::World(&world), &draft).unwrap();
    let view = s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let pieces = [
        "Keeps every promise, and therefore makes very few.",
        "Keeps every promise",
        "Gives good advice and follows none of it.",
    ];
    let folk = view.folk(&pieces.map(String::from)).unwrap();
    let mut species = folk.species.clone();
    species.sort();
    let known = |id: &str, name: &str| (id.to_string(), name.to_string());
    assert_eq!(species, [known("odda", "Dwarf"), known("pell", "Elf")]);
    assert_eq!((folk.women, folk.men), (vec!["odda".to_string()], vec![]));
    assert_eq!(folk.dead, ["odda"]);
    assert_eq!(folk.known, [true, false, false]);
}
