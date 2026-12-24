//! What the window receives.

use serde::Serialize;
use std::collections::HashMap;
use world_builder_core::{
    BackupKind, Body, Content, FieldKind, GapKind, Id, Item, Month, PinRow, Question, Related,
    Result, Scope, Shown, Side, Store, View, Viewer, Visibility, Writing,
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Named {
    pub id: Id,
    pub name: String,
}

impl From<world_builder_core::Named> for Named {
    fn from(n: world_builder_core::Named) -> Named {
        Named {
            id: n.id,
            name: n.name,
        }
    }
}

#[derive(Debug, Serialize)]
pub struct Overview {
    /// The same as long as nothing was written.
    pub revision: String,
    pub name: String,
    pub records: Vec<Named>,
    pub maps: Vec<MapView>,
    /// In the order of the tree; what is below one follows it.
    pub categories: Vec<CategoryView>,
    pub templates: Vec<Named>,
    pub relations: Vec<RelationView>,
    pub calendar: Vec<Month>,
    /// Quick notes that wait to be filed.
    pub notes: usize,
    #[serde(flatten)]
    pub sent: Sent,
}

/// Whether the other computers have what was written here.
#[derive(Debug, Serialize)]
pub struct Sent {
    pub unsent: usize,
    pub others_have_everything: bool,
}

#[derive(Debug, Serialize)]
pub struct ForPlayers {
    pub records: Vec<Named>,
    pub maps: Vec<MapView>,
    pub calendar: Vec<Month>,
}

/// A quick note, not filed yet.
#[derive(Debug, Serialize)]
pub struct NoteView {
    pub id: Id,
    pub text: String,
    pub at: i64,
}

/// A record in which something is missing.
#[derive(Debug, Serialize)]
pub struct GapView {
    pub record: Id,
    pub name: String,
    /// Titles of what is marked "not decided yet".
    pub undecided: Vec<String>,
    /// Titles of what is empty.
    pub empty: Vec<String>,
    pub only_a_name: bool,
}

/// A type of link, and what it is called from the other side.
#[derive(Debug, Serialize)]
pub struct RelationView {
    pub id: Id,
    pub name: String,
    pub inverse: String,
}

#[derive(Debug, Serialize)]
pub struct CategoryView {
    pub id: Id,
    pub name: String,
    pub parent: Option<Id>,
    pub depth: usize,
    /// Those directly in it.
    pub records: Vec<Id>,
}

#[derive(Debug, Serialize)]
pub struct MapView {
    pub id: Id,
    /// The record it belongs to.
    pub record: Id,
    pub name: String,
    pub image: String,
    pub open: bool,
    pub pins: Vec<PinView>,
}

#[derive(Debug, Serialize)]
pub struct PinView {
    pub id: Id,
    pub open: bool,
    /// The record it opens.
    pub record: Option<Id>,
    pub label: String,
    pub x: u32,
    pub y: u32,
}

/// Something in the trash.
#[derive(Debug, Serialize)]
pub struct Deleted {
    pub id: Id,
    pub kind: &'static str,
    pub name: String,
    pub at: i64,
}

#[derive(Debug, Serialize)]
pub struct PageView {
    pub id: Id,
    pub name: String,
    pub template: Option<Id>,
    pub categories: Vec<Id>,
    pub fields: Vec<FieldView>,
    pub sections: Vec<SectionView>,
    /// Links that no field shows.
    pub links: Vec<LinkView>,
    pub linked_from: Vec<Named>,
}

/// What the owner said about a text, link, map or pin.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Marks {
    /// Whether players may see it.
    pub open: bool,
    /// Marked "not decided yet".
    pub undecided: bool,
}

pub fn marks(body: &Body) -> Marks {
    let undecided = |w: &Writing| *w == Writing::Undecided;
    Marks {
        open: body.visibility() == Some(Visibility::Open),
        undecided: matches!(body, Body::Section { writing, .. } if undecided(writing)),
    }
}

/// A field of the record's template.
#[derive(Debug, Serialize)]
pub struct FieldView {
    pub id: Id,
    pub name: String,
    pub expects: FieldKind,
    pub values: Vec<ValueView>,
    pub links: Vec<LinkView>,
}

