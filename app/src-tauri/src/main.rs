//! The application's window over the data core.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod background;
mod google;
mod sample;
mod update;
mod view;

use background::{Background, Connect, Pace, State as SyncState};
use google::{Account, Addresses, Google, Link, Vault};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::http::{Response, StatusCode};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};
use update::{Check, Updates};
use view::{Named, Overview, PageView, Sent};
use world_builder_core::{
    Body, Choice, Content, DriveTransport, Error, FieldKind, FolderTransport, Home, Id, Outcome,
    PinOpens, Scope, Store, SystemClock, Transport, Viewer, Visibility, Writing, new_section,
};

type Answer<T> = Result<T, String>;

const LONGEST_FAREWELL: Duration = Duration::from_secs(8);

struct App {
    store: Mutex<Store>,
    background: Background,
    google: Arc<Google>,
    updates: Updates,
    closing: AtomicBool,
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
        let store = open()?;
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
        Ok(App {
            updates,
            store: Mutex::new(store),
            background,
            google,
            closing: AtomicBool::new(false),
            self_test,
        })
    }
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
    let store = app.store.lock().map_err(|e| e.to_string())?;
    work(&store).map_err(|e| e.to_string())
}

/// Changes something, and lets the synchronization know.
fn write<T>(app: &App, work: impl FnOnce(&mut Store) -> Result<T, Error>) -> Answer<T> {
    let mut store = app.store.lock().map_err(|e| e.to_string())?;
    let result = work(&mut store).map_err(|e| e.to_string())?;
    drop(store);
    app.background.changed();
    Ok(result)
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
    let told = AtomicU8::new(0);
    app.updates.install(&token, |percent| {
        if told.swap(percent, Ordering::SeqCst) != percent {
            let _ = handle.emit("update-progress", percent);
        }
    })?;
    app.background.finish(LONGEST_FAREWELL);
    handle.exit(0);
    Ok(())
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
    worlds: Vec<Named>,
    deleted_worlds: Vec<Named>,
    google: Account,
    sync: SyncState,
    self_test: bool,
    version: String,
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
    })
}

#[tauri::command(async)]
fn create_world(app: State<App>, name: String) -> Answer<Id> {
    write(&app, |s| s.create_world(&name))
}

/// Everything in the world stays and comes back with it.
#[tauri::command(async)]
fn delete_world(app: State<App>, id: Id) -> Answer<()> {
    write(&app, |s| match s.get(&id)?.body {
        Body::World { .. } => s.delete(&id),
        _ => Err(Error::NotFound(id)),
    })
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
fn overview(app: State<App>, world: Id, seen: Option<String>) -> Answer<Option<Overview>> {
    read(&app, |s| {
        let (others, own) = s.revision()?;
        let revision = format!("{world} {others} {own}");
        if seen.as_ref() == Some(&revision) {
            return Ok(None);
        }
        view::overview(s, &world, revision).map(Some)
    })
}

/// The small part of the overview that every saved word changes.
#[tauri::command(async)]
fn sent(app: State<App>) -> Answer<Sent> {
    read(&app, view::sent)
}

#[tauri::command(async)]
fn page(app: State<App>, world: Id, record: Id, for_players: bool) -> Answer<PageView> {
    read(&app, |s| {
        view::page(&s.view(Scope::World(&world), viewer(for_players))?, &record)
    })
}

fn viewer(for_players: bool) -> Viewer {
    match for_players {
        true => Viewer::Player,
        false => Viewer::Owner,
    }
}

// ---- who may see what ------------------------------------------------------------------

/// Shows something to players, or hides it from them; a map if wished with all
/// its pins.
#[tauri::command(async)]
fn set_open(app: State<App>, world: Id, item: Id, open: bool, with_pins: bool) -> Answer<()> {
    let to = match open {
        true => Visibility::Open,
        false => Visibility::Private,
    };
    write(&app, |s| {
        s.atomically(|s| {
            let mut items = vec![s.get(&item)?];
            if with_pins {
                items.extend(s.children("pin", &item)?);
            }
            for item in items {
                let mut new = item.body.clone();
                if !new.set_visibility(to) {
                    return Err(Error::NotFound(item.id));
                }
                s.edit(Scope::World(&world), &item.id, &item.body, &new)?;
            }
            Ok(())
        })
    })
}

/// Marks a text as "not decided yet", or takes the mark away.
#[tauri::command(async)]
fn set_undecided(app: State<App>, world: Id, section: Id, undecided: bool) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&section)?.body;
        let mut new = seen.clone();
        let Body::Section { writing, .. } = &mut new else {
            return Err(Error::NotFound(section));
        };
        *writing = match undecided {
            true => Writing::Undecided,
            false => Writing::Draft,
        };
        s.edit(Scope::World(&world), &section, &seen, &new)
    })
}

