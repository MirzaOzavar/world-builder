//! Taking back the last change, whatever it was, and doing it again.

mod common;
use common::*;
use world_builder_core::*;

/// The window: one command after the other, each of which can be taken back.
struct Window {
    steps: Steps,
    world: Id,
}

impl Window {
    fn does<T>(&mut self, store: &mut Store, work: impl FnOnce(&mut Store) -> Result<T>) -> T {
        let (value, written) = store.watched(work).unwrap();
        self.steps.record(store, written).unwrap();
        value
    }

    fn undo(&mut self, store: &mut Store) -> Option<Moved> {
        self.steps.undo(store, &self.world).unwrap()
    }

    fn redo(&mut self, store: &mut Store) -> Option<Moved> {
        self.steps.redo(store, &self.world).unwrap()
    }
}

fn window(store: &mut Store) -> Window {
    Window {
        world: store.add_world("Sample World").unwrap(),
        steps: Steps::default(),
    }
}

fn name(store: &Store, id: &str) -> Option<String> {
    match store.get(id).ok()?.body {
        Body::Record { name, .. } => Some(name),
        other => panic!("not a record: {other:?}"),
    }
}

fn rename(store: &mut Store, id: &str, to: &str) -> Result<()> {
    let mut body = store.get(id)?.body;
    if let Body::Record { name, .. } = &mut body {
        *name = to.into();
    }
    store.put(id, &body)
}

#[test]
fn one_step_after_the_other_goes_back_and_comes_again() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    assert_eq!(w.undo(&mut s.pc), None);
    let world = w.world.clone();
    let id = w.does(&mut s.pc, |s| s.add_record(&world, "Ada"));
    w.does(&mut s.pc, |s| rename(s, &id, "Bora"));
    w.does(&mut s.pc, |s| s.delete(&id));

    let back = w.undo(&mut s.pc).unwrap();
    assert!(back.came_back && !back.deleted);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Bora"));
    let back = w.undo(&mut s.pc).unwrap();
    assert!(!back.came_back);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Ada"));
    assert!(w.undo(&mut s.pc).unwrap().deleted);
    assert_eq!(name(&s.pc, &id), None);
    assert_eq!(w.undo(&mut s.pc), None);

    assert!(w.redo(&mut s.pc).unwrap().came_back);
    w.redo(&mut s.pc);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Bora"));
    // Something new, and what was taken back does not come again.
    w.does(&mut s.pc, |s| rename(s, &id, "Cem"));
    assert_eq!(w.redo(&mut s.pc), None);
    w.undo(&mut s.pc);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Bora"));
    // The other computer gets what it is now.
    s.sync_both();
}

#[test]
fn what_was_made_together_goes_together_and_comes_back_from_the_trash_whole() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let world = w.world.clone();
    let (record, text) = w.does(&mut s.pc, |s| {
        let record = s.add_record(&world, "Ada")?;
        let text = s.add_section(&record, "Description", "An island")?;
        Ok((record, text))
    });
    assert_eq!(w.undo(&mut s.pc).unwrap().others, 0);
    assert!(s.pc.get(&record).is_err());
    // Brought back in the usual way, its text is there as well.
    s.pc.restore_from_trash(&record).unwrap();
    assert_eq!(s.pc.text(&text).unwrap(), "An island");

    let many = w.does(&mut s.pc, |s| {
        ["One", "Two", "Three"]
            .iter()
            .map(|n| s.add_record(&world, n))
            .collect::<Result<Vec<_>>>()
    });
    assert_eq!(w.undo(&mut s.pc).unwrap().others, 2);
    assert!(many.iter().all(|id| s.pc.get(id).is_err()));
    w.redo(&mut s.pc);
    assert!(many.iter().all(|id| s.pc.get(id).is_ok()));
}

#[test]
fn typed_text_goes_back_in_parts() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let record = s.pc.add_record(&w.world, "Ada").unwrap();
    let id = s.pc.add_section(&record, "Description", "").unwrap();
    let write = |s: &mut Setup, w: &mut Window, text: &str, pause: i64| {
        s.pass(pause);
        let body = with_text(s.pc.get(&id).unwrap().body, text);
        w.does(&mut s.pc, |s| s.put_while_typing(&id, &body));
    };
    write(&mut s, &mut w, "An", 0);
    write(&mut s, &mut w, "An island", 1000);
    write(&mut s, &mut w, "An island in the north", 60_000);
    w.undo(&mut s.pc);
    assert_eq!(s.pc.text(&id).unwrap(), "An island");
    w.undo(&mut s.pc);
    assert_eq!(s.pc.text(&id).unwrap(), "");
    w.redo(&mut s.pc);
    assert_eq!(s.pc.text(&id).unwrap(), "An island");
    // What the text field itself took back is nothing that is left to be taken back.
    write(&mut s, &mut w, "An island of fog", 60_000);
    write(&mut s, &mut w, "An island", 60_000);
    w.undo(&mut s.pc);
    assert_eq!(s.pc.text(&id).unwrap(), "");
}

