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

fn timed<T>(what: &str, work: impl FnOnce() -> Result<T>) -> Result<T> {
    let t = Instant::now();
    let found = work()?;
    println!("{what}: {:?}", t.elapsed());
    Ok(found)
}

/// What a campaign costs that has written a lot itself and changed much of its world.
fn campaign(s: &mut Store, world: &str, mode: CampaignMode, records: usize) -> Result<()> {
    println!("-- a campaign, {mode:?}");
    let of_world = s.view(Scope::World(world), Viewer::Owner)?.records()?;
    let id = timed("make it", || s.create_campaign(world, "Measured", mode))?;
    let here = Scope::Campaign(&id);
    timed(&format!("write {records} records in it"), || {
        s.atomically(|s| {
            for i in 0..records {
                let record = s.create(here, record(world, format!("Own {i}")), false)?;
                s.create(here, text(&record, format!("kitap {i}")), false)?;
            }
            Ok(())
        })
    })?;
    timed(
        &format!("change {records} texts of the world in it"),
        || {
            s.atomically(|s| {
                for record in of_world.iter().take(records) {
                    let page = s.view(here, Viewer::Owner)?.parts("section", &record.id)?;
                    let Some(seen) = page.into_iter().next() else {
                        continue;
                    };
                    let Body::Section { record, .. } = &seen.body else {
                        continue;
                    };
                    let new = text(&record.clone(), "Otherwise here.".into());
                    s.edit(here, &seen.id, &seen.body, &new)?;
                }
                Ok(())
            })
        },
    )?;
    let first = &of_world[0].id;
    for (scope, name) in [(here, "campaign"), (Scope::World(world), "world")] {
        for viewer in [Viewer::Owner, Viewer::Player] {
            let who = format!("of the {name} as {viewer:?}");
            let view = s.view(scope, viewer)?;
            timed(&format!("page {who}"), || Ok(view.page(first).ok()))?;
            timed(&format!("records {who}"), || view.records())?;
            timed(&format!("categories {who}"), || {
                for row in view.categories()? {
                    view.records_in(&row.category.id, false)?;
                }
                Ok(())
            })?;
            timed(&format!("search {who}"), || view.search("kitap", 50))?;
            timed(&format!("network {who}"), || view.network())?;
            timed(&format!("gaps {who}"), || view.gaps())?;
            timed(&format!("depends on {who}"), || {
                Ok(view.depends_on(first).ok())
            })?;
        }
    }
    let proposed = timed("what it proposes", || s.proposals(&id))?.len();
    println!("   ({proposed} proposals)");
    timed("delete it", || s.delete(&id))?;
    timed("records of the world without it", || {
        s.view(Scope::World(world), Viewer::Owner)?.records()
    })?;
    timed("the trash", || s.trash())?;
    timed("bring it back", || s.bring_back(Scope::World(world), &id))?;
    Ok(())
}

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
    for mode in [
        CampaignMode::KeepDifferences,
        CampaignMode::ChangeWorld,
        CampaignMode::SeparateCopy,
    ] {
        campaign(&mut pc, &world, mode, records / 5)?;
    }
    println!("--");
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
