//! Synchronizes by itself: when the application opens, shortly after the user
//! stops writing, and regularly while it is open. It has the database open a
//! second time, so writing never waits for the internet.

use crate::view::{QuestionView, question_view};
use serde::Serialize;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use world_builder_core::{Choice, DAY_MS, Error, Outcome, Question, Store, SystemClock, Transport};

/// How long things take. Tests are in more of a hurry.
#[derive(Clone, Copy)]
pub struct Pace {
    /// After the last change.
    pub quiet: Duration,
    /// Somebody who writes without a pause is not left out longer than this.
    pub longest_wait: Duration,
    /// To notice what the other computer sent.
    pub regular: Duration,
}

impl Default for Pace {
    fn default() -> Self {
        Pace {
            quiet: Duration::from_secs(5),
            longest_wait: Duration::from_secs(60),
            regular: Duration::from_secs(30),
        }
    }
}

/// Then the user is told.
const LONGEST_WITHOUT_BACKUP: i64 = 3 * DAY_MS;
const LONGEST_PAUSE: Duration = Duration::from_secs(300);

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    #[default]
    NotConnected,
    Working,
    Done,
    Offline,
    /// The user has to sign in to Google again.
    SignIn,
    /// Both computers changed; the user has to choose.
    Ask,
    WaitForOthers,
    UpdateRequired,
    CloudFull,
    Problem,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct State {
    pub phase: Phase,
    /// What went wrong, in the words of whoever refused.
    pub detail: String,
    pub last_done: Option<i64>,
    pub question: Option<QuestionView>,
    /// Grows whenever something from another computer was stored here.
    pub received: u64,
    /// Why there has been no full backup for days. Usually empty.
    pub backup_failed: String,
}

enum Wake {
    /// The user changed something.
    Changed,
    Now,
    /// Signed in or out.
    Connection,
    Answer(Choice),
    /// The application closes: sends what is left, then answers and ends.
    Finish(Sender<()>),
}

/// Gives the place to synchronize with, or nothing while there is none.
pub type Connect = Box<dyn Fn() -> Option<Box<dyn Transport>> + Send>;

#[derive(Clone)]
pub struct Background {
    wake: Sender<Wake>,
    state: Arc<Mutex<State>>,
}

impl Background {
    pub fn start(
        store: Store,
        connect: Connect,
        pace: Pace,
        tell: impl Fn(&State) + Send + 'static,
    ) -> Background {
        let (wake, wakes) = channel();
        let state = Arc::new(Mutex::new(State::default()));
        let worker = Worker {
            store,
            connect,
            pace,
            state: state.clone(),
            tell: Box::new(tell),
            question: None,
            failures: 0,
            failed_backups: 0,
            next_backup: Instant::now(),
        };
        std::thread::spawn(move || worker.run(&wakes));
        Background { wake, state }
    }

    pub fn state(&self) -> State {
        self.state.lock().map(|s| s.clone()).unwrap_or_default()
    }

    /// The thread ends only with the application, so nobody missing matters.
    fn send(&self, wake: Wake) {
        let _ = self.wake.send(wake);
    }

    pub fn changed(&self) {
        self.send(Wake::Changed);
    }
    pub fn now(&self) {
        self.send(Wake::Now);
    }
    pub fn connection_changed(&self) {
        self.send(Wake::Connection);
    }
    pub fn answer(&self, choice: Choice) {
        self.send(Wake::Answer(choice));
    }

    /// Sends what is left, but keeps the user waiting only this long. What is
    /// cut off goes on at the next start.
    pub fn finish(&self, at_most: Duration) {
        let (done, finished) = channel();
        self.send(Wake::Finish(done));
        let _ = finished.recv_timeout(at_most);
    }
}

struct Worker {
    store: Store,
    connect: Connect,
    pace: Pace,
    state: Arc<Mutex<State>>,
    tell: Box<dyn Fn(&State) + Send>,
    question: Option<Box<Question>>,
    /// In a row.
    failures: u32,
    /// The same for backups, which take a while and are not tried again at once.
    failed_backups: u32,
    next_backup: Instant,
}