#[test]
fn each_hit_in_a_fight_is_a_step_however_fast_they_come() {
    use FighterChange::{Heal, Hurt, MaxHp};
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let mode = CampaignMode::KeepDifferences;
    let campaign =
        s.pc.create_campaign(&w.world, "The Salt Road", mode)
            .unwrap();
    let combat = s.pc.add_combat(&campaign, "At the ferry").unwrap();
    let id = s.pc.add_enemies(&campaign, &combat, 1).unwrap().remove(0);
    let hp = |s: &Setup| match s.pc.get(&id).unwrap().body {
        Body::Fighter { hp, .. } => hp,
        other => panic!("not a fighter: {other:?}"),
    };
    for change in [MaxHp(Some(20)), Hurt(5), Hurt(3), Heal(3)] {
        s.pass(500);
        w.does(&mut s.pc, |s| s.change_fighter(&campaign, &id, change));
    }
    assert_eq!(hp(&s), Some(15));
    // Healing as much as the last hit is a change too, and not the undoing of it.
    for before in [Some(12), Some(15), Some(20)] {
        w.undo(&mut s.pc);
        assert_eq!(hp(&s), before);
    }
    w.redo(&mut s.pc);
    assert_eq!(hp(&s), Some(15));
}

#[test]
fn what_the_other_computer_changed_since_stays() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let world = w.world.clone();
    let id = s.pc.add_record(&world, "Ada").unwrap();
    w.does(&mut s.pc, |s| rename(s, &id, "Bora"));
    s.sync_both();
    s.pass(1000);
    rename(&mut s.mac, &id, "Cem").unwrap();
    done(s.mac.sync(&s.cloud));
    done(s.pc.sync(&s.cloud));
    let told = w.undo(&mut s.pc).unwrap();
    assert!(told.some_stays && !told.done);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Cem"));
    assert_eq!(w.undo(&mut s.pc), None);
}

#[test]
fn each_world_has_its_own_steps() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let (one, two) = (w.world.clone(), s.pc.add_world("Another World").unwrap());
    let a = w.does(&mut s.pc, |s| s.add_record(&one, "Ada"));
    let b = w.does(&mut s.pc, |s| s.add_record(&two, "Bora"));
    w.undo(&mut s.pc);
    assert!(s.pc.get(&a).is_err() && s.pc.get(&b).is_ok());
    assert_eq!(w.undo(&mut s.pc), None);
    w.world = two;
    assert_eq!(w.redo(&mut s.pc), None);
    w.undo(&mut s.pc);
    assert!(s.pc.get(&b).is_err());
    // A world is deleted only after a question.
    w.world = w.does(&mut s.pc, |s| s.create_world("Third World"));
    assert_eq!(w.undo(&mut s.pc), None);
}

#[test]
fn several_commands_can_be_one_step() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let world = w.world.clone();
    let ids = ["One", "Two"].map(|n| s.pc.add_record(&world, n).unwrap());
    let from = w.steps.now();
    for id in &ids {
        w.does(&mut s.pc, |s| rename(s, id, "Ada"));
    }
    let section = w.does(&mut s.pc, |s| s.add_section(&ids[0], "Notes", ""));
    w.steps.join(from, &["record".into()]);
    // Something else was done meanwhile, and is a step of its own.
    assert_eq!(w.undo(&mut s.pc).unwrap().id, section);
    assert_eq!(w.undo(&mut s.pc).unwrap().others, 1);
    assert_eq!(
        ids.each_ref().map(|i| name(&s.pc, i).unwrap()),
        ["One", "Two"]
    );
    assert_eq!(w.undo(&mut s.pc), None);
}

#[test]
fn what_a_button_took_back_is_not_taken_back_again() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let world = w.world.clone();
    let id = s.pc.add_record(&world, "Ada").unwrap();
    w.does(&mut s.pc, |s| rename(s, &id, "Bora"));
    w.does(&mut s.pc, |s| s.delete(&id));
    let from = w.steps.now();
    w.does(&mut s.pc, |s| s.restore_from_trash(&id));
    w.steps.taken_back(&s.pc, from).unwrap();
    // The deleting is over, so the name before it is next.
    w.undo(&mut s.pc);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Ada"));
    w.redo(&mut s.pc);
    w.redo(&mut s.pc);
    assert_eq!(name(&s.pc, &id), None);

    // Done by hand, the same is a change like any other.
    w.does(&mut s.pc, |s| s.restore_from_trash(&id));
    w.undo(&mut s.pc);
    assert_eq!(name(&s.pc, &id), None);
}

#[test]
fn what_was_written_unasked_is_no_step() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let id = s.pc.add_record(&w.world, "Ada").unwrap();
    w.does(&mut s.pc, |s| rename(s, &id, "Bora"));
    let (_, written) = s.pc.watched(|s| rename(s, &id, "bora")).unwrap();
    w.steps.pass_over(&written);
    assert!(!w.undo(&mut s.pc).unwrap().some_stays);
    assert_eq!(name(&s.pc, &id).as_deref(), Some("Ada"));
}

#[test]
fn a_painted_stroke_that_was_undone_on_the_map_is_no_step() {
    let mut s = setup();
    let mut w = window(&mut s.pc);
    let world = w.world.clone();
    let record = s.pc.add_record(&world, "Map").unwrap();
    let map = s.pc.add_map(&record, "Map", b"a picture").unwrap();
    let paint = |w: &mut Window, s: &mut Setup, file: &[u8]| {
        w.does(&mut s.pc, |s| s.set_coast(Scope::World(&world), &map, file));
    };
    paint(&mut w, &mut s, b"one");
    paint(&mut w, &mut s, b"two");
    paint(&mut w, &mut s, b"one");
    w.undo(&mut s.pc);
    let Body::Map { coast, .. } = s.pc.get(&map).unwrap().body else {
        panic!("not a map");
    };
    assert_eq!(coast, None);
}
