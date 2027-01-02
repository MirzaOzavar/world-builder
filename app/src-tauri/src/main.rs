//! The application's window over the data core.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod background;
mod campaigns;
mod combats;
mod data;
mod details;
mod google;
mod map_names;
mod match_maps;
mod page;
mod paper;
mod player_pages;
mod sample;
mod sessions;
mod small;
mod tables;
mod timeline;
mod update;
mod view;

use background::{Background, Connect, Pace, State as SyncState};
use data::Data;
use details::Details;
use google::{Account, Addresses, Google, Link, Vault};
use map_names::Written;
use player_pages::PlayerPages;
use serde::{Deserialize, Serialize};
use small::SmallImages;
use std::collections::BTreeMap;
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::http::{Response, StatusCode};
use tauri::ipc::{InvokeBody, Request};
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, RunEvent, State, WebviewWindow, WindowEvent,
};
use update::{Check, Updates};
use view::{Found, Named, Overview, PageView, Sent, TieView};
use world_builder_core::{
    Approved, Arrival, Audience, Body, CampaignMode, Choice, Chosen, Compared, Content, Depends,
    Draft, DriveTransport, Error, FieldKind, Filed, FolderTransport, Heading, Home, Id, Joined,
    Lettering, Month, NewRoad, Offers, Outcome, Passed, Period, PinOpens, PlayerCopy, Progress,
    Recovered, RoadChanges, Scope, Source, Steps, Store, SystemClock, Today, Transport, Truth,
    Viewer, Visibility, Wanted, Week, When, WordFinds, WordList, WordListPage, Writing,
    Written as Changed, new_section,
};

type Answer<T> = Result<T, String>;

/// What the user sees. Names of places keep the earlier one (see `names/README.md`).
const NAME: &str = "Eä the World Builder";
const LONGEST_FAREWELL: Duration = Duration::from_secs(8);

struct App {
    data: Data,
    /// The last two records that were made one, for undoing it.
    joined: Mutex<Option<Joined>>,
    /// What the last replacing of words changed, for undoing it.
    replaced: Mutex<Option<Joined>>,
    /// What can be taken back with Ctrl+Z, whatever it is.
    steps: Mutex<Steps>,
    background: Background,
    google: Arc<Google>,
    updates: Updates,
    /// Set if the data was damaged when the application started.
    recovered: Option<Recovered>,
    closing: AtomicBool,
    /// Whether the names on a map are being read. Only one is read at a time.
    reading: AtomicBool,
    small: SmallImages,
    player_pages: PlayerPages,
    /// Set in the self-test: the folder in place of the cloud and computers.
    self_test: Option<PathBuf>,
}

impl App {
    fn open(handle: &AppHandle, self_test: Option<PathBuf>) -> Result<App, Error> {
        let dir = match &self_test {
            Some(dir) => dir.join("this"),
            None => {
                let dir = handle.path().app_local_data_dir();
                dir.map_err(|e| Error::NotFound(e.to_string()))?
                    .join("data")
            }
        };
        let name = device_name();
        let open = || Store::open(&dir, &name, Arc::new(SystemClock));
        let (store, recovered) = Store::open_or_recover(&dir, &name, Arc::new(SystemClock))?;
        let vault = match &self_test {
            Some(dir) => Vault::File(dir.join("sign-in.json")),
            None => Vault::System,
        };
        let google = Arc::new(Google::new(Addresses::default(), vault));
        let (connect, pace): (Connect, Pace) = match &self_test {
            Some(dir) => {
                let hurry = Pace {
                    quiet: Duration::from_millis(300),
                    longest_wait: Duration::from_secs(2),
                    regular: Duration::from_secs(1),
                };
                let dir = dir.clone();
                (Box::new(move || Some(Box::new(folder(&dir).ok()?))), hurry)
            }
            None => {
                let google = google.clone();
                let connect = move || {
                    let drive = || Box::new(DriveTransport::new(Link(google.clone())));
                    let there = google.account().signed_in;
                    there.then(|| drive() as Box<dyn Transport>)
                };
                (Box::new(connect), Pace::default())
            }
        };
        let window = handle.clone();
        let background = Background::start(open()?, connect, pace, move |state| {
            // Without a window there is nobody to tell.
            let _ = window.emit("sync", state);
        });
        // Only a test may put another server in the place of GitHub.
        let address = std::env::var("UPDATE_TEST")
            .ok()
            .filter(|_| self_test.is_some());
        let updates = Updates::new(address.unwrap_or(update::GITHUB.into()), &dir);
        if self_test.is_some() && std::env::var_os("UPDATE_TEST").is_some() {
            let kept = google.keep_update_token(Some("for the test".into()));
            kept.map_err(Error::NotAllowed)?;
        }
        let cache = match &self_test {
            Some(dir) => dir.clone(),
            None => {
                let dir = handle.path().app_cache_dir();
                dir.map_err(|e| Error::NotFound(e.to_string()))?
            }
        };
        let pages = handle.clone();
        let page = move |path: &str| player_page(&pages, path);
        Ok(App {
            small: SmallImages::new(cache.join("small")),
            player_pages: PlayerPages::new(cache.join("player-pages"), Box::new(page)),
            updates,
            recovered,
            data: Data::new(store, open()?)?,
            joined: Mutex::new(None),
            replaced: Mutex::new(None),
            steps: Mutex::new(Steps::default()),
            background,
            google,
            closing: AtomicBool::new(false),
            reading: AtomicBool::new(false),
            self_test,
        })
    }
}

/// A file of the page for players, which is built into the application.
fn player_page(handle: &AppHandle, path: &str) -> Option<(Vec<u8>, String)> {
    let path = format!("/player/{path}");
    let all = handle.asset_resolver();
    // What is not there would give the window itself.
    if !all.iter().any(|(known, _)| *known == *path) {
        return None;
    }
    let file = all.get(path)?;
    Some((file.bytes, file.mime_type))
}

fn folder(dir: &Path) -> Result<FolderTransport, Error> {
    FolderTransport::new(&dir.join("cloud"), Arc::new(SystemClock))
}

/// The name the user gave this computer. The choice screen shows it.
fn device_name() -> String {
    let name = if cfg!(target_os = "macos") {
        let answer = std::process::Command::new("scutil")
            .args(["--get", "ComputerName"])
            .output();
        answer
            .ok()
            .and_then(|a| String::from_utf8(a.stdout).ok())
            .unwrap_or_default()
    } else {
        std::env::var("COMPUTERNAME").unwrap_or_default()
    };
    match name.trim() {
        "" if cfg!(target_os = "macos") => "Mac".into(),
        "" => "PC".into(),
        name => name.into(),
    }
}

fn read<T>(app: &App, work: impl FnOnce(&Store) -> Result<T, Error>) -> Answer<T> {
    app.data.read(work).map_err(|e| e.to_string())
}

/// Changes something, and lets the synchronization know. It is one step that the user can
/// take back.
fn write<T>(app: &App, work: impl FnOnce(&mut Store) -> Result<T, Error>) -> Answer<T> {
    write_and(app, work, |steps, s, written| steps.record(s, written))
}

/// The same for what the user did not ask for, and would not know how to take back.
fn write_unasked<T>(app: &App, work: impl FnOnce(&mut Store) -> Result<T, Error>) -> Answer<T> {
    write_and(app, work, |steps, _, written| {
        steps.pass_over(&written);
        Ok(())
    })
}

fn write_and<T>(
    app: &App,
    work: impl FnOnce(&mut Store) -> Result<T, Error>,
    then: impl FnOnce(&mut Steps, &Store, Changed) -> Result<(), Error>,
) -> Answer<T> {
    with_steps(app, |s, steps| {
        let (result, written) = s.watched(work)?;
        then(steps, s, written)?;
        Ok(result)
    })
}

/// The data comes first, here and everywhere, so that nobody waits for the other.
fn with_steps<T>(
    app: &App,
    work: impl FnOnce(&mut Store, &mut Steps) -> Result<T, Error>,
) -> Answer<T> {
    let all = |s: &mut Store| {
        let steps = app.steps.lock();
        let mut steps = steps.map_err(|e| Error::NotAllowed(e.to_string()))?;
        work(s, &mut steps)
    };
    let result = app.data.write(all).map_err(|e| e.to_string())?;
    app.background.changed();
    Ok(result)
}

// ---- taking back -----------------------------------------------------------------

/// Takes back what was changed last in the open world or its campaigns, or with `again`
/// does what was taken back. Nothing if there is nothing.
#[tauri::command(async)]
fn take_back(app: State<App>, place: Id, again: bool) -> Answer<Option<view::MovedView>> {
    with_steps(&app, |s, steps| {
        let world = world_of(s, &place)?;
        let moved = match again {
            false => steps.undo(s, &world)?,
            true => steps.redo(s, &world)?,
        };
        moved.map(|m| view::moved(s, &place, m)).transpose()
    })
}

/// A place in the list of steps, for the two commands after this one.
#[tauri::command(async)]
fn steps_now(app: State<App>) -> Answer<u64> {
    Ok(app.steps.lock().map_err(|e| e.to_string())?.now())
}

/// Makes one step of those since then that changed only such kinds of items, or of all.
#[tauri::command(async)]
fn join_steps(app: State<App>, from: u64, kinds: Vec<String>) -> Answer<()> {
    let mut steps = app.steps.lock().map_err(|e| e.to_string())?;
    steps.join(from, &kinds);
    Ok(())
}

/// What was written since then took something back.
#[tauri::command(async)]
fn steps_taken_back(app: State<App>, from: u64) -> Answer<()> {
    app.data
        .write(|s| {
            let steps = app.steps.lock();
            let mut steps = steps.map_err(|e| Error::NotAllowed(e.to_string()))?;
            steps.taken_back(s, from)
        })
        .map_err(|e| e.to_string())
}

// ---- new versions ----------------------------------------------------------------

#[tauri::command(async)]
fn check_for_update(app: State<App>, handle: AppHandle) -> Check {
    let own = handle.package_info().version.to_string();
    let token = app.google.update_token();
    app.updates.check(token.as_deref(), &own)
}

/// Ends the application when the new version is in its place.
#[tauri::command(async)]
fn install_update(app: State<App>, handle: AppHandle, again: bool) -> Answer<()> {
    if again {
        app.updates.forget_failure();
    }
    let token = app.google.update_token().ok_or("there is no token")?;
    app.updates.install(&token, tell_progress(&handle))?;
    app.background.finish(LONGEST_FAREWELL);
    handle.exit(0);
    Ok(())
}

/// Opens the installer of the newest version, for when the application cannot
/// replace itself, and ends it, because a running one cannot be replaced.
#[tauri::command(async)]
fn open_installer(app: State<App>, handle: AppHandle) -> Answer<()> {
    let token = app.google.update_token().ok_or("there is no token")?;
    let installer = app.updates.installer(&token, tell_progress(&handle))?;
    open::that_detached(installer).map_err(|e| e.to_string())?;
    app.updates.forget_failure();
    app.background.finish(LONGEST_FAREWELL);
    handle.exit(0);
    Ok(())
}

fn tell_progress(handle: &AppHandle) -> impl Fn(u8) {
    let told = AtomicU8::new(0);
    move |percent| {
        if told.swap(percent, Ordering::SeqCst) != percent {
            let _ = handle.emit("update-progress", percent);
        }
    }
}

