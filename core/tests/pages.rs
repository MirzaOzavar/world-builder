//! What a new world holds, and what lists and pages show of it.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
    king: Id,
    town: Id,
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let mut made = |name: &str, template: &str| {
        let mut body = record(&world, name);
        if let Body::Record { template: t, .. } = &mut body {
            *t = Some(template_id(&world, template));
        }
        s.pc.add(body).unwrap()
    };
    let king = made("Orhun", "character");
    let town = made("Akçakale", "settlement");
    Sample {
        s,
        world,
        king,
        town,
    }
}

impl Sample {
    fn owner(&self) -> View<'_> {
        let scope = Scope::World(&self.world);
        self.s.pc.view(scope, Viewer::Owner).unwrap()
    }
    fn player(&self) -> View<'_> {
        let scope = Scope::World(&self.world);
        self.s.pc.view(scope, Viewer::Player).unwrap()
    }
    fn link(&mut self, from: &str, relation: &str, to: &str) -> Id {
        let body = Body::Link {
            from: from.into(),
            to: to.into(),
            relation: relation_id(&self.world, relation),
            note: String::new(),
            period: Period::default(),
            visibility: Visibility::Private,
            truth: Truth::True,
            home: Home::World,
        };
        self.s.pc.add(body).unwrap()
    }
    fn category(&self, key: &str) -> Id {
        category_id(&self.world, key)
    }
}

fn names(shown: &[Shown]) -> Vec<&str> {
    shown
        .iter()
        .map(|s| match &s.body {
            Body::Record { name, .. } | Body::Category { name, .. } => name.as_str(),
            other => panic!("no name: {other:?}"),
        })
        .collect()
}

#[test]
fn a_new_world_has_the_sixteen_categories_in_order() {
    let x = sample();
    let rows = x.owner().categories().unwrap();
    let main: Vec<_> = rows.iter().filter(|r| r.depth == 0).collect();
    assert_eq!(main.len(), 16);
    assert_eq!(rows.len(), 16 + 120);
    let shown: Vec<_> = rows[..7].iter().map(|r| r.category.clone()).collect();
    assert_eq!(
        names(&shown),
        [
            "World Overview",
            "Introduction",
            "World at a Glance",
            "Fundamental World Rules",
            "World Status",
            "Glossary",
            "World Atlas"
        ]
    );
    // Everything in it is structure. Nothing is written for the user.
    assert!(x.s.pc.all("section").unwrap().is_empty());
}

#[test]
fn a_new_world_reaches_the_other_computer_with_its_structure() {
    let mut x = sample();
    x.s.sync_both();
    let there = x.s.mac.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    assert_eq!(there.categories().unwrap(), x.owner().categories().unwrap());
}

#[test]
fn one_record_is_in_several_categories_and_survives_them() {
    let mut x = sample();
    let guilds = x.category("economy_technology/guilds_corporations");
    let factions = x.category("organizations_factions");
    let guild = x.s.pc.add_record(&x.world, "Salt Guild").unwrap();
    for c in [&guilds, &factions] {
        x.s.pc.set_category(&guild, c, true).unwrap();
    }
    let economy = x.category("economy_technology");
    let view = x.owner();
    assert!(view.records_in(&economy, false).unwrap().is_empty());
    assert_eq!(
        names(&view.records_in(&economy, true).unwrap()),
        ["Salt Guild"]
    );
    assert_eq!(
        names(&view.records_in(&factions, false).unwrap()),
        ["Salt Guild"]
    );
    assert_eq!(view.page(&guild).unwrap().categories.len(), 2);
    assert_eq!(
        names(&view.without_category().unwrap()),
        ["Akçakale", "Orhun"]
    );

    // Deleting the main category hides its subcategory. The record stays.
    x.s.pc.delete(&economy).unwrap();
    assert_eq!(
        x.owner().page(&guild).unwrap().categories,
        std::slice::from_ref(&factions)
    );
    x.s.pc.delete(&factions).unwrap();
    assert_eq!(
        names(&x.owner().without_category().unwrap()),
        ["Akçakale", "Orhun", "Salt Guild"]
    );
    x.s.pc.restore_from_trash(&economy).unwrap();
    assert_eq!(x.owner().page(&guild).unwrap().categories, [guilds]);
}

