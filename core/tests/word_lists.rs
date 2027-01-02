//! The lists of species and languages of a world, and what was typed before there was one.

mod common;
use common::*;
use world_builder_core::*;

fn add(s: &mut Store, scope: Scope, name: &str, species: &str) -> Id {
    let (world, field) = {
        let view = s.view(scope, Viewer::Owner).unwrap();
        let world: Id = view.world().into();
        (world, view.word_list(WordList::Species).unwrap().unwrap().0)
    };
    let body = Body::Record {
        template: Some(template_id(&world, "character")),
        name: name.into(),
        world,
        created: 0,
        copy_of: None,
        home: Home::World,
    };
    let id = s.create(scope, body, false).unwrap();
    let mut said = new_section(&id, "", Content::Text(species.into()));
    if let Body::Section { field: of, .. } = &mut said {
        *of = Some(field);
    }
    s.create(scope, said, false).unwrap();
    id
}

/// Each species with how many have it and what it is like.
fn rows(of: &[ListWord]) -> Vec<(&str, usize, Option<&str>)> {
    of.iter()
        .map(|s| (s.name.as_str(), s.records.len(), s.like.as_deref()))
        .collect()
}

fn page(s: &Store, scope: Scope) -> WordListPage {
    s.view(scope, Viewer::Owner)
        .unwrap()
        .word_list_page(WordList::Species)
        .unwrap()
}

fn strings<const N: usize>(names: [&str; N]) -> Vec<String> {
    names.map(String::from).into()
}

#[test]
fn what_was_typed_changes_only_when_the_user_says_so() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let here = Scope::World(&world);
    let ada = add(&mut s.pc, here, "Ada", " human ");
    add(&mut s.pc, here, "Bo", "Human");
    add(&mut s.pc, here, "Cem", "Human");
    let people = s.pc.add(Body::Record {
        world: world.clone(),
        name: "Skarling".into(),
        created: 0,
        copy_of: None,
        template: None,
        home: Home::World,
    });
    let people = people.unwrap();
    let pages = category_id(&world, "species_peoples/species_lineages");
    s.pc.set_category(&people, &pages, true).unwrap();
    add(
        &mut s.pc,
        here,
        "Dag",
        &format!("[Skarling](record:{people})"),
    );
    let gone = add(&mut s.pc, here, "Eda", "Gnome");
    s.pc.delete(&gone).unwrap();

    let first = page(&s.pc, here);
    assert!(first.listed.is_empty());
    assert_eq!(
        rows(&first.written),
        [
            ("Human", 2, None),
            ("Skarling", 1, None),
            ("human", 1, Some("Human"))
        ]
    );
    assert_eq!(first.pages, ["Skarling"]);

    // The list alone changes no character, and has nothing twice.
    let list = strings(["Human", "HUMAN", " Skarling ", "", "Elf"]);
    assert_eq!(
        s.pc.change_word_list(here, WordList::Species, &list, &[], &[])
            .unwrap(),
        0
    );
    let now = page(&s.pc, here);
    assert_eq!(
        rows(&now.listed),
        [("Elf", 0, None), ("Human", 2, None), ("Skarling", 1, None)]
    );
    assert_eq!(rows(&now.written), [("human", 1, Some("Human"))]);
    assert!(now.pages.is_empty());

    let approved = [("human".to_string(), "Human".to_string())];
    assert_eq!(
        s.pc.change_word_list(here, WordList::Species, &[], &[], &approved)
            .unwrap(),
        1
    );
    let now = page(&s.pc, here);
    assert!(now.written.is_empty());
    assert_eq!(now.listed[1].records.len(), 3);

    // A new name, for the list and all who have it.
    let renamed = [("Human".to_string(), "Islander".to_string())];
    let (to, from) = (strings(["Islander"]), strings(["Human"]));
    assert_eq!(
        s.pc.change_word_list(here, WordList::Species, &to, &from, &renamed)
            .unwrap(),
        3
    );
    let view = s.pc.view(here, Viewer::Owner).unwrap();
    assert_eq!(view.species().unwrap()[&ada], "Islander");

    // Without it on the list, the characters keep it.
    drop(view);
    s.pc.change_word_list(here, WordList::Species, &[], &to, &[])
        .unwrap();
    assert_eq!(rows(&page(&s.pc, here).written), [("Islander", 3, None)]);

    // The other computer gets the list.
    let cloud = FolderTransport::new(&s.dir.path().join("cloud"), s.server.clone()).unwrap();
    done(s.pc.sync(&cloud));
    done(s.mac.sync(&cloud));
    assert_eq!(page(&s.mac, here), page(&s.pc, here));
}