/// The window is not made for less, in points of the screen.
const LEAST_ROOM: (f64, f64) = (800.0, 560.0);

/// Shows everything in the window larger or smaller, but only so large that what needs
/// room still has it.
#[tauri::command(async)]
fn set_zoom(window: WebviewWindow, percent: u16) -> Answer<()> {
    let told = |e: tauri::Error| e.to_string();
    let scale = window.scale_factor().map_err(told)?;
    let size = window.inner_size().map_err(told)?.to_logical(scale);
    window
        .set_zoom(zoom_for(f64::from(percent) / 100.0, size))
        .map_err(told)
}

fn zoom_for(wanted: f64, room: LogicalSize<f64>) -> f64 {
    let fits = (room.width / LEAST_ROOM.0).min(room.height / LEAST_ROOM.1);
    wanted.clamp(0.8, 1.5).min(fits.max(1.0))
}

/// Opens the page on GitHub where the token is made.
#[tauri::command(async)]
fn open_token_page() -> Answer<()> {
    open::that_detached(update::token_page(&device_name())).map_err(|e| e.to_string())
}

/// Keeps the token if it works.
#[tauri::command(async)]
fn save_update_token(app: State<App>, handle: AppHandle, token: String) -> Answer<Check> {
    let own = handle.package_info().version.to_string();
    let check = app.updates.check(Some(token.trim()), &own);
    if !matches!(check, Check::AccessRefused | Check::Offline(_)) {
        app.google.keep_update_token(Some(token.trim().into()))?;
    }
    Ok(check)
}

// ---- starting and Google --------------------------------------------------------

#[derive(Serialize)]
struct Start {
    worlds: Vec<view::WorldView>,
    deleted_worlds: Vec<Named>,
    google: Account,
    sync: SyncState,
    self_test: bool,
    version: String,
    recovered: Option<RecoveredView>,
}

/// The data was damaged and a backup took its place.
#[derive(Serialize)]
struct RecoveredView {
    backup: Option<i64>,
    kept_in: String,
}

#[tauri::command(async)]
fn start(app: State<App>, handle: AppHandle) -> Answer<Start> {
    Ok(Start {
        worlds: read(&app, view::worlds)?,
        deleted_worlds: read(&app, view::deleted_worlds)?,
        google: app.google.account(),
        sync: app.background.state(),
        // The test of an update goes the way of a usual start.
        self_test: app.self_test.is_some() && std::env::var_os("UPDATE_TEST").is_none(),
        version: handle.package_info().version.to_string(),
        recovered: app.recovered.as_ref().map(|r| RecoveredView {
            backup: r.backup,
            kept_in: r.kept_in.display().to_string(),
        }),
    })
}

#[tauri::command(async)]
fn create_world(app: State<App>, name: String) -> Answer<Id> {
    write(&app, |s| s.create_world(&name))
}

/// Adds the world in a file that the user chose.
#[tauri::command(async)]
fn add_world_from_file(app: State<App>, request: Request) -> Answer<Id> {
    match request.body() {
        InvokeBody::Raw(file) => write(&app, |s| s.add_worlds(file)),
        InvokeBody::Json(_) => Err("the file did not arrive".into()),
    }
}

/// Adds the campaign in a file that the user chose to its world.
#[tauri::command(async)]
fn add_campaign_from_file(app: State<App>, request: Request) -> Answer<Id> {
    match request.body() {
        InvokeBody::Raw(file) => write(&app, |s| s.add_campaign(file)),
        InvokeBody::Json(_) => Err("the file did not arrive".into()),
    }
}

/// Adds the maps in a file that the user chose, with their pins, to a world.
#[tauri::command(async)]
fn add_maps_from_file(app: State<App>, request: Request) -> Answer<Id> {
    let world = sent_name(&request, "world")?;
    match request.body() {
        InvokeBody::Raw(file) => write(&app, |s| s.add_maps(&world, file)),
        InvokeBody::Json(_) => Err("the file did not arrive".into()),
    }
}

/// Adds what was read out of files from elsewhere to a world or campaign, or to a
/// new world with the given name, and tells where it is.
#[tauri::command(async)]
fn add_draft(app: State<App>, place: Option<Id>, name: String, draft: Draft) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let place = match place {
                Some(place) => place,
                None => s.create_world(name.trim())?,
            };
            s.add_draft(s.scope_of(&place)?, &draft)?;
            Ok(place)
        })
    })
}

/// Puts records in the trash, all at once, such as those that were just added.
#[tauri::command(async)]
fn delete_records(app: State<App>, records: Vec<Id>) -> Answer<()> {
    write(&app, |s| {
        s.atomically(|s| records.iter().try_for_each(|id| s.delete(id)))
    })
}

/// Deletes a world or campaign. Everything in it is kept and comes back with it.
#[tauri::command(async)]
fn delete_place(app: State<App>, id: Id) -> Answer<()> {
    write(&app, |s| {
        s.scope_of(&id)?;
        s.delete(&id)
    })
}

/// For the question before [`delete_place`].
#[tauri::command(async)]
fn goes_with(app: State<App>, id: Id) -> Answer<view::GoesWith> {
    read(&app, |s| view::goes_with(s, &id))
}

#[tauri::command(async)]
fn rename_world(app: State<App>, id: Id, name: String) -> Answer<()> {
    write(&app, |s| match s.get(&id)?.body {
        Body::World { .. } => {
            let name = name.trim().into();
            s.put(&id, &Body::World { name })
        }
        _ => Err(Error::NotFound(id)),
    })
}

/// Takes the file from Google, if one is given, and signs in with the browser.
#[tauri::command(async)]
fn sign_in(app: State<App>, file: Option<String>) -> Answer<Account> {
    if let Some(file) = file {
        app.google.register(&file)?;
    }
    app.google
        .sign_in(|address| open::that_detached(address).map_err(|e| e.to_string()))?;
    app.background.connection_changed();
    Ok(app.google.account())
}

#[tauri::command(async)]
fn cancel_sign_in(app: State<App>) {
    app.google.cancel();
}

#[tauri::command(async)]
fn sign_out(app: State<App>) -> Answer<Account> {
    app.google.sign_out()?;
    app.background.connection_changed();
    Ok(app.google.account())
}

// ---- reading and writing ----------------------------------------------------------

#[tauri::command(async)]
fn overview(app: State<App>, place: Id, seen: Option<String>) -> Answer<Option<Overview>> {
    read(&app, |s| {
        let (others, own) = s.revision()?;
        let revision = format!("{place} {others} {own}");
        if seen.as_ref() == Some(&revision) {
            return Ok(None);
        }
        view::overview(s, &place, revision).map(Some)
    })
}

/// The small part of the overview that every saved word changes.
#[tauri::command(async)]
fn sent(app: State<App>) -> Answer<Sent> {
    read(&app, view::sent)
}

#[tauri::command(async)]
fn page(
    app: State<App>,
    place: Id,
    record: Id,
    for_players: bool,
    player: Option<Id>,
) -> Answer<PageView> {
    read(&app, |s| {
        view::page(
            s,
            &s.view(s.scope_of(&place)?, viewer(for_players, player.as_deref()))?,
            &record,
        )
    })
}

/// Without a player it is what every one of them sees.
fn viewer(for_players: bool, player: Option<&str>) -> Viewer<'_> {
    match (for_players, player) {
        (false, _) => Viewer::Owner,
        (true, None) => Viewer::Player,
        (true, Some(player)) => Viewer::One(player),
    }
}

/// Who may see something, as the window says it.
#[derive(Deserialize)]
struct Seen {
    open: bool,
    /// Only these, if it is not open to all.
    #[serde(default)]
    players: Vec<Id>,
}

impl From<Seen> for Audience {
    fn from(seen: Seen) -> Audience {
        match seen.open {
            true => Audience::Everyone,
            false => Audience::Only(seen.players),
        }
    }
}

/// The world that is open, or that of the open campaign.
fn world_of(s: &Store, place: &str) -> Result<Id, Error> {
    let view = s.view(s.scope_of(place)?, Viewer::Owner)?;
    Ok(view.world().into())
}

/// An item as the open world or campaign shows it.
fn seen(s: &Store, scope: Scope, id: &str) -> Result<Body, Error> {
    let shown = s.view(scope, Viewer::Owner)?.item(id)?;
    Ok(shown.ok_or(Error::NotFound(id.into()))?.body)
}

/// Changes an item from the open world or campaign. `with` answers whether it is
/// the right kind of item.
fn change(
    s: &mut Store,
    scope: Scope,
    id: &str,
    with: impl FnOnce(&mut Body) -> bool,
) -> Result<(), Error> {
    let seen = seen(s, scope, id)?;
    let mut new = seen.clone();
    if !with(&mut new) {
        return Err(Error::NotFound(id.into()));
    }
    s.edit(scope, id, &seen, &new)
}

fn with_content(section: &Body, to: Content) -> Result<Body, Error> {
    let mut new = section.clone();
    match &mut new {
        Body::Section { content, .. } => *content = to,
        other => return Err(Error::NotFound(other.kind().into())),
    }
    Ok(new)
}

// ---- campaigns and sessions ----------------------------------------------------------------

/// The mode is chosen once and stays.
#[tauri::command(async)]
fn create_campaign(app: State<App>, world: Id, name: String, mode: CampaignMode) -> Answer<Id> {
    write(&app, |s| s.create_campaign(&world, name.trim(), mode))
}

#[tauri::command(async)]
fn rename_campaign(app: State<App>, id: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        let mut body = s.get(&id)?.body;
        match &mut body {
            Body::Campaign { name: now, .. } => *now = name.trim().into(),
            _ => return Err(Error::NotFound(id)),
        }
        s.put(&id, &body)
    })
}

/// Lets the campaign say the same as the world about something again.
#[tauri::command(async)]
fn follow_world(app: State<App>, place: Id, item: Id) -> Answer<()> {
    write(&app, |s| s.follow_world(&place, &item))
}

/// What the campaign could make part of the world.
#[tauri::command(async)]
fn proposals(app: State<App>, place: Id) -> Answer<Vec<campaigns::ProposalView>> {
    read(&app, |s| campaigns::proposals(s, &place))
}

/// Makes what the user saw and chose part of the world. `seals` tell what was
/// shown, and `keep` the campaigns that go on without it.
#[tauri::command(async)]
fn approve(app: State<App>, place: Id, seals: Vec<String>, keep: Vec<Id>) -> Answer<()> {
    write(&app, |s| campaigns::approve(s, &place, &seals, &keep))
}

/// Makes a session with a place for the plan and one for what happened.
#[tauri::command(async)]
fn add_session(app: State<App>, place: Id, name: String) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let session = s.create_session(&place, name.trim())?;
            for title in ["Preparation", "What happened"] {
                let section = new_section(&session, title, Content::default());
                s.create(s.scope_of(&place)?, section, true)?;
            }
            Ok(session)
        })
    })
}

#[tauri::command(async)]
fn save_session(
    app: State<App>,
    place: Id,
    session: Id,
    played: Option<String>,
    state: Progress,
) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &session, |body| match body {
            Body::Session {
                played_on,
                progress,
                ..
            } => {
                (*played_on, *progress) = (played, state);
                true
            }
            _ => false,
        })
    })
}

