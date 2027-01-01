//! Maps, pins and the page of a place.

mod common;
use common::*;
use world_builder_core::*;

struct Sample {
    s: Setup,
    world: Id,
    town: Id,
    map: Id,
}

fn pin(map: &str, record: Option<&Id>, title: &str) -> Body {
    Body::Pin {
        map: map.into(),
        record: record.cloned(),
        title: title.into(),
        note: "Smugglers land here.".into(),
        x: 250_000,
        y: 750_000,
        icon: "anchor".into(),
        color: String::new(),
        from_zoom: 100,
        size: 100,
        style: None,
        lettering: None,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

fn sample() -> Sample {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let coast = s.pc.add_record(&world, "The coast").unwrap();
    let town = with_template(&mut s, &world, "Akçakale", "settlement");
    let map = s.pc.add_map(&coast, "Coast", b"first drawing").unwrap();
    Sample {
        s,
        world,
        town,
        map,
    }
}

fn with_template(s: &mut Setup, world: &str, name: &str, template: &str) -> Id {
    let mut body = record(world, name);
    if let Body::Record { template: t, .. } = &mut body {
        *t = Some(template_id(world, template));
    }
    s.pc.add(body).unwrap()
}

impl Sample {
    fn link(&mut self, from: &str, relation: &str, to: &str) {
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
        self.s.pc.add(body).unwrap();
    }
    fn owner(&self) -> View<'_> {
        let scope = Scope::World(&self.world);
        self.s.pc.view(scope, Viewer::Owner).unwrap()
    }
}

#[test]
fn the_same_place_shows_the_same_page_from_any_map() {
    let mut x = sample();
    let second = x.s.pc.add_map(&x.town, "Harbour", b"plan").unwrap();
    for map in [&x.map, &second] {
        x.s.pc.add(pin(map, Some(&x.town), "")).unwrap();
    }
    let view = x.owner();
    let pins = [view.map(&x.map).unwrap(), view.map(&second).unwrap()];
    for map in &pins {
        assert_eq!(map.pins[0].label, "Akçakale");
        let settlement = template_id(&x.world, "settlement");
        assert_eq!(map.pins[0].template, Some(settlement));
    }
}

#[test]
fn a_places_tabs_fill_themselves_from_links() {
    let mut x = sample();
    let town = x.town.clone();
    let realm = x.s.pc.add_record(&x.world, "Kuzey").unwrap();
    let smith = with_template(&mut x.s, &x.world, "Ferhat", "character");
    let keeper = x.s.pc.add_record(&x.world, "Lighthouse keeper").unwrap();
    let guild = with_template(&mut x.s, &x.world, "Salt Guild", "organization");
    let inn = x.s.pc.add_record(&x.world, "The Lantern").unwrap();
    let ally = x.s.pc.add_record(&x.world, "Demirtepe").unwrap();
    x.link(&town, "located_in", &realm);
    x.link(&smith, "governs", &town);
    x.link(&keeper, "lives_in", &town);
    x.link(&guild, "owns", &town);
    x.link(&inn, "located_in", &town);
    x.link(&town, "allied_with", &ally);
    for (name, year) in [("Flood", 256), ("Founding", 12)] {
        let record = x.s.pc.add_record(&x.world, name).unwrap();
        x.link(&record, "happened_in", &town);
        let event = Body::Event {
            record,
            when: When {
                from: Some(Date {
                    year,
                    month: None,
                    day: None,
                }),
                ..When::default()
            },
            progress: Progress::Happened,
            source: None,
            truth: Truth::True,
            visibility: Visibility::Private,
            home: Home::World,
        };
        x.s.pc.add(event).unwrap();
    }
    let open = x.s.pc.add_section(&town, "About", "A harbour.").unwrap();
    x.s.pc.open_up(&open).unwrap();
    x.s.pc
        .add_section(&town, "Tunnel", "Under the inn.")
        .unwrap();
    x.s.pc.add_map(&town, "Harbour", b"plan").unwrap();
    let mut shops = section(&town, "Shops", "A chandler.");
    if let Body::Section { tab, .. } = &mut shops {
        *tab = "Trade".into();
    }
    x.s.pc.add(shops).unwrap();

    let place = x.owner().place(&town).unwrap();
    let names = |links: &[Related]| -> Vec<String> {
        let mut names: Vec<_> = links.iter().map(|l| l.name.clone()).collect();
        names.sort();
        names
    };
    assert_eq!(place.parents[0].name, "Kuzey");
    assert_eq!(names(&place.people), ["Ferhat", "Lighthouse keeper"]);
    assert_eq!(names(&place.places), ["Salt Guild", "The Lantern"]);
    assert_eq!(names(&place.other), ["Demirtepe"]);
    let events: Vec<_> = place.events.iter().map(|e| e.name.as_str()).collect();
    assert_eq!(events, ["Founding", "Flood"]);
    assert_eq!((place.overview.len(), place.secrets.len()), (1, 1));
    assert_eq!(place.page.maps.len(), 1);
    assert!(place.campaign_notes.is_empty());

    // A campaign's notes have a tab of their own, for that campaign only.
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&x.world, "Main", keep).unwrap();
    let other = x.s.pc.create_campaign(&x.world, "Other", keep).unwrap();
    let note = section(&town, "Session 3", "They burned the inn.");
    x.s.pc.create(Scope::Campaign(&main), note, true).unwrap();
    let notes = |c: &str| {
        let view = x.s.pc.view(Scope::Campaign(c), Viewer::Owner).unwrap();
        view.place(&town).unwrap().campaign_notes.len()
    };
    assert_eq!((notes(&main), notes(&other)), (1, 0));
    // Players get the open part only.
    let player = x.s.pc.view(Scope::World(&x.world), Viewer::Player).unwrap();
    let place = player.place(&town).unwrap();
    assert_eq!((place.overview.len(), place.secrets.len()), (1, 0));
    assert!(place.people.is_empty() && place.events.is_empty() && place.parents.is_empty());
}

