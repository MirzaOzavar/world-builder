#![allow(dead_code)]
//! Two simulated computers and a simulated cloud. All content is invented.

use std::cell::Cell;
use std::sync::Arc;
use std::sync::atomic::{AtomicI64, Ordering};
use tempfile::TempDir;
use world_builder_core::*;

pub const MINUTE: i64 = 60_000;
pub const HOUR: i64 = 60 * MINUTE;
/// 1 January 2027, 12:00 UTC.
pub const START: i64 = 1_798_804_800_000;

/// A clock the test moves by hand.
pub struct TestClock(AtomicI64);

impl TestClock {
    pub fn at(ms: i64) -> Arc<Self> {
        Arc::new(TestClock(AtomicI64::new(ms)))
    }
    pub fn pass(&self, ms: i64) {
        self.0.fetch_add(ms, Ordering::SeqCst);
    }
}

impl Clock for TestClock {
    fn now(&self) -> i64 {
        self.0.load(Ordering::SeqCst)
    }
}

pub struct Setup {
    pub dir: TempDir,
    pub server: Arc<TestClock>,
    pub pc_clock: Arc<TestClock>,
    pub mac_clock: Arc<TestClock>,
    pub cloud: FolderTransport,
    pub pc: Store,
    pub mac: Store,
}

pub fn setup() -> Setup {
    let dir = tempfile::tempdir().unwrap();
    let (server, pc_clock, mac_clock) = (
        TestClock::at(START),
        TestClock::at(START),
        TestClock::at(START),
    );
    Setup {
        cloud: FolderTransport::new(&dir.path().join("cloud"), server.clone()).unwrap(),
        pc: Store::open(&dir.path().join("pc"), "Windows PC", pc_clock.clone()).unwrap(),
        mac: Store::open(&dir.path().join("mac"), "MacBook", mac_clock.clone()).unwrap(),
        dir,
        server,
        pc_clock,
        mac_clock,
    }
}

impl Setup {
    pub fn pass(&self, ms: i64) {
        self.server.pass(ms);
        self.pc_clock.pass(ms);
        self.mac_clock.pass(ms);
    }

    /// Both online with nothing to ask.
    pub fn sync_both(&mut self) {
        done(self.pc.sync(&self.cloud));
        done(self.mac.sync(&self.cloud));
        done(self.pc.sync(&self.cloud));
        self.assert_equal();
    }

    pub fn assert_equal(&self) {
        assert_eq!(self.pc.content().unwrap(), self.mac.content().unwrap());
    }
}

#[track_caller]
pub fn done(outcome: Result<Outcome>) {
    match outcome.unwrap() {
        Outcome::Done { .. } => {}
        other => panic!("expected no question, got {other:?}"),
    }
}

#[track_caller]
pub fn asked(outcome: Result<Outcome>) -> Question {
    match outcome.unwrap() {
        Outcome::Ask(q) => *q,
        other => panic!("expected a question, got {other:?}"),
    }
}

/// Short ways to write the items most tests need.
pub trait Quick {
    fn add_world(&mut self, name: &str) -> Result<Id>;
    fn add_record(&mut self, world: &str, name: &str) -> Result<Id>;
    fn add_section(&mut self, record: &str, title: &str, text: &str) -> Result<Id>;
    fn add_map(&mut self, record: &str, name: &str, image: &[u8]) -> Result<Id>;
    fn set_text(&mut self, section: &str, text: &str) -> Result<()>;
    fn open_up(&mut self, id: &str) -> Result<()>;
    fn text(&self, section: &str) -> Result<String>;
}

pub fn record(world: &str, name: &str) -> Body {
    Body::Record {
        world: world.into(),
        name: name.into(),
        template: None,
        home: Home::World,
        copy_of: None,
        created: START,
    }
}

pub fn section(record: &str, title: &str, text: &str) -> Body {
    Body::Section {
        record: record.into(),
        field: None,
        tab: String::new(),
        title: title.into(),
        content: Content::Text(text.into()),
        period: Period::default(),
        position: 0,
        visibility: Visibility::Private,
        truth: Truth::True,
        believed_by: String::new(),
        writing: Writing::Draft,
        home: Home::World,
    }
}

