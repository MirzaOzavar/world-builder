//! The user keeps writing while a synchronization runs. Each computer has the
//! database open twice: once for the window, once for the synchronization.

mod common;
use common::*;
use std::path::Path;
use std::sync::{Arc, Mutex};
use world_builder_core::*;

/// Someone who may write whenever the synchronization does anything.
struct Writer {
    store: Store,
    clock: Arc<TestClock>,
    name: &'static str,
    sections: Vec<Id>,
    random: fastrand::Rng,
    /// Writes at this part of all chances.
    eagerness: f64,
    written: Vec<(Id, String)>,
}

impl Writer {
    fn chance(&mut self) {
        if self.random.f64() < self.eagerness {
            self.write();
        }
    }

    fn write(&mut self) {
        // The server and the other computer do not notice, as with a wrong clock.
        self.clock.pass(self.random.i64(1..2000));
        let section = self.random.choice(&self.sections).unwrap().clone();
        let text = format!("{} {}", self.name, self.written.len());
        self.store.set_text(&section, &text).unwrap();
        self.written.push((section, text));
    }
}

/// A clock that gives the user a chance to write each time it is read. The
/// synchronization reads it also between comparing and settling.
struct Interrupted(Arc<Mutex<Writer>>);

impl Clock for Interrupted {
    fn now(&self) -> i64 {
        let mut writer = self.0.lock().unwrap();
        writer.chance();
        writer.clock.now()
    }
}

struct Watched<'a> {
    cloud: &'a Cloud,
    writer: Arc<Mutex<Writer>>,
    lossy: bool,
}

impl Watched<'_> {
    fn chance(&self) -> &Cloud {
        self.writer.lock().unwrap().chance();
        self.cloud
    }
}

impl Transport for Watched<'_> {
    fn server_time(&self) -> Result<i64> {
        self.chance().server_time()
    }
    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        self.chance().list(kind)
    }
    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        self.chance().has(kind, name)
    }
    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        self.chance().get(kind, name)
    }
    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        self.chance().put(kind, name, bytes)?;
        // Some answers are lost, so the same file is sent again next time.
        if self.lossy && self.writer.lock().unwrap().random.f64() < 0.1 {
            return Err(Error::Offline("connection lost".into()));
        }
        Ok(())
    }
    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        self.chance().remove(kind, name)
    }
}

struct Busy {
    writer: Arc<Mutex<Writer>>,
    sync: Store,
}

fn busy(store: Store, clock: Arc<TestClock>, dir: &Path, name: &'static str, seed: u64) -> Busy {
    store.do_not_wait_for_disk().unwrap();
    let writer = Arc::new(Mutex::new(Writer {
        store,
        clock,
        name,
        sections: vec![],
        random: fastrand::Rng::with_seed(seed),
        eagerness: 0.0,
        written: vec![],
    }));
    let clock = Arc::new(Interrupted(writer.clone()));
    let mut sync = Store::open(&dir.join(name), name, clock).unwrap();
    sync.do_not_wait_for_disk().unwrap();
    sync.shorten_at(12);
    Busy { writer, sync }
}

impl Busy {
    /// Synchronizes and merges when asked, as often as it takes.
    fn sync(&mut self, cloud: &Cloud) -> bool {
        let watched = Watched {
            cloud,
            writer: self.writer.clone(),
            lossy: self.writer.lock().unwrap().eagerness > 0.0,
        };
        let mut outcome = self.sync.sync(&watched);
        for _ in 0..5 {
            match outcome {
                Ok(Outcome::Done { .. }) => return true,
                Ok(Outcome::Ask(q)) => {
                    outcome = self.sync.answer(&watched, &q, Choice::Merge);
                }
                Ok(Outcome::WaitForOthers) | Err(Error::Offline(_)) => return false,
                Err(e) => panic!("{e}"),
            }
        }
        // Somebody who never stops writing is asked again later.
        false
    }

    fn eager(&self, eagerness: f64) {
        self.writer.lock().unwrap().eagerness = eagerness;
    }
}