impl Worker {
    fn run(mut self, wakes: &Receiver<Wake>) {
        let mut cloud = (self.connect)();
        let mut due = Instant::now();
        let mut waiting_since: Option<Instant> = None;
        loop {
            let now = Instant::now();
            let mut choice = None;
            match wakes.recv_timeout(due.saturating_duration_since(now)) {
                Ok(Wake::Changed) => {
                    let now = Instant::now();
                    let since = *waiting_since.get_or_insert(now);
                    // Offline, it is not tried again after every word.
                    if self.failures == 0 {
                        due = (now + self.pace.quiet).min(since + self.pace.longest_wait);
                    }
                    continue;
                }
                Ok(Wake::Now) | Err(RecvTimeoutError::Timeout) => {}
                Ok(Wake::Connection) => {
                    cloud = (self.connect)();
                    self.failures = 0;
                    self.question = None;
                }
                Ok(Wake::Answer(chosen)) => choice = Some(chosen),
                Ok(Wake::Finish(done)) => {
                    let unsent = self.store.sync_status().is_ok_and(|s| s.unsent > 0);
                    if let Some(cloud) = cloud.as_deref()
                        && unsent
                        && self.question.is_none()
                        && self.failures == 0
                    {
                        self.synchronize(cloud, None);
                    }
                    let _ = done.send(());
                    return;
                }
                Err(RecvTimeoutError::Disconnected) => return,
            }
            waiting_since = None;
            match cloud.as_deref() {
                Some(cloud) => self.synchronize(cloud, choice),
                None => self.show(|s| {
                    s.phase = Phase::NotConnected;
                    s.question = None;
                }),
            }
            world_builder_core::diag("synced");
            self.back_up(cloud.as_deref());
            world_builder_core::diag("backup");
            // The window leaves this to us. If it does not work, the next time will.
            let _ = self.store.bring_in_the_log();
            world_builder_core::diag("checkpoint");
            let pause = self.pace.regular * 2u32.pow(self.failures.min(8));
            due = Instant::now() + pause.min(LONGEST_PAUSE);
        }
    }

    fn show(&self, change: impl FnOnce(&mut State)) {
        let Ok(mut state) = self.state.lock() else {
            return;
        };
        let before = state.clone();
        change(&mut state);
        let after = state.clone();
        drop(state);
        if after != before {
            (self.tell)(&after);
        }
    }

    fn synchronize(&mut self, cloud: &dyn Transport, choice: Option<Choice>) {
        self.show(|s| s.phase = Phase::Working);
        let mut outcome = self.store.sync(cloud);
        // The user may have written more since the question was put; the choice
        // still holds, unless the other computer has sent something new.
        if let (Some(choice), Some(asked), Ok(Outcome::Ask(now))) =
            (choice, &self.question, &outcome)
            && asked.other == now.other
        {
            let now = now.clone();
            outcome = self.store.answer(cloud, &now, choice);
        }
        let answered = choice.is_some() && self.question.is_some();
        let (mut detail, mut question, mut received) = (String::new(), None, 0);
        let mut kept_question = None;
        let phase = match outcome {
            Ok(Outcome::Done { received: n, .. }) => {
                received = n;
                Phase::Done
            }
            Ok(Outcome::Ask(asked)) => match question_view(&self.store, &asked) {
                Ok(view) => {
                    question = Some(view);
                    kept_question = Some(asked);
                    Phase::Ask
                }
                Err(e) => {
                    detail = e.to_string();
                    Phase::Problem
                }
            },
            Ok(Outcome::WaitForOthers) => Phase::WaitForOthers,
            Err(e) => {
                detail = e.to_string();
                match e {
                    Error::Offline(_) => Phase::Offline,
                    Error::SignIn => Phase::SignIn,
                    Error::CloudFull => Phase::CloudFull,
                    Error::UpdateRequired { .. } => Phase::UpdateRequired,
                    _ => Phase::Problem,
                }
            }
        };
        self.failures = match phase {
            Phase::Done | Phase::Ask | Phase::WaitForOthers => 0,
            _ => self.failures + 1,
        };
        self.question = kept_question;
        self.show(|s| {
            if phase == Phase::Done {
                s.last_done = Some(now_ms());
            }
            s.phase = phase;
            s.detail = detail;
            s.question = question;
            if received > 0 || answered {
                s.received += 1;
            }
        });
    }

    /// One full backup a day. If the user writes just then, it does not agree
    /// with what is there and is made a little later.
    fn back_up(&mut self, cloud: Option<&dyn Transport>) {
        let made = self.store.latest_full_backup().ok().flatten();
        let made = made.and_then(|p| {
            let name = p.file_name()?.to_str()?;
            name.split_once('-')?.1.parse::<i64>().ok()
        });
        let is_empty = self.store.all("world").is_ok_and(|w| w.is_empty());
        if is_empty || made.is_some_and(|at| now_ms() - at <= DAY_MS) {
            return self.show(|s| s.backup_failed.clear());
        }
        if Instant::now() < self.next_backup {
            return;
        }
        let mut result = self.store.full_backup();
        if result.is_err() && self.store.mend_images(cloud).is_ok() {
            result = self.store.full_backup();
        }
        match result {
            Ok(_) => {
                self.failed_backups = 0;
                self.show(|s| s.backup_failed.clear());
            }
            Err(e) => {
                self.failed_backups += 1;
                let pause = self.pace.regular * 2u32.pow(self.failed_backups.min(7));
                self.next_backup = Instant::now() + pause;
                let is_old = made.is_none_or(|at| now_ms() - at > LONGEST_WITHOUT_BACKUP);
                if is_old && self.failed_backups > 3 {
                    self.show(|s| s.backup_failed = e.to_string());
                }
            }
        }
    }
}

fn now_ms() -> i64 {
    use world_builder_core::Clock;
    SystemClock.now()
}

#[cfg(test)]
mod tests;