#[test]
fn categories_can_be_moved_but_not_into_themselves() {
    let mut x = sample();
    let (characters, history) = (x.category("characters"), x.category("history_chronology"));
    let biographies = x.category("characters/biographies");
    x.s.pc.move_after(&characters, None).unwrap();
    let first = &x.owner().categories().unwrap()[0].category;
    assert_eq!(first.id, characters);
    x.s.pc
        .set_parent_category(&characters, Some(&history))
        .unwrap();
    let rows = x.owner().categories().unwrap();
    let depth = |id: &Id| rows.iter().find(|r| r.category.id == *id).unwrap().depth;
    assert_eq!((depth(&characters), depth(&biographies)), (1, 2));
    for inside in [&characters, &biographies] {
        assert!(
            x.s.pc
                .set_parent_category(&characters, Some(inside))
                .is_err()
        );
    }
}

#[test]
fn a_circle_made_on_two_computers_hides_nothing() {
    let mut x = sample();
    x.s.sync_both();
    let (a, b) = (x.category("characters"), x.category("history_chronology"));
    x.s.pc.set_parent_category(&a, Some(&b)).unwrap();
    x.s.mac.set_parent_category(&b, Some(&a)).unwrap();
    done(x.s.pc.sync(&x.s.cloud));
    let q = asked(x.s.mac.sync(&x.s.cloud));
    done(x.s.mac.answer(&x.s.cloud, &q, Choice::Merge));
    x.s.sync_both();
    let rows = x.owner().categories().unwrap();
    assert_eq!(rows.len(), 136);
    assert_eq!(rows.iter().filter(|r| r.depth == 0).count(), 15);
    x.owner().records_in(&a, true).unwrap();
}

#[test]
fn order_can_be_changed_again_and_again() {
    let mut x = sample();
    let mut ids = vec![];
    for title in ["A", "B", "C"] {
        ids.push(x.s.pc.add_section(&x.town, title, "text").unwrap());
        // Three sections with the same position, as old data could have.
    }
    let order = |x: &Sample| -> Vec<Id> {
        let parts = x.owner().parts("section", &x.town).unwrap();
        parts.into_iter().map(|p| p.id).collect()
    };
    let (a, b, c) = (ids[0].clone(), ids[1].clone(), ids[2].clone());
    x.s.pc.move_after(&a, None).unwrap();
    x.s.pc.move_after(&c, Some(&a)).unwrap();
    assert_eq!(order(&x), [a.clone(), c.clone(), b.clone()]);
    // Far more often than there is room between two numbers.
    for _ in 0..40 {
        x.s.pc.move_after(&b, Some(&a)).unwrap();
        assert_eq!(order(&x), [a.clone(), b.clone(), c.clone()]);
        x.s.pc.move_after(&c, Some(&a)).unwrap();
        assert_eq!(order(&x), [a.clone(), c.clone(), b.clone()]);
    }
}

#[test]
fn a_link_reads_correctly_from_both_sides() {
    let mut x = sample();
    let (king, town) = (x.king.clone(), x.town.clone());
    let other = x.s.pc.add_record(&x.world, "Demirtepe").unwrap();
    x.link(&king, "governs", &town);
    x.link(&town, "allied_with", &other);
    let view = x.owner();
    let kings = view.page(&king).unwrap();
    assert_eq!(kings.links[0].label, "governs");
    assert_eq!(kings.links[0].name, "Akçakale");
    // The settlement template has a field for its ruler, so it is shown there.
    let towns = view.page(&town).unwrap();
    let ruler = towns.fields.iter().find(|f| f.name == "Ruler").unwrap();
    assert_eq!(ruler.records[0].name, "Orhun");
    assert_eq!(ruler.records[0].label, "governed by");
    assert_eq!(towns.links.len(), 1);
    assert_eq!(view.page(&other).unwrap().links[0].label, "allied with");
}

