//! Showing parts of a record, or a passage of it, to the players. All content is
//! invented.

mod common;
use common::*;
use world_builder_core::*;

struct Table {
    s: Setup,
    world: Id,
    campaigns: [Id; 2],
    town: Id,
    parts: [Id; 2],
}

fn table() -> Table {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let campaigns = ["The Salt Road", "The Long Winter"].map(|name| {
        s.pc.create_campaign(&world, name, CampaignMode::KeepDifferences)
            .unwrap()
    });
    let town = s.pc.add(record(&world, "Taşkale")).unwrap();
    let parts = [("Description", "A town of stone."), ("Cellar", "A dragon.")]
        .map(|(title, text)| s.pc.add(section(&town, title, text)).unwrap());
    Table {
        s,
        world,
        campaigns,
        town,
        parts,
    }
}

/// The texts on the page, as somebody sees it.
fn texts(store: &Store, scope: Scope, viewer: Viewer, record: &str) -> Vec<(String, String)> {
    let view = store.view(scope, viewer).unwrap();
    let Ok(page) = view.page(record) else {
        return vec![];
    };
    let of = |s: Shown| match &s.body {
        Body::Section { title, .. } => (title.clone(), text_of(&s.body).to_string()),
        _ => unreachable!(),
    };
    page.sections.into_iter().map(of).collect()
}

fn both(title: &str, text: &str) -> (String, String) {
    (title.into(), text.into())
}

#[test]
fn only_the_chosen_parts_are_shown_and_only_to_the_players_of_this_campaign() {
    let mut t = table();
    let [first, second] = t.campaigns.clone();
    let [description, cellar] = t.parts.clone();
    let here = Scope::Campaign(&first);
    let shown = vec![(description.clone(), true), (cellar.clone(), false)];
    t.s.pc.show_parts(here, &shown).unwrap();
    let seen = |t: &Table, scope| texts(&t.s.pc, scope, Viewer::Player, &t.town);
    assert_eq!(
        seen(&t, here),
        [both("Description", "A town of stone.")],
        "not the cellar"
    );
    assert!(seen(&t, Scope::Campaign(&second)).is_empty());
    assert!(seen(&t, Scope::World(&t.world)).is_empty());

    // One that is not there leaves the others as they were.
    let wrong = vec![(description, false), ("nothing".into(), true)];
    assert!(t.s.pc.show_parts(here, &wrong).is_err());
    assert_eq!(seen(&t, here).len(), 1);

    // In the world it holds for every campaign that follows it.
    let world = t.world.clone();
    t.s.pc
        .show_parts(Scope::World(&world), &[(cellar, true)])
        .unwrap();
    assert_eq!(
        seen(&t, Scope::Campaign(&second)),
        [both("Cellar", "A dragon.")]
    );
}

#[test]
fn a_passage_is_told_alone_and_stays_in_its_campaign() {
    let mut t = table();
    let [first, second] = t.campaigns.clone();
    let here = Scope::Campaign(&first);
    let town = t.town.clone();
    let told =
        t.s.pc
            .tell_players(here, &town, " It has a well. ")
            .unwrap();
    assert_eq!(told.before, None);
    let seen = |t: &Table, scope| texts(&t.s.pc, scope, Viewer::Player, &t.town);
    assert_eq!(
        seen(&t, here),
        [both("What is known", "It has a well.")],
        "nothing else of the page"
    );

    // The next one joins it, and the same one again changes nothing.
    for passage in ["It has", "It has"] {
        let next = t.s.pc.tell_players(here, &town, passage).unwrap();
        assert_eq!(next.section, told.section);
    }
    assert_eq!(
        seen(&t, here),
        [both("What is known", "It has a well.\n\nIt has")]
    );

    // Neither the world nor its other campaign hears of it.
    assert!(t.s.pc.proposals(&first).unwrap().is_empty());
    for scope in [Scope::World(&t.world), Scope::Campaign(&second)] {
        assert!(seen(&t, scope).is_empty());
        assert_eq!(texts(&t.s.pc, scope, Viewer::Owner, &town).len(), 2);
    }
}

#[test]
fn what_the_world_tells_stays_apart_from_what_a_campaign_tells() {
    let mut t = table();
    let (world, town) = (t.world.clone(), t.town.clone());
    let [first, _] = t.campaigns.clone();
    let here = Scope::Campaign(&first);
    let of_world =
        t.s.pc
            .tell_players(Scope::World(&world), &town, "It is old.")
            .unwrap();
    let own = t.s.pc.tell_players(here, &town, "It burned.").unwrap();
    assert_ne!(own.section, of_world.section);
    assert_eq!(
        texts(&t.s.pc, here, Viewer::Player, &town),
        [
            both("What is known", "It is old."),
            both("What is known", "It burned."),
        ]
    );

    // What the user hid is not opened by something new.
    t.s.pc
        .show_parts(here, &[(own.section.clone(), false)])
        .unwrap();
    let next = t.s.pc.tell_players(here, &town, "It has a well.").unwrap();
    assert_ne!(next.section, own.section);
    let seen = texts(&t.s.pc, here, Viewer::Player, &town);
    assert!(seen.iter().all(|(_, text)| text != "It burned."));
}
