//! Question 2: both computers changed something while offline.

mod common;
use common::*;
use std::collections::BTreeMap;
use world_builder_core::*;

/// Both computers have a page with two sections; then both go offline.
fn page() -> (Setup, String, String, String) {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    let about = s.pc.add_section(&town, "Description", "Original.").unwrap();
    let trade = s.pc.add_section(&town, "Trade", "Salt.").unwrap();
    s.sync_both();
    s.pass(HOUR);
    (s, town, about, trade)
}

/// The PC writes first, the Mac ten minutes later, in the same section. The
/// Mac also adds a section, the PC changes another one.
fn conflict() -> (Setup, String, String, String) {
    let (mut s, town, about, trade) = page();
    s.pc.set_text(&about, "PC text.").unwrap();
    s.pc.set_text(&trade, "Salt and silver.").unwrap();
    s.pass(10 * MINUTE);
    s.mac.set_text(&about, "Mac text.").unwrap();
    s.mac.add_section(&town, "People", "Fishers.").unwrap();
    s.pass(MINUTE);
    (s, town, about, trade)
}

#[test]
fn one_sided_changes_ask_nothing() {
    let (mut s, _, about, _) = page();
    s.pc.set_text(&about, "Only the PC wrote.").unwrap();
    s.pass(40 * DAY_MS);
    s.sync_both();
    assert_eq!(s.mac.text(&about).unwrap(), "Only the PC wrote.");
}

#[test]
fn the_question_shows_devices_and_dates_and_changes_nothing() {
    let (mut s, _, about, _) = conflict();
    done(s.pc.sync(&s.cloud));
    let before = s.mac.content().unwrap();
    let q = asked(s.mac.sync(&s.cloud));
    assert_eq!(q.this.device_name, "MacBook");
    assert_eq!(q.this.last_update, START + HOUR + 10 * MINUTE);
    assert_eq!(q.other.device_name, "Windows PC");
    assert!((q.other.last_update - (START + HOUR)).abs() < 10);
    assert_eq!((q.this.changed_items, q.other.changed_items), (2, 2));
    assert_eq!(q.changed_on_both, vec![about]);
    assert_eq!(s.mac.content().unwrap(), before);
}

#[test]
fn merging_keeps_both_additions_and_the_newest_text() {
    let (mut s, town, about, trade) = conflict();
    done(s.pc.sync(&s.cloud));
    let q = asked(s.mac.sync(&s.cloud));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(s.pc.text(&about).unwrap(), "Mac text.");
    assert_eq!(s.pc.text(&trade).unwrap(), "Salt and silver.");
    assert_eq!(s.pc.children("section", &town).unwrap().len(), 3);
    // The text that lost is still in the history, on both.
    for store in [&s.pc, &s.mac] {
        let old = store.history(&about).unwrap();
        assert!(old.iter().any(|v| text_of(&v.body) == "PC text."));
    }
}