#[test]
fn only_places_have_the_tabs_of_a_place() {
    let mut x = sample();
    let is_place = |x: &Sample, id: &str| {
        let view = x.owner();
        view.as_place(view.page(id).unwrap()).unwrap().is_ok()
    };
    assert!(is_place(&x, &x.town), "by its template");
    let coast = x.s.pc.add_record(&x.world, "The cliffs").unwrap();
    assert!(!is_place(&x, &coast));
    let cave = x.s.pc.add_record(&x.world, "Cave").unwrap();
    x.link(&cave, "located_in", &coast);
    assert!(is_place(&x, &coast), "something is there");
    assert!(!is_place(&x, &cave));
    x.s.pc.add(pin(&x.map, Some(&cave), "")).unwrap();
    assert!(is_place(&x, &cave), "it is on a map");
    let smith = with_template(&mut x.s, &x.world, "Ferhat", "character");
    x.s.pc.add(pin(&x.map, Some(&smith), "")).unwrap();
    assert!(!is_place(&x, &smith), "a person stays one");
}

#[test]
fn what_a_place_is_comes_first_also_while_private() {
    let mut x = sample();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&x.world, "Main", keep).unwrap();
    let sizes = |x: &Sample, scope: Scope, id: &str| {
        let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
        let place = view.place(id).unwrap();
        let notes = place.campaign_notes.len();
        (place.overview.len(), notes, place.secrets.len())
    };
    let world = x.world.clone();
    let town = x.town.clone();
    for title in ["Description", "Cellar"] {
        x.s.pc.add_section(&town, title, "Dark.").unwrap();
    }
    assert_eq!(sizes(&x, Scope::World(&world), &town), (1, 0, 1));

    // A place that only the campaign has is sorted as one of the world is.
    let camp = record(&world, "Camp");
    let scope = Scope::Campaign(&main);
    let camp = x.s.pc.create(scope, camp, true).unwrap();
    for title in ["Description", "Trap"] {
        let part = section(&camp, title, "Hidden.");
        x.s.pc.create(scope, part, true).unwrap();
    }
    assert_eq!(sizes(&x, scope, &camp), (1, 0, 1));
}

#[test]
fn a_pin_can_become_a_record_later() {
    let mut x = sample();
    let alone = x.s.pc.add(pin(&x.map, None, "Cove")).unwrap();
    assert_eq!(x.owner().map(&x.map).unwrap().pins[0].label, "Cove");
    let world = x.world.clone();
    let scope = Scope::World(&world);
    let cove = x.s.pc.give_pin_a_record(scope, &alone, None).unwrap();
    let page = x.owner().page(&cove).unwrap();
    assert_eq!(text_of(&page.sections[0].body), "Smugglers land here.");
    let row = &x.owner().map(&x.map).unwrap().pins[0];
    assert!(matches!(&row.pin.body, Body::Pin { record: Some(r), .. } if *r == cove));
    assert!(x.s.pc.give_pin_a_record(scope, &alone, None).is_err());
}

#[test]
fn a_campaigns_pin_and_its_record_stay_in_the_campaign() {
    let mut x = sample();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&x.world, "Main", keep).unwrap();
    let scope = Scope::Campaign(&main);
    let plan = pin(&x.map, None, "Ambush");
    let plan = x.s.pc.create(scope, plan, true).unwrap();
    let ambush = x.s.pc.give_pin_a_record(scope, &plan, None).unwrap();
    assert!(x.owner().map(&x.map).unwrap().pins.is_empty());
    assert!(x.owner().item(&ambush).unwrap().is_none());
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    let view = x.s.pc.view(scope, Viewer::Owner).unwrap();
    assert_eq!(view.map(&x.map).unwrap().pins[0].label, "Ambush");
}