/// Adds a place to the end of the party's way in a session.
#[tauri::command(async)]
fn add_stop(app: State<App>, place: Id, session: Id, record: Id) -> Answer<Id> {
    write(&app, |s| s.add_stop(&place, &session, &record))
}

/// Gives a record a star, or takes it away.
#[tauri::command(async)]
fn set_star(app: State<App>, place: Id, record: Id, on: bool) -> Answer<()> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        s.set_star(scope, &record, on)
    })
}

/// Marks a text as one that the players do not know, or that all or some of them know,
/// in a session or not.
#[tauri::command(async)]
fn set_secret(
    app: State<App>,
    place: Id,
    section: Id,
    known_to: Seen,
    learned_in: Option<Id>,
) -> Answer<()> {
    write(&app, |s| {
        s.set_secret(&place, &section, known_to.into(), learned_in.as_deref())
    })
}

/// What any of the players can read or look at, by the record it is about.
#[tauri::command(async)]
fn opened(app: State<App>, place: Id) -> Answer<Vec<campaigns::OpenedView>> {
    read(&app, |s| {
        campaigns::opened(&s.view(s.scope_of(&place)?, Viewer::Anyone)?, s)
    })
}

#[tauri::command(async)]
fn forget_secret(app: State<App>, place: Id, section: Id) -> Answer<()> {
    write(&app, |s| s.forget_secret(&place, &section))
}

#[tauri::command(async)]
fn network(app: State<App>, place: Id) -> Answer<Vec<TieView>> {
    read(&app, |s| {
        let ties = s.view(s.scope_of(&place)?, Viewer::Owner)?.network()?;
        Ok(ties.into_iter().map(TieView::from).collect())
    })
}

// ---- the timeline and the calendar -----------------------------------------------------------

#[tauri::command(async)]
fn timeline(app: State<App>, place: Id) -> Answer<timeline::TimelineView> {
    read(&app, |s| {
        timeline::timeline(&s.view(s.scope_of(&place)?, Viewer::Owner)?)
    })
}

fn new_event(record: &str, when: When, progress: Progress) -> Body {
    Body::Event {
        record: record.into(),
        when,
        progress,
        source: None,
        truth: Truth::default(),
        visibility: Visibility::Private,
        home: Home::World,
    }
}

/// Makes a record that is an event.
#[tauri::command(async)]
fn add_event(app: State<App>, place: Id, name: String, when: When) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let record = new_record(s, &place, &name, None)?;
            add_description(s, &place, &record)?;
            let event = new_event(&record, when, Progress::Happened);
            s.create(s.scope_of(&place)?, event, false)?;
            Ok(record)
        })
    })
}

/// Gives a record its place on the timeline, or changes it.
#[tauri::command(async)]
fn save_event(
    app: State<App>,
    place: Id,
    record: Id,
    event: Option<Id>,
    when: When,
    state: Progress,
) -> Answer<Id> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        let Some(event) = event else {
            return s.create(scope, new_event(&record, when, state), false);
        };
        change(s, scope, &event, |body| match body {
            Body::Event {
                when: now,
                progress,
                source,
                ..
            } => {
                // Its place among events of the same date is not on the page.
                let order = now.order;
                *now = When { order, ..when };
                *progress = state;
                // It did not come after all.
                if state != Progress::Happened && *source == Some(Source::Day) {
                    *source = None;
                }
                true
            }
            _ => false,
        })?;
        Ok(event)
    })
}

/// Takes a record off the timeline. The record stays.
#[tauri::command(async)]
fn remove_event(app: State<App>, place: Id, event: Id) -> Answer<()> {
    write(&app, |s| s.remove(s.scope_of(&place)?, &event))
}

/// Orders events whose dates are the same.
#[tauri::command(async)]
fn move_event(app: State<App>, place: Id, event: Id, after: Option<Id>) -> Answer<()> {
    write(&app, |s| {
        s.place_event_after(s.scope_of(&place)?, &event, after.as_deref())
    })
}

#[tauri::command(async)]
fn set_calendar(app: State<App>, world: Id, months: Vec<Month>, week: Week) -> Answer<()> {
    write(&app, |s| s.set_calendar(&world, months, week))
}

/// Says which day it is in a world or campaign, and gives back what it was before. With
/// `events`, planned events whose day came have happened then.
#[tauri::command(async)]
fn set_today(app: State<App>, place: Id, to: Option<Today>, events: bool) -> Answer<Passed> {
    write(&app, |s| match events {
        true => s.go_to_day(&place, to),
        false => s.set_today(&place, to).map(only_before),
    })
}

fn only_before(before: Option<Today>) -> Passed {
    Passed {
        before,
        came: vec![],
    }
}

/// Goes some days on, or back, in the same way.
#[tauri::command(async)]
fn pass_days(app: State<App>, place: Id, days: i64, events: bool) -> Answer<Passed> {
    write(&app, |s| match events {
        true => s.go_days(&place, days),
        false => s.pass_days(&place, days).map(only_before),
    })
}

/// Undoes both.
#[tauri::command(async)]
fn day_back(app: State<App>, place: Id, before: Passed) -> Answer<()> {
    write(&app, |s| s.take_back(&place, &before))
}

/// Puts lines of sessions on the timeline, and gives back their records.
#[tauri::command(async)]
fn take_lines(app: State<App>, place: Id, lines: Vec<timeline::Taken>) -> Answer<Vec<Id>> {
    write(&app, |s| {
        s.atomically(|s| {
            let take = |l: timeline::Taken| s.take_line(&place, &l.id, &l.name, l.date);
            lines.into_iter().map(take).collect()
        })
    })
}

/// Leaves lines of sessions out of the timeline, or asks about them again.
#[tauri::command(async)]
fn leave_lines(app: State<App>, place: Id, lines: Vec<Id>, leave: bool) -> Answer<()> {
    write(&app, |s| {
        s.atomically(|s| {
            let mut all = lines.iter();
            all.try_for_each(|line| s.leave_line(&place, line, leave))
        })
    })
}

// ---- who may see what ------------------------------------------------------------------

/// Shows something to players, or hides it from them; a map if wished with all
/// its pins and roads.
#[tauri::command(async)]
fn set_open(app: State<App>, place: Id, item: Id, open: bool, with_pins: bool) -> Answer<()> {
    let to = match open {
        true => Audience::Everyone,
        false => Audience::Nobody,
    };
    write(&app, |s| {
        s.atomically(|s| {
            let scope = s.scope_of(&place)?;
            let mut items = vec![item];
            if with_pins {
                let pins = s.view(scope, Viewer::Owner)?.parts("pin", &items[0])?;
                let roads = s.view(scope, Viewer::Owner)?.parts("road", &items[0])?;
                items.extend(pins.into_iter().chain(roads).map(|p| p.id));
            }
            let parts: Vec<_> = items.into_iter().map(|i| (i, to.clone())).collect();
            s.show_parts(scope, &parts)
        })
    })
}

/// Makes a page the character of a player.
#[tauri::command(async)]
fn add_player(app: State<App>, place: Id, record: Id) -> Answer<()> {
    write(&app, |s| s.add_player(&place, &record))
}

/// The heading under which players find a record, or none to follow its categories.
#[derive(Deserialize)]
struct Under {
    record: Id,
    heading: Option<Heading>,
}

/// Shows parts of a page to players or hides them, all or none. `under` also changes
/// where they find it.
#[tauri::command(async)]
fn show_parts(
    app: State<App>,
    place: Id,
    parts: Vec<(Id, Seen)>,
    under: Option<Under>,
) -> Answer<()> {
    let parts: Vec<_> = parts.into_iter().map(|(id, to)| (id, to.into())).collect();
    write(&app, |s| {
        s.atomically(|s| {
            let scope = s.scope_of(&place)?;
            s.show_parts(scope, &parts)?;
            match &under {
                Some(to) => s.set_heading(scope, &to.record, to.heading),
                None => Ok(()),
            }
        })
    })
}

/// Adds a passage to what the players know of a record. Gives back where it stands,
/// and what stood there before.
#[tauri::command(async)]
fn tell_players(
    app: State<App>,
    place: Id,
    record: Id,
    passage: String,
    to: Seen,
) -> Answer<(Id, Option<String>)> {
    let told = write(&app, |s| {
        s.tell_players(s.scope_of(&place)?, &record, &passage, to.into())
    })?;
    Ok((told.section, told.before))
}

/// Marks a text as "not decided yet", or takes the mark away.
#[tauri::command(async)]
fn set_undecided(app: State<App>, place: Id, section: Id, undecided: bool) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &section, |body| {
            let Body::Section { writing, .. } = body else {
                return false;
            };
            *writing = match undecided {
                true => Writing::Undecided,
                false => Writing::Draft,
            };
            true
        })
    })
}

/// Says whether something is true, who believes it, and while it is valid.
#[tauri::command(async)]
fn set_details(app: State<App>, place: Id, item: Id, details: Details) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &item, |body| details.put(body))
    })
}

#[tauri::command(async)]
fn for_players(app: State<App>, place: Id, player: Option<Id>) -> Answer<view::ForPlayers> {
    read(&app, |s| {
        view::for_players(s, s.scope_of(&place)?, viewer(true, player.as_deref()))
    })
}

// ---- templates and types of links --------------------------------------------------------

#[tauri::command(async)]
fn templates(app: State<App>, place: Id) -> Answer<Vec<view::TemplateView>> {
    read(&app, |s| {
        view::templates(&s.view(s.scope_of(&place)?, Viewer::Owner)?)
    })
}

#[tauri::command(async)]
fn add_template(app: State<App>, place: Id, name: String) -> Answer<Id> {
    write(&app, |s| {
        let mut body = Body::Template {
            world: world_of(s, &place)?,
            name: name.trim().into(),
            key: None,
            position: 0,
        };
        let end = s.next_position(&body)?;
        if let Body::Template { position, .. } = &mut body {
            *position = end;
        }
        s.add(body)
    })
}

#[tauri::command(async)]
fn rename_template(app: State<App>, template: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        let mut body = s.get(&template)?.body;
        match &mut body {
            Body::Template { name: now, .. } => *now = name.trim().into(),
            _ => return Err(Error::NotFound(template)),
        }
        s.put(&template, &body)
    })
}

#[tauri::command(async)]
fn add_field(app: State<App>, template: Id, name: String, expects: FieldKind) -> Answer<Id> {
    write(&app, |s| {
        let mut body = Body::Field {
            template,
            name: name.trim().into(),
            key: None,
            expects,
            position: 0,
        };
        let end = s.next_position(&body)?;
        if let Body::Field { position, .. } = &mut body {
            *position = end;
        }
        s.add(body)
    })
}

/// What a field holds stays the same kind, because records may have values. The
/// choices it offers can change; a value that is no longer offered stays.
#[tauri::command(async)]
fn change_field(
    app: State<App>,
    field: Id,
    name: String,
    options: Option<Vec<String>>,
) -> Answer<()> {
    write(&app, |s| {
        let mut body = s.get(&field)?.body;
        let Body::Field {
            name: now, expects, ..
        } = &mut body
        else {
            return Err(Error::NotFound(field));
        };
        *now = name.trim().into();
        if let (FieldKind::Choice { options: now }, Some(options)) = (expects, options) {
            *now = options;
        }
        s.put(&field, &body)
    })
}

#[tauri::command(async)]
fn move_field(app: State<App>, field: Id, after: Option<Id>) -> Answer<()> {
    write(&app, |s| s.move_after(&field, after.as_deref()))
}

