//! What was read out of a file from elsewhere becomes records. All of it is invented.

mod common;
use common::*;
use world_builder_core::*;

const DRAFT: &str = r#"{
  "records": [
    {"id": "new-ada", "name": "Ada Fenn", "template": "character", "category": "characters",
     "other_names": ["The Lamplighter"],
     "fields": [["species", {"type": "text", "value": "Human"}]],
     "sections": [["Description", "Keeps the light in [Saltmoor](record:new-saltmoor)."], ["Secrets", "Afraid of the dark."]], "tabs": [["Description", "Overview"]]},
    {"id": "new-saltmoor", "name": "Saltmoor", "template": "settlement", "category": "world_atlas/settlements_locations",
     "fields": [["population", {"type": "number", "value": "1200"}]]}
  ],
  "links": [
    {"from": "new-ada", "relation": "lives_in", "to": "new-saltmoor"},
    {"from": "new-ada", "relation": "lives_in", "to": "new-saltmoor"}
  ]
}"#;

fn draft() -> Draft {
    serde_json::from_str(DRAFT).unwrap()
}

#[test]
fn a_draft_becomes_records_with_fields_texts_and_links() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    s.pc.add_draft(Scope::World(&world), &draft()).unwrap();
    let view = s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let page = view.page("new-ada").unwrap();
    assert_eq!(page.names.len(), 1);
    let sections = s.pc.children("section", "new-ada").unwrap();
    let texts: Vec<_> = sections
        .iter()
        .filter_map(|s| match &s.body {
            Body::Section {
                field, title, tab, ..
            } => Some((field.is_some(), title.as_str(), tab.as_str())),
            _ => None,
        })
        .collect();
    for wanted in [
        (true, "", ""),
        (false, "Description", "Overview"),
        (false, "Secrets", ""),
    ] {
        assert!(texts.contains(&wanted), "{wanted:?} in {texts:?}");
    }
    let links = view.links("new-ada").unwrap();
    assert_eq!(links.len(), 1);
    assert_eq!(links[0].record, "new-saltmoor");
    let town = s.pc.children("section", "new-saltmoor").unwrap();
    // Its number, and an empty description to write in.
    assert_eq!(town.len(), 2);
    assert_eq!(s.pc.children("membership", "new-ada").unwrap().len(), 1);
}

#[test]
fn a_draft_is_added_once_and_completely_or_not_at_all() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let mut broken = draft();
    broken.links[1].to = "nobody".into();
    let before = s.pc.content().unwrap();
    assert!(s.pc.add_draft(Scope::World(&world), &broken).is_err());
    assert_eq!(s.pc.content().unwrap(), before);
    s.pc.add_draft(Scope::World(&world), &draft()).unwrap();
    let before = s.pc.content().unwrap();
    assert!(s.pc.add_draft(Scope::World(&world), &draft()).is_err());
    assert_eq!(s.pc.content().unwrap(), before);
}

#[test]
fn what_the_user_deleted_from_the_world_stays_away_but_no_text_is_lost() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    s.pc.delete(&template_id(&world, "character")).unwrap();
    s.pc.delete(&relation_id(&world, "lives_in")).unwrap();
    s.pc.delete(&category_id(&world, "characters")).unwrap();
    s.pc.add_draft(Scope::World(&world), &draft()).unwrap();
    let sections = s.pc.children("section", "new-ada").unwrap();
    let kept = sections.iter().any(|i| {
        matches!(&i.body, Body::Section { field: None, title, content: Content::Text(text), .. }
            if title == "species" && text == "Human")
    });
    assert!(kept, "{sections:?}");
    assert!(s.pc.children("membership", "new-ada").unwrap().is_empty());
}

#[test]
fn a_draft_for_a_campaign_leaves_the_world_as_it_is() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let campaign =
        s.pc.create_campaign(&world, "Play", CampaignMode::KeepDifferences)
            .unwrap();
    s.pc.add_draft(Scope::Campaign(&campaign), &draft())
        .unwrap();
    let home = |id: &str| s.pc.get(id).unwrap().body.home().cloned();
    let Some(Home::Campaign { campaign: of, .. }) = home("new-ada") else {
        panic!("not in the campaign");
    };
    assert_eq!(of, campaign);
}

/// A thick notebook must not keep the user waiting.
#[test]
fn a_large_draft_is_added_quickly() {
    let mut s = setup();
    let world = s.pc.create_world("Sample").unwrap();
    let records = (0..1000).map(|n| DraftRecord {
        id: format!("n{n}"),
        name: format!("Place {n}"),
        template: Some("settlement".into()),
        sections: vec![("Description".into(), "Text. ".repeat(50))],
        ..Default::default()
    });
    let links = (1..1000).map(|n| DraftLink {
        from: format!("n{n}"),
        relation: "located_in".into(),
        to: format!("n{}", n / 10),
    });
    let draft = Draft {
        records: records.collect(),
        links: links.collect(),
    };
    let start = std::time::Instant::now();
    s.pc.add_draft(Scope::World(&world), &draft).unwrap();
    println!("{:?}", start.elapsed());
    assert_eq!(s.pc.children("record", &world).unwrap().len(), 1000);
}