#[test]
fn the_newest_text_wins_also_when_the_other_computer_has_it() {
    let (mut s, _, about, _) = conflict();
    done(s.mac.sync(&s.cloud));
    let q = asked(s.pc.sync(&s.cloud));
    done(s.pc.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(s.pc.text(&about).unwrap(), "Mac text.");
}

#[test]
fn continuing_with_one_computer_gives_exactly_its_version() {
    for choice in [Choice::ThisComputer, Choice::OtherComputer] {
        let (mut s, ..) = conflict();
        let live = |store: &Store| {
            let mut content = store.content().unwrap();
            content.retain(|(_, _, deleted)| !deleted);
            content
        };
        let (pc, mac) = (live(&s.pc), live(&s.mac));
        done(s.pc.sync(&s.cloud));
        let q = asked(s.mac.sync(&s.cloud));
        done(s.mac.answer(&s.cloud, &q, choice));
        s.sync_both();
        let expected = if choice == Choice::ThisComputer {
            &mac
        } else {
            &pc
        };
        assert_eq!(&live(&s.pc), expected);
    }
}

#[test]
fn the_version_not_chosen_can_be_restored() {
    for choice in [Choice::ThisComputer, Choice::OtherComputer, Choice::Merge] {
        for restore_this in [true, false] {
            let (mut s, _, about, trade) = conflict();
            done(s.pc.sync(&s.cloud));
            let q = asked(s.mac.sync(&s.cloud));
            done(s.mac.answer(&s.cloud, &q, choice));
            let (this, other) = s.mac.choice_backups().unwrap().unwrap();
            s.pass(MINUTE);
            s.mac
                .restore_backup(if restore_this { &this } else { &other })
                .unwrap();
            s.sync_both();
            let expected = if restore_this {
                ("Mac text.", "Salt.")
            } else {
                ("PC text.", "Salt and silver.")
            };
            assert_eq!(s.pc.text(&about).unwrap(), expected.0);
            assert_eq!(s.pc.text(&trade).unwrap(), expected.1);
        }
    }
}

#[test]
fn a_wrong_clock_cannot_make_old_text_win() {
    // The PC's clock runs three hours ahead or behind; the PC writes first.
    for wrong in [3 * HOUR, -3 * HOUR] {
        let (mut s, _, about, _) = page();
        s.pc_clock.pass(wrong);
        s.pc.set_text(&about, "Older.").unwrap();
        s.pass(10 * MINUTE);
        s.mac.set_text(&about, "Newer.").unwrap();
        done(s.pc.sync(&s.cloud));
        let q = asked(s.mac.sync(&s.cloud));
        assert!((q.other.last_update - (START + HOUR)).abs() < 1000);
        done(s.mac.answer(&s.cloud, &q, Choice::Merge));
        s.sync_both();
        assert_eq!(s.pc.text(&about).unwrap(), "Newer.");
    }
}

#[test]
fn a_record_deleted_here_and_edited_there_is_kept() {
    for edit_in_section in [true, false] {
        let (mut s, town, about, _) = page();
        s.mac.delete(&town).unwrap();
        s.pass(MINUTE);
        if edit_in_section {
            s.pc.set_text(&about, "Edited.").unwrap();
        } else {
            s.pc.add_section(&town, "New", "Added.").unwrap();
        }
        done(s.pc.sync(&s.cloud));
        let q = asked(s.mac.sync(&s.cloud));
        done(s.mac.answer(&s.cloud, &q, Choice::Merge));
        s.sync_both();
        assert!(s.pc.get(&town).is_ok(), "the record must come back");
    }
}

#[test]
fn a_deletion_nobody_objects_to_stays() {
    let (mut s, town, _, _) = page();
    let world = s.pc.all("world").unwrap()[0].id.clone();
    s.mac.delete(&town).unwrap();
    s.pc.add_record(&world, "Elsewhere").unwrap();
    done(s.pc.sync(&s.cloud));
    let q = asked(s.mac.sync(&s.cloud));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert!(s.pc.get(&town).is_err());
    assert_eq!(s.pc.all("record").unwrap().len(), 1);
    // And the trash still has it, with its sections.
    s.pc.restore_from_trash(&town).unwrap();
    assert_eq!(s.pc.children("section", &town).unwrap().len(), 2);
}

#[test]
fn both_syncing_at_the_same_moment_is_noticed() {
    // Each uploads before it could see the other's changes. Comparing only
    // unsent changes would miss this and lose one text silently.
    let (mut s, _, about, _) = conflict();
    let pc_view = s.dir.path().join("pc-view");
    let early = FolderTransport::new(&pc_view, s.server.clone()).unwrap();
    for f in std::fs::read_dir(s.dir.path().join("cloud/batches")).unwrap() {
        let f = f.unwrap();
        std::fs::copy(f.path(), pc_view.join("batches").join(f.file_name())).unwrap();
    }
    done(s.pc.sync(&early));
    done(s.mac.sync(&s.cloud));
    for f in std::fs::read_dir(pc_view.join("batches")).unwrap() {
        let f = f.unwrap();
        std::fs::copy(
            f.path(),
            s.dir.path().join("cloud/batches").join(f.file_name()),
        )
        .unwrap();
    }
    // Both ask. The answer given on one settles it for the other.
    asked(s.pc.sync(&s.cloud));
    let q = asked(s.mac.sync(&s.cloud));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    done(s.pc.sync(&s.cloud));
    s.sync_both();
    assert_eq!(s.pc.text(&about).unwrap(), "Mac text.");
}

#[test]
fn the_same_edit_on_both_asks_nothing() {
    let (mut s, _, about, _) = page();
    s.pc.set_text(&about, "Same.").unwrap();
    s.mac.set_text(&about, "Same.").unwrap();
    s.sync_both();
}

#[test]
fn an_answer_to_an_outdated_question_is_asked_again() {
    let (mut s, _, about, _) = conflict();
    done(s.pc.sync(&s.cloud));
    let q = asked(s.mac.sync(&s.cloud));
    s.pass(MINUTE);
    s.pc.set_text(&about, "PC text, second thought.").unwrap();
    done(s.pc.sync(&s.cloud));
    let q = asked(s.mac.answer(&s.cloud, &q, Choice::Merge));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(s.pc.text(&about).unwrap(), "PC text, second thought.");
}

#[test]
fn going_back_to_an_earlier_version_reaches_the_other_computer() {
    let (mut s, _, about, _) = page();
    s.pc.set_text(&about, "Second.").unwrap();
    let first = s.pc.history(&about).unwrap().pop().unwrap();
    s.pc.go_back_to(&first).unwrap();
    s.sync_both();
    assert_eq!(s.mac.text(&about).unwrap(), "Original.");
}

#[test]
fn history_is_kept_30_days_but_never_what_the_other_computer_still_needs() {
    let (mut s, _, about, trade) = page();
    for i in 0..5 {
        s.pc.set_text(&about, &format!("Day {i}")).unwrap();
        s.pass(DAY_MS);
        done(s.pc.sync(&s.cloud));
    }
    // The Mac stays off for 60 days, with an unsent change on it.
    s.mac.set_text(&trade, "Salt and amber.").unwrap();
    s.pass(60 * DAY_MS);
    done(s.pc.sync(&s.cloud));
    let q = asked(s.mac.sync(&s.cloud));
    done(s.mac.answer(&s.cloud, &q, Choice::Merge));
    s.sync_both();
    assert_eq!(s.pc.text(&about).unwrap(), "Day 4");
    assert_eq!(s.pc.text(&trade).unwrap(), "Salt and amber.");
    // Now both have everything, and the old versions are gone.
    s.pass(DAY_MS);
    s.sync_both();
    assert_eq!(s.pc.forget_old_history().unwrap(), 0);
    s.pc_clock.pass(-61 * DAY_MS); // look with a clock that would show them
    assert_eq!(s.pc.history(&about).unwrap().len(), 1);
}

/// Random work on both computers, with random choices and a cloud that shows
/// new files late, so that both often upload without knowing of each other.
/// After everything is settled both must be equal, and a merge must take each
/// item from the side the rules name.
#[test]
fn random_work_always_ends_equal() {
    // The rules do not depend on the system, and files are slow on the others.
    let runs = if cfg!(target_os = "linux") { 200 } else { 60 };
    // Four parts at a time, because each works with real files.
    std::thread::scope(|scope| {
        for part in 0..4 {
            scope.spawn(move || (part..runs).step_by(4).for_each(random_work));
        }
    });
}

fn random_work(seed: u64) {
    let mut rng = fastrand::Rng::with_seed(seed);
    let mut s = setup();
    s.pc.do_not_wait_for_disk().unwrap();
    s.mac.do_not_wait_for_disk().unwrap();
    // Half of them also shorten the folder all the time.
    if seed.is_multiple_of(2) {
        s.pc.shorten_at(2);
        s.mac.shorten_at(3);
    }
    let world = s.pc.add_world("Sample World").unwrap();
    let mut sections = vec![];
    for r in 0..3 {
        let record = s.pc.add_record(&world, &format!("Record {r}")).unwrap();
        for _ in 0..2 {
            sections.push(s.pc.add_section(&record, "Text", "start").unwrap());
        }
    }
    s.sync_both();
    for step in 0..40 {
        s.pass(MINUTE);
        let store = if rng.bool() { &mut s.pc } else { &mut s.mac };
        let section = &sections[rng.usize(..sections.len())];
        match rng.u8(..10) {
            0..4 => {
                let text = format!("text {step}");
                if let Ok(item) = store.get(section) {
                    let body = with_text(item.body, &text);
                    if rng.bool() {
                        store.put(section, &body).unwrap();
                    } else {
                        store.put_while_typing(section, &body).unwrap();
                    }
                }
            }
            4 => {
                let _ = store.delete(section);
            }
            5 => {
                if let Some(r) = store.all("record").unwrap().first() {
                    store.delete(&r.id).unwrap();
                }
            }
            6 => {
                let r = store.add_record(&world, &format!("New {step}")).unwrap();
                store.add_section(&r, "Text", "new text").unwrap();
            }
            _ => {
                let late = Late {
                    cloud: &s.cloud,
                    hide: rng.bool(),
                };
                if let Outcome::Ask(q) = store.sync(&late).unwrap() {
                    let choices = [Choice::Merge, Choice::ThisComputer, Choice::OtherComputer];
                    store.answer(&late, &q, choices[rng.usize(..3)]).unwrap();
                }
            }
        }
    }

    merge_and_check(&mut s.pc, &s.mac, &s.cloud, seed);
    merge_and_check(&mut s.mac, &s.pc, &s.cloud, seed);
    s.sync_both();
    assert_search_matches(&s);

    let third = s.dir.path().join("third");
    let mut third = Store::open(&third, "Third", s.pc_clock.clone()).unwrap();
    third.do_not_wait_for_disk().unwrap();
    done(third.sync(&s.cloud));
    assert_eq!(
        third.content().unwrap(),
        s.pc.content().unwrap(),
        "seed {seed}: a new computer differs"
    );
}

fn merge_and_check(store: &mut Store, other: &Store, cloud: &Cloud, seed: u64) {
    let Outcome::Ask(q) = store.sync(cloud).unwrap() else {
        return;
    };
    let before: BTreeMap<_, _> = store
        .content()
        .unwrap()
        .into_iter()
        .map(|(id, ..)| (id.clone(), store.get_any(&id).unwrap().unwrap()))
        .collect();
    let nothing_unsent_there = other.sync_status().unwrap().unsent == 0;
    done(store.answer(cloud, &q, Choice::Merge));
    if !nothing_unsent_there {
        return; // The other side has more than the question covered.
    }
    for (id, mine) in &before {
        let theirs = other.get_any(id).unwrap();
        let result = store.get_any(id).unwrap().unwrap();
        let Some(theirs) = theirs else {
            assert_eq!(result.body, mine.body, "seed {seed}: own item changed");
            continue;
        };
        if !q.changed_on_both.contains(id) {
            continue;
        }
        let expected = match (mine.deleted, theirs.deleted) {
            (true, false) => &theirs,
            (false, true) => mine,
            _ if mine.at > theirs.at => mine,
            _ => &theirs,
        };
        assert_eq!(result.body, expected.body, "seed {seed}: wrong side won");
        assert!(
            expected.deleted || !result.deleted,
            "seed {seed}: {id} lost"
        );
    }
}

/// A cloud that may not list the newest file of each computer yet.
struct Late<'a> {
    cloud: &'a Cloud,
    hide: bool,
}