#[tauri::command(async)]
fn save_relation(
    app: State<App>,
    place: Id,
    relation: Option<Id>,
    name: String,
    inverse: String,
) -> Answer<()> {
    let (name, inverse) = (name.trim().to_string(), inverse.trim().to_string());
    write(&app, |s| {
        let Some(relation) = relation else {
            let body = Body::Relation {
                world: world_of(s, &place)?,
                name,
                inverse,
                key: None,
            };
            return s.add(body).map(|_| ());
        };
        let mut body = s.get(&relation)?.body;
        match &mut body {
            Body::Relation {
                name: a,
                inverse: b,
                ..
            } => (*a, *b) = (name, inverse),
            _ => return Err(Error::NotFound(relation)),
        }
        s.put(&relation, &body)
    })
}

/// Deletes a template, a field or a type of link. What was written with it
/// stays on the pages.
#[tauri::command(async)]
fn delete_kind(app: State<App>, id: Id) -> Answer<()> {
    write(&app, |s| match s.get(&id)?.body {
        Body::Template { .. } | Body::Field { .. } | Body::Relation { .. } => s.delete(&id),
        _ => Err(Error::NotFound(id)),
    })
}

// ---- quick notes and gaps ----------------------------------------------------------------

#[tauri::command(async)]
fn notes(app: State<App>, place: Id) -> Answer<Vec<view::NoteView>> {
    read(&app, |s| {
        view::notes(&s.view(s.scope_of(&place)?, Viewer::Owner)?)
    })
}

#[tauri::command(async)]
fn add_note(app: State<App>, place: Id, text: String) -> Answer<Id> {
    write(&app, |s| {
        let world = world_of(s, &place)?;
        s.add(Body::Note {
            campaign: (place != world).then_some(place),
            world: Some(world),
            text: text.trim().into(),
        })
    })
}

/// Makes the note a section of a record.
#[tauri::command(async)]
fn file_note(app: State<App>, place: Id, note: Id, record: Id, title: String) -> Answer<Id> {
    write(&app, |s| {
        s.file_note(s.scope_of(&place)?, &note, &record, title.trim())
    })
}

#[tauri::command(async)]
fn delete_note(app: State<App>, note: Id) -> Answer<()> {
    write(&app, |s| s.delete(&note))
}

/// What is touched when a record is gone.
#[tauri::command(async)]
fn depends_on(app: State<App>, place: Id, record: Id) -> Answer<Depends> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?
            .depends_on(&record)
    })
}

/// Pairs of records that may be the same thing.
#[tauri::command(async)]
fn similar(app: State<App>, place: Id) -> Answer<Vec<[view::Named; 2]>> {
    read(&app, |s| {
        let pairs = s.view(s.scope_of(&place)?, Viewer::Owner)?.similar()?;
        let pairs = pairs.into_iter().map(|(a, b)| [a.into(), b.into()]);
        Ok(pairs.collect())
    })
}

/// Moves everything of `gone` to `keep`.
#[tauri::command(async)]
fn join_records(app: State<App>, place: Id, keep: Id, gone: Id) -> Answer<()> {
    let joined = write(&app, |s| s.join(&place, &keep, &gone))?;
    *app.joined.lock().map_err(|e| e.to_string())? = Some(joined);
    Ok(())
}

/// Undoes the last joining.
#[tauri::command(async)]
fn separate_records(app: State<App>) -> Answer<()> {
    let joined = app.joined.lock().map_err(|e| e.to_string())?.take();
    match joined {
        Some(joined) => write(&app, |s| s.separate(&joined)),
        None => Ok(()),
    }
}

/// Every place in the world and its campaigns where the words stand.
#[tauri::command(async)]
fn find_words(app: State<App>, place: Id, wanted: Wanted) -> Answer<view::WordsFound> {
    read(&app, |s| Ok(s.find_words(&place, &wanted)?.into()))
}

/// Puts `to` in the chosen places.
#[tauri::command(async)]
fn replace_words(app: State<App>, wanted: Wanted, to: String, chosen: Vec<Chosen>) -> Answer<()> {
    let replaced = write(&app, |s| s.replace_words(&wanted, &to, &chosen))?;
    *app.replaced.lock().map_err(|e| e.to_string())? = Some(replaced);
    Ok(())
}

/// Undoes the last replacing. What was written in the same texts since then stays.
#[tauri::command(async)]
fn put_words_back(app: State<App>) -> Answer<()> {
    let replaced = app.replaced.lock().map_err(|e| e.to_string())?.take();
    match replaced {
        Some(replaced) => write(&app, |s| s.separate(&replaced)),
        None => Ok(()),
    }
}

#[tauri::command(async)]
fn gaps(app: State<App>, place: Id) -> Answer<Vec<view::GapView>> {
    read(&app, |s| {
        view::gaps(&s.view(s.scope_of(&place)?, Viewer::Owner)?)
    })
}

/// Dates and links that cannot all be true.
#[tauri::command(async)]
fn contradictions(app: State<App>, place: Id) -> Answer<Compared> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?.contradictions()
    })
}

/// Dates that the texts tell already, for the user to approve.
#[tauri::command(async)]
fn told(app: State<App>, place: Id, year: Option<i64>) -> Answer<Offers> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?.told(year)
    })
}

/// The species or languages of this world: the list, and what pages say that is not on it.
#[tauri::command(async)]
fn word_list_page(app: State<App>, place: Id, list: WordList) -> Answer<WordListPage> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?
            .word_list_page(list)
    })
}

/// Species or languages that the texts tell of characters. `ready` are words that are
/// known without being on the list.
#[tauri::command(async)]
fn told_words(app: State<App>, place: Id, list: WordList, ready: Vec<String>) -> Answer<WordFinds> {
    read(&app, |s| {
        s.view(s.scope_of(&place)?, Viewer::Owner)?
            .told_words(list, &ready)
    })
}

/// Answers how many were written.
#[tauri::command(async)]
fn write_found_words(
    app: State<App>,
    place: Id,
    list: WordList,
    approved: Vec<(Id, String)>,
) -> Answer<usize> {
    write(&app, |s| {
        s.write_found_words(s.scope_of(&place)?, list, &approved)
    })
}

/// Says how many pages changed.
#[tauri::command(async)]
fn change_word_list(
    app: State<App>,
    place: Id,
    list: WordList,
    add: Vec<String>,
    remove: Vec<String>,
    changes: Vec<(String, String)>,
) -> Answer<usize> {
    write(&app, |s| {
        s.change_word_list(s.scope_of(&place)?, list, &add, &remove, &changes)
    })
}

/// Gives a character languages. New ones are put on the list.
#[tauri::command(async)]
fn add_languages(app: State<App>, place: Id, record: Id, names: Vec<String>) -> Answer<()> {
    write(&app, |s| {
        s.add_languages(s.scope_of(&place)?, &record, &names)
            .map(|_| ())
    })
}

/// The field for languages in a world from before there was one.
#[tauri::command(async)]
fn add_languages_field(app: State<App>, place: Id) -> Answer<()> {
    write_unasked(&app, |s| {
        let world = world_of(s, &place)?;
        s.add_languages_field(&world)
    })
}

#[tauri::command(async)]
fn write_told(app: State<App>, place: Id, approved: Vec<Approved>) -> Answer<usize> {
    write(&app, |s| s.write_told(s.scope_of(&place)?, &approved))
}

/// Gives the ready templates their fields for birth, death, founding and end.
#[tauri::command(async)]
fn add_date_fields(app: State<App>, place: Id) -> Answer<()> {
    write(&app, |s| {
        let world = world_of(s, &place)?;
        s.add_date_fields(&world)
    })
}

#[tauri::command(async)]
fn save_text(app: State<App>, place: Id, section: Id, text: String) -> Answer<()> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        let seen = seen(s, scope, &section)?;
        let new = with_content(&seen, Content::Text(text))?;
        s.edit_while_typing(scope, &section, &seen, &new)
    })
}

fn new_record(s: &mut Store, place: &str, name: &str, template: Option<Id>) -> Result<Id, Error> {
    let body = Body::Record {
        world: world_of(s, place)?,
        name: name.trim().into(),
        template,
        home: Home::World,
        copy_of: None,
        created: 0,
    };
    s.create(s.scope_of(place)?, body, false)
}

fn add_description(s: &mut Store, place: &str, record: &str) -> Result<(), Error> {
    let section = new_section(record, "Description", Content::default());
    s.create(s.scope_of(place)?, section, false)?;
    Ok(())
}

#[tauri::command(async)]
fn add_record(
    app: State<App>,
    place: Id,
    name: String,
    template: Option<Id>,
    category: Option<Id>,
) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let record = new_record(s, &place, &name, template)?;
            add_description(s, &place, &record)?;
            if let Some(category) = category {
                set_member(s, &place, &record, &category, true)?;
            }
            Ok(record)
        })
    })
}

/// Gives a field of the template a value, or changes the value it has.
#[tauri::command(async)]
fn save_value(
    app: State<App>,
    place: Id,
    record: Id,
    field: Id,
    value: Option<Id>,
    content: Content,
) -> Answer<Id> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        let Some(value) = value else {
            let mut body = new_section(&record, "", content);
            if let Body::Section { field: of, .. } = &mut body {
                *of = Some(field);
            }
            return s.create(scope, body, false);
        };
        let seen = seen(s, scope, &value)?;
        let new = with_content(&seen, content)?;
        s.edit_while_typing(scope, &value, &seen, &new)?;
        Ok(value)
    })
}

/// What was written in the fields of the former template stays on the page.
#[tauri::command(async)]
fn set_template(app: State<App>, place: Id, record: Id, template: Option<Id>) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &record, |body| match body {
            Body::Record { template: now, .. } => {
                *now = template;
                true
            }
            _ => false,
        })
    })
}

/// Links a record in a field that shows links.
#[tauri::command(async)]
fn link_in_field(app: State<App>, place: Id, record: Id, field: Id, to: Id) -> Answer<()> {
    write(&app, |s| {
        let Body::Field {
            expects: FieldKind::Records { relation, inverse },
            ..
        } = s.get(&field)?.body
        else {
            return Err(Error::NotFound(field));
        };
        let (from, to) = if inverse { (to, record) } else { (record, to) };
        s.connect(s.scope_of(&place)?, &from, &relation, &to)?;
        Ok(())
    })
}

/// Links a record to another. With `inverse` the link starts at the other one.
#[tauri::command(async)]
fn add_link(
    app: State<App>,
    place: Id,
    record: Id,
    relation: Id,
    inverse: bool,
    to: Id,
) -> Answer<Id> {
    write(&app, |s| {
        let (from, to) = if inverse { (to, record) } else { (record, to) };
        s.connect(s.scope_of(&place)?, &from, &relation, &to)
    })
}

#[tauri::command(async)]
fn remove_link(app: State<App>, place: Id, link: Id) -> Answer<()> {
    write(&app, |s| s.remove(s.scope_of(&place)?, &link))
}

// ---- earlier versions and backups ------------------------------------------------------

#[tauri::command(async)]
fn versions(app: State<App>, place: Id, record: Id) -> Answer<Vec<view::Version>> {
    read(&app, |s| {
        view::versions(s, &s.view(s.scope_of(&place)?, Viewer::Owner)?, &record)
    })
}