#[test]
fn the_network_holds_every_link_that_is_here() {
    let mut x = sample();
    let (king, town) = (x.king.clone(), x.town.clone());
    let other = x.s.pc.add_record(&x.world, "Demirtepe").unwrap();
    let governs = x.link(&king, "governs", &town);
    let allied = x.link(&town, "allied_with", &other);
    x.link(&town, "part_of", &town);
    let elsewhere = x.s.pc.create_world("Another World").unwrap();
    let ends = ["One", "Two"].map(|n| x.s.pc.add_record(&elsewhere, n).unwrap());
    let mut far = x.s.pc.get(&allied).unwrap().body;
    if let Body::Link {
        from, to, relation, ..
    } = &mut far
    {
        [*from, *to] = ends;
        *relation = relation_id(&elsewhere, "enemy_of");
    }
    x.s.pc.add(far).unwrap();

    let ties = x.owner().network().unwrap();
    assert_eq!(ties.len(), 2);
    let tie = ties.iter().find(|t| t.link.id == governs).unwrap();
    assert_eq!((&tie.from, &tie.to), (&king, &town));
    assert_eq!(tie.key.as_deref(), Some("governs"));
    assert_eq!((&*tie.name, &*tie.inverse), ("governs", "governed by"));
    // Players see a line only if it is open, and both of its ends are.
    assert!(x.player().network().unwrap().is_empty());

    // Its color stays when the user calls it something else.
    let id = relation_id(&x.world, "allied_with");
    let mut relation = x.s.pc.get(&id).unwrap().body;
    if let Body::Relation { name, inverse, .. } = &mut relation {
        *name = "sworn to".into();
        *inverse = "sworn to".into();
    }
    x.s.pc.put(&id, &relation).unwrap();
    x.s.pc.delete(&king).unwrap();
    let ties = x.owner().network().unwrap();
    assert_eq!(ties.len(), 1);
    assert_eq!(ties[0].key.as_deref(), Some("allied_with"));
    assert_eq!(ties[0].name, "sworn to");
}

#[test]
fn a_mention_follows_a_rename_and_is_seen_from_the_other_record() {
    let mut x = sample();
    let text = format!("Seen in [Akçakale](record:{})'de.", x.town);
    let fate = x.s.pc.add_section(&x.king, "Fate", &text).unwrap();
    x.s.pc
        .put(&x.town, &{
            let mut body = x.s.pc.get(&x.town).unwrap().body;
            if let Body::Record { name, .. } = &mut body {
                *name = "Yeni Kale".into();
            }
            body
        })
        .unwrap();
    let view = x.owner();
    let shown = view.item(&fate).unwrap().unwrap();
    assert_eq!(
        text_of(&shown.body),
        format!("Seen in [Yeni Kale](record:{})'de.", x.town)
    );
    let page = view.page(&x.town).unwrap();
    assert_eq!(page.mentioned_in.len(), 1);
    assert_eq!(page.mentioned_in[0].name, "Orhun");
}

#[test]
fn gaps_are_what_is_undecided_or_empty() {
    let mut x = sample();
    let lonely = x.s.pc.add_record(&x.world, "Zirve").unwrap();
    let mut secret = section(&x.king, "Secret", "Perhaps a twin?");
    if let Body::Section { writing, .. } = &mut secret {
        *writing = Writing::Undecided;
    }
    x.s.pc.add(secret).unwrap();
    x.s.pc.add_section(&x.king, "Childhood", " ").unwrap();
    x.s.pc.add_section(&x.king, "Fate", "Alive.").unwrap();
    let gaps = x.owner().gaps().unwrap();
    let of = |id: &Id| -> Vec<(GapKind, &str)> {
        let own = gaps.iter().filter(|g| g.record.id == *id);
        own.map(|g| (g.kind, g.what.as_str())).collect()
    };
    let kings = of(&x.king);
    assert!(kings.contains(&(GapKind::Undecided, "Secret")));
    assert!(kings.contains(&(GapKind::Empty, "Childhood")));
    assert!(kings.contains(&(GapKind::Empty, "Species")));
    assert!(!kings.iter().any(|(_, what)| *what == "Fate"));
    assert_eq!(of(&lonely), [(GapKind::NothingWritten, "")]);
    assert!(x.player().gaps().unwrap().is_empty());
}

#[test]
fn a_field_can_have_a_value_for_each_period() {
    let mut x = sample();
    let page = x.owner().page(&x.king).unwrap();
    let status = page.fields.iter().find(|f| f.name == "Status").unwrap();
    let year = |year| Date {
        year,
        month: None,
        day: None,
    };
    // He died, and came back.
    for (value, from) in [("Alive", 260), ("Dead", 256), ("Alive", 230)] {
        let mut body = section(&x.king, "", value);
        if let Body::Section { field, period, .. } = &mut body {
            *field = Some(status.field.clone());
            period.from = Some(year(from));
        }
        x.s.pc.add(body).unwrap();
    }
    let field = status.field.clone();
    let page = x.owner().page(&x.king).unwrap();
    let row = page.fields.iter().find(|f| f.field == field).unwrap();
    let values: Vec<_> = row.values.iter().map(|v| text_of(&v.body)).collect();
    assert_eq!(values, ["Alive", "Dead", "Alive"]);
    // When the field is deleted, what was written stays on the page.
    x.s.pc.delete(&field).unwrap();
    let page = x.owner().page(&x.king).unwrap();
    assert_eq!(page.sections.len(), 3);
    assert!(matches!(&page.sections[0].body, Body::Section { title, .. } if title == "Status"));
}