#[tauri::command(async)]
fn for_players(app: State<App>, world: Id) -> Answer<view::ForPlayers> {
    read(&app, |s| view::for_players(s, &world))
}

// ---- quick notes and gaps ----------------------------------------------------------------

#[tauri::command(async)]
fn notes(app: State<App>, world: Id) -> Answer<Vec<view::NoteView>> {
    read(&app, |s| {
        view::notes(&s.view(Scope::World(&world), Viewer::Owner)?)
    })
}

#[tauri::command(async)]
fn add_note(app: State<App>, world: Id, text: String) -> Answer<Id> {
    write(&app, |s| {
        s.add(Body::Note {
            world: Some(world),
            campaign: None,
            text: text.trim().into(),
        })
    })
}

/// Makes the note a section of a record.
#[tauri::command(async)]
fn file_note(app: State<App>, world: Id, note: Id, record: Id, title: String) -> Answer<Id> {
    write(&app, |s| {
        s.file_note(Scope::World(&world), &note, &record, title.trim())
    })
}

#[tauri::command(async)]
fn delete_note(app: State<App>, note: Id) -> Answer<()> {
    write(&app, |s| s.delete(&note))
}

#[tauri::command(async)]
fn gaps(app: State<App>, world: Id) -> Answer<Vec<view::GapView>> {
    read(&app, |s| {
        view::gaps(&s.view(Scope::World(&world), Viewer::Owner)?)
    })
}

#[tauri::command(async)]
fn save_text(app: State<App>, world: Id, section: Id, text: String) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&section)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Section { content, .. } => *content = Content::Text(text),
            _ => return Err(Error::NotFound(section)),
        }
        s.edit_while_typing(Scope::World(&world), &section, &seen, &new)
    })
}

fn new_record(s: &mut Store, world: &str, name: &str, template: Option<Id>) -> Result<Id, Error> {
    let body = Body::Record {
        world: world.into(),
        name: name.trim().into(),
        template,
        home: Home::World,
        copy_of: None,
        created: 0,
    };
    s.create(Scope::World(world), body, false)
}

fn add_description(s: &mut Store, world: &str, record: &str) -> Result<(), Error> {
    let section = new_section(record, "Description", Content::default());
    s.create(Scope::World(world), section, false)?;
    Ok(())
}

#[tauri::command(async)]
fn add_record(
    app: State<App>,
    world: Id,
    name: String,
    template: Option<Id>,
    category: Option<Id>,
) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let record = new_record(s, &world, &name, template)?;
            add_description(s, &world, &record)?;
            if let Some(category) = category {
                s.set_category(&record, &category, true)?;
            }
            Ok(record)
        })
    })
}

/// Gives a field of the template a value, or changes the value it has.
#[tauri::command(async)]
fn save_value(
    app: State<App>,
    world: Id,
    record: Id,
    field: Id,
    value: Option<Id>,
    content: Content,
) -> Answer<Id> {
    write(&app, |s| {
        let scope = Scope::World(&world);
        let Some(value) = value else {
            let mut body = new_section(&record, "", content);
            if let Body::Section { field: of, .. } = &mut body {
                *of = Some(field);
            }
            return s.create(scope, body, false);
        };
        let seen = s.get(&value)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Section { content: now, .. } => *now = content,
            _ => return Err(Error::NotFound(value)),
        }
        s.edit_while_typing(scope, &value, &seen, &new)?;
        Ok(value)
    })
}

/// What was written in the fields of the former template stays on the page.
#[tauri::command(async)]
fn set_template(app: State<App>, world: Id, record: Id, template: Option<Id>) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&record)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Record { template: now, .. } => *now = template,
            _ => return Err(Error::NotFound(record)),
        }
        s.edit(Scope::World(&world), &record, &seen, &new)
    })
}

/// Links a record in a field that shows links.
#[tauri::command(async)]
fn link_in_field(app: State<App>, world: Id, record: Id, field: Id, to: Id) -> Answer<()> {
    write(&app, |s| {
        let Body::Field {
            expects: FieldKind::Records { relation, inverse },
            ..
        } = s.get(&field)?.body
        else {
            return Err(Error::NotFound(field));
        };
        let (from, to) = if inverse { (to, record) } else { (record, to) };
        s.connect(Scope::World(&world), &from, &relation, &to)?;
        Ok(())
    })
}

/// Links a record to another. With `inverse` the link starts at the other one.
#[tauri::command(async)]
fn add_link(
    app: State<App>,
    world: Id,
    record: Id,
    relation: Id,
    inverse: bool,
    to: Id,
) -> Answer<Id> {
    write(&app, |s| {
        let (from, to) = if inverse { (to, record) } else { (record, to) };
        s.connect(Scope::World(&world), &from, &relation, &to)
    })
}

