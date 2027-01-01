//! A world far larger than a notebook, for measuring in the self-test.
//! Everything in it is invented.

use world_builder_core::{
    Body, Content, Error, Home, Id, Period, Scope, Store, Truth, Visibility, new_section,
};

const WORDS: [&str; 16] = [
    "kale", "orman", "şehir", "köprü", "deniz", "kılıç", "ağaç", "yolcu", "gemi", "harbour",
    "winter", "old", "guard", "market", "river", "stone",
];
const PINS: usize = 300;

/// Text that looks different everywhere, and is the same in every run.
struct Writer(u64);

impl Writer {
    fn number(&mut self, below: usize) -> usize {
        // The constants of a common simple generator of random numbers.
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        (self.0 >> 33) as usize % below
    }

    fn text(&mut self, words: usize) -> String {
        let word = |w: &mut Self| match w.number(3) {
            0 => WORDS[w.number(WORDS.len())].to_string(),
            _ => format!("{}{}", WORDS[w.number(WORDS.len())], w.number(400)),
        };
        let words: Vec<_> = (0..words).map(|_| word(self)).collect();
        words.join(" ")
    }
}

/// Adds the world and gives its identity. The first record is called "First
/// place" and has a map; the word "rare" is in exactly one text.
pub fn large_world(s: &mut Store, name: &str, records: usize, image: &[u8]) -> Result<Id, Error> {
    let mut writer = Writer(1);
    let image = s.save_image(image)?;
    let world = s.create_world(name)?;
    s.atomically(|s| {
        let categories: Vec<Id> = s
            .all("category")?
            .into_iter()
            .filter(|c| matches!(&c.body, Body::Category { world: of, .. } if *of == world))
            .map(|c| c.id)
            .collect();
        let relation = s.children("relation", &world)?.remove(0).id;
        let mut made: Vec<Id> = vec![];
        for n in 0..records {
            let name = match n {
                0 => "First place".into(),
                _ => format!("{} {n}", writer.text(2)),
            };
            let record = s.create(
                Scope::World(&world),
                Body::Record {
                    world: world.clone(),
                    name,
                    template: None,
                    home: Home::World,
                    copy_of: None,
                    created: 0,
                },
                false,
            )?;
            for title in ["Description", "History", "Secrets"] {
                let mut text = writer.text(60);
                if n == records / 2 && title == "History" {
                    text.push_str(" rare");
                }
                if let Some(other) = made.last() {
                    text.push_str(&format!(" [Before](record:{other})"));
                }
                s.add(new_section(&record, title, Content::Text(text)))?;
            }
            for _ in 0..2 {
                let category = &categories[writer.number(categories.len())];
                s.set_category(&record, category, true)?;
            }
            if n > 0 {
                s.add(Body::Link {
                    from: record.clone(),
                    to: made[writer.number(made.len())].clone(),
                    relation: relation.clone(),
                    note: String::new(),
                    period: Period::default(),
                    visibility: Visibility::Private,
                    truth: Truth::default(),
                    home: Home::World,
                })?;
            }
            made.push(record);
        }
        let map = s.add(Body::Map {
            record: made[0].clone(),
            name: "Large map".into(),
            image,
            relief: None,
            coast: None,
            size: None,
            pin_size: 100,
            styles: None,
            painted: None,
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        })?;
        for record in made.iter().take(PINS) {
            s.add(Body::Pin {
                map: map.clone(),
                record: Some(record.clone()),
                title: String::new(),
                note: String::new(),
                x: writer.number(1_000_000) as u32,
                y: writer.number(1_000_000) as u32,
                icon: String::new(),
                color: String::new(),
                from_zoom: 0,
                size: 100,
                style: None,
                lettering: None,
                visibility: Visibility::Private,
                home: Home::World,
            })?;
        }
        Ok(world.clone())
    })
}