#[test]
fn nothing_written_during_a_synchronization_is_lost() {
    let mut texts = 0;
    for seed in 0..40 {
        let mut s = setup();
        let world = s.pc.add_world("Sample World").unwrap();
        let town = s.pc.add_record(&world, "Akçakale").unwrap();
        let sections: Vec<Id> = (0..4)
            .map(|n| s.pc.add_section(&town, &format!("Part {n}"), "").unwrap())
            .collect();
        s.sync_both();
        s.mac_clock.pass(-3 * HOUR);
        let dir = s.dir.path();
        let mut computers = [
            busy(s.pc, s.pc_clock.clone(), dir, "pc", seed),
            busy(s.mac, s.mac_clock.clone(), dir, "mac", seed + 1000),
        ];
        for c in &computers {
            c.writer.lock().unwrap().sections = sections.clone();
        }
        let mut random = fastrand::Rng::with_seed(seed + 2000);
        for _ in 0..30 {
            let c = &mut computers[random.usize(0..2)];
            c.eager([0.0, 0.05, 0.3][random.usize(0..3)]);
            c.sync(&s.cloud);
            s.server.pass(MINUTE);
            s.pc_clock.pass(MINUTE);
            s.mac_clock.pass(MINUTE);
        }
        for c in &computers {
            c.eager(0.0);
        }
        for round in 0..6 {
            assert!(computers[round % 2].sync(&s.cloud), "seed {seed}");
        }
        let [pc, mac] = &computers;
        assert_eq!(pc.sync.content().unwrap(), mac.sync.content().unwrap());
        // A new computer starts from a snapshot written meanwhile.
        let mut new = Store::open(&dir.join("new"), "New", s.pc_clock.clone()).unwrap();
        done(new.sync(&s.cloud));
        assert_eq!(pc.sync.content().unwrap(), new.content().unwrap());
        for c in &computers {
            assert_eq!(c.sync.sync_status().unwrap().unsent, 0);
            let written = c.writer.lock().unwrap().written.clone();
            for (section, text) in &written {
                texts += 1;
                for reader in [&pc.sync, &mac.sync] {
                    let versions = reader.history(section).unwrap();
                    assert!(
                        versions.iter().any(|v| text_of(&v.body) == text),
                        "seed {seed}: {text} is gone"
                    );
                }
            }
        }
    }
    assert!(texts > 1000, "wrote only {texts}");
}

/// The dangerous moment: the texts have been compared, and the received one is
/// about to be stored.
#[test]
fn writing_just_before_a_received_text_is_stored_asks_instead_of_overwriting() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "").unwrap();
    s.sync_both();
    s.pc.set_text(&about, "Written on the PC.").unwrap();
    done(s.pc.sync(&s.cloud));

    struct Late(Mutex<(usize, Store)>, Id, Arc<TestClock>);
    impl Clock for Late {
        fn now(&self) -> i64 {
            let mut late = self.0.lock().unwrap();
            if late.0 > 0 {
                late.0 -= 1;
                if late.0 == 0 {
                    late.1.set_text(&self.1, "Written on the Mac.").unwrap();
                }
            }
            self.2.now()
        }
    }
    let dir = s.dir.path().join("mac");
    let mut asked_at = vec![];
    // At whichever reading of the clock it happens, the text survives.
    for reading in 1..8 {
        let copy = s.dir.path().join(format!("mac-{reading}"));
        std::fs::create_dir_all(copy.join("assets")).unwrap();
        for file in ["world.db", "world.db-wal"] {
            std::fs::copy(dir.join(file), copy.join(file)).unwrap();
        }
        let window = Store::open(&copy, "MacBook", s.mac_clock.clone()).unwrap();
        let late = Late(Mutex::new((0, window)), about.clone(), s.mac_clock.clone());
        let late = Arc::new(late);
        let mut sync = Store::open(&copy, "MacBook", late.clone()).unwrap();
        late.0.lock().unwrap().0 = reading;
        let outcome = sync.sync(&s.cloud).unwrap();
        let written = late.0.lock().unwrap().0 == 0;
        match outcome {
            Outcome::Ask(q) => {
                asked_at.push(reading);
                assert_eq!(q.changed_on_both, vec![about.clone()]);
                assert_eq!(sync.text(&about).unwrap(), "Written on the Mac.");
            }
            // Written after it was stored, or not at all.
            _ if written => assert_eq!(sync.text(&about).unwrap(), "Written on the Mac."),
            _ => assert_eq!(sync.text(&about).unwrap(), "Written on the PC."),
        }
    }
    assert!(asked_at.len() >= 2, "asked at {asked_at:?}");
}

#[test]
fn a_long_change_makes_the_other_connection_wait_instead_of_fail() {
    let dir = tempfile::tempdir().unwrap();
    let open = || Store::open(dir.path(), "PC", TestClock::at(START)).unwrap();
    let (mut window, mut synchronization) = (open(), open());
    let world = window.create_world("Sample World").unwrap();
    let (started, has_started) = std::sync::mpsc::channel();
    let id = world.clone();
    let receiving = std::thread::spawn(move || {
        synchronization.atomically(|s| {
            s.add_record(&id, "Received")?;
            started.send(()).unwrap();
            // As a very large first download on a slow disk. The database gives
            // up after 5 seconds if it is not told otherwise.
            std::thread::sleep(std::time::Duration::from_secs(6));
            Ok(())
        })
    });
    has_started.recv().unwrap();
    window.add_record(&world, "Written meanwhile").unwrap();
    receiving.join().unwrap().unwrap();
    assert_eq!(window.all("record").unwrap().len(), 2);
}