#[tauri::command(async)]
fn remove_link(app: State<App>, world: Id, link: Id) -> Answer<()> {
    write(&app, |s| s.remove(Scope::World(&world), &link))
}

// ---- earlier versions and backups ------------------------------------------------------

#[tauri::command(async)]
fn versions(app: State<App>, world: Id, record: Id) -> Answer<Vec<view::Version>> {
    read(&app, |s| {
        view::versions(s, &s.view(Scope::World(&world), Viewer::Owner)?, &record)
    })
}

/// Gives a section an earlier text. It is a new change, so what was there
/// before it is an earlier version too.
#[tauri::command(async)]
fn use_version(app: State<App>, world: Id, section: Id, content: Content) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&section)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Section { content: now, .. } => *now = content,
            _ => return Err(Error::NotFound(section)),
        }
        s.edit(Scope::World(&world), &section, &seen, &new)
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
    write(&app, |s| s.return_to(&name).map(|_| ()))
}

// ---- sections ------------------------------------------------------------------------

#[tauri::command(async)]
fn add_section(app: State<App>, world: Id, record: Id, title: String) -> Answer<Id> {
    write(&app, |s| {
        let section = new_section(&record, title.trim(), Content::default());
        s.create(Scope::World(&world), section, false)
    })
}

#[tauri::command(async)]
fn rename_section(app: State<App>, world: Id, section: Id, title: String) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&section)?.body;
        let mut new = seen.clone();
        match &mut new {
            Body::Section { title: now, .. } => *now = title.trim().into(),
            _ => return Err(Error::NotFound(section)),
        }
        s.edit(Scope::World(&world), &section, &seen, &new)
    })
}

#[tauri::command(async)]
fn move_section(app: State<App>, section: Id, after: Option<Id>) -> Answer<()> {
    write(&app, |s| s.move_after(&section, after.as_deref()))
}

#[tauri::command(async)]
fn delete_section(app: State<App>, world: Id, section: Id) -> Answer<()> {
    write(&app, |s| s.remove(Scope::World(&world), &section))
}

// ---- categories ----------------------------------------------------------------------

#[tauri::command(async)]
fn set_category(app: State<App>, record: Id, category: Id, member: bool) -> Answer<()> {
    write(&app, |s| s.set_category(&record, &category, member))
}