pub fn with_text(mut body: Body, text: &str) -> Body {
    match &mut body {
        Body::Section { content, .. } => *content = Content::Text(text.into()),
        other => panic!("not a section: {other:?}"),
    }
    body
}

pub fn text_of(body: &Body) -> &str {
    match body {
        Body::Section {
            content: Content::Text(text),
            ..
        } => text,
        other => panic!("not a text section: {other:?}"),
    }
}

impl Quick for Store {
    fn add_world(&mut self, name: &str) -> Result<Id> {
        self.add(Body::World { name: name.into() })
    }
    fn add_record(&mut self, world: &str, name: &str) -> Result<Id> {
        self.add(record(world, name))
    }
    fn add_section(&mut self, record: &str, title: &str, text: &str) -> Result<Id> {
        self.add(section(record, title, text))
    }
    fn add_map(&mut self, record: &str, name: &str, image: &[u8]) -> Result<Id> {
        let image = self.save_image(image)?;
        self.add(Body::Map {
            record: record.into(),
            name: name.into(),
            image,
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        })
    }
    fn set_text(&mut self, section: &str, text: &str) -> Result<()> {
        let body = with_text(self.get(section)?.body, text);
        self.put(section, &body)
    }
    fn open_up(&mut self, id: &str) -> Result<()> {
        let mut body = self.get(id)?.body;
        match &mut body {
            Body::Name { visibility, .. }
            | Body::Section { visibility, .. }
            | Body::Link { visibility, .. }
            | Body::Event { visibility, .. }
            | Body::Map { visibility, .. }
            | Body::Picture { visibility, .. }
            | Body::Pin { visibility, .. } => *visibility = Visibility::Open,
            other => panic!("no visibility: {other:?}"),
        }
        self.put(id, &body)
    }
    fn text(&self, section: &str) -> Result<String> {
        Ok(text_of(&self.get(section)?.body).into())
    }
}

/// A connection that drops after a number of operations.
pub struct Flaky<'a> {
    pub cloud: &'a FolderTransport,
    pub left: Cell<usize>,
    /// The operation reaches the server, but the answer is lost.
    pub lose_answer: bool,
}

impl Flaky<'_> {
    fn step<T>(&self, work: impl FnOnce() -> Result<T>) -> Result<T> {
        let offline = || Err(Error::Offline("connection lost".into()));
        if self.left.get() == 0 {
            if self.lose_answer {
                work()?;
            }
            return offline();
        }
        self.left.set(self.left.get() - 1);
        work()
    }
}

impl Transport for Flaky<'_> {
    fn server_time(&self) -> Result<i64> {
        self.step(|| self.cloud.server_time())
    }
    fn list_batches(&self) -> Result<Vec<(String, i64)>> {
        self.step(|| self.cloud.list_batches())
    }
    fn get_batch(&self, device: &str, seq: i64) -> Result<Vec<u8>> {
        self.step(|| self.cloud.get_batch(device, seq))
    }
    fn put_batch(&self, device: &str, seq: i64, bytes: &[u8]) -> Result<()> {
        self.step(|| self.cloud.put_batch(device, seq, bytes))
    }
    fn statuses(&self) -> Result<Vec<Vec<u8>>> {
        self.step(|| self.cloud.statuses())
    }
    fn put_status(&self, device: &str, bytes: &[u8]) -> Result<()> {
        self.step(|| self.cloud.put_status(device, bytes))
    }
    fn has_image(&self, name: &str) -> Result<bool> {
        self.step(|| self.cloud.has_image(name))
    }
    fn get_image(&self, name: &str) -> Result<Vec<u8>> {
        self.step(|| self.cloud.get_image(name))
    }
    fn put_image(&self, name: &str, bytes: &[u8]) -> Result<()> {
        self.step(|| self.cloud.put_image(name, bytes))
    }
}