#[test]
fn a_new_drawing_keeps_the_pins_and_the_old_one_can_come_back() {
    let mut x = sample();
    x.s.pc.add(pin(&x.map, Some(&x.town), "")).unwrap();
    let before = x.owner().map(&x.map).unwrap().pins;
    let world = x.world.clone();
    x.s.pc
        .replace_map_image(Scope::World(&world), &x.map, b"better drawing")
        .unwrap();
    let after = x.owner().map(&x.map).unwrap();
    assert_eq!(after.pins, before);
    let image = |body: &Body| x.s.pc.image(body.image().unwrap()).unwrap();
    assert_eq!(image(&after.map.body), b"better drawing");
    let history = x.s.pc.history(&x.map).unwrap();
    assert_eq!(image(&history.last().unwrap().body), b"first drawing");
}

#[test]
fn the_heights_of_a_map_are_kept_and_a_campaign_can_have_its_own() {
    let mut x = sample();
    let world = x.world.clone();
    let of = |s: &Store, scope: Scope, map: &str| match s
        .view(scope, Viewer::Player)
        .unwrap()
        .map(map)
    {
        Ok(page) => match page.map.body {
            Body::Map { relief, .. } => relief.map(|r| s.image(&r).unwrap()),
            _ => unreachable!(),
        },
        Err(e) => panic!("players do not see the map: {e}"),
    };
    x.s.pc.open_up(&x.map).unwrap();
    let w = Scope::World(&world);
    assert_eq!(of(&x.s.pc, w, &x.map), None);
    x.s.pc.set_relief(w, &x.map, Some(b"hills")).unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c, &x.map).unwrap(), b"hills");
    x.s.pc.set_relief(c, &x.map, Some(b"a crater")).unwrap();
    assert_eq!(of(&x.s.pc, w, &x.map).unwrap(), b"hills");
    assert_eq!(of(&x.s.pc, c, &x.map).unwrap(), b"a crater");
    // How a map is shaped is not something to approve.
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    // The other computer gets the files too.
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(of(&x.s.mac, w, &x.map).unwrap(), b"hills");
    assert_eq!(of(&x.s.mac, c, &x.map).unwrap(), b"a crater");
    x.s.mac.set_relief(w, &x.map, None).unwrap();
    assert_eq!(of(&x.s.mac, w, &x.map), None);
    assert_eq!(of(&x.s.mac, c, &x.map).unwrap(), b"a crater");
}

#[test]
fn the_coast_of_a_map_is_kept_beside_its_heights_and_synchronized() {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    x.s.pc.set_relief(w, &x.map, Some(b"hills")).unwrap();
    x.s.pc.set_coast(w, &x.map, b"first").unwrap();
    x.s.pc.set_coast(w, &x.map, b"corrected").unwrap();
    let main = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", main).unwrap();
    let c = Scope::Campaign(&main);
    x.s.pc.set_coast(c, &x.map, b"after the flood").unwrap();
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    let of = |scope: Scope| {
        let page = x.s.mac.view(scope, Viewer::Owner).unwrap().map(&x.map);
        let Body::Map { relief, coast, .. } = page.unwrap().map.body else {
            unreachable!()
        };
        [relief, coast].map(|f| x.s.mac.image(&f.unwrap()).unwrap())
    };
    assert_eq!(of(w), [b"hills".to_vec(), b"corrected".to_vec()]);
    assert_eq!(of(c), [b"hills".to_vec(), b"after the flood".to_vec()]);
    let town = x.town.clone();
    assert!(x.s.pc.set_coast(w, &town, b"no map").is_err());
}

#[test]
fn a_map_has_a_size_and_a_campaign_can_have_its_own() {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let of = |s: &Store, scope: Scope| match s.view(scope, Viewer::Owner).unwrap().map(&x.map) {
        Ok(page) => match page.map.body {
            Body::Map { size, .. } => size,
            _ => unreachable!(),
        },
        Err(e) => panic!("{e}"),
    };
    assert_eq!(of(&x.s.pc, w), None);
    x.s.pc
        .set_map_size(w, &x.map, [1_200_000, 800_500])
        .unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c), Some([1_200_000, 800_500]));
    x.s.pc.set_map_size(c, &x.map, [600_000, 400_000]).unwrap();
    // Like its heights, it is not something to approve.
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(of(&x.s.mac, w), Some([1_200_000, 800_500]));
    assert_eq!(of(&x.s.mac, c), Some([600_000, 400_000]));
    assert!(x.s.pc.set_map_size(w, &x.map, [0, 5]).is_err());
    let town = x.town.clone();
    assert!(x.s.pc.set_map_size(w, &town, [1, 1]).is_err());
}

