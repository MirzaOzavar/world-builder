//! Measures the core with far more data than one notebook holds.
//! Run with `cargo run --release --example measure`.

use std::sync::Arc;
use std::time::Instant;
use world_builder_core::*;

const RECORDS: usize = 5_000;
const SECTIONS: usize = 10;

fn main() -> Result<()> {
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

    let world = pc.add_world("Measured World")?;
    let t = Instant::now();
    let section = pc.atomically(|s| {
        let mut last = String::new();
        for _ in 0..RECORDS {
            let record = s.add_record(&world, &format!("{} {}", word(), word()))?;
            for _ in 0..SECTIONS {
                let text: Vec<_> = (0..40).map(|_| word()).collect();
                last = s.add_section(&record, "Text", &text.join(" "))?;
            }
        }
        Ok(last)
    })?;
    println!(
        "write {RECORDS} records, {} sections: {:?}",
        RECORDS * SECTIONS,
        t.elapsed()
    );

    let t = Instant::now();
    pc.sync(&cloud)?;
    println!("first upload: {:?}", t.elapsed());
    let t = Instant::now();
    mac.sync(&cloud)?;
    println!("first download: {:?}", t.elapsed());

    let t = Instant::now();
    pc.set_text(&section, "tek değişiklik")?;
    println!("save one edit: {:?}", t.elapsed());
    let t = Instant::now();
    pc.sync(&cloud)?;
    mac.sync(&cloud)?;
    println!("one edit to the other computer: {:?}", t.elapsed());

    for query in ["değişiklik", "kitap", "şehrin", "kale orman köprü"] {
        let t = Instant::now();
        let hits = mac.search(query, Scope::World(&world), Viewer::Owner)?;
        println!(
            "search \"{query}\": {} found, {:?}",
            hits.len(),
            t.elapsed()
        );
    }
    let t = Instant::now();
    pc.full_backup()?;
    println!("full backup, checked: {:?}", t.elapsed());
    drop((pc, mac));
    std::fs::remove_dir_all(dir)?;
    Ok(())
}