#[test]
fn a_quick_note_is_filed_as_a_section() {
    let mut x = sample();
    let note = Body::Note {
        world: None,
        campaign: None,
        text: "A bell under water".into(),
    };
    let note = x.s.pc.add(note).unwrap();
    assert_eq!(x.owner().quick_notes().unwrap().len(), 1);
    assert!(x.player().quick_notes().unwrap().is_empty());
    let town = x.town.clone();
    x.s.pc.add_section(&town, "First", "text").unwrap();
    let filed =
        x.s.pc
            .file_note(Scope::World(&x.world), &note, &town, "Legend")
            .unwrap();
    assert!(x.owner().quick_notes().unwrap().is_empty());
    let page = x.owner().page(&town).unwrap();
    assert_eq!(page.sections.last().unwrap().id, filed);
    assert_eq!(x.s.pc.text(&filed).unwrap(), "A bell under water");
}

#[test]
fn records_are_in_turkish_alphabetical_order() {
    let mut x = sample();
    for name in [
        "Çınar", "Cem", "Dağ", "Şahin", "Su", "Ilgaz", "İnci", "Zeren", "Üzüm", "Uzun",
    ] {
        x.s.pc.add_record(&x.world, name).unwrap();
    }
    assert_eq!(
        names(&x.owner().records().unwrap()),
        [
            "Akçakale",
            "Cem",
            "Çınar",
            "Dağ",
            "Ilgaz",
            "İnci",
            "Orhun",
            "Su",
            "Şahin",
            "Uzun",
            "Üzüm",
            "Zeren"
        ]
    );
}

// ---- players ---------------------------------------------------------------

#[test]
fn new_content_is_private_until_it_is_opened() {
    let mut x = sample();
    let characters = x.category("characters");
    x.s.pc.set_category(&x.king, &characters, true).unwrap();
    let open =
        x.s.pc
            .add_section(&x.king, "Rule", "King since 230.")
            .unwrap();
    let secret = x.s.pc.add_section(&x.king, "Secret", "A vampire.").unwrap();
    let player = x.player();
    assert!(player.records().unwrap().is_empty());
    assert!(player.categories().unwrap().is_empty());
    assert!(player.page(&x.king).is_err());
    assert!(player.item(&open).unwrap().is_none());

    x.s.pc.open_up(&open).unwrap();
    let player = x.player();
    assert_eq!(names(&player.records().unwrap()), ["Orhun"]);
    assert!(player.categories().unwrap().is_empty());
    let found = player.headings().unwrap();
    assert_eq!(found, [(Heading::Characters, vec![x.king.clone()])].into());
    let page = player.page(&x.king).unwrap();
    assert_eq!(page.sections.len(), 1);
    assert!(page.fields.is_empty());
    assert!(player.item(&secret).unwrap().is_none());
}

#[test]
fn a_link_needs_both_ends_open() {
    let mut x = sample();
    let (king, town) = (x.king.clone(), x.town.clone());
    let link = x.link(&king, "enemy_of", &town);
    x.s.pc.open_up(&link).unwrap();
    let about = x.s.pc.add_section(&king, "", "King.").unwrap();
    x.s.pc.open_up(&about).unwrap();
    assert!(x.player().page(&king).unwrap().links.is_empty());
    let about = x.s.pc.add_section(&town, "", "Town.").unwrap();
    x.s.pc.open_up(&about).unwrap();
    assert_eq!(x.player().page(&king).unwrap().links.len(), 1);
}

#[test]
fn a_new_secret_name_does_not_reach_players_through_a_mention() {
    let mut x = sample();
    let text = format!("[The stranger](record:{}) paid.", x.king);
    let tale = x.s.pc.add_section(&x.town, "Tale", &text).unwrap();
    x.s.pc.open_up(&tale).unwrap();
    let shown = x.player().item(&tale).unwrap().unwrap();
    assert_eq!(text_of(&shown.body), text);
    let shown = x.owner().item(&tale).unwrap().unwrap();
    assert!(text_of(&shown.body).starts_with("[Orhun]"));
    assert!(x.player().page(&x.town).unwrap().mentioned_in.is_empty());
}