#[test]
fn a_map_can_have_several_political_maps_over_the_same_coast() {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let political = |name: &str| Body::PoliticalMap {
        map: x.map.clone(),
        name: name.into(),
        colors: None,
        position: 0,
        visibility: Visibility::Private,
        home: Home::World,
    };
    // Each new one comes after the others.
    let before = political("Before the war");
    let before = x.s.pc.create(w, before, false).unwrap();
    let now = x.s.pc.create(w, political("Now"), false).unwrap();
    x.s.pc.set_colors(w, &now, b"two realms").unwrap();
    x.s.pc.open_up(&now).unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    x.s.pc.set_colors(c, &now, b"one realm").unwrap();
    // New borders can be made part of the world.
    assert_eq!(x.s.pc.proposals(&main).unwrap().len(), 1);
    let copy = CampaignMode::SeparateCopy;
    let copy = x.s.pc.create_campaign(&world, "Copy", copy).unwrap();

    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    // Names and colors, in the order the user gave them.
    let of = |s: &Store, scope: Scope, viewer: Viewer, map: &str| {
        let shown = s.view(scope, viewer).unwrap().map(map).unwrap().political;
        let all = shown.into_iter().map(|p| match p.body {
            Body::PoliticalMap { name, colors, .. } => (name, colors.map(|c| s.image(&c).unwrap())),
            _ => unreachable!(),
        });
        all.collect::<Vec<_>>()
    };
    let owner = Viewer::Owner;
    let (old, new) = ("Before the war".to_string(), "Now".to_string());
    let two = Some(b"two realms".to_vec());
    let expected = [(old.clone(), None), (new.clone(), two.clone())];
    assert_eq!(of(&x.s.mac, w, owner, &x.map), expected);
    let one = Some(b"one realm".to_vec());
    let expected = [(old, None), (new.clone(), one)];
    assert_eq!(of(&x.s.mac, c, owner, &x.map), expected);
    // The copy has its own map with both.
    let c = Scope::Campaign(&copy);
    let maps = x.s.mac.view(c, owner).unwrap().maps().unwrap();
    let copied = of(&x.s.mac, c, owner, &maps[0].id);
    assert_eq!((copied.len(), &copied[1].1), (2, &two));

    // Players see one that is open, on a map that is open.
    let page = x.s.mac.view(w, Viewer::Player).unwrap().map(&x.map);
    assert!(page.is_err());
    x.s.mac.open_up(&x.map).unwrap();
    let seen = of(&x.s.mac, w, Viewer::Player, &x.map);
    assert_eq!(seen, [(new, two)]);

    x.s.mac.remove(w, &before).unwrap();
    assert_eq!(of(&x.s.mac, w, owner, &x.map).len(), 1);
    x.s.mac.restore_from_trash(&before).unwrap();
    assert_eq!(of(&x.s.mac, w, owner, &x.map).len(), 2);
    let map = x.map.clone();
    assert!(x.s.mac.set_colors(w, &map, b"no political map").is_err());
}

#[test]
fn a_deleted_place_takes_its_pin_along_and_brings_it_back() {
    let mut x = sample();
    x.s.pc.add(pin(&x.map, Some(&x.town), "")).unwrap();
    let count = |x: &Sample| x.owner().map(&x.map).unwrap().pins.len();
    let town = x.town.clone();
    x.s.pc.delete(&town).unwrap();
    assert_eq!(count(&x), 0);
    x.s.pc.restore_from_trash(&town).unwrap();
    assert_eq!(count(&x), 1);
}

#[test]
fn a_pin_opens_the_record_with_its_name() {
    let mut x = sample();
    let scope = &x.world.clone();
    let scope = Scope::World(scope);
    let free = |x: &mut Sample, title: &str| x.s.pc.add(pin(&x.map, None, title)).unwrap();

    // Written another way, and without a record at first.
    let harbour = free(&mut x, "IŞIK LİMANI ");
    assert_eq!(x.s.pc.open_pin(scope, &harbour).unwrap(), PinOpens::Nothing);
    let record = x.s.pc.add_record(&x.world, "Işık Limanı").unwrap();
    let opens = PinOpens::Record(record.clone());
    assert_eq!(x.s.pc.open_pin(scope, &harbour).unwrap(), opens);

    // It stays connected when the record gets another name.
    let mut body = x.s.pc.get(&record).unwrap().body;
    if let Body::Record { name, .. } = &mut body {
        *name = "Old Harbour".into();
    }
    x.s.pc.put(&record, &body).unwrap();
    assert_eq!(x.s.pc.open_pin(scope, &harbour).unwrap(), opens);
    let pins = x.owner().map(&x.map).unwrap().pins;
    assert_eq!(pins[0].label, "Old Harbour");

    // Removing the pin leaves the record, and the other way round it comes back.
    x.s.pc.remove(scope, &harbour).unwrap();
    assert!(x.owner().map(&x.map).unwrap().pins.is_empty());
    assert!(x.s.pc.get(&record).is_ok());
}

