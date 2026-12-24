//! Invented content for trying the prototype.

use world_builder_core::{Body, Result, Store};

const MAP: &[u8] = include_bytes!("../sample/coast.jpg");

pub fn fill(store: &mut Store) -> Result<()> {
    store.atomically(|s| {
        let world = s.add_world("Sample World")?;
        let town = s.add_record(&world, "Akçakale")?;
        let port = s.add_record(&world, "Işık Limanı")?;
        let ship = s.add_record(&world, "The Grey Heron")?;
        s.add_section(
            &town,
            "Description",
            &format!(
                "A walled town on the northern coast.\n\nIts people trade through [Işık Limanı](record:{port}).\n\n- Salt\n- Silver\n- Dried fish"
            ),
        )?;
        s.add_section(&town, "History", "Şehrin **ilk kalesi** bir kış gecesi yandı.")?;
        s.add_section(&port, "Description", "A harbour known for its lighthouse.")?;
        s.add_section(&ship, "Description", "A merchant ship with grey sails.")?;
        let image = s.add_map(&world, "Northern Coast", MAP)?;
        for (title, record, x, y) in [
            ("Akçakale", &town, 4100, 4300),
            ("Işık Limanı", &port, 6250, 6000),
        ] {
            s.add(Body::Pin {
                map: image.clone(),
                record: Some(record.clone()),
                title: title.into(),
                x,
                y,
            })?;
        }
        Ok(())
    })
}