/// Gives a section an earlier text. It is a new change, so what was there
/// before it is an earlier version too.
#[tauri::command(async)]
fn use_version(app: State<App>, place: Id, section: Id, content: Content) -> Answer<()> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        let seen = seen(s, scope, &section)?;
        let new = with_content(&seen, content)?;
        s.edit(scope, &section, &seen, &new)
    })
}

#[tauri::command(async)]
fn backups(app: State<App>) -> Answer<Vec<view::BackupView>> {
    read(&app, view::backups)
}

#[tauri::command(async)]
fn back_up_now(app: State<App>) -> Answer<()> {
    write(&app, |s| s.full_backup().map(|_| ()))
}

#[tauri::command(async)]
fn return_to_backup(app: State<App>, name: String) -> Answer<()> {
    with_steps(&app, |s, steps| {
        // A backup of what there was is made before, and that is the way back.
        steps.forget();
        s.return_to(&name).map(|_| ())
    })
}

/// The folder Documents, for a file with this time in its name.
fn documents(app: &App, handle: &AppHandle, time: &str) -> Answer<PathBuf> {
    if !time
        .chars()
        .all(|c| c.is_ascii_digit() || " -.".contains(c))
    {
        return Err("this is not a time".into());
    }
    match &app.self_test {
        Some(dir) => Ok(dir.clone()),
        None => handle.path().document_dir().map_err(|e| e.to_string()),
    }
}

/// Writes everything as files that can be read without the application, into a
/// new folder in Documents, and shows it. `time` makes its name.
#[tauri::command(async)]
fn export(app: State<App>, handle: AppHandle, time: String) -> Answer<String> {
    let folder = documents(&app, &handle, &time)?.join(format!("{NAME} {time}"));
    read(&app, |s| s.export(&folder))?;
    if app.self_test.is_none() {
        // The files are there, also when the folder cannot be shown.
        let _ = open::that_detached(&folder);
    }
    Ok(folder.display().to_string())
}

/// What a player gets, and where it is.
#[derive(Serialize)]
struct ForPlayer {
    #[serde(flatten)]
    copy: PlayerCopy,
    /// An address of this computer, or a file.
    at: String,
}

fn copy_for_player(
    app: &App,
    place: &str,
    player: &str,
    file: &mut File,
) -> Result<PlayerCopy, Error> {
    app.data.read(|s| {
        let small = |name: &str| app.small.get(name, || s.image(name).ok());
        s.write_player_copy(place, player, file, small)
    })
}

/// Opens the page of a player in the browser of this computer. Without a player it asks
/// for the file of a copy.
#[tauri::command(async)]
fn open_player_page(app: State<App>, place: Id, player: Option<Id>) -> Answer<Option<ForPlayer>> {
    let pages = &app.player_pages;
    let (made, address) = match player {
        None => (None, pages.address().map_err(|e| e.to_string())?),
        Some(player) => {
            let write = |file: &mut File| {
                let copy = copy_for_player(&app, &place, &player, file)?;
                let key = copy.key.clone();
                Ok::<_, Error>((copy, key))
            };
            let (copy, address) = pages.show(&player, write)?;
            (Some(copy), address)
        }
    };
    if app.self_test.is_none() {
        open::that_detached(&address).map_err(|e| e.to_string())?;
    } else {
        let page = player_pages::fetch(&address).map_err(|e| e.to_string())?;
        if !page.contains("id=\"enter\"") {
            return Err(format!("the page for players is not there: {page}"));
        }
    }
    Ok(made.map(|copy| ForPlayer { copy, at: address }))
}

/// Saves the copy of a player as a file in Documents, and shows it.
#[tauri::command(async)]
fn save_player_copy(
    app: State<App>,
    handle: AppHandle,
    place: Id,
    player: Id,
    time: String,
) -> Answer<ForPlayer> {
    let folder = documents(&app, &handle, &time)?.join(format!("{NAME} players"));
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let name = read(&app, |s| match s.get(&player)?.body {
        Body::Record { name, .. } => Ok(name),
        _ => Err(Error::NotFound(player.clone())),
    })?;
    let path = folder.join(format!("{} {time}.ea", file_name(&name, "Player")));
    let made = File::create(&path)
        .map_err(|e| e.to_string())
        .and_then(|mut file| {
            copy_for_player(&app, &place, &player, &mut file).map_err(|e| e.to_string())
        });
    let copy = made.inspect_err(|_| {
        // Half of a copy is of no use.
        let _ = std::fs::remove_file(&path);
    })?;
    if app.self_test.is_none() {
        let _ = open::that_detached(&folder);
    }
    Ok(ForPlayer {
        copy,
        at: path.display().to_string(),
    })
}

/// Saves what is laid out for paper as a PDF in Documents, and opens it. Gives back where
/// it is.
#[tauri::command(async)]
fn save_pdf(
    app: State<App>,
    handle: AppHandle,
    window: WebviewWindow,
    title: String,
) -> Answer<String> {
    let folder = documents(&app, &handle, "")?.join(format!("{NAME} PDF"));
    std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let path = paper::free_name(&folder, &file_name(&title, "Page"));
    paper::save(&window, &path).inspect_err(|_| {
        // Half of a file is of no use.
        let _ = std::fs::remove_file(&path);
    })?;
    if app.self_test.is_none() {
        let _ = open::that_detached(&path);
    } else if let (Some(report), Some(name)) =
        (std::env::var_os("SELF_TEST_REPORT"), path.file_name())
    {
        // To be looked at, since each system makes its own pages.
        let beside = Path::new(&report).with_file_name(name);
        std::fs::copy(&path, beside).map_err(|e| e.to_string())?;
    }
    Ok(path.display().to_string())
}

/// Opens the window of the system for printing.
#[tauri::command(async)]
fn print_paper(window: WebviewWindow) -> Answer<()> {
    paper::print(&window)
}

/// A name that every system takes for a file, or `otherwise` if nothing is left of it.
fn file_name(name: &str, otherwise: &str) -> String {
    let plain: String = name
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
        .take(60)
        .collect();
    match plain.split_whitespace().collect::<Vec<_>>().join(" ") {
        name if name.is_empty() => otherwise.into(),
        name => name,
    }
}

// ---- sections ------------------------------------------------------------------------

#[tauri::command(async)]
fn add_section(app: State<App>, place: Id, record: Id, title: String) -> Answer<Id> {
    write(&app, |s| {
        let section = new_section(&record, title.trim(), Content::default());
        s.create(s.scope_of(&place)?, section, false)
    })
}

#[tauri::command(async)]
fn rename_section(app: State<App>, place: Id, section: Id, title: String) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &section, |body| match body {
            Body::Section { title: now, .. } => {
                *now = title.trim().into();
                true
            }
            _ => false,
        })
    })
}

/// Shows a section under a tab of the user's own. Without a name it goes back to
/// where it is by itself.
#[tauri::command(async)]
fn set_tab(app: State<App>, place: Id, section: Id, tab: String) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &section, |body| match body {
            Body::Section { tab: now, .. } => {
                *now = tab.trim().into();
                true
            }
            _ => false,
        })
    })
}

/// Moves a section, picture or stop to just after another one, or to the start.
#[tauri::command(async)]
fn move_part(app: State<App>, place: Id, part: Id, after: Option<Id>) -> Answer<()> {
    write(&app, |s| {
        s.arrange(s.scope_of(&place)?, &part, after.as_deref())
    })
}

/// Deletes a section, picture, other name, political map, road or stop.
#[tauri::command(async)]
fn delete_part(app: State<App>, place: Id, part: Id) -> Answer<()> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        match seen(s, scope, &part)? {
            Body::Section { .. }
            | Body::Picture { .. }
            | Body::Name { .. }
            | Body::PoliticalMap { .. }
            | Body::Road { .. }
            | Body::Stop { .. } => s.remove(scope, &part),
            _ => Err(Error::NotFound(part)),
        }
    })
}

// ---- other names and pictures ----------------------------------------------------------

/// Gives a record another name, or changes one it has.
#[tauri::command(async)]
fn save_name(
    app: State<App>,
    place: Id,
    record: Id,
    id: Option<Id>,
    name: String,
    details: Details,
) -> Answer<()> {
    write(&app, |s| {
        let scope = s.scope_of(&place)?;
        if let Some(id) = id {
            return change(s, scope, &id, |body| match body {
                Body::Name { name: now, .. } => {
                    *now = name.trim().into();
                    details.put(body)
                }
                _ => false,
            });
        }
        let mut body = Body::Name {
            record,
            name: name.trim().into(),
            note: String::new(),
            period: Period::default(),
            visibility: Visibility::Private,
            home: Home::World,
        };
        details.put(&mut body);
        s.create(scope, body, false).map(|_| ())
    })
}

/// The picture arrives like that of a map.
#[tauri::command(async)]
fn add_picture(app: State<App>, request: Request) -> Answer<Id> {
    let image = sent_image(&request)?;
    let (place, record, caption) = (
        sent_name(&request, "place")?,
        sent_name(&request, "record")?,
        // The web view of Windows leaves an empty header out.
        sent_name(&request, "name").unwrap_or_default(),
    );
    write(&app, |s| {
        let image = s.save_image(image)?;
        let mut picture = Body::Picture {
            record,
            image,
            caption: caption.trim().into(),
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        };
        let end = s.next_position(&picture)?;
        if let Body::Picture { position, .. } = &mut picture {
            *position = end;
        }
        s.create(s.scope_of(&place)?, picture, false)
    })
}

#[tauri::command(async)]
fn set_caption(app: State<App>, place: Id, picture: Id, caption: String) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &picture, |body| match body {
            Body::Picture { caption: now, .. } => {
                *now = caption.trim().into();
                true
            }
            _ => false,
        })
    })
}

// ---- categories ----------------------------------------------------------------------

#[tauri::command(async)]
fn set_category(app: State<App>, place: Id, record: Id, category: Id, member: bool) -> Answer<()> {
    write(&app, |s| set_member(s, &place, &record, &category, member))
}

/// Puts several records in categories and takes them out, all or none. The answer is
/// what to send to have it as before.
#[tauri::command(async)]
fn file_records(app: State<App>, place: Id, wanted: Vec<Filed>) -> Answer<Vec<Filed>> {
    write(&app, |s| {
        s.atomically(|s| {
            for one in &wanted {
                may_file(s, &place, &one.record, &one.category)?;
            }
            s.file_records(&wanted)
        })
    })
}

fn set_member(
    s: &mut Store,
    place: &str,
    record: &str,
    category: &str,
    member: bool,
) -> Result<(), Error> {
    may_file(s, place, record, category)?;
    s.set_category(record, category, member)
}

/// A campaign puts the world's records in its own categories only.
fn may_file(s: &Store, place: &str, record: &str, category: &str) -> Result<(), Error> {
    let of_world = matches!(s.get(category)?.body, Body::Category { campaign: None, .. });
    let allowed = {
        let view = s.view(s.scope_of(place)?, Viewer::Owner)?;
        let record = view.item(record)?.ok_or(Error::NotFound(record.into()))?;
        !of_world || campaigns::may_arrange_world(&view, s, &record.body)?
    };
    if !allowed {
        return Err(Error::NotAllowed(
            "the structure of the world is changed in the world".into(),
        ));
    }
    Ok(())
}