#[test]
fn a_pin_whose_name_several_records_have_waits_for_the_users_choice() {
    let mut x = sample();
    let world = x.world.clone();
    let scope = Scope::World(&world);
    let second = x.s.pc.add_record(&world, "akcakale").unwrap();
    let elsewhere = x.s.pc.create_world("Another World").unwrap();
    x.s.pc.add_record(&elsewhere, "Akçakale").unwrap();
    let place = x.s.pc.add(pin(&x.map, None, "Akçakale")).unwrap();
    let PinOpens::Choose(found) = x.s.pc.open_pin(scope, &place).unwrap() else {
        panic!("it should ask")
    };
    let mut ids: Vec<Id> = found.into_iter().map(|r| r.id).collect();
    ids.sort();
    let mut both = vec![x.town.clone(), second.clone()];
    both.sort();
    assert_eq!(ids, both);
    let unchanged = x.s.pc.get(&place).unwrap().body;
    assert!(matches!(unchanged, Body::Pin { record: None, .. }));

    x.s.pc.connect_pin(scope, &place, Some(&second)).unwrap();
    let opens = x.s.pc.open_pin(scope, &place).unwrap();
    assert_eq!(opens, PinOpens::Record(second));

    // The choice can be changed, and taken back to none at all.
    let label = |x: &Sample| x.owner().map(&x.map).unwrap().pins[0].label.clone();
    let mill = x.s.pc.add_record(&world, "Windmill").unwrap();
    x.s.pc.connect_pin(scope, &place, Some(&mill)).unwrap();
    assert_eq!(label(&x), "Windmill");
    let opens = x.s.pc.open_pin(scope, &place).unwrap();
    assert_eq!(opens, PinOpens::Record(mill));
    x.s.pc.connect_pin(scope, &place, None).unwrap();
    assert_eq!(label(&x), "Akçakale");
    let opens = x.s.pc.open_pin(scope, &place).unwrap();
    assert!(matches!(opens, PinOpens::Choose(_)));
}

#[test]
fn all_maps_of_a_world_are_listed_without_those_of_deleted_records() {
    let Sample {
        mut s, world, map, ..
    } = sample();
    let maps = |s: &Setup, world: &str| -> Vec<Id> {
        let view = s.pc.view(Scope::World(world), Viewer::Owner).unwrap();
        view.maps().unwrap().into_iter().map(|m| m.id).collect()
    };
    let other = s.pc.create_world("Other World").unwrap();
    let island = s.pc.add_record(&other, "An island").unwrap();
    let its_map = s.pc.add_map(&island, "Island", b"second drawing").unwrap();
    assert_eq!(maps(&s, &world), [map]);
    assert_eq!(maps(&s, &other), [its_map]);
    s.pc.delete(&island).unwrap();
    assert!(maps(&s, &other).is_empty());
    // Private maps are not for players.
    let view = s.pc.view(Scope::World(&world), Viewer::Player).unwrap();
    assert!(view.maps().unwrap().is_empty());
}

// ---- roads -----------------------------------------------------------------------------

struct Roads {
    x: Sample,
    a: Id,
    b: Id,
    road: Id,
}

