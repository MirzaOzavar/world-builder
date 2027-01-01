//! Records that may be the same thing, and joining two of them.

mod common;
use common::*;
use world_builder_core::*;

fn pairs(s: &Store, world: &str) -> Vec<(String, String)> {
    let view = s.view(Scope::World(world), Viewer::Owner).unwrap();
    let similar = view.similar().unwrap().into_iter();
    similar.map(|(a, b)| (a.name, b.name)).collect()
}

fn pair(a: &str, b: &str) -> (String, String) {
    (a.into(), b.into())
}

#[test]
fn names_that_look_alike_are_found_and_others_are_not() {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let mut ids = std::collections::HashMap::new();
    for name in [
        "Karakale",
        "KARAKALE",
        "Ak Liman",
        "Akliman",
        "Belloren",
        "Beloren",
        "Dernivak",
        "Derinvak",
        // Different things, though only a few letters apart.
        "Golden Lantern",
        "Gilded Lantern",
        "Harbour 11",
        "Harbour 12",
        "Arda",
        "Arya",
        "Kuzeyhisar",
        "Güneyhisar",
    ] {
        ids.insert(name, s.pc.add_record(&world, name).unwrap());
    }
    let expected = [
        pair("Ak Liman", "Akliman"),
        pair("Belloren", "Beloren"),
        pair("Derinvak", "Dernivak"),
        pair("Karakale", "KARAKALE"),
    ];
    let mut found = pairs(&s.pc, &world);
    for (a, b) in &mut found {
        // Names that are sorted alike come in any order.
        if a > b {
            std::mem::swap(a, b);
        }
    }
    let mut expected: Vec<_> = expected.into();
    for (a, b) in &mut expected {
        if a > b {
            std::mem::swap(a, b);
        }
    }
    found.sort();
    expected.sort();
    assert_eq!(found, expected);

    // Whoever links them says that they are two.
    let allied = relation_id(&world, "allied_with");
    s.pc.connect(
        Scope::World(&world),
        &ids["Belloren"],
        &allied,
        &ids["Beloren"],
    )
    .unwrap();
    assert_eq!(pairs(&s.pc, &world).len(), 3);
    // Another name counts too.
    let name = Body::Name {
        record: ids["Arda"].clone(),
        name: "Golden Lantern".into(),
        note: String::new(),
        period: Period::default(),
        visibility: Visibility::Private,
        home: Home::World,
    };
    s.pc.add(name).unwrap();
    assert!(pairs(&s.pc, &world).contains(&pair("Arda", "Golden Lantern")));
}

struct Two {
    s: Setup,
    world: Id,
    keep: Id,
    gone: Id,
}

fn two() -> Two {
    let mut s = setup();
    let world = s.pc.create_world("Sample World").unwrap();
    let keep = s.pc.add_record(&world, "Belloren").unwrap();
    let mut body = record(&world, "Beloren");
    if let Body::Record { template, .. } = &mut body {
        *template = Some(template_id(&world, "settlement"));
    }
    let gone = s.pc.add(body).unwrap();
    Two {
        s,
        world,
        keep,
        gone,
    }
}

impl Two {
    fn page(&self, scope: Scope, id: &str) -> Page {
        let view = self.s.pc.view(scope, Viewer::Owner).unwrap();
        view.page(id).unwrap()
    }
    /// What is there and in the trash, without the times.
    fn all(&self) -> Vec<(Id, Body, bool)> {
        self.s.pc.content().unwrap()
    }
}

fn texts(page: &Page) -> Vec<(String, String)> {
    let sections = page.sections.iter().filter_map(|s| match &s.body {
        Body::Section {
            title,
            content: Content::Text(text),
            ..
        } => Some((title.clone(), text.clone())),
        _ => None,
    });
    sections.collect()
}

