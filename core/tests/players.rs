//! Showing parts of a record, or a passage of it, to the players. All content is
//! invented.

mod common;
use Audience::{Everyone, Nobody, Only};
use Heading::{Beliefs, Characters, History, Military, Nations, Others, Places};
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
    let shown = vec![(description.clone(), Everyone), (cellar.clone(), Nobody)];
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
    let wrong = vec![(description, Nobody), ("nothing".into(), Everyone)];
    assert!(t.s.pc.show_parts(here, &wrong).is_err());
    assert_eq!(seen(&t, here).len(), 1);

    // In the world it holds for every campaign that follows it.
    let world = t.world.clone();
    t.s.pc
        .show_parts(Scope::World(&world), &[(cellar, Everyone)])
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
            .tell_players(here, &town, " It has a well. ", Everyone)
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
        let next = t.s.pc.tell_players(here, &town, passage, Everyone).unwrap();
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
            .tell_players(Scope::World(&world), &town, "It is old.", Everyone)
            .unwrap();
    let own =
        t.s.pc
            .tell_players(here, &town, "It burned.", Everyone)
            .unwrap();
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
        .show_parts(here, &[(own.section.clone(), Nobody)])
        .unwrap();
    let next =
        t.s.pc
            .tell_players(here, &town, "It has a well.", Everyone)
            .unwrap();
    assert_ne!(next.section, own.section);
    let seen = texts(&t.s.pc, here, Viewer::Player, &town);
    assert!(seen.iter().all(|(_, text)| text != "It burned."));
}

#[test]
fn players_find_what_is_open_under_general_headings_and_get_no_category() {
    let mut t = table();
    let world = t.world.clone();
    let here = Scope::World(&world);
    let pc = &mut t.s.pc;
    let atlas = category_id(&world, "world_atlas");
    let towns = pc
        .add_category(here, Some(&atlas), "Towns of the traitors")
        .unwrap();
    let plot = pc.add(record(&world, "The plot")).unwrap();
    for record in [&t.town, &plot] {
        pc.set_category(record, &towns, true).unwrap();
    }
    assert!(headings(pc, here).is_empty(), "nothing is open yet");
    pc.show_parts(here, &[(t.parts[0].clone(), Everyone)])
        .unwrap();
    assert_eq!(headings(pc, here), [(Places, vec![t.town.clone()])]);
    for viewer in [Viewer::Player, Viewer::One("somebody"), Viewer::Anyone] {
        let view = pc.view(here, viewer).unwrap();
        assert!(view.categories().unwrap().is_empty());
        assert!(view.page(&t.town).unwrap().categories.is_empty());
    }
}

fn headings(store: &Store, scope: Scope) -> Vec<(Heading, Vec<Id>)> {
    let view = store.view(scope, Viewer::Player).unwrap();
    view.headings().unwrap().into_iter().collect()
}

#[test]
fn a_heading_that_could_tell_something_waits_for_the_owner() {
    let mut t = table();
    let world = t.world.clone();
    let here = Scope::World(&world);
    let pc = &mut t.s.pc;
    let own = pc.add_category(here, None, "Traitors").unwrap();
    let ready = |key: &str| category_id(&world, key);
    let (beliefs, people) = (
        ready("beliefs_mythology/deities_divine_entities"),
        ready("characters"),
    );
    let (archive, wars) = (ready("worldbuilder_s_archive"), ready("military_warfare"));
    let groups = ready("organizations_factions/secret_societies");
    // Categories and template; where it is found, whether that is asked, and what is offered.
    type Case<'a> = (&'a [&'a Id], Option<&'a str>, Heading, bool, Heading);
    let cases: [Case; 11] = [
        (&[], None, Others, false, Others),
        (&[&people], None, Characters, false, Characters),
        (
            &[&groups, &people],
            Some("character"),
            Characters,
            false,
            Characters,
        ),
        (&[&beliefs], None, Others, true, Beliefs),
        (&[&wars], None, Others, true, Military),
        (&[&own], None, Others, true, Others),
        (&[&archive], None, Others, true, Others),
        // What everybody may know is enough, and says nothing of the rest.
        (&[&own, &people], None, Characters, false, Characters),
        (&[&beliefs, &people], None, Characters, true, Characters),
        // The innkeeper who is a god.
        (&[&people], Some("deity"), Characters, true, Characters),
        (&[], Some("encounter"), Others, true, Others),
    ];
    for (n, (categories, template, now, asks, offered)) in cases.into_iter().enumerate() {
        let mut body = record(&world, &format!("Record {n}"));
        if let Body::Record { template: t, .. } = &mut body {
            *t = template.map(|key| template_id(&world, key));
        }
        let id = pc.add(body).unwrap();
        for category in categories {
            pc.set_category(&id, category, true).unwrap();
        }
        let found = pc.view(here, Viewer::Owner).unwrap().heading(&id).unwrap();
        let expected = Found {
            now,
            chosen: None,
            asks,
            offered,
        };
        assert_eq!(found, expected, "case {n}");
    }
}