fn road(map: &str, from: &str, to: &str) -> Body {
    Body::Road {
        map: map.into(),
        from: from.into(),
        to: to.into(),
        name: String::new(),
        points: vec![[250_000, 750_000], [300_000, 700_000], [400_000, 700_000]],
        automatic: false,
        joints: None,
        style: None,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

/// Two pins with a road between them.
fn with_road() -> Roads {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let a =
        x.s.pc
            .create(w, pin(&x.map, Some(&x.town), ""), false)
            .unwrap();
    let b = x.s.pc.create(w, pin(&x.map, None, "Mill"), false).unwrap();
    let road = x.s.pc.create(w, road(&x.map, &a, &b), false).unwrap();
    Roads { x, a, b, road }
}

fn roads(s: &Store, scope: Scope, viewer: Viewer, map: &str) -> Vec<String> {
    let page = s.view(scope, viewer).unwrap().map(map).unwrap();
    page.roads.into_iter().map(|r| r.label).collect()
}

#[test]
fn a_road_joins_two_pins_and_is_called_after_them() {
    let Roads {
        mut x,
        a,
        b,
        road: id,
    } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    let owner = Viewer::Owner;
    assert_eq!(roads(&x.s.mac, w, owner, &x.map), ["Akçakale – Mill"]);

    // It goes and comes back with its pin.
    x.s.mac.remove(w, &b).unwrap();
    assert!(roads(&x.s.mac, w, owner, &x.map).is_empty());
    x.s.mac.bring_back(w, &b).unwrap();
    assert_eq!(roads(&x.s.mac, w, owner, &x.map).len(), 1);

    let seen = x.s.mac.get(&id).unwrap().body;
    let mut named = seen.clone();
    if let Body::Road { name, .. } = &mut named {
        *name = "The Salt Road".into();
    }
    x.s.mac.edit(w, &id, &seen, &named).unwrap();
    assert_eq!(roads(&x.s.mac, w, owner, &x.map), ["The Salt Road"]);
    let hits = x.s.mac.view(w, owner).unwrap().search("salt", 10).unwrap();
    assert_eq!(hits.len(), 1);

    x.s.mac.remove(w, &id).unwrap();
    assert!(roads(&x.s.mac, w, owner, &x.map).is_empty());
    assert!(x.s.mac.get(&a).is_ok());
}

#[test]
fn a_network_of_roads_is_made_and_undone_in_one_step() {
    let Roads { mut x, a, b, road } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let c = x.s.pc.create(w, pin(&x.map, None, "Inn"), false).unwrap();
    let seen = |s: &Store| roads(s, w, Viewer::Owner, &x.map);
    let way = |s: &Store| match s.get(&road).unwrap().body {
        Body::Road {
            points, automatic, ..
        } => (points.len(), automatic),
        _ => unreachable!(),
    };
    let new = |from: &Id, to: &Id| NewRoad {
        from: from.clone(),
        to: to.clone(),
        points: vec![[1, 1], [2, 2]],
    };
    let changes = RoadChanges {
        lead: vec![(road.clone(), vec![[5, 5], [6, 6]])],
        add: vec![new(&b, &c), new(&a, &c)],
        ..Default::default()
    };
    let added = x.s.pc.change_roads(w, &x.map, changes).unwrap();
    assert_eq!(seen(&x.s.pc).len(), 3);
    assert_eq!(way(&x.s.pc), (2, false));
    for id in &added {
        let body = x.s.pc.get(id).unwrap().body;
        assert!(matches!(
            body,
            Body::Road {
                automatic: true,
                ..
            }
        ));
    }

    // One that cannot be made stops all of them.
    let wrong = RoadChanges {
        remove: vec![added[0].clone()],
        add: vec![new(&a, &a)],
        ..Default::default()
    };
    assert!(x.s.pc.change_roads(w, &x.map, wrong).is_err());
    assert_eq!(seen(&x.s.pc).len(), 3);
    let no_road = RoadChanges {
        remove: vec![a.clone()],
        ..Default::default()
    };
    assert!(x.s.pc.change_roads(w, &x.map, no_road).is_err());

    let before = vec![[250_000, 750_000], [300_000, 700_000], [400_000, 700_000]];
    let undo = RoadChanges {
        remove: added.clone(),
        lead: vec![(road.clone(), before)],
        ..Default::default()
    };
    x.s.pc.change_roads(w, &x.map, undo).unwrap();
    assert_eq!(seen(&x.s.pc), ["Akçakale – Mill"]);
    assert_eq!(way(&x.s.pc), (3, false));
    let again = RoadChanges {
        bring_back: added,
        ..Default::default()
    };
    x.s.pc.change_roads(w, &x.map, again).unwrap();
    assert_eq!(seen(&x.s.pc).len(), 3);
}

#[test]
fn a_road_must_be_on_one_map_and_between_two_pins() {
    let Roads { mut x, a, b, .. } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let other = x.s.pc.add_map(&x.town, "Harbour", b"other").unwrap();
    let there = x.s.pc.create(w, pin(&other, None, "Inn"), false).unwrap();
    let mut refused = |body: Body| assert!(x.s.pc.create(w, body, false).is_err());
    refused(road(&x.map, &a, &a));
    refused(road(&x.map, &a, &there));
    refused(road(&x.map, &a, &x.town));
    for wrong in [
        vec![[1, 1]],
        vec![[1, 1], [2, 1_000_001]],
        vec![[1, 1]; 4001],
    ] {
        let mut body = road(&x.map, &a, &b);
        if let Body::Road { points, .. } = &mut body {
            *points = wrong;
        }
        refused(body);
    }
}

#[test]
fn players_see_a_road_only_with_both_pins() {
    let Roads { mut x, a, b, road } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let player = Viewer::Player;
    for id in [&x.map, &road, &a] {
        x.s.pc.open_up(id).unwrap();
    }
    assert!(roads(&x.s.pc, w, player, &x.map).is_empty());
    x.s.pc.open_up(&b).unwrap();
    assert_eq!(roads(&x.s.pc, w, player, &x.map).len(), 1);
}

#[test]
fn roads_in_campaigns() {
    let Roads { mut x, a, .. } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    // A road to a pin of the campaign waits for that pin.
    let camp = x.s.pc.create(c, pin(&x.map, None, "Camp"), false).unwrap();
    let to_camp = x.s.pc.create(c, road(&x.map, &a, &camp), false).unwrap();
    let proposals = x.s.pc.proposals(&main).unwrap();
    assert_eq!(proposals.len(), 2);
    let only: Vec<_> = proposals
        .iter()
        .filter(|p| p.item == to_camp)
        .cloned()
        .collect();
    assert!(x.s.pc.approve(&main, &only, &[]).is_err());
    let reversed: Vec<_> = proposals.into_iter().rev().collect();
    x.s.pc.approve(&main, &reversed, &[]).unwrap();
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    assert_eq!(roads(&x.s.pc, w, Viewer::Owner, &x.map).len(), 2);

    let copy = CampaignMode::SeparateCopy;
    let copy = x.s.pc.create_campaign(&world, "Copy", copy).unwrap();
    let c = Scope::Campaign(&copy);
    let maps = x.s.pc.view(c, Viewer::Owner).unwrap().maps().unwrap();
    // Roads have no order: a copy has them in that of the new identities.
    let mut copied = roads(&x.s.pc, c, Viewer::Owner, &maps[0].id);
    copied.sort();
    assert_eq!(copied, ["Akçakale – Camp", "Akçakale – Mill"]);
}

/// The record of a pin of the world can still be a proposal. Then neither has a
/// place in a copy of the world, and the road to the pin has none either.
#[test]
fn a_copy_leaves_out_a_road_whose_pin_is_left_out() {
    let Roads { mut x, b, .. } = with_road();
    let world = x.world.clone();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let mill = record(&world, "The mill");
    let mill = x.s.pc.create(Scope::Campaign(&main), mill, false).unwrap();
    x.s.pc
        .connect_pin(Scope::World(&world), &b, Some(&mill))
        .unwrap();
    let copy = CampaignMode::SeparateCopy;
    let copy = x.s.pc.create_campaign(&world, "Copy", copy).unwrap();
    let c = Scope::Campaign(&copy);
    let maps = x.s.pc.view(c, Viewer::Owner).unwrap().maps().unwrap();
    let page =
        x.s.pc
            .view(c, Viewer::Owner)
            .unwrap()
            .map(&maps[0].id)
            .unwrap();
    assert_eq!((page.pins.len(), page.roads.len()), (1, 0));
}

#[test]
fn all_pins_of_a_map_have_a_size_and_a_campaign_can_have_its_own() {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let of = |s: &Store, scope: Scope| {
        let page = s.view(scope, Viewer::Owner).unwrap().map(&x.map).unwrap();
        match page.map.body {
            Body::Map { pin_size, .. } => pin_size,
            _ => unreachable!(),
        }
    };
    assert_eq!(of(&x.s.pc, w), 100);
    x.s.pc.set_pin_size(w, &x.map, 60).unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c), 60);
    x.s.pc.set_pin_size(c, &x.map, 150).unwrap();
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!((of(&x.s.mac, w), of(&x.s.mac, c)), (60, 150));
    assert!(x.s.pc.set_pin_size(w, &x.map, 0).is_err());
    let town = x.town.clone();
    assert!(x.s.pc.set_pin_size(w, &town, 60).is_err());
}