#[test]
fn everything_of_the_joined_record_is_on_the_one_that_stays() {
    let mut x = two();
    let (world, keep, gone) = (x.world.clone(), x.keep.clone(), x.gone.clone());
    let pc = &mut x.s.pc;
    let friend = pc.add_record(&world, "Orhan").unwrap();
    for (record, title, text) in [
        (&keep, "Description", ""),
        (&keep, "History", "Old."),
        (&gone, "Description", "A harbour."),
        (&gone, "Trade", "Salt."),
        (&gone, "Food", "Fish."),
        (&gone, "Weather", " "),
    ] {
        let part = section(record, title, text);
        let part = pc.create(Scope::World(&world), part, false).unwrap();
        if title == "Food" {
            let first = pc.children("section", &gone).unwrap()[0].id.clone();
            pc.arrange(Scope::World(&world), &part, Some(&first))
                .unwrap();
        }
    }
    let told = format!("Born in [Beloren](record:{gone}).");
    pc.add_section(&friend, "Life", &told).unwrap();
    let scope = Scope::World(&world);
    let lives = relation_id(&world, "lives_in");
    let allied = relation_id(&world, "allied_with");
    for to in [&keep, &gone] {
        pc.connect(scope, &friend, &lives, to).unwrap();
    }
    pc.connect(scope, &keep, &allied, &gone).unwrap();
    let governs = relation_id(&world, "governs");
    pc.connect(scope, &friend, &governs, &gone).unwrap();
    let map = pc.add_map(&gone, "Harbour", b"plan").unwrap();
    let pin = pc
        .add(Body::Pin {
            map: map.clone(),
            record: Some(gone.clone()),
            title: String::new(),
            note: String::new(),
            x: 1,
            y: 1,
            icon: String::new(),
            color: String::new(),
            from_zoom: 100,
            size: 100,
            style: None,
            lettering: None,
            visibility: Visibility::Private,
            home: Home::World,
        })
        .unwrap();
    let categories = [
        category_id(&world, "world_atlas"),
        category_id(&world, "organizations_factions"),
    ];
    let known: Vec<_> = categories
        .iter()
        .filter(|c| pc.get(c).is_ok())
        .cloned()
        .collect();
    assert!(!known.is_empty());
    for category in &known {
        pc.set_category(&gone, category, true).unwrap();
    }

    let before = x.all();
    let joined = x.s.pc.join(&world, &keep, &gone).unwrap();
    let page = x.page(Scope::World(&world), &keep);
    let expected = [
        ("Description", "A harbour."),
        ("History", "Old."),
        ("Food", "Fish."),
        ("Trade", "Salt."),
    ];
    let expected: Vec<_> = expected.iter().map(|(a, b)| pair(a, b)).collect();
    assert_eq!(texts(&page), expected);
    let settlement = Some(template_id(&world, "settlement"));
    assert!(matches!(&page.record.body, Body::Record { template, .. } if *template == settlement));
    assert!(matches!(&page.names[0].body, Body::Name { name, .. } if name == "Beloren"));
    assert_eq!(page.maps[0].id, map);
    assert_eq!(page.categories, known);
    let view = x.s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let links = view.links(&keep).unwrap();
    let mut labels: Vec<_> = links.iter().map(|l| l.label.as_str()).collect();
    labels.sort();
    assert_eq!(
        labels,
        ["governed by", "home of"],
        "none twice, none to itself"
    );
    assert!(view.item(&gone).unwrap().is_none());
    assert_eq!(page.mentioned_in[0].id, friend);
    assert!(
        matches!(&x.s.pc.get(&pin).unwrap().body, Body::Pin { record: Some(r), .. } if *r == keep)
    );
    assert!(!x.s.pc.trash().unwrap().is_empty());

    // And back, as if nothing had happened.
    x.s.pc.separate(&joined).unwrap();
    let now = x.all();
    for item in &before {
        assert!(now.contains(item), "{item:?}");
    }
    let new: Vec<_> = now.iter().filter(|i| !before.contains(i)).collect();
    assert!(new.iter().all(|(_, _, deleted)| *deleted), "{new:?}");
}

#[test]
fn what_campaigns_say_comes_along() {
    let mut x = two();
    let (world, keep, gone) = (x.world.clone(), x.keep.clone(), x.gone.clone());
    let pc = &mut x.s.pc;
    let about = pc.add_section(&gone, "About", "Quiet.").unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = pc.create_campaign(&world, "The Salt Road", mode).unwrap();
    let scope = Scope::Campaign(&campaign);
    let seen = pc.get(&about).unwrap().body;
    pc.edit(scope, &about, &seen, &section(&gone, "About", "Burned."))
        .unwrap();
    pc.create(scope, section(&gone, "Session 3", "They slept here."), true)
        .unwrap();
    let was = pc.get(&gone).unwrap().body;
    let mut renamed = was.clone();
    if let Body::Record { name, .. } = &mut renamed {
        *name = "Ash".into();
    }
    pc.edit(scope, &gone, &was, &renamed).unwrap();
    let session = pc.create_session(&campaign, "The ruins").unwrap();
    pc.add_stop(&campaign, &session, &gone).unwrap();
    let card = pc
        .add_card(&campaign, &session, None, NewCard::Record(gone.clone()))
        .unwrap();

    pc.join(&world, &keep, &gone).unwrap();
    let in_world = texts(&x.page(Scope::World(&world), &keep));
    assert_eq!(in_world, [pair("About", "Quiet.")]);
    let in_campaign = texts(&x.page(scope, &keep));
    let expected = [
        pair("About", "Burned."),
        pair("Session 3", "They slept here."),
    ];
    assert_eq!(in_campaign, expected);
    assert_eq!(x.page(scope, &session).stops[0].place.id, keep);
    assert!(matches!(x.s.pc.get(&card).unwrap().body,
        Body::Card { record: Some(record), .. } if record == keep));
    // The other computer gets all of it.
    x.s.pc.sync(&x.s.cloud).unwrap();
    x.s.mac.sync(&x.s.cloud).unwrap();
    assert_eq!(x.s.mac.content().unwrap(), x.s.pc.content().unwrap());
}

#[test]
fn some_records_cannot_be_joined() {
    let mut x = two();
    let (world, keep, gone) = (x.world.clone(), x.keep.clone(), x.gone.clone());
    let pc = &mut x.s.pc;
    assert!(pc.join(&world, &keep, &keep).is_err());
    let elsewhere = pc.create_world("Another World").unwrap();
    let far = pc.add_record(&elsewhere, "Belloren").unwrap();
    assert!(pc.join(&world, &keep, &far).is_err());
    let mode = CampaignMode::KeepDifferences;
    let campaign = pc.create_campaign(&world, "The Salt Road", mode).unwrap();
    let own = pc
        .create(Scope::Campaign(&campaign), record(&world, "Beloren"), true)
        .unwrap();
    assert!(pc.join(&world, &keep, &own).is_err());
    let session = pc.create_session(&campaign, "Beloren").unwrap();
    assert!(pc.join(&world, &keep, &session).is_err());
    assert!(pc.get(&gone).is_ok());
}