#[test]
fn a_chosen_heading_counts_in_the_campaigns_until_they_choose_their_own() {
    let mut t = table();
    let world = t.world.clone();
    let [first, second] = t.campaigns.clone();
    let (here, there) = (Scope::World(&world), Scope::Campaign(&first));
    let pc = &mut t.s.pc;
    pc.show_parts(here, &[(t.parts[0].clone(), Everyone)])
        .unwrap();
    let all = [here, there, Scope::Campaign(&second)];
    let now = |pc: &Store| all.map(|scope| headings(pc, scope)[0].0);
    assert_eq!(now(pc), [Others; 3]);
    pc.set_heading(here, &t.town, Some(Places)).unwrap();
    assert_eq!(now(pc), [Places; 3]);
    pc.set_heading(there, &t.town, Some(Nations)).unwrap();
    assert_eq!(now(pc), [Places, Nations, Places]);
    pc.set_heading(there, &t.town, None).unwrap();
    pc.set_heading(there, &t.town, None).unwrap();
    assert_eq!(now(pc), [Places; 3]);
    // A campaign that went its own way took the world's choice along.
    let copy = pc
        .create_campaign(&world, "The Lost Year", CampaignMode::SeparateCopy)
        .unwrap();
    assert_eq!(headings(pc, Scope::Campaign(&copy))[0].0, Places);
    // When two records become one, what was chosen for it stays.
    let twin = pc.add(record(&world, "Taskale")).unwrap();
    pc.set_heading(here, &twin, Some(History)).unwrap();
    pc.join(&world, &t.town, &twin).unwrap();
    assert_eq!(now(pc), [Places; 3]);
}

#[test]
fn players_see_a_secret_as_long_as_they_know_it() {
    let mut t = table();
    let [first, second] = t.campaigns.clone();
    let [_, cellar] = t.parts.clone();
    let here = Scope::Campaign(&first);
    let session = t.s.pc.create_session(&first, "The feast").unwrap();
    let seen = |t: &Table, scope| texts(&t.s.pc, scope, Viewer::Player, &t.town).len();
    for (known, learned_in) in [
        (false, None),
        (true, None),
        (true, Some(&session)),
        (false, None),
        // What they do not know was learned nowhere.
        (false, Some(&session)),
    ] {
        t.s.pc
            .set_secret(
                &first,
                &cellar,
                if known { Everyone } else { Nobody },
                learned_in.map(|s| s.as_str()),
            )
            .unwrap();
        assert_eq!(seen(&t, here), usize::from(known));
        let secrets = t.s.pc.view(here, Viewer::Owner).unwrap().secrets().unwrap();
        assert_eq!(secrets[0].learned_in.as_ref(), learned_in.filter(|_| known));
    }
    t.s.pc.set_secret(&first, &cellar, Everyone, None).unwrap();
    assert_eq!(seen(&t, Scope::Campaign(&second)), 0, "another party");
    assert_eq!(seen(&t, Scope::World(&t.world)), 0);

    // A text that was open is hidden once it is a secret.
    let world = t.world.clone();
    t.s.pc
        .show_parts(Scope::World(&world), &[(cellar.clone(), Everyone)])
        .unwrap();
    assert_eq!(seen(&t, Scope::Campaign(&second)), 1);
    t.s.pc.set_secret(&second, &cellar, Nobody, None).unwrap();
    assert_eq!(seen(&t, Scope::Campaign(&second)), 0);
}

#[test]
fn only_the_chosen_players_see_it_and_nobody_else_hears_of_it() {
    let mut t = table();
    let [first, second] = t.campaigns.clone();
    let here = Scope::Campaign(&first);
    let town = t.town.clone();
    let [description, cellar] = t.parts.clone();
    let pc = &mut t.s.pc;
    let heroes = category_id(&first, "player_characters");
    let [mira, toren, gone] = ["Mira", "Toren", "Ilse"].map(|name| {
        let hero = pc.add(record(&t.world, name)).unwrap();
        pc.set_category(&hero, &heroes, true).unwrap();
        hero
    });
    let only = |who: &[&Id]| Only(who.iter().map(|w| w.to_string()).collect());
    pc.show_parts(here, &[(cellar.clone(), only(&[&mira, &gone, &mira]))])
        .unwrap();

    let seen = |pc: &Store, viewer| texts(pc, here, viewer, &town);
    let dragon = [both("Cellar", "A dragon.")];
    assert_eq!(seen(pc, Viewer::One(&mira)), dragon);
    assert_eq!(seen(pc, Viewer::Anyone), dragon);
    for viewer in [Viewer::One(&toren), Viewer::Player] {
        assert!(seen(pc, viewer).is_empty());
        // Neither its name nor what it says can be found.
        let view = pc.view(here, viewer).unwrap();
        assert!(view.records().unwrap().is_empty());
        assert!(pc.search(&first, viewer, "dragon", 9).unwrap().is_empty());
    }
    let found = pc.search(&first, Viewer::One(&mira), "dragon", 9).unwrap();
    assert_eq!(found.len(), 1);
    // It is a matter of this campaign, and nothing to propose.
    for scope in [Scope::World(&t.world), Scope::Campaign(&second)] {
        assert!(texts(pc, scope, Viewer::One(&mira), &town).is_empty());
    }
    assert!(pc.proposals(&first).unwrap().is_empty());
    let some = |pc: &Store| {
        let view = pc.view(here, Viewer::Owner).unwrap();
        view.shown_to_some()
            .unwrap()
            .into_iter()
            .collect::<Vec<_>>()
    };
    let mut both_of_them = vec![mira.clone(), gone.clone()];
    both_of_them.sort();
    assert_eq!(some(pc), [(cellar.clone(), both_of_them)]);

    // One who left the party is no player any more.
    pc.set_category(&gone, &heroes, false).unwrap();
    assert_eq!(some(pc), [(cellar.clone(), vec![mira.clone()])]);

    // What all see, each of them sees, and what nobody sees, nobody.
    pc.show_parts(here, &[(description.clone(), Everyone)])
        .unwrap();
    assert_eq!(seen(pc, Viewer::One(&mira)).len(), 2);
    assert_eq!(seen(pc, Viewer::One(&toren)).len(), 1);
    pc.show_parts(here, &[(description, Nobody), (cellar.clone(), Everyone)])
        .unwrap();
    assert!(some(pc).is_empty());
    assert_eq!(seen(pc, Viewer::One(&toren)), dragon);
    pc.show_parts(here, &[(cellar.clone(), Nobody)]).unwrap();
    assert!(seen(pc, Viewer::One(&mira)).is_empty());
    assert!(seen(pc, Viewer::Anyone).is_empty());

    // Only a campaign has players, and nobody is the same as no player.
    let world = t.world.clone();
    let to_one = [(cellar.clone(), only(&[&mira]))];
    assert!(pc.show_parts(Scope::World(&world), &to_one).is_err());
    pc.show_parts(here, &[(cellar, only(&[]))]).unwrap();
    assert!(some(pc).is_empty());
}