#[test]
fn a_campaign_changes_only_its_own_characters() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&world, "Road", mode).unwrap();
    let (above, here) = (Scope::World(&world), Scope::Campaign(&campaign));
    let ada = add(&mut s.pc, above, "Ada", "elf");
    let bo = add(&mut s.pc, here, "Bo", "elf");
    s.pc.change_word_list(above, WordList::Species, &strings(["Elf"]), &[], &[])
        .unwrap();
    let found = page(&s.pc, here);
    assert_eq!(rows(&found.written), [("elf", 1, Some("Elf"))]);
    assert_eq!(found.written[0].records[0].id, bo);
    let approved = [("elf".to_string(), "Elf".to_string())];
    assert_eq!(
        s.pc.change_word_list(here, WordList::Species, &[], &[], &approved)
            .unwrap(),
        1
    );
    let now = s.pc.view(here, Viewer::Owner).unwrap().species().unwrap();
    assert_eq!((now[&ada].as_str(), now[&bo].as_str()), ("elf", "Elf"));
}

#[test]
fn a_world_without_the_field_has_no_species() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let here = Scope::World(&world);
    add(&mut s.pc, here, "Ada", "Elf");
    s.pc.delete(&template_id(&world, "character")).unwrap();
    assert_eq!(page(&s.pc, here), WordListPage::default());
    let view = s.pc.view(here, Viewer::Owner).unwrap();
    assert!(view.species().unwrap().is_empty());
    drop(view);
    assert!(
        s.pc.change_word_list(here, WordList::Species, &strings(["Elf"]), &[], &[])
            .is_err()
    );
}

fn spoken(s: &Store, scope: Scope, viewer: Viewer, record: &str) -> Vec<String> {
    let page = s.view(scope, viewer).unwrap().page(record).unwrap();
    let field = page.fields.iter().find(|f| f.name == "Known Languages");
    let values = field.into_iter().flat_map(|f| &f.values);
    values
        .map(|v| match &v.body {
            Body::Section {
                content: Content::Text(text),
                ..
            } => text.clone(),
            other => panic!("{other:?}"),
        })
        .collect()
}

#[test]
fn a_character_knows_several_languages_of_the_list() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let here = Scope::World(&world);
    let ada = add(&mut s.pc, here, "Ada", "Elf");
    s.pc.add_languages(here, &ada, &strings(["Tidal", " Old  Reed "]))
        .unwrap();
    // In the spelling of the list, and not twice.
    s.pc.add_languages(here, &ada, &strings(["OLD REED", "tidal", ""]))
        .unwrap();
    assert_eq!(
        spoken(&s.pc, here, Viewer::Owner, &ada),
        ["Tidal", "Old Reed"]
    );
    let page = |s: &Store| {
        let view = s.view(here, Viewer::Owner).unwrap();
        view.word_list_page(WordList::Languages).unwrap()
    };
    let now = page(&s.pc);
    assert_eq!(
        rows(&now.listed),
        [("Old Reed", 1, None), ("Tidal", 1, None)]
    );
    assert!(now.written.is_empty());

    // Players learn of one when it is opened to them, and not of the others.
    let field = now.field.unwrap();
    let tidal = s.pc.view(here, Viewer::Owner).unwrap().page(&ada).unwrap();
    let tidal = tidal
        .fields
        .iter()
        .find(|f| f.field == field)
        .unwrap()
        .values[0]
        .id
        .clone();
    let mut open = s.pc.get(&tidal).unwrap().body;
    open.set_visibility(Visibility::Open);
    s.pc.put(&tidal, &open).unwrap();
    assert_eq!(spoken(&s.pc, here, Viewer::Player, &ada), ["Tidal"]);

    // Two languages become one.
    let one = [("Old Reed".to_string(), "Tidal".to_string())];
    let old = strings(["Old Reed"]);
    let changed =
        s.pc.change_word_list(here, WordList::Languages, &[], &old, &one);
    assert_eq!(changed.unwrap(), 1);
    assert_eq!(spoken(&s.pc, here, Viewer::Owner, &ada), ["Tidal"]);
}