#[tauri::command(async)]
fn add_category(app: State<App>, place: Id, parent: Option<Id>, name: String) -> Answer<Id> {
    write(&app, |s| {
        s.add_category(s.scope_of(&place)?, parent.as_deref(), name.trim())
    })
}

#[tauri::command(async)]
fn rename_category(app: State<App>, category: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        let mut body = s.get(&category)?.body;
        match &mut body {
            Body::Category { name: now, .. } => *now = name.trim().into(),
            _ => return Err(Error::NotFound(category)),
        }
        s.put(&category, &body)
    })
}

#[tauri::command(async)]
fn move_category(app: State<App>, category: Id, after: Option<Id>) -> Answer<()> {
    write(&app, |s| s.move_after(&category, after.as_deref()))
}

/// Its records stay.
#[tauri::command(async)]
fn delete_category(app: State<App>, category: Id) -> Answer<()> {
    write(&app, |s| match s.get(&category)?.body {
        Body::Category { .. } => s.delete(&category),
        _ => Err(Error::NotFound(category)),
    })
}

// ---- records -------------------------------------------------------------------------

/// Links and pins show the new name by themselves. A map that had the same name
/// gets the new one too.
#[tauri::command(async)]
fn rename_record(app: State<App>, place: Id, record: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        s.atomically(|s| {
            let scope = s.scope_of(&place)?;
            let seen = seen(s, scope, &record)?;
            let mut new = seen.clone();
            let Body::Record { name: now, .. } = &mut new else {
                return Err(Error::NotFound(record));
            };
            let old = std::mem::replace(now, name.trim().into());
            s.edit(scope, &record, &seen, &new)?;
            let maps = s.view(scope, Viewer::Owner)?.parts("map", &record)?;
            for map in maps {
                let mut new = map.body.clone();
                if let Body::Map { name: of_map, .. } = &mut new
                    && *of_map == old
                {
                    *of_map = name.trim().into();
                    s.edit(scope, &map.id, &map.body, &new)?;
                }
            }
            Ok(())
        })
    })
}

#[tauri::command(async)]
fn delete_record(app: State<App>, place: Id, record: Id) -> Answer<()> {
    write(&app, |s| s.remove(s.scope_of(&place)?, &record))
}

/// Several at once, all or none.
#[tauri::command(async)]
fn remove_records(app: State<App>, place: Id, records: Vec<Id>) -> Answer<()> {
    write(&app, |s| s.remove_all(s.scope_of(&place)?, &records))
}

/// After [`remove_records`].
#[tauri::command(async)]
fn bring_back_records(app: State<App>, place: Id, records: Vec<Id>) -> Answer<()> {
    write(&app, |s| s.bring_back_all(s.scope_of(&place)?, &records))
}

/// Makes a record like another one, with those of its links that are wanted.
#[tauri::command(async)]
fn copy_record(
    app: State<App>,
    place: Id,
    record: Id,
    name: String,
    links: Vec<Id>,
    pictures: bool,
) -> Answer<Id> {
    write(&app, |s| {
        s.copy_record(s.scope_of(&place)?, &record, &name, &links, pictures)
    })
}

#[tauri::command(async)]
fn trash(app: State<App>, place: Id) -> Answer<Vec<view::Deleted>> {
    read(&app, |s| view::trash(s, &place))
}

/// Enough for a long list. Another word finds the rest.
const MOST_FOUND: usize = 100;

#[tauri::command(async)]
fn search(
    app: State<App>,
    place: Id,
    query: String,
    for_players: bool,
    player: Option<Id>,
) -> Answer<Vec<Found>> {
    read(&app, |s| {
        let found = s.search(
            &place,
            viewer(for_players, player.as_deref()),
            &query,
            MOST_FOUND,
        )?;
        Ok(found.into_iter().map(Found::from).collect())
    })
}

// ---- maps ----------------------------------------------------------------------------

/// The image is the body of the request; the names are in its headers, because a
/// large image inside a text would take long.
fn sent_image<'a>(request: &'a Request) -> Answer<&'a [u8]> {
    match request.body() {
        InvokeBody::Raw(image) if image_type(image).is_some() => Ok(image),
        InvokeBody::Raw(_) => Err("Only PNG, JPEG and WebP images can be shown.".into()),
        InvokeBody::Json(_) => Err("the image did not arrive".into()),
    }
}

fn sent_name(request: &Request, header: &str) -> Answer<String> {
    let value = request.headers().get(header).and_then(|v| v.to_str().ok());
    Ok(value.map(google::decoded).ok_or("a name is missing")?)
}

#[tauri::command(async)]
fn add_map(app: State<App>, request: Request) -> Answer<Id> {
    let image = sent_image(&request)?;
    let (place, name) = (sent_name(&request, "place")?, sent_name(&request, "name")?);
    write(&app, |s| {
        let image = s.save_image(image)?;
        s.atomically(|s| {
            let record = new_record(s, &place, &name, None)?;
            add_description(s, &place, &record)?;
            let map = Body::Map {
                record,
                name: name.trim().into(),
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
            };
            s.create(s.scope_of(&place)?, map, false)
        })
    })
}

/// How a file with the heights of a map begins now. The window writes and reads the
/// rest, older ones too (`app/src/heights.ts`).
const RELIEF: &[u8] = b"WBR4";
/// Far more than the heights of the finest relief need.
const LARGEST_RELIEF: usize = 8 << 20;

fn is_relief(file: &[u8]) -> bool {
    file.starts_with(RELIEF) && file.len() <= LARGEST_RELIEF
}

/// Keeps the heights that the user corrected. They are the body of the request.
/// The answer is the name of their file.
#[tauri::command(async)]
fn save_relief(app: State<App>, request: Request) -> Answer<Option<String>> {
    let heights = match request.body() {
        InvokeBody::Raw(h) if is_relief(h) => h,
        _ => return Err("the heights did not arrive".into()),
    };
    let (place, map) = (sent_name(&request, "place")?, sent_name(&request, "map")?);
    write(&app, |s| {
        s.set_relief(s.scope_of(&place)?, &map, Some(heights))
    })
}

/// How a file with the coast of a map begins (`app/src/coast.ts`).
const COAST: &[u8] = b"WBC1";
/// Far more than one needs.
const LARGEST_COAST: usize = 4 << 20;

/// Keeps what is land, sea and fresh water. It is the body of the request, and the
/// answer is the name of the file.
#[tauri::command(async)]
fn save_coast(app: State<App>, request: Request) -> Answer<String> {
    let kinds = match request.body() {
        InvokeBody::Raw(k) if k.starts_with(COAST) && k.len() <= LARGEST_COAST => k,
        _ => return Err("the coast did not arrive".into()),
    };
    let (place, map) = (sent_name(&request, "place")?, sent_name(&request, "map")?);
    let first = read(&app, |s| {
        let body = seen(s, s.scope_of(&place)?, &map)?;
        Ok(matches!(body, Body::Map { coast: None, .. }))
    })?;
    let set = |s: &mut Store| s.set_coast(s.scope_of(&place)?, &map, kinds);
    match first {
        // The window found it in the picture, and would find it again.
        true => write_unasked(&app, set),
        false => write(&app, set),
    }
}

/// How wide and high the land on a map is, in thousandths of a mile.
#[tauri::command(async)]
fn set_map_size(app: State<App>, place: Id, map: Id, size: [u32; 2]) -> Answer<()> {
    write(&app, |s| s.set_map_size(s.scope_of(&place)?, &map, size))
}

/// How large all pins of a map are, in percent.
#[tauri::command(async)]
fn set_pin_size(app: State<App>, place: Id, map: Id, percent: u32) -> Answer<()> {
    write(&app, |s| s.set_pin_size(s.scope_of(&place)?, &map, percent))
}

/// The look that a map has of its own in 3D, or none.
#[tauri::command(async)]
fn set_styles(
    app: State<App>,
    place: Id,
    map: Id,
    styles: Option<BTreeMap<String, String>>,
) -> Answer<()> {
    write(&app, |s| {
        s.set_styles(s.scope_of(&place)?, &map, styles.clone())
    })
}

/// How a file with the painted looks of a map begins (`app/src/regions.ts`).
const PAINTED: &[u8] = b"WBL1";
/// Far more than one needs.
const LARGEST_PAINTED: usize = 4 << 20;

/// Keeps which parts of a map look different. It is the body of the request, and the
/// answer is the name of the file. An empty one lets all of the map look the same again.
#[tauri::command(async)]
fn save_painted(app: State<App>, request: Request) -> Answer<Option<String>> {
    let looks = match request.body() {
        InvokeBody::Raw(l) if l.is_empty() => None,
        InvokeBody::Raw(l) if l.starts_with(PAINTED) && l.len() <= LARGEST_PAINTED => Some(&l[..]),
        _ => return Err("the painted looks did not arrive".into()),
    };
    let (place, map) = (sent_name(&request, "place")?, sent_name(&request, "map")?);
    write(&app, |s| s.set_painted(s.scope_of(&place)?, &map, looks))
}

/// Lets a single road or pin look different from the others in 3D, or like them again.
#[tauri::command(async)]
fn set_style(app: State<App>, place: Id, item: Id, style: Option<String>) -> Answer<()> {
    write(&app, |s| {
        s.set_style(s.scope_of(&place)?, &item, style.clone())
    })
}

/// Back to the heights estimated from the picture.
#[tauri::command(async)]
fn forget_relief(app: State<App>, place: Id, map: Id) -> Answer<Option<String>> {
    write(&app, |s| s.set_relief(s.scope_of(&place)?, &map, None))
}

/// Another set of colors over the clean map of a map, after those it has.
#[tauri::command(async)]
fn add_political_map(app: State<App>, place: Id, map: Id, name: String) -> Answer<Id> {
    write(&app, |s| {
        let body = Body::PoliticalMap {
            map,
            name: name.trim().into(),
            colors: None,
            position: 0,
            visibility: Visibility::Private,
            home: Home::World,
        };
        s.create(s.scope_of(&place)?, body, false)
    })
}

#[tauri::command(async)]
fn rename_political_map(app: State<App>, place: Id, political: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &political, |body| match body {
            Body::PoliticalMap { name: now, .. } => {
                *now = name.trim().into();
                true
            }
            _ => false,
        })
    })
}

/// How a file with the colors of a political map begins (`app/src/colors.ts`).
const COLORS: &[u8] = b"WBP1";
/// Far more than one needs.
const LARGEST_COLORS: usize = 4 << 20;

/// Keeps which color each point has. It is the body of the request, and the answer is
/// the name of the file.
#[tauri::command(async)]
fn save_colors(app: State<App>, request: Request) -> Answer<String> {
    let points = match request.body() {
        InvokeBody::Raw(p) if p.starts_with(COLORS) && p.len() <= LARGEST_COLORS => p,
        _ => return Err("the colors did not arrive".into()),
    };
    let (place, political) = (
        sent_name(&request, "place")?,
        sent_name(&request, "political")?,
    );
    write(&app, |s| {
        s.set_colors(s.scope_of(&place)?, &political, points)
    })
}