#[test]
fn a_page_becomes_a_player_also_without_the_category() {
    let mut t = table();
    let [first, second] = t.campaigns.clone();
    let pc = &mut t.s.pc;
    let hero = pc.add(record(&t.world, "Mira")).unwrap();
    let names = |pc: &Store, campaign: &str| -> Vec<String> {
        let view = pc.view(Scope::Campaign(campaign), Viewer::Owner).unwrap();
        let all = view.player_characters().unwrap().into_iter();
        all.map(|p| p.name).collect()
    };
    assert!(names(pc, &first).is_empty());
    pc.add_player(&first, &hero).unwrap();
    assert_eq!(names(pc, &first), ["Mira"]);
    assert!(names(pc, &second).is_empty(), "another party");

    pc.delete(&category_id(&second, "player_characters"))
        .unwrap();
    for name in ["Mira", "Toren"] {
        let hero = pc.add(record(&t.world, name)).unwrap();
        pc.add_player(&second, &hero).unwrap();
    }
    assert_eq!(names(pc, &second), ["Mira", "Toren"]);
    assert!(pc.add_player(&second, "nobody").is_err());
}

#[test]
fn some_players_can_know_a_secret_or_a_passage() {
    let mut t = table();
    let [first, _] = t.campaigns.clone();
    let here = Scope::Campaign(&first);
    let town = t.town.clone();
    let [_, cellar] = t.parts.clone();
    let pc = &mut t.s.pc;
    let [mira, toren] = ["Mira", "Toren"].map(|n| pc.add(record(&t.world, n)).unwrap());
    let session = pc.create_session(&first, "The feast").unwrap();
    pc.set_secret(&first, &cellar, Only(vec![mira.clone()]), Some(&session))
        .unwrap();
    let count = |pc: &Store, viewer| texts(pc, here, viewer, &town).len();
    assert_eq!(count(pc, Viewer::One(&mira)), 1);
    assert_eq!(count(pc, Viewer::One(&toren)), 0);
    let secrets = pc.view(here, Viewer::Owner).unwrap().secrets().unwrap();
    assert_eq!(secrets[0].learned_in.as_ref(), Some(&session));
    pc.set_secret(&first, &cellar, Nobody, None).unwrap();
    assert_eq!(count(pc, Viewer::One(&mira)), 0);

    let both_of_them = Only(vec![toren.clone(), mira.clone()]);
    for (passage, to) in [
        ("All hear this.", Everyone),
        ("Mira hears this.", Only(vec![mira.clone()])),
        ("Two hear this.", both_of_them.clone()),
        ("And this.", Only(vec![mira.clone(), toren.clone()])),
    ] {
        pc.tell_players(here, &town, passage, to).unwrap();
    }
    assert!(pc.tell_players(here, &town, "Nobody.", Nobody).is_err());
    let all = both("What is known", "All hear this.");
    let two = both(
        "What is known to Mira, Toren",
        "Two hear this.\n\nAnd this.",
    );
    let one = both("What is known to Mira", "Mira hears this.");
    let seen = |viewer| texts(pc, here, viewer, &town);
    assert_eq!(seen(Viewer::Player), std::slice::from_ref(&all));
    assert_eq!(seen(Viewer::One(&toren)), [all.clone(), two.clone()]);
    assert_eq!(seen(Viewer::One(&mira)), [all, one, two]);
}
