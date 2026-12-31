//! Starting a record from one that is like it, and doing one thing to many records.

mod common;
use common::*;
use world_builder_core::*;

fn page(s: &Store, place: &str, record: &str) -> view::Page {
    let view = s.view(s.scope_of(place).unwrap(), Viewer::Owner).unwrap();
    view.page(record).unwrap()
}

fn texts(sections: &[view::Shown]) -> Vec<(String, String)> {
    let of = |s: &view::Shown| match &s.body {
        Body::Section {
            title,
            content: Content::Text(text),
            ..
        } => (title.clone(), text.clone()),
        other => panic!("{other:?}"),
    };
    sections.iter().map(of).collect()
}

fn names(s: &Store, place: &str) -> Vec<String> {
    let view = s.view(s.scope_of(place).unwrap(), Viewer::Owner).unwrap();
    let records = view.records().unwrap().into_iter();
    let mut names: Vec<_> = records
        .map(|r| view.name(&r.id).unwrap().unwrap())
        .collect();
    names.sort();
    names
}

struct Inn {
    world: Id,
    inn: Id,
    city: Id,
    link: Id,
    category: Id,
}

fn inn(s: &mut Store) -> Inn {
    let world = s.create_world("Sample World").unwrap();
    let inn = s.add_record(&world, "Grey Inn").unwrap();
    let city = s.add_record(&world, "Harbour Town").unwrap();
    let first = format!("The [Grey Inn](record:{inn}) of [Harbour Town](record:{city}).");
    let open = s.add_section(&inn, "Description", &first).unwrap();
    s.open_up(&open).unwrap();
    s.add_section(&inn, "Rooms", "Six small ones.").unwrap();
    let scope = Scope::World(&world);
    let near = relation_id(&world, "lives_in");
    let bar = format!("[The house](record:{inn}#written) serves ale.");
    s.add_section(&inn, "Bar", &bar).unwrap();
    let link = s.connect(scope, &inn, &near, &city).unwrap();
    let category = s.add_category(scope, None, "Inns").unwrap();
    s.set_category(&inn, &category, true).unwrap();
    let image = s.save_image(b"a drawing").unwrap();
    s.add(Body::Picture {
        record: inn.clone(),
        image,
        caption: "The door".into(),
        position: 0,
        visibility: Visibility::Open,
        home: Home::World,
    })
    .unwrap();
    s.add(Body::Name {
        record: inn.clone(),
        name: "The Old Grey".into(),
        note: String::new(),
        period: Period::default(),
        visibility: Visibility::Private,
        home: Home::World,
    })
    .unwrap();
    Inn {
        world,
        inn,
        city,
        link,
        category,
    }
}

#[test]
fn a_copy_has_the_texts_and_the_original_stays() {
    let mut s = setup();
    let x = inn(&mut s.pc);
    let before = page(&s.pc, &x.world, &x.inn);
    let scope = Scope::World(&x.world);
    let copy =
        s.pc.copy_record(
            scope,
            &x.inn,
            " Red Inn ",
            std::slice::from_ref(&x.link),
            true,
        )
        .unwrap();
    assert_eq!(page(&s.pc, &x.world, &x.inn), before);

    let new = page(&s.pc, &x.world, &copy);
    // What it says of itself is said of the copy.
    let (inn, city) = (&copy, &x.city);
    let first = format!("The [Red Inn](record:{inn}) of [Harbour Town](record:{city}).");
    let bar = format!("[The house](record:{inn}#written) serves ale.");
    assert_eq!(
        texts(&new.sections),
        [
            ("Description".to_string(), first),
            ("Rooms".to_string(), "Six small ones.".to_string()),
            ("Bar".to_string(), bar)
        ]
    );
    assert_eq!(new.categories, vec![x.category.clone()]);
    assert_eq!(new.links.len(), 1);
    assert_eq!(new.links[0].record, x.city);
    assert_eq!(new.pictures.len(), 1);
    assert!(new.names.is_empty(), "another name is of the original");
    // Nothing of it is open to players.
    let parts = new.sections.iter().chain(&new.pictures);
    for part in parts.chain([&new.links[0].link]) {
        assert_eq!(part.body.visibility(), Some(Visibility::Private));
    }
    // A change of one is none of the other.
    s.pc.set_text(&new.sections[1].id, "Two.").unwrap();
    assert_eq!(page(&s.pc, &x.world, &x.inn), before);
    s.sync_both();

    let bare = s.pc.copy_record(scope, &x.inn, "Blue Inn", &[], false);
    let bare = page(&s.pc, &x.world, &bare.unwrap());
    assert_eq!((bare.links.len(), bare.pictures.len()), (0, 0));
    // A link of others is not taken along, and then nothing is made.
    let all = s.pc.content().unwrap().len();
    let wrong =
        s.pc.copy_record(scope, &x.city, "Town", &["none".into()], false);
    assert!(wrong.is_err());
    assert_eq!(s.pc.content().unwrap().len(), all);
}