#[test]
fn a_map_can_have_a_look_of_its_own_and_give_it_back() {
    let mut x = sample();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let look = |forest: &str| Some([("forest".to_string(), forest.to_string())].into());
    let of = |s: &Store, scope: Scope| {
        let page = s.view(scope, Viewer::Owner).unwrap().map(&x.map).unwrap();
        match page.map.body {
            Body::Map { styles, .. } => styles,
            _ => unreachable!(),
        }
    };
    assert_eq!(of(&x.s.pc, w), None);
    x.s.pc.set_styles(w, &x.map, look("autumn")).unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c), look("autumn"));
    x.s.pc.set_styles(c, &x.map, look("snow")).unwrap();
    // It is nothing to approve.
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(of(&x.s.mac, w), look("autumn"));
    assert_eq!(of(&x.s.mac, c), look("snow"));
    x.s.mac.set_styles(w, &x.map, None).unwrap();
    assert_eq!(of(&x.s.mac, w), None);
    let town = x.town.clone();
    assert!(x.s.pc.set_styles(w, &town, None).is_err());
}

#[test]
fn a_part_of_a_map_and_a_single_road_and_pin_can_look_different() {
    let Roads { mut x, a, road, .. } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let of = |s: &Store, scope: Scope| {
        let page = s.view(scope, Viewer::Owner).unwrap().map(&x.map).unwrap();
        let Body::Map { painted, .. } = page.map.body else {
            unreachable!()
        };
        let pins = page.pins.into_iter().map(|p| p.pin);
        let all: Vec<_> = pins.chain(page.roads.into_iter().map(|r| r.road)).collect();
        let style = |id: &Id| match &all.iter().find(|i| i.id == *id).unwrap().body {
            Body::Pin { style, .. } | Body::Road { style, .. } => style.clone(),
            _ => unreachable!(),
        };
        (painted, style(&a), style(&road))
    };
    assert_eq!(of(&x.s.pc, w), (None, None, None));
    let file = x.s.pc.set_painted(w, &x.map, Some(b"looks")).unwrap();
    let (wooden, paved) = (Some("wooden".to_string()), Some("paved".to_string()));
    x.s.pc.set_style(w, &a, wooden.clone()).unwrap();
    x.s.pc.set_style(w, &road, paved.clone()).unwrap();
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c), (file.clone(), wooden, paved.clone()));
    x.s.pc.set_painted(c, &x.map, None).unwrap();
    x.s.pc.set_style(c, &a, None).unwrap();
    // It is nothing to approve.
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(of(&x.s.mac, c), (None, None, paved));
    // The file came too.
    assert_eq!(x.s.mac.image(&file.unwrap()).unwrap(), b"looks");
    let town = x.town.clone();
    assert!(x.s.pc.set_style(w, &town, None).is_err());
    assert!(x.s.pc.set_painted(w, &town, None).is_err());
}

