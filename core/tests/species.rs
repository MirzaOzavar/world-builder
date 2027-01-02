//! The list of species of a world, and what was typed before there was one.

mod common;
use common::*;
use world_builder_core::*;

fn add(s: &mut Store, scope: Scope, name: &str, species: &str) -> Id {
    let (world, field) = {
        let view = s.view(scope, Viewer::Owner).unwrap();
        let world: Id = view.world().into();
        (world, view.species_list().unwrap().unwrap().0)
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
fn rows(of: &[Species]) -> Vec<(&str, usize, Option<&str>)> {
    of.iter()
        .map(|s| (s.name.as_str(), s.records.len(), s.like.as_deref()))
        .collect()
}

fn page(s: &Store, scope: Scope) -> SpeciesPage {
    s.view(scope, Viewer::Owner)
        .unwrap()
        .species_page()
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
            ("human", 1, Some("Human")),
            ("Skarling", 1, None)
        ]
    );
    assert_eq!(first.pages, ["Skarling"]);

    // The list alone changes no character, and has nothing twice.
    let list = strings(["Human", "HUMAN", " Skarling ", "", "Elf"]);
    assert_eq!(s.pc.change_species(here, &list, &[], &[]).unwrap(), 0);
    let now = page(&s.pc, here);
    assert_eq!(
        rows(&now.listed),
        [("Elf", 0, None), ("Human", 2, None), ("Skarling", 1, None)]
    );
    assert_eq!(rows(&now.written), [("human", 1, Some("Human"))]);
    assert!(now.pages.is_empty());

    let approved = [("human".to_string(), "Human".to_string())];
    assert_eq!(s.pc.change_species(here, &[], &[], &approved).unwrap(), 1);
    let now = page(&s.pc, here);
    assert!(now.written.is_empty());
    assert_eq!(now.listed[1].records.len(), 3);

    // A new name, for the list and all who have it.
    let renamed = [("Human".to_string(), "Islander".to_string())];
    let (to, from) = (strings(["Islander"]), strings(["Human"]));
    assert_eq!(s.pc.change_species(here, &to, &from, &renamed).unwrap(), 3);
    let view = s.pc.view(here, Viewer::Owner).unwrap();
    assert_eq!(view.species().unwrap()[&ada], "Islander");

    // Without it on the list, the characters keep it.
    drop(view);
    s.pc.change_species(here, &[], &to, &[]).unwrap();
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
    s.pc.change_species(above, &strings(["Elf"]), &[], &[])
        .unwrap();
    let found = page(&s.pc, here);
    assert_eq!(rows(&found.written), [("elf", 1, Some("Elf"))]);
    assert_eq!(found.written[0].records[0].id, bo);
    let approved = [("elf".to_string(), "Elf".to_string())];
    assert_eq!(s.pc.change_species(here, &[], &[], &approved).unwrap(), 1);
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
    assert_eq!(page(&s.pc, here), SpeciesPage::default());
    let view = s.pc.view(here, Viewer::Owner).unwrap();
    assert!(view.species().unwrap().is_empty());
    drop(view);
    assert!(
        s.pc.change_species(here, &strings(["Elf"]), &[], &[])
            .is_err()
    );
}
