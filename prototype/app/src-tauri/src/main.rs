//! The prototype window. It simulates two computers in one program, so the
//! choice screen can be tried without a second machine or a cloud account.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod sample;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::http::{Response, StatusCode};
use tauri::{AppHandle, Manager, State};
use world_builder_core::{
    Body, Choice, FolderTransport, Item, Outcome, Question, Scope, Store, SystemClock, Viewer,
};

type Answer<T> = Result<T, String>;

struct Computer {
    store: Store,
    /// The choice screen that is open on this computer.
    question: Option<Question>,
}

struct Practice {
    computers: [Computer; 2],
    cloud: FolderTransport,
}

struct App {
    practice: Mutex<Practice>,
    self_test: bool,
}

impl Practice {
    fn open(dir: PathBuf) -> world_builder_core::Result<Practice> {
        let clock = Arc::new(SystemClock);
        let cloud = FolderTransport::new(&dir.join("cloud"), clock.clone())?;
        let open = |folder: &str, name: &str| -> world_builder_core::Result<Computer> {
            Ok(Computer {
                store: Store::open(&dir.join(folder), name, clock.clone())?,
                question: None,
            })
        };
        let mut practice = Practice {
            computers: [open("pc", "Windows PC")?, open("mac", "MacBook")?],
            cloud,
        };
        if practice.computers[0].store.all("world")?.is_empty() {
            sample::fill(&mut practice.computers[0].store)?;
            for i in [0, 1, 0] {
                practice.computers[i].store.sync(&practice.cloud)?;
            }
        }
        Ok(practice)
    }
}

#[derive(Serialize)]
struct Named {
    id: String,
    name: String,
}

#[derive(Serialize)]
struct Overview {
    device_name: String,
    world_name: String,
    records: Vec<Named>,
    map: Option<MapView>,
    unsent: usize,
    others_have_everything: bool,
}

#[derive(Serialize)]
struct MapView {
    id: String,
    name: String,
    image: String,
    pins: Vec<PinView>,
}

#[derive(Serialize)]
struct PinView {
    id: String,
    title: String,
    record: Option<String>,
    x: u16,
    y: u16,
}

#[derive(Serialize)]
struct Page {
    id: String,
    name: String,
    sections: Vec<SectionView>,
    linked_from: Vec<Named>,
}

#[derive(Serialize)]
struct SectionView {
    id: String,
    title: String,
    text: String,
}

#[derive(Serialize)]
struct Found {
    record: String,
    record_name: String,
    text: String,
}

#[derive(Serialize)]
struct SideView {
    device_name: String,
    last_update: i64,
    changed_items: usize,
}