#[tauri::command(async)]
fn add_category(app: State<App>, world: Id, parent: Option<Id>, name: String) -> Answer<Id> {
    write(&app, |s| {
        s.add_category(&world, parent.as_deref(), name.trim())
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
fn rename_record(app: State<App>, world: Id, record: Id, name: String) -> Answer<()> {
    write(&app, |s| {
        s.atomically(|s| {
            let scope = Scope::World(&world);
            let seen = s.get(&record)?.body;
            let mut new = seen.clone();
            let Body::Record { name: now, .. } = &mut new else {
                return Err(Error::NotFound(record));
            };
            let old = std::mem::replace(now, name.trim().into());
            s.edit(scope, &record, &seen, &new)?;
            for map in s.children("map", &record)? {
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
fn delete_record(app: State<App>, world: Id, record: Id) -> Answer<()> {
    write(&app, |s| s.remove(Scope::World(&world), &record))
}

#[tauri::command(async)]
fn trash(app: State<App>, world: Id) -> Answer<Vec<view::Deleted>> {
    read(&app, |s| view::trash(s, &world))
}

#[derive(Serialize)]
struct Found {
    record: Id,
    name: String,
    text: String,
}

#[tauri::command(async)]
fn search(app: State<App>, world: Id, query: String, for_players: bool) -> Answer<Vec<Found>> {
    read(&app, |s| {
        let view = s.view(Scope::World(&world), viewer(for_players))?;
        let hits = view.search(&query, 30)?;
        Ok(hits
            .into_iter()
            .map(|h| Found {
                record: h.record,
                name: h.record_name,
                text: h.text,
            })
            .collect())
    })
}

// ---- maps ----------------------------------------------------------------------------

/// The image is the body of the request; the names are in its headers, because a
/// large image inside a text would take long.
#[tauri::command(async)]
fn add_map(app: State<App>, request: Request) -> Answer<Id> {
    let InvokeBody::Raw(image) = request.body() else {
        return Err("the image did not arrive".into());
    };
    if image_type(image).is_none() {
        return Err("Only PNG, JPEG and WebP images can be shown as a map.".into());
    }
    let header = |name: &str| {
        let value = request.headers().get(name).and_then(|v| v.to_str().ok());
        value.map(google::decoded).ok_or("a name is missing")
    };
    let (world, name) = (header("world")?, header("name")?);
    write(&app, |s| {
        let image = s.save_image(image)?;
        s.atomically(|s| {
            let record = new_record(s, &world, &name, None)?;
            add_description(s, &world, &record)?;
            let map = Body::Map {
                record,
                name: name.trim().into(),
                image,
                position: 0,
                visibility: Visibility::Private,
                home: Home::World,
            };
            s.create(Scope::World(&world), map, false)
        })
    })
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

fn opens(s: &mut Store, world: &str, pin: &str) -> Result<Opens, Error> {
    Ok(match s.open_pin(Scope::World(world), pin)? {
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
fn add_pin(app: State<App>, world: Id, map: Id, title: String, x: u32, y: u32) -> Answer<NewPin> {
    write(&app, |s| {
        s.atomically(|s| {
            let body = Body::Pin {
                map,
                record: None,
                title: title.trim().into(),
                note: String::new(),
                x,
                y,
                icon: String::new(),
                color: String::new(),
                from_zoom: 0,
                visibility: Visibility::Private,
                home: Home::World,
            };
            let pin = s.create(Scope::World(&world), body, false)?;
            let opens = opens(s, &world, &pin)?;
            Ok(NewPin { pin, opens })
        })
    })
}

#[tauri::command(async)]
fn open_pin(app: State<App>, world: Id, pin: Id) -> Answer<Opens> {
    write(&app, |s| opens(s, &world, &pin))
}

#[tauri::command(async)]
fn connect_pin(app: State<App>, world: Id, pin: Id, record: Id) -> Answer<()> {
    write(&app, |s| s.connect_pin(Scope::World(&world), &pin, &record))
}

/// Makes the record a pin has none of yet.
#[tauri::command(async)]
fn create_record_for_pin(app: State<App>, world: Id, pin: Id) -> Answer<Id> {
    write(&app, |s| {
        s.atomically(|s| {
            let record = s.give_pin_a_record(Scope::World(&world), &pin, None)?;
            if s.children("section", &record)?.is_empty() {
                add_description(s, &world, &record)?;
            }
            Ok(record)
        })
    })
}

#[tauri::command(async)]
fn move_pin(app: State<App>, world: Id, pin: Id, x: u32, y: u32) -> Answer<()> {
    write(&app, |s| {
        let seen = s.get(&pin)?.body;
        let mut new = seen.clone();
        if let Body::Pin {
            x: old_x, y: old_y, ..
        } = &mut new
        {
            (*old_x, *old_y) = (x, y);
        }
        s.edit(Scope::World(&world), &pin, &seen, &new)
    })
}

/// Takes the pin off the map. Its record stays.
#[tauri::command(async)]
fn remove_pin(app: State<App>, world: Id, pin: Id) -> Answer<()> {
    write(&app, |s| s.remove(Scope::World(&world), &pin))
}

/// For whatever was deleted.
#[tauri::command(async)]
fn bring_back(app: State<App>, id: Id) -> Answer<()> {
    write(&app, |s| s.restore_from_trash(&id))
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
    /// A world to delete there, by name.
    delete_world: Option<String>,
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
        for world in store.all("world")? {
            if matches!(&world.body, Body::World { name } if Some(name) == does.delete_world.as_ref())
            {
                store.delete(&world.id)?;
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

fn image(handle: &AppHandle, name: &str) -> Option<Vec<u8>> {
    // Only names of images: 64 letters and digits, never a path.
    if name.len() != 64 || !name.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return None;
    }
    let app = handle.state::<App>();
    app.store.lock().ok()?.image(name).ok()
}

fn image_answer(bytes: Option<Vec<u8>>) -> tauri::http::Result<Response<Vec<u8>>> {
    match bytes {
        Some(bytes) => Response::builder()
            .header("Content-Type", image_type(&bytes).unwrap_or("image/jpeg"))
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
    let quit = MenuItemBuilder::with_id("quit", "Quit World Builder")
        .accelerator("Cmd+Q")
        .build(app)?;
    let own = SubmenuBuilder::new(app, "World Builder")
        .about(None)
        .separator()
        .hide()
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
            open_token_page,
            save_update_token,
            create_world,
            delete_world,
            rename_world,
            sign_in,
            cancel_sign_in,
            sign_out,
            overview,
            sent,
            set_open,
            set_undecided,
            for_players,
            notes,
            add_note,
            file_note,
            delete_note,
            gaps,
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
            add_section,
            rename_section,
            move_section,
            delete_section,
            set_category,
            add_category,
            rename_category,
            move_category,
            delete_category,
            rename_record,
            delete_record,
            trash,
            search,
            add_map,
            add_pin,
            open_pin,
            connect_pin,
            create_record_for_pin,
            move_pin,
            remove_pin,
            bring_back,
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
            let RunEvent::WindowEvent { event, .. } = event else {
                return;
            };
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