#[test]
fn an_older_world_gets_the_field_for_languages_once() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let names = |s: &Store| -> Vec<String> {
        let view = s.view(Scope::World(&world), Viewer::Owner).unwrap();
        let fields = view
            .parts("field", &template_id(&world, "character"))
            .unwrap();
        let name = |f: Shown| match f.body {
            Body::Field { name, .. } => name,
            other => panic!("{other:?}"),
        };
        fields.into_iter().map(name).collect()
    };
    let new = names(&s.pc);
    assert_eq!(new[4..6], ["Title or occupation", "Known Languages"]);
    let field = {
        let view = s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
        view.word_list(WordList::Languages).unwrap().unwrap().0
    };
    assert!(!s.pc.misses_languages(&world).unwrap());
    // Who deletes it does not get it again.
    s.pc.delete(&field).unwrap();
    assert!(!s.pc.misses_languages(&world).unwrap());
    s.pc.add_languages_field(&world).unwrap();
    assert!(!names(&s.pc).contains(&"Known Languages".to_string()));

    // A world from before there was one: the template alone, under its old identity.
    let old = "older-world";
    s.pc.put(
        old,
        &Body::World {
            name: "Older".into(),
        },
    )
    .unwrap();
    let template = template_id(old, "character");
    let body = |name: &str| Body::Field {
        template: template.clone(),
        name: name.into(),
        key: None,
        expects: FieldKind::Text,
        position: 0,
    };
    let character = Body::Template {
        world: old.into(),
        name: "Character".into(),
        key: Some("character".into()),
        position: 0,
    };
    s.pc.put(&template, &character).unwrap();
    assert!(s.pc.misses_languages(old).unwrap());
    let own = s.pc.add(body("Diller")).unwrap();
    assert!(!s.pc.misses_languages(old).unwrap());
    s.pc.delete(&own).unwrap();
    s.pc.add_languages_field(old).unwrap();
    let view = s.pc.view(Scope::World(old), Viewer::Owner).unwrap();
    assert!(view.word_list(WordList::Languages).unwrap().is_some());
}

fn finds(s: &Store, scope: Scope, which: WordList) -> Vec<(String, String, bool, bool)> {
    let found = s.view(scope, Viewer::Owner).unwrap();
    let found = found.told_words(which, &strings(["Elf", "Human", "Elvish"]));
    let rows = found.unwrap().offers.into_iter();
    rows.map(|o| (o.record.name, o.word, o.listed, o.read_in.is_some()))
        .collect()
}

#[test]
fn what_texts_tell_is_offered_and_written_only_when_approved() {
    use WordList::{Languages, Species};
    let row = |name: &str, word: &str, listed, elsewhere| {
        (name.to_string(), word.to_string(), listed, elsewhere)
    };
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let here = Scope::World(&world);
    let ada = add(&mut s.pc, here, "Ada Reed", "");
    let bo = add(&mut s.pc, here, "Bo Reed", "Human");
    let cem = add(&mut s.pc, here, "Cem Reed", "");
    let inn = s.pc.add(record(&world, "The Inn")).unwrap();
    let text = "Elf, 120. Speaks Elvish and [Bo](record:x) likes her.";
    s.pc.add(section(&ada, "", text)).unwrap();
    s.pc.add(section(&bo, "", "He is an elf.")).unwrap();
    s.pc.add(section(&inn, "", "Innkeeper: Cem Reed, human, 46."))
        .unwrap();
    // A rumor tells nothing.
    let mut rumor = section(&cem, "", "Languages: Elvish");
    if let Body::Section { truth, .. } = &mut rumor {
        *truth = Truth::Rumor;
    }
    s.pc.add(rumor).unwrap();
    let list = strings(["ELF"]);
    s.pc.change_word_list(here, Species, &list, &[], &[])
        .unwrap();

    let species = [
        row("Ada Reed", "ELF", true, false),
        row("Cem Reed", "Human", false, true),
    ];
    assert_eq!(finds(&s.pc, here, Species), species);
    assert_eq!(
        finds(&s.pc, here, Languages),
        [row("Ada Reed", "Elvish", false, false)]
    );

    // A campaign offers only what is its own, and says that there is more.
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.pc.create_campaign(&world, "Road", mode).unwrap();
    let road =
        s.pc.view(Scope::Campaign(&campaign), Viewer::Owner)
            .unwrap();
    let there = road.told_words(Species, &strings(["Human"])).unwrap();
    assert_eq!((there.offers.len(), there.in_world), (0, 2));

    let approved = [
        (ada.clone(), "ELF".into()),
        (cem.clone(), "Human".into()),
        (bo.clone(), "ELF".into()),
    ];
    assert_eq!(
        s.pc.write_found_words(here, Species, &approved).unwrap(),
        2,
        "one has a species already"
    );
    let approved = [(ada.clone(), "Elvish".into()), (ada, "elvish".into())];
    assert_eq!(
        s.pc.write_found_words(here, Languages, &approved).unwrap(),
        1
    );
    let all = s.pc.view(here, Viewer::Owner).unwrap().species().unwrap();
    assert_eq!((all[&bo].as_str(), all[&cem].as_str()), ("Human", "Human"));
    let names = |which| {
        let view = s.pc.view(here, Viewer::Owner).unwrap();
        view.word_list(which).unwrap().unwrap().1
    };
    assert_eq!(names(Species), ["ELF", "Human"]);
    assert_eq!(names(Languages), ["Elvish"]);
    assert!(finds(&s.pc, here, Species).is_empty() && finds(&s.pc, here, Languages).is_empty());
}