#[derive(Serialize)]
struct QuestionView {
    this: SideView,
    other: SideView,
    /// Names of what was changed differently on both.
    changed_on_both: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum Answered {
    This,
    Other,
    Merge,
}

fn on<T>(
    app: &State<App>,
    device: usize,
    work: impl FnOnce(&mut Computer, &FolderTransport) -> world_builder_core::Result<T>,
) -> Answer<T> {
    let mut practice = app.practice.lock().map_err(|e| e.to_string())?;
    let Practice { computers, cloud } = &mut *practice;
    let computer = computers.get_mut(device).ok_or("no such computer")?;
    work(computer, cloud).map_err(|e| e.to_string())
}

fn name_of(item: &Item) -> String {
    match &item.body {
        Body::World { name } | Body::Record { name, .. } | Body::Map { name, .. } => name.clone(),
        Body::Section { title, .. } | Body::Pin { title, .. } => title.clone(),
        _ => String::new(),
    }
}

#[tauri::command]
fn overview(app: State<App>, device: usize) -> Answer<Overview> {
    on(&app, device, |c, _| {
        let s = &c.store;
        let world = s.all("world")?.remove(0);
        let records: Vec<Named> = s
            .world_records(&world.id)?
            .iter()
            .map(|r| Named {
                id: r.id.clone(),
                name: name_of(r),
            })
            .collect();
        let map = match s.children("map", &world.id)?.pop() {
            Some(map) => Some(MapView {
                name: name_of(&map),
                image: map.body.image().unwrap_or_default().into(),
                pins: s
                    .children("pin", &map.id)?
                    .into_iter()
                    .filter_map(|p| match p.body {
                        Body::Pin {
                            title,
                            record,
                            x,
                            y,
                            ..
                        } => Some(PinView {
                            id: p.id,
                            title,
                            record,
                            x,
                            y,
                        }),
                        _ => None,
                    })
                    .collect(),
                id: map.id,
            }),
            None => None,
        };
        let status = s.sync_status()?;
        Ok(Overview {
            device_name: s.device_name()?,
            world_name: name_of(&world),
            records,
            map,
            unsent: status.unsent,
            others_have_everything: status.others_have_everything,
        })
    })
}

#[tauri::command]
fn page(app: State<App>, device: usize, record: String) -> Answer<Page> {
    on(&app, device, |c, _| {
        let s = &c.store;
        let item = s.get(&record)?;
        let sections = s
            .children("section", &record)?
            .into_iter()
            .filter_map(|i| match i.body {
                Body::Section { title, text, .. } => Some(SectionView {
                    id: i.id,
                    title,
                    text,
                }),
                _ => None,
            })
            .collect();
        let link = format!("(record:{record})");
        let mut linked_from: Vec<Named> = vec![];
        for section in s.all("section")? {
            if let Body::Section {
                record: from, text, ..
            } = &section.body
                && text.contains(&link)
                && linked_from.iter().all(|n| n.id != *from)
                && let Ok(from) = s.get(from)
            {
                linked_from.push(Named {
                    name: name_of(&from),
                    id: from.id,
                });
            }
        }
        Ok(Page {
            name: name_of(&item),
            id: record,
            sections,
            linked_from,
        })
    })
}

#[tauri::command]
fn save_text(app: State<App>, device: usize, section: String, text: String) -> Answer<()> {
    on(&app, device, |c, _| {
        if c.store.text(&section)? != text {
            c.store.set_text(&section, &text)?;
        }
        Ok(())
    })
}

#[tauri::command]
fn add_record(app: State<App>, device: usize, name: String) -> Answer<String> {
    on(&app, device, |c, _| {
        let world = c.store.all("world")?.remove(0);
        c.store.atomically(|s| {
            let record = s.add_record(&world.id, &name)?;
            s.add_section(&record, "Description", "")?;
            Ok(record)
        })
    })
}

#[tauri::command]
fn add_pin(
    app: State<App>,
    device: usize,
    map: String,
    title: String,
    x: u16,
    y: u16,
) -> Answer<String> {
    on(&app, device, |c, _| {
        c.store.add(Body::Pin {
            map,
            record: None,
            title,
            x,
            y,
        })
    })
}

#[tauri::command]
fn move_pin(app: State<App>, device: usize, pin: String, x: u16, y: u16) -> Answer<()> {
    on(&app, device, |c, _| {
        let mut body = c.store.get(&pin)?.body;
        if let Body::Pin { x: px, y: py, .. } = &mut body {
            (*px, *py) = (x, y);
        }
        c.store.put(&pin, &body)
    })
}

#[tauri::command]
fn search(app: State<App>, device: usize, query: String) -> Answer<Vec<Found>> {
    on(&app, device, |c, _| {
        let world = c.store.all("world")?.remove(0);
        let hits = c
            .store
            .search(&query, Scope::World(&world.id), Viewer::Owner)?;
        Ok(hits
            .into_iter()
            .take(30)
            .map(|h| Found {
                record: h.record,
                record_name: h.record_name,
                text: h.text,
            })
            .collect())
    })
}

/// Synchronizes. Gives back a question when both computers changed something.
#[tauri::command]
fn sync(app: State<App>, device: usize) -> Answer<Option<QuestionView>> {
    on(&app, device, |c, cloud| {
        let outcome = c.store.sync(cloud)?;
        show(c, outcome)
    })
}

#[tauri::command]
fn answer(app: State<App>, device: usize, choice: Answered) -> Answer<Option<QuestionView>> {
    on(&app, device, |c, cloud| {
        let Some(question) = c.question.take() else {
            return Ok(None);
        };
        let choice = match choice {
            Answered::This => Choice::ThisComputer,
            Answered::Other => Choice::OtherComputer,
            Answered::Merge => Choice::Merge,
        };
        let outcome = c.store.answer(cloud, &question, choice)?;
        show(c, outcome)
    })
}

fn show(c: &mut Computer, outcome: Outcome) -> world_builder_core::Result<Option<QuestionView>> {
    c.question = None;
    let Outcome::Ask(question) = outcome else {
        return Ok(None);
    };
    let mut names = vec![];
    for id in &question.changed_on_both {
        if let Some(item) = c.store.get_any(id)? {
            let name = match &item.body {
                Body::Section { record, title, .. } => {
                    let record = c.store.get_any(record)?;
                    format!(
                        "{}, {title}",
                        record.map(|r| name_of(&r)).unwrap_or_default()
                    )
                }
                _ => name_of(&item),
            };
            names.push(name);
        }
    }
    let side = |s: &world_builder_core::Side| SideView {
        device_name: s.device_name.clone(),
        last_update: s.last_update,
        changed_items: s.changed_items,
    };
    let view = QuestionView {
        this: side(&question.this),
        other: side(&question.other),
        changed_on_both: names,
    };
    c.question = Some(*question);
    Ok(Some(view))
}

#[tauri::command]
fn is_self_test(app: State<App>) -> bool {
    app.self_test
}

/// Ends the self-test: the results go to the terminal and to a file, since a
/// Windows program without a console cannot print.
#[tauri::command]
fn finish_self_test(app: State<App>, handle: AppHandle, report: String, passed: bool) {
    if !app.self_test {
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

fn image(handle: &AppHandle, name: &str) -> Option<Vec<u8>> {
    let app = handle.state::<App>();
    let practice = app.practice.lock().ok()?;
    // Only names of images: 64 letters and digits, never a path.
    if name.len() != 64 || !name.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return None;
    }
    practice
        .computers
        .iter()
        .find_map(|c| c.store.image(name).ok())
}

fn main() {
    let self_test = std::env::args().any(|a| a == "--self-test");
    tauri::Builder::default()
        .setup(move |app| {
            let dir = if self_test {
                std::env::temp_dir().join(format!("world-builder-self-test-{}", std::process::id()))
            } else {
                app.path().app_data_dir()?.join("practice")
            };
            app.manage(App {
                practice: Mutex::new(Practice::open(dir)?),
                self_test,
            });
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("image", |context, request, responder| {
            let handle = context.app_handle().clone();
            std::thread::spawn(move || {
                let name = request.uri().path().trim_start_matches('/').to_string();
                let answer = match image(&handle, &name) {
                    Some(bytes) => Response::builder()
                        .header("Content-Type", "image/jpeg")
                        .body(bytes),
                    None => Response::builder()
                        .status(StatusCode::NOT_FOUND)
                        .body(vec![]),
                };
                if let Ok(answer) = answer {
                    responder.respond(answer);
                }
            });
        })
        .invoke_handler(tauri::generate_handler![
            overview,
            page,
            save_text,
            add_record,
            add_pin,
            move_pin,
            search,
            sync,
            answer,
            is_self_test,
            finish_self_test
        ])
        .run(tauri::generate_context!())
        .expect("the window could not be opened");
}
