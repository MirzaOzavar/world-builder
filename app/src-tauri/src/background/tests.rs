use super::*;
use std::path::Path;
use world_builder_core::{Body, FolderTransport};

const PACE: Pace = Pace {
    quiet: Duration::from_millis(150),
    longest_wait: Duration::from_millis(600),
    regular: Duration::from_millis(400),
};

struct Computer {
    window: Store,
    background: Background,
}

fn cloud(dir: &Path) -> Option<Box<dyn Transport>> {
    // While this file is there, the computer is offline.
    if dir.join("offline").exists() {
        return Some(Box::new(Broken));
    }
    let folder = FolderTransport::new(&dir.join("cloud"), Arc::new(SystemClock));
    Some(Box::new(folder.unwrap()))
}

struct Broken;

impl Transport for Broken {
    fn server_time(&self) -> world_builder_core::Result<i64> {
        Err(Error::Offline("no connection".into()))
    }
    fn list(&self, _: world_builder_core::FileKind) -> world_builder_core::Result<Vec<String>> {
        unreachable!()
    }
    fn has(&self, _: world_builder_core::FileKind, _: &str) -> world_builder_core::Result<bool> {
        unreachable!()
    }
    fn get(&self, _: world_builder_core::FileKind, _: &str) -> world_builder_core::Result<Vec<u8>> {
        unreachable!()
    }
    fn put(
        &self,
        _: world_builder_core::FileKind,
        _: &str,
        _: &[u8],
    ) -> world_builder_core::Result<()> {
        unreachable!()
    }
    fn remove(&self, _: world_builder_core::FileKind, _: &str) -> world_builder_core::Result<()> {
        unreachable!()
    }
}

fn computer(dir: &Path, name: &str) -> Computer {
    let open = || Store::open(&dir.join(name), name, Arc::new(SystemClock)).unwrap();
    let window = open();
    let place = dir.to_path_buf();
    Computer {
        background: Background::start(open(), Box::new(move || cloud(&place)), PACE, |_| {}),
        window,
    }
}

impl Computer {
    fn write(&mut self, name: &str) {
        self.window.add(Body::World { name: name.into() }).unwrap();
        self.background.changed();
    }

    fn rename(&mut self, name: &str) {
        let world = self.window.all("world").unwrap().remove(0);
        let body = Body::World { name: name.into() };
        self.window.put(&world.id, &body).unwrap();
        self.background.changed();
    }

    fn names(&self) -> Vec<String> {
        let worlds = self.window.all("world").unwrap().into_iter();
        let names = worlds.filter_map(|w| match w.body {
            Body::World { name } => Some(name),
            _ => None,
        });
        names.collect()
    }
}