/// A file that belongs to a map: its heights, its coast or colors over it.
#[tauri::command(async)]
fn map_file(app: State<App>, name: String) -> Answer<tauri::ipc::Response> {
    let bytes = read(&app, |s| {
        // Only a name, never a path.
        match name.len() == 64 && name.bytes().all(|b| b.is_ascii_alphanumeric()) {
            true => s.image(&name),
            false => Err(Error::NotFound(name.clone())),
        }
    })?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Reads the names that are written on the picture of a map. It takes some seconds and
/// tells the window how far it is. Nothing is found if it is stopped.
#[tauri::command(async)]
fn read_map_names(handle: AppHandle, app: State<App>, image: String) -> Answer<Vec<Written>> {
    let picture = read(&app, |s| s.image(&image))?;
    if app.reading.swap(true, Ordering::SeqCst) {
        return Err("Another map is being read.".into());
    }
    let written = map_names::read(&picture, |part| {
        let _ = handle.emit("reading-names", part);
        app.reading.load(Ordering::SeqCst)
    });
    app.reading.store(false, Ordering::SeqCst);
    written
}

/// Where something is written on the picture of a map.
#[tauri::command(async)]
fn map_writing(app: State<App>, image: String) -> Answer<Vec<map_names::Writing>> {
    map_names::writing(&read(&app, |s| s.image(&image))?)
}

#[tauri::command]
fn stop_reading_names(app: State<App>) {
    app.reading.store(false, Ordering::SeqCst);
}

/// The other names of all records in a place, each with its record.
#[tauri::command(async)]
fn other_names(app: State<App>, place: Id) -> Answer<Vec<(Id, String)>> {
    read(&app, |s| {
        let view = s.view(s.scope_of(&place)?, Viewer::Owner)?;
        let mut names = Vec::new();
        for name in s.all("name")? {
            if let Some(Body::Name { record, name, .. }) = view.item(&name.id)?.map(|n| n.body) {
                names.push((record, name));
            }
        }
        Ok(names)
    })
}

#[derive(Deserialize)]
struct PinOf {
    record: Id,
    x: u32,
    y: u32,
}

/// Puts records on a map, all at once, some of which are new. Gives back the pins.
#[tauri::command(async)]
fn add_pins(
    app: State<App>,
    place: Id,
    map: Id,
    draft: Draft,
    pins: Vec<PinOf>,
) -> Answer<Vec<Id>> {
    write(&app, |s| {
        s.atomically(|s| {
            let scope = s.scope_of(&place)?;
            s.add_draft(scope, &draft)?;
            let add = |PinOf { record, x, y }: PinOf| {
                let title = view::name_of(&s.get(&record)?.body);
                let body = new_pin(map.clone(), Some(record), title, x, y);
                s.create(scope, body, false)
            };
            pins.into_iter().map(add).collect()
        })
    })
}

fn new_pin(map: Id, record: Option<Id>, title: String, x: u32, y: u32) -> Body {
    Body::Pin {
        map,
        record,
        title,
        note: String::new(),
        x,
        y,
        icon: String::new(),
        color: String::new(),
        from_zoom: 0,
        size: 100,
        style: None,
        lettering: None,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

fn image_type(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xFF, 0xD8, 0xFF, ..] => Some("image/jpeg"),
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => Some("image/webp"),
        _ => None,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
enum Opens {
    Record(Id),
    Choose(Vec<Named>),
    Nothing,
}

fn opens(s: &mut Store, place: &str, pin: &str) -> Result<Opens, Error> {
    Ok(match s.open_pin(s.scope_of(place)?, pin)? {
        PinOpens::Record(id) => Opens::Record(id),
        PinOpens::Choose(found) => Opens::Choose(found.into_iter().map(Named::from).collect()),
        PinOpens::Nothing => Opens::Nothing,
    })
}

#[derive(Serialize)]
struct NewPin {
    pin: Id,
    opens: Opens,
}

#[tauri::command(async)]
fn add_pin(app: State<App>, place: Id, map: Id, title: String, x: u32, y: u32) -> Answer<NewPin> {
    write(&app, |s| {
        s.atomically(|s| {
            let body = new_pin(map, None, title.trim().into(), x, y);
            let pin = s.create(s.scope_of(&place)?, body, false)?;
            let opens = opens(s, &place, &pin)?;
            Ok(NewPin { pin, opens })
        })
    })
}

#[tauri::command(async)]
fn open_pin(app: State<App>, place: Id, pin: Id) -> Answer<Opens> {
    // It may find its record now, as it would at any other click.
    write_unasked(&app, |s| opens(s, &place, &pin))
}

#[tauri::command(async)]
fn connect_pin(app: State<App>, place: Id, pin: Id, record: Option<Id>) -> Answer<()> {
    write(&app, |s| {
        s.connect_pin(s.scope_of(&place)?, &pin, record.as_deref())
    })
}

/// Makes the record a pin has none of yet.
#[tauri::command(async)]
fn create_record_for_pin(app: State<App>, place: Id, pin: Id) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let record = s.give_pin_a_record(s.scope_of(&place)?, &pin, None)?;
            if s.children("section", &record)?.is_empty() {
                add_description(s, &place, &record)?;
            }
            Ok(record)
        })
    })
}

#[tauri::command(async)]
fn move_pin(app: State<App>, place: Id, pin: Id, x: u32, y: u32) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &pin, |body| match body {
            Body::Pin {
                x: old_x, y: old_y, ..
            } => {
                (*old_x, *old_y) = (x, y);
                true
            }
            _ => false,
        })
    })
}

/// Puts the party of a campaign somewhere on a map, and gives back where it was.
#[tauri::command(async)]
fn move_party(
    app: State<App>,
    place: Id,
    map: Id,
    x: u32,
    y: u32,
) -> Answer<Option<view::PartyView>> {
    write(&app, |s| {
        let before = s.move_party(&place, &map, [x, y])?;
        Ok(before.map(view::PartyView::from))
    })
}

/// Where the party was, what the days brought, and the record of its arrival.
type Travelled = (Option<view::PartyView>, Passed, Option<Id>);

/// The same after a journey.
#[derive(serde::Deserialize)]
struct Journey {
    to: [u32; 2],
    /// They pass in the campaign too.
    days: i64,
    /// Whether planned events happen when their day comes.
    events: bool,
    /// What to write on the timeline about its end.
    arrival: Option<Arrival>,
}

#[tauri::command(async)]
fn travel(app: State<App>, place: Id, map: Id, journey: Journey) -> Answer<Travelled> {
    write(&app, |s| {
        let Journey {
            to,
            days,
            events,
            arrival,
        } = journey;
        let (party, passed, record) = s.travel_and_tell(&place, &map, to, days, events, arrival)?;
        Ok((party.map(view::PartyView::from), passed, record))
    })
}

/// Undoes a journey.
#[tauri::command(async)]
fn travel_back(app: State<App>, place: Id, map: Id, before: Travelled) -> Answer<()> {
    write(&app, |s| {
        let (party, passed, record) = before;
        s.travel_back(&place, &map, (party.map(Into::into), passed, record))
    })
}

/// Hides or shows the party, takes it away, or puts it back as it was.
#[tauri::command(async)]
fn set_party(app: State<App>, place: Id, map: Id, to: Option<view::PartyView>) -> Answer<()> {
    write(&app, |s| s.set_party(&place, &map, to.map(Into::into)))
}

/// Joins two pins of a map with a road. The window found the way.
#[tauri::command(async)]
fn add_road(
    app: State<App>,
    place: Id,
    map: Id,
    from: Id,
    to: Id,
    points: Vec<[u32; 2]>,
    joints: Option<Vec<[u32; 2]>>,
) -> Answer<Id> {
    write(&app, |s| {
        let body = Body::Road {
            map,
            from,
            to,
            name: String::new(),
            points,
            automatic: false,
            joints,
            style: None,
            visibility: Visibility::Private,
            home: Home::World,
        };
        s.create(s.scope_of(&place)?, body, false)
    })
}

#[derive(Deserialize)]
struct RoadBetween {
    from: Id,
    to: Id,
    points: Vec<[u32; 2]>,
}

#[derive(Deserialize)]
struct NewWay {
    id: Id,
    points: Vec<[u32; 2]>,
}

/// Makes, changes and removes many roads of a map in one step.
#[tauri::command(async)]
fn change_roads(
    app: State<App>,
    place: Id,
    map: Id,
    remove: Vec<Id>,
    bring_back: Vec<Id>,
    lead: Vec<NewWay>,
    add: Vec<RoadBetween>,
) -> Answer<Vec<Id>> {
    let new = |r: RoadBetween| NewRoad {
        from: r.from,
        to: r.to,
        points: r.points,
    };
    let changes = RoadChanges {
        remove,
        bring_back,
        lead: lead.into_iter().map(|w| (w.id, w.points)).collect(),
        add: add.into_iter().map(new).collect(),
    };
    write(&app, |s| s.change_roads(s.scope_of(&place)?, &map, changes))
}

/// Gives a road another way: with `joints` one that was shaped by hand.
#[tauri::command(async)]
fn move_road(
    app: State<App>,
    place: Id,
    road: Id,
    points: Vec<[u32; 2]>,
    joints: Option<Vec<[u32; 2]>>,
) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &road, |body| match body {
            Body::Road {
                points: now,
                joints: bent,
                ..
            } => {
                *now = points;
                *bent = joints;
                true
            }
            _ => false,
        })
    })
}

/// Gives a road a name. Without one it is called after its pins.
#[tauri::command(async)]
fn rename_road(app: State<App>, place: Id, road: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &road, |body| match body {
            Body::Road { name: now, .. } => {
                *now = name.trim().into();
                true
            }
            _ => false,
        })
    })
}

/// How a pin looks, and what it says besides the name of its record.
#[derive(Deserialize)]
struct Look {
    /// Shown while it has no record. Without one it stays as it is.
    title: Option<String>,
    note: String,
    icon: String,
    color: String,
    from_zoom: u32,
    size: u32,
}

#[tauri::command(async)]
fn change_pin(app: State<App>, place: Id, pin: Id, look: Look) -> Answer<()> {
    write(&app, |s| {
        change(s, s.scope_of(&place)?, &pin, |body| match body {
            Body::Pin {
                title,
                note,
                icon,
                color,
                from_zoom,
                size,
                ..
            } => {
                if let Some(new) = look.title {
                    *title = new.trim().into();
                }
                *note = look.note.trim().into();
                (*icon, *color) = (look.icon, look.color);
                (*from_zoom, *size) = (look.from_zoom, look.size);
                true
            }
            _ => false,
        })
    })
}

/// Writes the name of a pin over its map, or takes it away again.
#[tauri::command(async)]
fn set_lettering(app: State<App>, place: Id, pin: Id, to: Option<Lettering>) -> Answer<()> {
    write(&app, |s| s.set_lettering(s.scope_of(&place)?, &pin, to))
}

/// Takes the pin off the map. Its record stays.
#[tauri::command(async)]
fn remove_pin(app: State<App>, place: Id, pin: Id) -> Answer<()> {
    write(&app, |s| s.remove(s.scope_of(&place)?, &pin))
}

/// For whatever was deleted, or taken out of the open campaign.
#[tauri::command(async)]
fn bring_back(app: State<App>, place: Id, id: Id) -> Answer<()> {
    write(&app, |s| match s.scope_of(&place) {
        Ok(scope) => s.bring_back(scope, &id),
        // No world is open.
        Err(_) => s.restore_from_trash(&id),
    })
}

// ---- synchronizing ---------------------------------------------------------------------