#[derive(Debug, Serialize)]
pub struct ValueView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub content: Content,
}

#[derive(Debug, Serialize)]
pub struct LinkView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub label: String,
    pub record: Id,
    pub name: String,
}

impl From<Related> for LinkView {
    fn from(r: Related) -> LinkView {
        LinkView {
            marks: marks(&r.link.body),
            id: r.link.id,
            label: r.label,
            record: r.record,
            name: r.name,
        }
    }
}

/// An earlier text of a section or field.
#[derive(Debug, Serialize)]
pub struct Version {
    pub section: Id,
    pub title: String,
    pub content: Content,
    pub at: i64,
    pub here: bool,
}

#[derive(Debug, Serialize)]
pub struct BackupView {
    pub name: String,
    pub kind: &'static str,
    pub at: i64,
}

#[derive(Debug, Serialize)]
pub struct SectionView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub title: String,
    pub content: Content,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct SideView {
    pub device_name: String,
    pub last_update: i64,
    pub changed_items: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct QuestionView {
    pub this: SideView,
    pub other: SideView,
    /// Names of what was changed differently on both.
    pub changed_on_both: Vec<String>,
}

pub fn worlds(store: &Store) -> Result<Vec<Named>> {
    Ok(store.all("world")?.into_iter().map(named).collect())
}

/// The one deleted last comes first.
pub fn deleted_worlds(store: &Store) -> Result<Vec<Named>> {
    let mut deleted = store.trash()?;
    deleted.retain(|i| matches!(i.body, Body::World { .. }));
    Ok(deleted.into_iter().map(named).collect())
}

/// Deleted records and categories of a world, and what was deleted from the
/// records and maps it has. What was deleted last comes first.
pub fn trash(store: &Store, world: &str) -> Result<Vec<Deleted>> {
    let mut found = vec![];
    for item in store.trash()? {
        let name = match &item.body {
            Body::Record {
                world: of, name, ..
            }
            | Body::Category {
                world: of,
                campaign: None,
                name,
                ..
            } if of == world => name.clone(),
            Body::Note {
                world: of,
                campaign: None,
                text,
            } if of.as_deref().is_none_or(|w| w == world) => text.chars().take(80).collect(),
            Body::Section { record, title, .. } => {
                let view = store.view(Scope::World(world), Viewer::Owner)?;
                match view.name(record)? {
                    Some(record) if title.is_empty() => record,
                    Some(record) => format!("{record}, {title}"),
                    None => continue,
                }
            }
            Body::Pin {
                map, record, title, ..
            } => {
                let view = store.view(Scope::World(world), Viewer::Owner)?;
                if view.item(map)?.is_none() {
                    continue;
                }
                let name = match record {
                    Some(record) => view.name(record)?,
                    None => None,
                };
                name.unwrap_or_else(|| title.clone())
            }
            _ => continue,
        };
        found.push(Deleted {
            kind: item.body.kind(),
            name,
            at: item.at,
            id: item.id,
        });
    }
    Ok(found)
}

fn named(item: Item) -> Named {
    Named {
        name: name_of(&item.body),
        id: item.id,
    }
}

pub fn sent(store: &Store) -> Result<Sent> {
    let status = store.sync_status()?;
    Ok(Sent {
        unsent: status.unsent,
        others_have_everything: status.others_have_everything,
    })
}

fn records_and_maps(view: &View) -> Result<(Vec<Named>, Vec<MapView>)> {
    let mut records = vec![];
    let mut maps = vec![];
    let mut maps_of: HashMap<Id, Vec<Shown>> = HashMap::new();
    for map in view.maps()? {
        if let Body::Map { record, .. } = &map.body {
            maps_of.entry(record.clone()).or_default().push(map);
        }
    }
    for record in view.records()? {
        for map in maps_of.remove(&record.id).unwrap_or_default() {
            let page = view.map(&map.id)?;
            maps.push(MapView {
                open: marks(&map.body).open,
                name: name_of(&map.body),
                image: map.body.image().unwrap_or_default().into(),
                pins: page.pins.into_iter().filter_map(pin_view).collect(),
                record: record.id.clone(),
                id: map.id,
            });
        }
        records.push(Named {
            name: name_of(&record.body),
            id: record.id,
        });
    }
    Ok((records, maps))
}

/// What players may see of a world.
pub fn for_players(store: &Store, world: &str) -> Result<ForPlayers> {
    let view = store.view(Scope::World(world), Viewer::Player)?;
    let (records, maps) = records_and_maps(&view)?;
    Ok(ForPlayers {
        records,
        maps,
        calendar: store.calendar(world)?,
    })
}

pub fn overview(store: &Store, world: &str, revision: String) -> Result<Overview> {
    let view = store.view(Scope::World(world), Viewer::Owner)?;
    let (records, maps) = records_and_maps(&view)?;
    let mut categories: Vec<CategoryView> = vec![];
    // Those above the one at hand, from the main category down.
    let mut above: Vec<Id> = vec![];
    for row in view.categories()? {
        let id = row.category.id;
        above.truncate(row.depth);
        let records = view.records_in(&id, false)?;
        categories.push(CategoryView {
            name: name_of(&row.category.body),
            parent: above.last().cloned(),
            depth: row.depth,
            records: records.into_iter().map(|r| r.id).collect(),
            id: id.clone(),
        });
        above.push(id);
    }
    let relations = view.parts("relation", world)?.into_iter();
    let templates = view.parts("template", world)?.into_iter();
    Ok(Overview {
        revision,
        name: name_of(&store.get(world)?.body),
        records,
        maps,
        categories,
        templates: templates
            .map(|t| Named {
                name: name_of(&t.body),
                id: t.id,
            })
            .collect(),
        relations: relations
            .filter_map(|r| match r.body {
                Body::Relation { name, inverse, .. } => Some(RelationView {
                    id: r.id,
                    name,
                    inverse,
                }),
                _ => None,
            })
            .collect(),
        calendar: store.calendar(world)?,
        notes: view.quick_notes()?.len(),
        sent: sent(store)?,
    })
}

fn pin_view(row: PinRow) -> Option<PinView> {
    let open = marks(&row.pin.body).open;
    let Body::Pin { x, y, record, .. } = row.pin.body else {
        return None;
    };
    Some(PinView {
        open,
        record,
        id: row.pin.id,
        label: row.label,
        x,
        y,
    })
}

pub fn page(view: &View, record: &str) -> Result<PageView> {
    let page = view.page(record)?;
    let sections = page.sections.into_iter().filter_map(|s| {
        let marks = marks(&s.body);
        match s.body {
            Body::Section { title, content, .. } => Some(SectionView {
                id: s.id,
                marks,
                title,
                content,
            }),
            _ => None,
        }
    });
    let fields = page.fields.into_iter().map(|f| FieldView {
        id: f.field,
        name: f.name,
        expects: f.expects,
        values: f.values.into_iter().filter_map(value).collect(),
        links: f.records.into_iter().map(LinkView::from).collect(),
    });
    let template = match &page.record.body {
        Body::Record { template, .. } => template.clone(),
        _ => None,
    };
    Ok(PageView {
        template,
        categories: page.categories,
        fields: fields.collect(),
        links: page.links.into_iter().map(LinkView::from).collect(),
        id: record.into(),
        name: name_of(&page.record.body),
        sections: sections.collect(),
        linked_from: page.mentioned_in.into_iter().map(Named::from).collect(),
    })
}

fn value(section: Shown) -> Option<ValueView> {
    let marks = marks(&section.body);
    match section.body {
        Body::Section { content, .. } => Some(ValueView {
            id: section.id,
            marks,
            content,
        }),
        _ => None,
    }
}

/// Saves this close together are one piece of work.
const ONE_SITTING: i64 = 10 * 60 * 1000;

/// Earlier texts of a page from the last 30 days, newest first. Of what was
/// written in one sitting, only the end is listed, and what was there before
/// the user went back to an earlier text.
pub fn versions(store: &Store, view: &View, record: &str) -> Result<Vec<Version>> {
    let page = view.page(record)?;
    let mut parts: Vec<(Id, String)> = vec![];
    for field in page.fields {
        let values = field.values.into_iter();
        parts.extend(values.map(|v| (v.id, field.name.clone())));
    }
    for section in page.sections {
        parts.push((section.id, name_of(&section.body)));
    }
    let mut found = vec![];
    for (id, title) in parts {
        let history = store.history(&id)?;
        for (n, pair) in history.windows(2).enumerate() {
            let [newer, version] = pair else { continue };
            let (Body::Section { content, .. }, Body::Section { content: after, .. }) =
                (&version.body, &newer.body)
            else {
                continue;
            };
            let went_back = history[n + 2..]
                .iter()
                .any(|v| matches!(&v.body, Body::Section { content, .. } if content == after));
            let together =
                newer.device == version.device && newer.at - version.at < ONE_SITTING && !went_back;
            let empty = matches!(content, Content::Text(t) if t.trim().is_empty());
            if !together && !empty && content != after {
                found.push(Version {
                    section: id.clone(),
                    title: title.clone(),
                    content: content.clone(),
                    at: version.at,
                    here: version.device == store.device_id(),
                });
            }
        }
    }
    found.sort_by_key(|v| -v.at);
    Ok(found)
}

pub fn notes(view: &View) -> Result<Vec<NoteView>> {
    let notes = view.quick_notes()?.into_iter();
    Ok(notes
        .filter_map(|n| match n.body {
            Body::Note { text, .. } => Some(NoteView {
                id: n.id,
                text,
                at: n.at,
            }),
            _ => None,
        })
        .collect())
}

/// Records with something the owner did not decide first, then the others.
pub fn gaps(view: &View) -> Result<Vec<GapView>> {
    let mut found: Vec<GapView> = vec![];
    for gap in view.gaps()? {
        if found.last().is_none_or(|f| f.record != gap.record.id) {
            found.push(GapView {
                record: gap.record.id,
                name: gap.record.name,
                undecided: vec![],
                empty: vec![],
                only_a_name: false,
            });
        }
        let Some(row) = found.last_mut() else {
            continue;
        };
        match gap.kind {
            GapKind::Undecided => row.undecided.push(gap.what),
            GapKind::Empty => row.empty.push(gap.what),
            GapKind::NothingWritten => row.only_a_name = true,
        }
    }
    found.sort_by_key(|g| g.undecided.is_empty());
    Ok(found)
}

pub fn backups(store: &Store) -> Result<Vec<BackupView>> {
    let all = store.all_backups()?.into_iter();
    Ok(all
        .map(|b| BackupView {
            name: b.name,
            kind: match b.kind {
                BackupKind::Full => "full",
                BackupKind::ThisComputer => "this_computer",
                BackupKind::OtherComputer => "other_computer",
                BackupKind::BeforeReturn => "before_return",
            },
            at: b.at,
        })
        .collect())
}

pub fn question_view(store: &Store, question: &Question) -> Result<QuestionView> {
    let mut names = vec![];
    for id in &question.changed_on_both {
        let Some(item) = store.get_any(id)? else {
            continue;
        };
        // A part of a page is only understood together with its record.
        let own = name_of(&item.body);
        let whole = match item.body.refs().first() {
            Some((id, "record" | "map")) => store.get_any(id)?.map(|i| name_of(&i.body)),
            _ => None,
        };
        let parts = [whole.unwrap_or_default(), own];
        let parts: Vec<String> = parts.into_iter().filter(|p| !p.is_empty()).collect();
        names.push(parts.join(", "));
    }
    let side = |s: &Side| SideView {
        device_name: s.device_name.clone(),
        last_update: s.last_update,
        changed_items: s.changed_items,
    };
    Ok(QuestionView {
        this: side(&question.this),
        other: side(&question.other),
        changed_on_both: names,
    })
}

fn name_of(body: &Body) -> String {
    match body {
        Body::World { name }
        | Body::Record { name, .. }
        | Body::Map { name, .. }
        | Body::Name { name, .. }
        | Body::Category { name, .. }
        | Body::Template { name, .. } => name.clone(),
        Body::Section { title, .. } | Body::Pin { title, .. } => title.clone(),
        _ => String::new(),
    }
}
