//! Measures the core with far more data than one notebook holds.
//! Run with `cargo run --release --example measure`, or add `-- 200` for fewer
//! records.

use std::sync::Arc;
use std::time::Instant;
use world_builder_core::*;

fn record(world: &str, name: String) -> Body {
    Body::Record {
        world: world.into(),
        name,
        template: None,
        home: Home::World,
        copy_of: None,
        created: 0,
    }
}

fn text(record: &str, text: String) -> Body {
    new_section(record, "Text", Content::Text(text))
}

const SECTIONS: usize = 10;

fn main() -> Result<()> {
    let records: usize = std::env::args()
        .nth(1)
        .and_then(|n| n.parse().ok())
        .unwrap_or(5_000);
    let dir = std::env::temp_dir().join(format!("world-builder-measure-{}", std::process::id()));
    let clock = Arc::new(SystemClock);
    let cloud = FolderTransport::new(&dir.join("cloud"), clock.clone())?;
    let mut pc = Store::open(&dir.join("pc"), "PC", clock.clone())?;
    let mut mac = Store::open(&dir.join("mac"), "Mac", clock)?;

    let first = [
        "kale", "orman", "şehir", "kitap", "köprü", "deniz", "kılıç", "ağaç",
    ];
    let ending = ["", "ler", "nin", "de", "den", "in", "leri", "i"];
    let mut rng = fastrand::Rng::with_seed(1);
    let mut word = || {
        if rng.u8(..4) == 0 {
            format!("{}{}", first[rng.usize(..8)], ending[rng.usize(..8)])
        } else {
            let made: String = (0..rng.usize(3..9)).map(|_| rng.lowercase()).collect();
            // About as many different words as a long book has.
            format!("{}{}", &made[..2], ending[rng.usize(..8)])
        }
    };

    let world = pc.create_world("Measured World")?;
    let t = Instant::now();
    let section = pc.atomically(|s| {
        let mut last = String::new();
        for _ in 0..records {
            let record = s.add(record(&world, format!("{} {}", word(), word())))?;
            for _ in 0..SECTIONS {
                let text: Vec<_> = (0..40).map(|_| word()).collect();
                last = s.add(self::text(&record, text.join(" ")))?;
            }
        }
        Ok(last)
    })?;
    println!(
        "write {records} records, {} sections: {:?}",
        records * SECTIONS,
        t.elapsed()
    );

    let t = Instant::now();
    pc.sync(&cloud)?;
    println!("first upload: {:?}", t.elapsed());
    let t = Instant::now();
    mac.sync(&cloud)?;
    println!("first download: {:?}", t.elapsed());

    let page = pc.get(&section)?.body.refs()[0].0.clone();
    let t = Instant::now();
    for i in 1..=20 {
        pc.put_while_typing(&section, &text(&page, format!("tek değişiklik {i}")))?;
    }
    println!("save one edit, average of 20: {:?}", t.elapsed() / 20);
    let t = Instant::now();
    pc.sync(&cloud)?;
    mac.sync(&cloud)?;
    println!("one edit to the other computer: {:?}", t.elapsed());

    for query in [
        "değişiklik",
        "kitap",
        "şehrin",
        "kale orman köprü",
        "kiatp",
        "ka",
    ] {
        let t = Instant::now();
        let hits = mac
            .view(Scope::World(&world), Viewer::Owner)?
            .search(query, 50)?;
        println!(
            "search \"{query}\": {} found, {:?}",
            hits.len(),
            t.elapsed()
        );
    }
    for viewer in [Viewer::Owner, Viewer::Player] {
        let view = pc.view(Scope::World(&world), viewer)?;
        let t = Instant::now();
        view.page(&page).ok();
        println!("open a page as {viewer:?}: {:?}", t.elapsed());
        let t = Instant::now();
        let found = view.records()?.len();
        println!("list {found} records as {viewer:?}: {:?}", t.elapsed());
        let t = Instant::now();
        view.suggest("ka", 10)?;
        println!("names for @ka as {viewer:?}: {:?}", t.elapsed());
        let t = Instant::now();
        println!(
            "{} gaps as {viewer:?}: {:?}",
            view.gaps()?.len(),
            t.elapsed()
        );
    }
    pc.shorten_at(1);
    let t = Instant::now();
    pc.sync(&cloud)?;
    println!("write a snapshot: {:?}", t.elapsed());
    let t = Instant::now();
    pc.sync(&cloud)?;
    println!("read it back, remove old files: {:?}", t.elapsed());
    let mut third = Store::open(&dir.join("third"), "Third", Arc::new(SystemClock))?;
    let t = Instant::now();
    third.sync(&cloud)?;
    println!("a new computer from the snapshot: {:?}", t.elapsed());
    drop(third);
    let t = Instant::now();
    pc.full_backup()?;
    println!("full backup, checked: {:?}", t.elapsed());
    drop((pc, mac));
    let open = || Store::open_or_recover(&dir.join("pc"), "PC", Arc::new(SystemClock));
    let t = Instant::now();
    drop(open()?);
    println!("open it, looking for damage: {:?}", t.elapsed());
    std::fs::write(dir.join("pc/world.db"), "damaged")?;
    let t = Instant::now();
    let (_, recovered) = open()?;
    println!(
        "open the backup in its place ({}): {:?}",
        recovered.is_some(),
        t.elapsed()
    );
    std::fs::remove_dir_all(dir)?;
    Ok(())
}
