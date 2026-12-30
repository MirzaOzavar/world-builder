//! Saving, the trash and the history on one computer.

mod common;
use common::*;
use world_builder_core::*;

fn page() -> (Setup, Id, Id, Id) {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Original.").unwrap();
    s.pass(HOUR);
    (s, world, town, about)
}

fn texts(store: &Store, section: &str) -> Vec<String> {
    let history = store.history(section).unwrap();
    history.iter().map(|v| text_of(&v.body).into()).collect()
}

fn type_text(s: &mut Setup, section: &str, text: &str) {
    let body = with_text(s.pc.get(section).unwrap().body, text);
    s.pc.put_while_typing(section, &body).unwrap();
}

#[test]
fn saves_while_typing_become_one_entry() {
    let (mut s, _, _, about) = page();
    for text in ["A", "A h", "A harbour"] {
        type_text(&mut s, &about, text);
        s.pass(500);
    }
    assert_eq!(texts(&s.pc, &about), ["A harbour", "Original."]);
    // After a pause it is a new sitting.
    s.pass(11 * MINUTE);
    type_text(&mut s, &about, "A harbour town");
    assert_eq!(
        texts(&s.pc, &about),
        ["A harbour town", "A harbour", "Original."]
    );
}

#[test]
fn a_long_sitting_is_split_every_hour() {
    let (mut s, _, _, about) = page();
    for i in 0..150 {
        type_text(&mut s, &about, &format!("minute {i}"));
        s.pass(MINUTE);
    }
    assert_eq!(
        texts(&s.pc, &about),
        ["minute 149", "minute 119", "minute 59", "Original."]
    );
}

#[test]
fn typing_never_swallows_a_change_made_another_way() {
    let (mut s, _, _, about) = page();
    type_text(&mut s, &about, "Typed.");
    s.pc.set_text(&about, "Changed by a button.").unwrap();
    type_text(&mut s, &about, "Typed again.");
    assert_eq!(
        texts(&s.pc, &about),
        [
            "Typed again.",
            "Changed by a button.",
            "Typed.",
            "Original."
        ]
    );
}

#[test]
fn typing_after_a_synchronization_is_a_new_entry() {
    let (mut s, _, _, about) = page();
    type_text(&mut s, &about, "Sent.");
    s.sync_both();
    type_text(&mut s, &about, "Not sent yet.");
    assert_eq!(
        texts(&s.pc, &about),
        ["Not sent yet.", "Sent.", "Original."]
    );
    s.sync_both();
    assert_eq!(s.mac.text(&about).unwrap(), "Not sent yet.");
}

#[test]
fn typing_while_a_question_is_open_asks_again() {
    let (mut s, _, _, about) = page();
    s.sync_both();
    s.mac.set_text(&about, "Mac text.").unwrap();
    done(s.mac.sync(&s.cloud));
    type_text(&mut s, &about, "PC te");
    // Asking fixes the clock, so the next save starts a new entry; the one
    // after that replaces it.
    asked(s.pc.sync(&s.cloud));
    type_text(&mut s, &about, "PC tex");
    let q = asked(s.pc.sync(&s.cloud));
    type_text(&mut s, &about, "PC text.");
    asked(s.pc.answer(&s.cloud, &q, Choice::OtherComputer));
    assert_eq!(s.pc.text(&about).unwrap(), "PC text.");
}

#[test]
fn saving_the_same_again_changes_nothing() {
    let (mut s, _, _, about) = page();
    s.pc.set_text(&about, "Original.").unwrap();
    type_text(&mut s, &about, "Original.");
    assert_eq!(texts(&s.pc, &about).len(), 1);
}

#[test]
fn the_trash_gives_a_record_back_with_everything() {
    let (mut s, world, town, _) = page();
    let before = s.pc.content().unwrap();
    s.pc.delete(&town).unwrap();
    assert!(s.pc.get(&town).is_err());
    assert_eq!(s.pc.trash().unwrap()[0].id, town);
    s.pc.restore_from_trash(&town).unwrap();
    assert_eq!(s.pc.content().unwrap(), before);
    assert_eq!(s.pc.children("record", &world).unwrap().len(), 1);
}

#[test]
fn data_that_could_not_be_shown_is_refused() {
    let (mut s, world, town, about) = page();
    let mut refused = |body: Body| assert!(s.pc.add(body).is_err());
    refused(record(&world, "  "));
    refused(record("nowhere", "Lost"));
    refused(record(&town, "In a town instead of a world"));
    refused(section(&world, "In a world", ""));
    refused(Body::Calendar {
        world: world.clone(),
        months: vec![],
        week: Week::default(),
    });
    refused(Body::Map {
        record: town.clone(),
        name: "Without an image".into(),
        image: "missing".into(),
        relief: None,
        coast: None,
        size: None,
        pin_size: 100,
        styles: None,
        painted: None,
        position: 0,
        visibility: Visibility::Private,
        home: Home::World,
    });
    // A section cannot turn into a record.
    assert!(s.pc.put(&about, &record(&world, "Changed")).is_err());
}

#[test]
fn a_database_from_a_newer_application_is_not_opened() {
    let (s, ..) = page();
    let dir = s.dir.path().join("pc");
    let clock = s.pc_clock.clone();
    drop(s.pc);
    let db = rusqlite::Connection::open(dir.join("world.db")).unwrap();
    db.pragma_update(None, "user_version", 999).unwrap();
    db.close().unwrap();
    assert!(matches!(
        Store::open(&dir, "PC", clock),
        Err(Error::UpdateRequired { needed: 999 })
    ));
}

#[test]
fn the_revision_changes_with_every_write_and_only_then() {
    let dir = tempfile::tempdir().unwrap();
    let open = || Store::open(dir.path(), "PC", TestClock::at(START)).unwrap();
    let (mut one, mut other) = (open(), open());
    let before = one.revision().unwrap();
    one.all("record").unwrap();
    assert_eq!(one.revision().unwrap(), before);
    let world = one.create_world("Sample World").unwrap();
    let own = one.revision().unwrap();
    assert_ne!(own, before);
    // The synchronization has the same database open a second time.
    other.add_record(&world, "A town").unwrap();
    assert_ne!(one.revision().unwrap(), own);
}