#[tauri::command(async)]
fn sync_now(app: State<App>) {
    app.background.now();
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Answered {
    This,
    Other,
    Merge,
}

#[tauri::command(async)]
fn answer(app: State<App>, choice: Answered) {
    app.background.answer(match choice {
        Answered::This => Choice::ThisComputer,
        Answered::Other => Choice::OtherComputer,
        Answered::Merge => Choice::Merge,
    });
}

/// The window has saved everything and may close.
#[tauri::command(async)]
fn finish(app: State<App>, handle: AppHandle) {
    app.background.finish(LONGEST_FAREWELL);
    handle.exit(0);
}

// ---- self-test ---------------------------------------------------------------------------

/// What the self-test lets another computer do.
#[derive(Deserialize)]
struct Elsewhere {
    record: String,
    /// A world or campaign to delete there, by name.
    delete: Option<String>,
    text: Option<String>,
}

/// Adds a very large world, to measure with. It uses the image of another map.
#[tauri::command(async)]
fn large_world(app: State<App>, name: String, records: usize, image: String) -> Answer<Id> {
    app.self_test.as_ref().ok_or("only in the self-test")?;
    write(&app, |s| {
        let image = s.image(&image)?;
        sample::large_world(s, &name, records, &image)
    })
}

/// Another computer writes a text, if there is one, and synchronizes. Gives back
/// the text it then has.
#[tauri::command(async)]
fn other_computer(app: State<App>, does: Elsewhere) -> Answer<String> {
    let dir = app.self_test.as_ref().ok_or("only in the self-test")?;
    let work = || -> Result<String, Error> {
        let mut store = Store::open(&dir.join("other"), "Other computer", Arc::new(SystemClock))?;
        let cloud = folder(dir)?;
        let find = |s: &Store| -> Result<Option<(Id, Body)>, Error> {
            for item in s.all("record")? {
                if matches!(&item.body, Body::Record { name, .. } if *name == does.record) {
                    let mut sections = s.children("section", &item.id)?.into_iter();
                    let section =
                        sections.find(|i| matches!(i.body, Body::Section { field: None, .. }));
                    return Ok(section.map(|i| (i.id, i.body)));
                }
            }
            Ok(None)
        };
        if let Some(text) = &does.text
            && let Some((id, mut body)) = find(&store)?
        {
            if let Body::Section { content, .. } = &mut body {
                *content = Content::Text(text.clone());
            }
            store.put(&id, &body)?;
        }
        for place in store
            .all("world")?
            .into_iter()
            .chain(store.all("campaign")?)
        {
            if let Body::World { name } | Body::Campaign { name, .. } = &place.body
                && Some(name) == does.delete.as_ref()
            {
                store.delete(&place.id)?;
            }
        }
        if let Outcome::Ask(_) = store.sync(&cloud)? {
            return Err(Error::NotAllowed("the other computer was asked".into()));
        }
        Ok(match find(&store)? {
            Some((
                _,
                Body::Section {
                    content: Content::Text(text),
                    ..
                },
            )) => text,
            _ => String::new(),
        })
    };
    work().map_err(|e| e.to_string())
}

/// Ends the self-test: the results go to the terminal and to a file, since a
/// Windows program without a console cannot print.
#[tauri::command(async)]
fn finish_self_test(app: State<App>, handle: AppHandle, report: String, passed: bool) {
    if app.self_test.is_none() {
        return;
    }
    println!("{report}");
    if let Some(file) = std::env::var_os("SELF_TEST_REPORT")
        && let Err(e) = std::fs::write(file, &report)
    {
        eprintln!("could not write the report: {e}");
    }
    handle.exit(if passed { 0 } else { 1 });
}

// ---- the window ----------------------------------------------------------------------------

/// The name with this in front asks for a small version.
const SMALL: &str = "small-";

fn image(handle: &AppHandle, name: &str) -> Option<Vec<u8>> {
    let (name, small) = match name.strip_prefix(SMALL) {
        Some(name) => (name, true),
        None => (name, false),
    };
    // Only names of images: 64 letters and digits, never a path.
    if name.len() != 64 || !name.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return None;
    }
    let app = handle.state::<App>();
    let read = || app.data.read(|s| s.image(name)).ok();
    if small {
        return app.small.get(name, read);
    }
    read()
}

fn image_answer(bytes: Option<Vec<u8>>) -> tauri::http::Result<Response<Vec<u8>>> {
    match bytes {
        Some(bytes) => Response::builder()
            .header("Content-Type", image_type(&bytes).unwrap_or("image/jpeg"))
            // The window reads the points of a map to estimate its heights.
            .header("Access-Control-Allow-Origin", "*")
            .body(bytes),
        None => Response::builder()
            .status(StatusCode::NOT_FOUND)
            .body(vec![]),
    }
}

/// The usual menu, except that quitting closes the window like its own button
/// does, so that the last words are saved and sent.
#[cfg(target_os = "macos")]
fn set_menu(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
    let quit = MenuItemBuilder::with_id("quit", format!("Quit {NAME}"))
        .accelerator("Cmd+Q")
        .build(app)?;
    let own = SubmenuBuilder::new(app, NAME)
        .about_with_text(format!("About {NAME}"), None)
        .separator()
        .hide_with_text(format!("Hide {NAME}"))
        .hide_others()
        .show_all()
        .separator()
        .item(&quit)
        .build()?;
    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;
    let window = SubmenuBuilder::new(app, "Window")
        .minimize()
        .fullscreen()
        .build()?;
    let menu = MenuBuilder::new(app)
        .items(&[&own, &edit, &window])
        .build()?;
    app.set_menu(menu)?;
    app.on_menu_event(|handle, event| {
        if event.id() == "quit" {
            close(handle);
        }
    });
    Ok(())
}

/// Lets the window save first; it then calls `finish`. If it does not answer, or
/// the user insists, the application ends all the same.
fn close(handle: &AppHandle) {
    let app = handle.state::<App>();
    if app.closing.swap(true, Ordering::SeqCst) || handle.emit("closing", ()).is_err() {
        return handle.exit(0);
    }
    let handle = handle.clone();
    std::thread::spawn(move || {
        std::thread::sleep(LONGEST_FAREWELL + Duration::from_secs(4));
        handle.exit(0);
    });
}

fn main() {
    let self_test = std::env::args().any(|a| a == "--self-test").then(|| {
        std::env::temp_dir().join(format!("world-builder-self-test-{}", std::process::id()))
    });
    let mut builder = tauri::Builder::default();
    if self_test.is_none() {
        // Two at once would both synchronize the same data.
        builder = builder.plugin(tauri_plugin_single_instance::init(|handle, _, _| {
            for window in handle.webview_windows().values() {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }
    builder
        .setup(move |app| {
            app.manage(App::open(app.handle(), self_test)?);
            #[cfg(target_os = "macos")]
            set_menu(app)?;
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("image", |context, request, responder| {
            let handle = context.app_handle().clone();
            std::thread::spawn(move || {
                let name = request.uri().path().trim_start_matches('/').to_string();
                if let Ok(answer) = image_answer(image(&handle, &name)) {
                    responder.respond(answer);
                }
            });
        })
        .invoke_handler(tauri::generate_handler![
            start,
            check_for_update,
            install_update,
            open_installer,
            open_token_page,
            set_zoom,
            save_update_token,
            create_world,
            add_world_from_file,
            add_campaign_from_file,
            add_maps_from_file,
            add_draft,
            delete_records,
            read_map_names,
            map_writing,
            stop_reading_names,
            add_pins,
            other_names,
            delete_place,
            goes_with,
            rename_world,
            sign_in,
            cancel_sign_in,
            sign_out,
            create_campaign,
            rename_campaign,
            follow_world,
            proposals,
            approve,
            match_maps::map_partners,
            match_maps::preview_match,
            match_maps::match_maps,
            match_maps::keep_mixed,
            add_session,
            add_stop,
            set_secret,
            opened,
            forget_secret,
            set_star,
            sessions::act_in_session,
            combats::combats,
            combats::add_combat,
            combats::delete_combat,
            combats::step_combat,
            tables::random_tables,
            tables::random_world,
            tables::save_random_table,
            tables::delete_random_table,
            combats::creatures,
            page::read_page,
            page::stop_reading_page,
            page::page_for_test,
            combats::save_creature,
            combats::delete_creature,
            save_session,
            network,
            timeline,
            add_event,
            save_event,
            remove_event,
            move_event,
            set_calendar,
            set_today,
            pass_days,
            day_back,
            take_lines,
            leave_lines,
            overview,
            sent,
            set_open,
            show_parts,
            add_player,
            tell_players,
            set_undecided,
            set_details,
            for_players,
            templates,
            add_template,
            rename_template,
            add_field,
            change_field,
            move_field,
            save_relation,
            delete_kind,
            notes,
            add_note,
            file_note,
            delete_note,
            similar,
            depends_on,
            join_records,
            separate_records,
            find_words,
            replace_words,
            put_words_back,
            gaps,
            contradictions,
            told,
            write_told,
            word_list_page,
            told_words,
            write_found_words,
            change_word_list,
            add_languages,
            add_languages_field,
            add_date_fields,
            page,
            save_text,
            add_record,
            save_value,
            set_template,
            link_in_field,
            add_link,
            remove_link,
            versions,
            use_version,
            backups,
            back_up_now,
            return_to_backup,
            export,
            open_player_page,
            save_player_copy,
            save_pdf,
            print_paper,
            add_section,
            rename_section,
            set_tab,
            move_part,
            delete_part,
            save_name,
            add_picture,
            set_caption,
            set_category,
            file_records,
            remove_records,
            bring_back_records,
            copy_record,
            add_category,
            rename_category,
            move_category,
            delete_category,
            rename_record,
            delete_record,
            trash,
            search,
            add_map,
            save_relief,
            forget_relief,
            map_file,
            save_coast,
            set_map_size,
            set_pin_size,
            set_styles,
            save_painted,
            set_style,
            add_political_map,
            rename_political_map,
            save_colors,
            add_pin,
            open_pin,
            connect_pin,
            create_record_for_pin,
            move_pin,
            move_party,
            travel,
            travel_back,
            set_party,
            change_pin,
            set_lettering,
            remove_pin,
            add_road,
            change_roads,
            move_road,
            rename_road,
            bring_back,
            take_back,
            steps_now,
            join_steps,
            steps_taken_back,
            sync_now,
            answer,
            finish,
            large_world,
            other_computer,
            finish_self_test
        ])
        .build(tauri::generate_context!())
        .expect("the window could not be opened")
        .run(|handle, event| {
            let RunEvent::WindowEvent { event, label, .. } = event else {
                return;
            };
            // The page of a link is not the application, and may simply be closed.
            if label == page::WINDOW {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    close(handle);
                }
                // The user may come from the other computer.
                WindowEvent::Focused(true) => handle.state::<App>().background.now(),
                _ => {}
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_larger_view_leaves_enough_room() {
        let zoom = |wanted, width, height| zoom_for(wanted, LogicalSize::new(width, height));
        assert_eq!(zoom(1.5, 2400.0, 1400.0), 1.5);
        assert_eq!(zoom(1.5, 1000.0, 800.0), 1.25);
        assert_eq!(zoom(1.5, 1600.0, 616.0), 1.1);
        assert_eq!(zoom(1.25, 700.0, 500.0), 1.0);
        assert_eq!(zoom(0.8, 800.0, 560.0), 0.8);
    }
}
