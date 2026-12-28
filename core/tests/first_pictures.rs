//! The picture that stands for a record in a list.

mod common;
use common::*;
use world_builder_core::*;

fn picture(record: &str, image: &str, position: i64) -> Body {
    Body::Picture {
        record: record.into(),
        image: image.into(),
        caption: String::new(),
        position,
        visibility: Visibility::Open,
        home: Home::World,
    }
}

#[test]
fn it_is_the_first_in_the_order_of_the_page() {
    let mut s = setup();
    let pc = &mut s.pc;
    let world = pc.create_world("Sample World").unwrap();
    let town = pc.add_record(&world, "Harbour").unwrap();
    pc.add_record(&world, "Orhun").unwrap();
    let gate = pc.save_image(b"gate").unwrap();
    let sign = pc.save_image(b"sign").unwrap();
    pc.add(picture(&town, &gate, 2)).unwrap();
    let first = pc.add(picture(&town, &sign, 1)).unwrap();

    let seen = |store: &Store, viewer| {
        let view = store.view(Scope::World(&world), viewer).unwrap();
        view.first_pictures().unwrap()
    };
    assert_eq!(seen(pc, Viewer::Owner), [(town.clone(), sign)].into());
    // The page of a player says what players see.
    assert!(seen(pc, Viewer::Player).is_empty());
    pc.delete(&first).unwrap();
    assert_eq!(seen(pc, Viewer::Owner), [(town.clone(), gate)].into());
    pc.delete(&town).unwrap();
    assert!(seen(pc, Viewer::Owner).is_empty());
}
