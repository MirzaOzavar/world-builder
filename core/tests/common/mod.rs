#![allow(dead_code)]
//! Two simulated computers and a simulated cloud. All content is invented.

pub mod drive;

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

/// A folder, or a simulated Google Drive in the tests of `drive.rs`.
pub struct Cloud(Box<dyn Transport>);

impl Cloud {
    fn new(folder: &std::path::Path, server: Arc<TestClock>) -> Cloud {
        if env!("CARGO_CRATE_NAME") == "drive" {
            Cloud(Box::new(drive::simulated(server)))
        } else {
            Cloud(Box::new(FolderTransport::new(folder, server).unwrap()))
        }
    }

    /// Puts other content in place of a file, as no computer would.
    pub fn tamper(&self, kind: FileKind, name: &str, bytes: &[u8]) {
        self.remove(kind, name).unwrap();
        self.put(kind, name, bytes).unwrap();
    }

    pub fn names(&self, kind: FileKind) -> Vec<String> {
        let mut names = self.list(kind).unwrap();
        names.sort();
        names
    }
}

impl Transport for Cloud {
    fn server_time(&self) -> Result<i64> {
        self.0.server_time()
    }
    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        self.0.list(kind)
    }
    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        self.0.has(kind, name)
    }
    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        self.0.get(kind, name)
    }
    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        self.0.put(kind, name, bytes)
    }
    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        self.0.remove(kind, name)
    }
}

pub struct Setup {
    pub dir: TempDir,
    pub server: Arc<TestClock>,
    pub pc_clock: Arc<TestClock>,
    pub mac_clock: Arc<TestClock>,
    pub cloud: Cloud,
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
        cloud: Cloud::new(&dir.path().join("cloud"), server.clone()),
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
            relief: None,
            coast: None,
            size: None,
            pin_size: 100,
            styles: None,
            painted: None,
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
            | Body::PoliticalMap { visibility, .. }
            | Body::Picture { visibility, .. }
            | Body::Pin { visibility, .. }
            | Body::Road { visibility, .. } => *visibility = Visibility::Open,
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
    pub cloud: &'a Cloud,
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
    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        self.step(|| self.cloud.list(kind))
    }
    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        self.step(|| self.cloud.has(kind, name))
    }
    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        self.step(|| self.cloud.get(kind, name))
    }
    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        self.step(|| self.cloud.put(kind, name, bytes))
    }
    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        self.step(|| self.cloud.remove(kind, name))
    }
}

/// What a body of an earlier sample is meant to be now, where that is more than was saved.
pub fn as_now(version: u32, body: &mut serde_json::Value) {
    // Pins have a size since version 11. Until then all had the usual one.
    if version < 11 && body["kind"] == "pin" {
        body["size"] = 100.into();
    }
    // Before version 13 the user made each road.
    if version < 13 && body["kind"] == "road" {
        body["automatic"] = false.into();
    }
    // Maps have a size for all of their pins since version 14.
    if version < 14 && body["kind"] == "map" {
        body["pin_size"] = 100.into();
    }
    // Maps can have a look of their own in 3D since version 16.
    if version < 16 && body["kind"] == "map" {
        body["styles"] = serde_json::Value::Null;
    }
    // Parts of a map, roads and pins can have one since version 17.
    if version < 17 && body["kind"] == "map" {
        body["painted"] = serde_json::Value::Null;
    }
    if version < 17 && (body["kind"] == "road" || body["kind"] == "pin") {
        body["style"] = serde_json::Value::Null;
    }
    // A road can be shaped by hand since version 18.
    if version < 18 && body["kind"] == "road" {
        body["joints"] = serde_json::Value::Null;
    }
    // The name of a pin can be written over the map since version 27.
    if version < 27 && body["kind"] == "pin" {
        body["lettering"] = serde_json::Value::Null;
    }
    // A calendar has weekdays since version 21. The samples have no Turkish months.
    if version < 21 && body["kind"] == "calendar" {
        let days = [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
        ];
        body["week"] = serde_json::json!({ "days": days, "first": 0 });
    }
    // An event tells what wrote it down since version 29, and a line whether it was left out.
    if version < 29 && body["kind"] == "event" {
        body["source"] = serde_json::Value::Null;
    }
    if version < 29 && body["kind"] == "happening" {
        body["left_out"] = false.into();
    }
}