impl Transport for Late<'_> {
    fn server_time(&self) -> Result<i64> {
        self.cloud.server_time()
    }
    fn list(&self, kind: FileKind) -> Result<Vec<String>> {
        let mut all = self.cloud.names(kind);
        if self.hide && kind == FileKind::Batch {
            let number = |name: &str| name.split_once('_').unwrap().1.parse::<i64>().unwrap();
            let complete = all.clone();
            all.retain(|name| {
                let mut others = complete.iter().filter(|o| o[..36] == name[..36]);
                others.any(|o| number(o) > number(name))
            });
        }
        Ok(all)
    }
    fn has(&self, kind: FileKind, name: &str) -> Result<bool> {
        self.cloud.has(kind, name)
    }
    fn get(&self, kind: FileKind, name: &str) -> Result<Vec<u8>> {
        self.cloud.get(kind, name)
    }
    fn put(&self, kind: FileKind, name: &str, bytes: &[u8]) -> Result<()> {
        self.cloud.put(kind, name, bytes)
    }
    fn remove(&self, kind: FileKind, name: &str) -> Result<()> {
        self.cloud.remove(kind, name)
    }
}

/// The search index must follow what synchronization writes.
fn assert_search_matches(s: &Setup) {
    let world = s.pc.all("world").unwrap()[0].id.clone();
    let find = |store: &Store| {
        let view = store.view(Scope::World(&world), Viewer::Owner).unwrap();
        let hits = view.search("text", 1000).unwrap();
        let mut ids: Vec<_> = hits.into_iter().filter_map(|h| h.item).collect();
        ids.sort();
        ids
    };
    // Every section has "text" in its title; those of deleted records are out.
    let mut there: Vec<_> = s.pc.all("section").unwrap();
    there.retain(|section| s.pc.get(section.body.refs()[0].0).is_ok());
    let mut there: Vec<_> = there.into_iter().map(|section| section.id).collect();
    there.sort();
    assert_eq!(find(&s.pc), there);
    assert_eq!(find(&s.mac), there);
}