#[test]
fn a_copy_made_in_a_campaign_stays_there() {
    let mut s = setup();
    let x = inn(&mut s.pc);
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&x.world, "Smoke", mode).unwrap();
    let scope = Scope::Campaign(&campaign);
    // The campaign has other words for it.
    let there = page(&s.pc, &campaign, &x.inn).sections[1].clone();
    let burned = with_text(there.body.clone(), "All burned.");
    s.pc.edit(scope, &there.id, &there.body, &burned).unwrap();
    let copy = s.pc.copy_record(scope, &x.inn, "Red Inn", &[], false);
    let copy = copy.unwrap();
    let new = page(&s.pc, &campaign, &copy);
    assert_eq!(texts(&new.sections)[1].1, "All burned.");
    assert_eq!(
        texts(&page(&s.pc, &x.world, &x.inn).sections)[1].1,
        "Six small ones."
    );
    let world = s.pc.view(Scope::World(&x.world), Viewer::Owner).unwrap();
    let mark = world.item(&copy).unwrap().unwrap().mark;
    assert_eq!(mark, Mark::NotYetCanon(campaign.clone()));

    // What a campaign proposes to add to the inn is not in a copy made in the world.
    let addition = new_section(&x.inn, "Cellar", Content::Text("A tunnel.".into()));
    s.pc.create(scope, addition, false).unwrap();
    assert_eq!(page(&s.pc, &x.world, &x.inn).sections.len(), 4);
    let copy =
        s.pc.copy_record(Scope::World(&x.world), &x.inn, "Blue Inn", &[], false);
    assert_eq!(page(&s.pc, &x.world, &copy.unwrap()).sections.len(), 3);

    // What belongs to the campaign alone has a copy that does too, and a session none.
    let session = s.pc.create_session(&campaign, "First night").unwrap();
    assert!(
        s.pc.copy_record(scope, &session, "Again", &[], false)
            .is_err()
    );
    let own =
        s.pc.create(scope, record(&x.world, "A dream"), true)
            .unwrap();
    s.pc.copy_record(scope, &own, "Another dream", &[], false)
        .unwrap();
    assert!(names(&s.pc, &campaign).contains(&"Another dream".to_string()));
    assert!(!names(&s.pc, &x.world).contains(&"Another dream".to_string()));
}

#[test]
fn many_records_are_filed_and_deleted_at_once_and_all_of_it_can_be_undone() {
    let mut s = setup();
    let x = inn(&mut s.pc);
    let scope = Scope::World(&x.world);
    let places = s.pc.add_category(scope, None, "Places").unwrap();
    let filed = |record: &Id, category: &Id, member| Filed {
        record: record.clone(),
        category: category.clone(),
        member,
    };
    let wanted = [
        filed(&x.inn, &places, true),
        filed(&x.city, &places, true),
        filed(&x.inn, &x.category, false),
        // It never was there.
        filed(&x.city, &x.category, false),
    ];
    let before = s.pc.file_records(&wanted).unwrap();
    assert_eq!(before.len(), 3, "only what was changed is undone");
    assert_eq!(
        page(&s.pc, &x.world, &x.inn).categories,
        vec![places.clone()]
    );
    assert_eq!(
        page(&s.pc, &x.world, &x.city).categories,
        vec![places.clone()]
    );
    s.pc.file_records(&before).unwrap();
    let old = std::slice::from_ref(&x.category);
    assert_eq!(page(&s.pc, &x.world, &x.inn).categories, old);
    assert!(page(&s.pc, &x.world, &x.city).categories.is_empty());
    // All or none.
    let wrong = [filed(&x.city, &places, true), filed(&x.city, &x.inn, true)];
    assert!(s.pc.file_records(&wrong).is_err());
    assert!(page(&s.pc, &x.world, &x.city).categories.is_empty());

    let both = [x.inn.clone(), x.city.clone()];
    let was = page(&s.pc, &x.world, &x.inn);
    let all = names(&s.pc, &x.world);
    s.pc.remove_all(scope, &both).unwrap();
    assert_eq!(names(&s.pc, &x.world).len(), all.len() - 2);
    assert!(s.pc.remove_all(scope, &both).is_err(), "they are gone");
    s.pc.bring_back_all(scope, &both).unwrap();
    assert_eq!(names(&s.pc, &x.world), all);
    assert_eq!(page(&s.pc, &x.world, &x.inn), was);

    // A campaign takes them out of itself, not out of its world.
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&x.world, "Smoke", mode).unwrap();
    let there = names(&s.pc, &campaign);
    s.pc.remove_all(Scope::Campaign(&campaign), &both).unwrap();
    assert_eq!(names(&s.pc, &campaign).len(), there.len() - 2);
    assert_eq!(names(&s.pc, &x.world), all);
    s.pc.bring_back_all(Scope::Campaign(&campaign), &both)
        .unwrap();
    assert_eq!(names(&s.pc, &campaign), there);
}