#[test]
fn a_road_that_was_shaped_by_hand_keeps_its_way() {
    let Roads { mut x, road, .. } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let seen = x.s.pc.get(&road).unwrap().body;
    let bent = |to: Vec<[u32; 2]>| {
        let mut body = seen.clone();
        if let Body::Road { joints, .. } = &mut body {
            *joints = Some(to);
        }
        body
    };
    // It must stay on the map, and there is an end to bending it.
    for wrong in [vec![[1_000_001, 0]], vec![[1, 1]; 301]] {
        assert!(x.s.pc.edit(w, &road, &seen, &bent(wrong)).is_err());
    }
    let shaped = bent(vec![[300_000, 600_000]]);
    x.s.pc.edit(w, &road, &seen, &shaped).unwrap();
    let changes = RoadChanges {
        lead: vec![(road.clone(), vec![[5, 5], [6, 6]])],
        ..Default::default()
    };
    x.s.pc.change_roads(w, &x.map, changes).unwrap();
    assert_eq!(x.s.pc.get(&road).unwrap().body, shaped);
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(x.s.mac.get(&road).unwrap().body, shaped);
}

#[test]
fn the_name_of_a_pin_can_be_written_over_the_map() {
    let Roads { mut x, a, .. } = with_road();
    let world = x.world.clone();
    let w = Scope::World(&world);
    let of = |s: &Store, scope: Scope| {
        let page = s.view(scope, Viewer::Owner).unwrap().map(&x.map).unwrap();
        let row = page.pins.into_iter().find(|p| p.pin.id == a).unwrap();
        match row.pin.body {
            Body::Pin { lettering, .. } => lettering,
            _ => unreachable!(),
        }
    };
    let large = Lettering {
        size: 400,
        curve: 30,
        turn: -10,
        spacing: 50,
        kind: "land".into(),
        dx: -1_000,
        dy: 2_000,
        alone: true,
    };
    let none = Lettering {
        size: 0,
        ..large.clone()
    };
    assert_eq!(of(&x.s.pc, w), None);
    x.s.pc.set_lettering(w, &a, Some(large.clone())).unwrap();
    assert!(x.s.pc.set_lettering(w, &a, Some(none)).is_err());
    let map = x.map.clone();
    let on_map = x.s.pc.set_lettering(w, &map, Some(large.clone()));
    assert!(on_map.is_err());
    let keep = CampaignMode::KeepDifferences;
    let main = x.s.pc.create_campaign(&world, "Main", keep).unwrap();
    let c = Scope::Campaign(&main);
    assert_eq!(of(&x.s.pc, c), Some(large.clone()));
    x.s.pc.set_lettering(c, &a, None).unwrap();
    assert_eq!(of(&x.s.pc, w), Some(large.clone()));
    // It is nothing to approve.
    assert!(x.s.pc.proposals(&main).unwrap().is_empty());
    done(x.s.pc.sync(&x.s.cloud));
    done(x.s.mac.sync(&x.s.cloud));
    assert_eq!(of(&x.s.mac, c), None);
    assert_eq!(of(&x.s.mac, w), Some(large));
}