#[track_caller]
fn until(what: &str, mut is: impl FnMut() -> bool) {
    let start = Instant::now();
    while !is() {
        assert!(start.elapsed() < Duration::from_secs(20), "never: {what}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

#[test]
fn what_one_computer_writes_appears_on_the_other_without_a_button() {
    let dir = tempfile::tempdir().unwrap();
    let mut pc = computer(dir.path(), "pc");
    let mac = computer(dir.path(), "mac");
    pc.write("Sample World");
    until("arrived", || mac.names() == ["Sample World"]);
    until("told", || mac.background.state().received > 0);
    until("safe", || {
        pc.window.sync_status().unwrap().others_have_everything
    });
    assert!(pc.window.latest_full_backup().unwrap().is_some());
}

#[test]
fn both_changed_asks_once_and_the_answer_reaches_both() {
    let dir = tempfile::tempdir().unwrap();
    let mut pc = computer(dir.path(), "pc");
    let mut mac = computer(dir.path(), "mac");
    pc.write("Sample World");
    until("arrived", || mac.names() == ["Sample World"]);
    until("safe", || {
        pc.window.sync_status().unwrap().others_have_everything
    });
    // Both lose the connection and go on writing.
    std::fs::write(dir.path().join("offline"), "").unwrap();
    for c in [&pc, &mac] {
        c.background.connection_changed();
        until("offline", || c.background.state().phase == Phase::Offline);
    }
    pc.rename("From the PC");
    std::thread::sleep(Duration::from_millis(20));
    mac.rename("From the Mac");
    std::fs::remove_file(dir.path().join("offline")).unwrap();
    pc.background.connection_changed();
    until("sent", || pc.window.sync_status().unwrap().unsent == 0);
    mac.background.connection_changed();
    until("asked", || mac.background.state().phase == Phase::Ask);
    let question = mac.background.state().question.unwrap();
    assert_eq!(question.other.device_name, "pc");
    assert_eq!(question.changed_on_both, ["From the Mac"]);

    // It keeps looking, but the question stays the same one.
    std::thread::sleep(PACE.regular * 3);
    until("asked still", || mac.background.state().phase == Phase::Ask);
    assert_eq!(mac.background.state().question.unwrap(), question);
    // The user writes on and only then answers.
    mac.rename("From the Mac, longer");
    mac.background.answer(Choice::Merge);
    until("settled", || pc.names() == ["From the Mac, longer"]);
    until("done", || mac.background.state().phase == Phase::Done);
    assert_eq!(mac.names(), ["From the Mac, longer"]);
}

#[test]
fn closing_sends_what_is_left() {
    let dir = tempfile::tempdir().unwrap();
    let mut pc = computer(dir.path(), "pc");
    pc.write("Sample World");
    until("sent", || pc.window.sync_status().unwrap().unsent == 0);
    pc.rename("The last words");
    // Long enough for a slow computer. It goes on as soon as all is sent.
    pc.background.finish(Duration::from_secs(20));
    assert_eq!(pc.window.sync_status().unwrap().unsent, 0);
    let mac = computer(dir.path(), "mac");
    until("arrived", || mac.names() == ["The last words"]);
}

#[test]
fn without_an_account_nothing_happens_until_there_is_one() {
    let dir = tempfile::tempdir().unwrap();
    let store = Store::open(&dir.path().join("pc"), "pc", Arc::new(SystemClock)).unwrap();
    let place = dir.path().to_path_buf();
    let connect = move || {
        place
            .join("account")
            .exists()
            .then(|| cloud(&place))
            .flatten()
    };
    let background = Background::start(store, Box::new(connect), PACE, |_| {});
    std::thread::sleep(PACE.regular * 2);
    assert_eq!(background.state(), State::default());
    std::fs::write(dir.path().join("account"), "").unwrap();
    background.connection_changed();
    until("done", || background.state().phase == Phase::Done);
}

#[test]
fn a_backup_that_keeps_failing_is_told_and_then_made() {
    let dir = tempfile::tempdir().unwrap();
    let open = || Store::open(&dir.path().join("pc"), "pc", Arc::new(SystemClock)).unwrap();
    let mut store = open();
    let world = store.create_world("Sample World").unwrap();
    let image = store.save_image(b"picture").unwrap();
    let record = Body::Record {
        world,
        name: "The coast".into(),
        template: None,
        home: Default::default(),
        copy_of: None,
        created: 0,
    };
    let record = store.add(record).unwrap();
    let picture = Body::Picture {
        record,
        image: image.clone(),
        caption: String::new(),
        position: 0,
        visibility: Default::default(),
        home: Default::default(),
    };
    store.add(picture).unwrap();
    std::fs::write(dir.path().join("pc/assets").join(image), b"spoiled").unwrap();

    let pace = Pace {
        regular: Duration::from_millis(50),
        ..PACE
    };
    let background = Background::start(open(), Box::new(|| None), pace, |_| {});
    until("told", || !background.state().backup_failed.is_empty());
    let folders = || std::fs::read_dir(dir.path().join("pc/backups")).unwrap();
    assert!(folders().count() <= 1);
    store.save_image(b"picture").unwrap();
    until("made", || store.latest_full_backup().unwrap().is_some());
    until("all well", || background.state().backup_failed.is_empty());
}