#[test]
fn an_open_lie_is_shown_to_players_as_a_rumor() {
    let mut x = sample();
    let mut body = section(&x.king, "Death", "He drowned.");
    if let Body::Section {
        truth,
        believed_by,
        visibility,
        writing,
        ..
    } = &mut body
    {
        *truth = Truth::False;
        *believed_by = "those the queen paid".into();
        *visibility = Visibility::Open;
        *writing = Writing::Undecided;
    }
    let id = x.s.pc.add(body).unwrap();
    let shown = x.player().item(&id).unwrap().unwrap();
    assert!(matches!(
        &shown.body,
        Body::Section { truth: Truth::Rumor, believed_by, writing: Writing::Finished, .. }
            if believed_by.is_empty()
    ));
}

#[test]
fn an_open_pin_shows_a_place_only_on_an_open_map() {
    let mut x = sample();
    let map = x.s.pc.add_map(&x.king, "Realm", b"picture").unwrap();
    let pin = Body::Pin {
        map: map.clone(),
        record: Some(x.town.clone()),
        title: String::new(),
        note: String::new(),
        x: 1,
        y: 1,
        icon: String::new(),
        color: String::new(),
        from_zoom: 0,
        size: 100,
        style: None,
        lettering: None,
        visibility: Visibility::Open,
        home: Home::World,
    };
    let pin = x.s.pc.add(pin).unwrap();
    assert!(x.player().item(&pin).unwrap().is_none());
    assert!(x.player().records().unwrap().is_empty());
    x.s.pc.open_up(&map).unwrap();
    assert!(x.player().item(&pin).unwrap().is_some());
    assert_eq!(names(&x.player().records().unwrap()), ["Akçakale", "Orhun"]);
}

#[test]
fn a_new_category_goes_to_the_end_of_those_beside_it() {
    let mut x = sample();
    let atlas = x.category("world_atlas");
    let (world, pc) = (x.world.clone(), &mut x.s.pc);
    let main = pc
        .add_category(Scope::World(&world), None, "Tavern Tales")
        .unwrap();
    let below = pc
        .add_category(Scope::World(&world), Some(&atlas), "Sea Charts")
        .unwrap();
    let elsewhere = pc.create_world("Second World").unwrap();
    assert!(
        pc.add_category(Scope::World(&elsewhere), Some(&atlas), "Lost")
            .is_err()
    );
    let rows = x.owner().categories().unwrap();
    assert_eq!(rows.last().unwrap().category.id, main);
    let place = |id: &Id| rows.iter().position(|r| r.category.id == *id).unwrap();
    assert_eq!(rows[place(&below)].depth, 1);
    let next = x.category("cosmology_universe");
    assert_eq!(place(&below) + 1, place(&next));
}

#[test]
fn the_same_link_is_not_made_twice() {
    let mut x = sample();
    let (king, town) = (x.king.clone(), x.town.clone());
    let world = x.world.clone();
    let scope = Scope::World(&world);
    let relation = |key: &str| relation_id(&world, key);
    let pc = &mut x.s.pc;
    let governs = pc
        .connect(scope, &king, &relation("governs"), &town)
        .unwrap();
    let again = pc
        .connect(scope, &king, &relation("governs"), &town)
        .unwrap();
    assert_eq!(governs, again);
    // The other direction says something else, unless direction does not matter.
    let other = pc
        .connect(scope, &town, &relation("governs"), &king)
        .unwrap();
    assert_ne!(governs, other);
    let friend = pc
        .connect(scope, &king, &relation("friend_of"), &town)
        .unwrap();
    let back = pc
        .connect(scope, &town, &relation("friend_of"), &king)
        .unwrap();
    assert_eq!(friend, back);
    assert!(
        pc.connect(scope, &king, &relation("friend_of"), &king)
            .is_err()
    );
    // One taken away can be made again.
    pc.remove(scope, &friend).unwrap();
    pc.connect(scope, &king, &relation("friend_of"), &town)
        .unwrap();
    assert_eq!(x.owner().links(&king).unwrap().len(), 3);
}
