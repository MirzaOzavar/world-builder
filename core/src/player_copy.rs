//! A copy of a campaign for one of its players: what is open to that player and nothing
//! else, encrypted with a key of its own.
//!
//! It is written anew from what a [`View`] gives that player, field by field. So
//! something that is added to the data later is not in a copy until it is put here. All
//! identities are made anew for each copy: those of the data would be the same in the
//! copies of two players, who could compare them.
//!
//! ```text
//! "ea-copy1"                   8 bytes
//! where the contents begin     8 bytes, the smallest first
//! each file, encrypted         pictures, maps and what belongs to the maps
//! the contents, encrypted      JSON: `Contents`
//! ```
//!
//! What is encrypted is 12 bytes that are never used twice with a key, and then what
//! AES-256-GCM makes of it. It is bound to its name, so nothing can stand in the place of
//! something else. Without the key one sees how large the files are, and no more.

use crate::headings::Heading;
use crate::model::{
    Body, Certainty, Content, Date, Hour, Id, Month, Period, Truth, Visibility, Week, sha256,
};
use crate::picture_remarks::without_remarks;
use crate::players::KNOWN;
use crate::store::Store;
use crate::view::{Named, Page, Related, Scope, Shown, View, Viewer};
use crate::{Error, Result, index, turkish};
use aes_gcm::aead::{Aead, KeyInit, Payload};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use base64::prelude::{BASE64_URL_SAFE_NO_PAD, Engine};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::io::{Seek, SeekFrom, Write};

const SIGN: &[u8; 8] = b"ea-copy1";
/// What the contents are bound to. Files have names of other letters.
const CONTENTS: &str = "contents";
const START: u64 = 16;

/// What was written for a player.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PlayerCopy {
    /// Opens the copy. It is nowhere in it.
    pub key: String,
    pub records: usize,
    pub maps: usize,
    pub pictures: usize,
    /// Files that this computer does not have, or cannot give away.
    pub missing: usize,
    /// Pages the player does not know of, whose names stand in texts that are open.
    pub named: Vec<String>,
}

/// All that a player gets, as the page for players reads it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Contents {
    pub campaign: String,
    pub player: Player,
    /// In milliseconds since 1970.
    pub made: i64,
    pub calendar: Vec<Month>,
    pub week: Week,
    pub today: Option<Day>,
    pub records: Vec<Record>,
    pub maps: Vec<Map>,
    /// Where each file begins, and how long it is.
    pub files: BTreeMap<String, (u64, u64)>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Player {
    pub id: Id,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Day {
    pub date: Date,
    pub hour: Option<Hour>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Record {
    pub id: Id,
    pub name: String,
    pub heading: Heading,
    /// A small version of its first picture, for lists.
    pub small: Option<String>,
    pub names: Vec<Name>,
    pub when: Option<Moment>,
    pub fields: Vec<Field>,
    pub sections: Vec<Text>,
    pub links: Vec<Link>,
    pub pictures: Vec<Picture>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Name {
    pub name: String,
    pub said: Said,
}

/// What is said about something besides what it is.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Said {
    pub rumor: bool,
    pub from: Option<Date>,
    pub to: Option<Date>,
    pub note: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Moment {
    pub from: Option<Date>,
    pub to: Option<Date>,
    pub certainty: Certainty,
    pub words: String,
    pub elsewhere: String,
    pub rumor: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Field {
    pub name: String,
    pub values: Vec<Text>,
    pub links: Vec<Link>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Text {
    /// Empty for the value of a field.
    pub title: String,
    pub value: Value,
    pub said: Said,
    /// Not every player sees it.
    pub some: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", content = "value", rename_all = "snake_case")]
pub enum Value {
    /// Markdown, with links to the records of this copy.
    Text(String),
    Number(String),
    YesNo(bool),
    Date(Moment),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Link {
    pub label: String,
    pub record: Id,
    pub said: Said,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Picture {
    pub file: String,
    pub caption: String,
    pub some: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Map {
    pub id: Id,
    pub record: Id,
    pub name: String,
    pub image: String,
    pub relief: Option<String>,
    pub coast: Option<String>,
    pub size: Option<[u32; 2]>,
    pub pin_size: u32,
    pub styles: Option<BTreeMap<String, String>>,
    pub painted: Option<String>,
    pub political: Vec<Political>,
    pub pins: Vec<Pin>,
    pub roads: Vec<Road>,
    pub party: Option<[u32; 2]>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Political {
    pub id: Id,
    pub name: String,
    pub colors: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Pin {
    pub id: Id,
    pub record: Option<Id>,
    pub label: String,
    pub note: String,
    pub x: u32,
    pub y: u32,
    pub icon: String,
    pub color: String,
    pub from_zoom: u32,
    pub size: u32,
    pub style: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Road {
    pub id: Id,
    pub label: String,
    pub from: Id,
    pub to: Id,
    pub points: Vec<[u32; 2]>,
    pub joints: Option<Vec<[u32; 2]>>,
    pub style: Option<String>,
}

impl Store {
    /// Writes the copy of a campaign for one of its players. `small` makes the small
    /// version of the picture with this name.
    pub fn write_player_copy(
        &self,
        campaign: &str,
        player: &str,
        out: impl Write + Seek,
        small: impl Fn(&str) -> Option<Vec<u8>>,
    ) -> Result<PlayerCopy> {
        let scope = Scope::Campaign(campaign);
        let owner = self.view(scope, Viewer::Owner)?;
        let Some(player) = owner
            .player_characters()?
            .into_iter()
            .find(|p| p.id == player)
        else {
            return Err(Error::NotFound(format!("player {player}")));
        };
        let view = self.view(scope, Viewer::One(&player.id))?;
        let mut key = [0; 32];
        fill(&mut key)?;
        let mut writer = Writer {
            store: self,
            view: &view,
            known: view.records()?.into_iter().map(|r| r.id).collect(),
            ids: Identities::new()?,
            safe: Safe::with(&key),
            out,
            at: START,
            files: BTreeMap::new(),
            written: HashMap::new(),
            missing: BTreeSet::new(),
        };
        writer.out.write_all(SIGN)?;
        writer.out.write_all(&[0; 8])?;
        let contents = writer.contents(&player, small)?;
        let start = writer.at;
        writer.keep(CONTENTS, &serde_json::to_vec(&contents)?)?;
        writer.out.seek(SeekFrom::Start(SIGN.len() as u64))?;
        writer.out.write_all(&start.to_le_bytes())?;
        writer.out.flush()?;
        Ok(PlayerCopy {
            key: BASE64_URL_SAFE_NO_PAD.encode(key),
            records: contents.records.len(),
            maps: contents.maps.len(),
            pictures: contents.records.iter().map(|r| r.pictures.len()).sum(),
            missing: writer.missing.len(),
            named: closed_names(&owner, &writer.known, &contents)?,
        })
    }
}

fn fill(bytes: &mut [u8]) -> Result<()> {
    getrandom::fill(bytes).map_err(|e| Error::NotAllowed(format!("no random numbers: {e}")))
}

/// Encrypts and decrypts with one key.
struct Safe(Aes256Gcm);

impl Safe {
    fn with(key: &[u8; 32]) -> Safe {
        Safe(Aes256Gcm::new(&Key::<Aes256Gcm>::from(*key)))
    }

    fn close(&self, name: &str, open: &[u8]) -> Result<Vec<u8>> {
        // A key is used for one copy only, which has far fewer files than would make two
        // of these the same.
        let mut once = [0; 12];
        fill(&mut once)?;
        let what = Payload {
            msg: open,
            aad: name.as_bytes(),
        };
        let closed = self.0.encrypt(&Nonce::from(once), what);
        let closed = closed.map_err(|_| Error::NotAllowed("this is too large".into()))?;
        Ok([&once[..], &closed].concat())
    }

    fn open(&self, name: &str, closed: &[u8]) -> Result<Vec<u8>> {
        let wrong = || Error::Damaged("this copy, or its key is another one".into());
        let (once, rest) = closed.split_first_chunk::<12>().ok_or_else(wrong)?;
        let what = Payload {
            msg: rest,
            aad: name.as_bytes(),
        };
        self.0
            .decrypt(&Nonce::from(*once), what)
            .map_err(|_| wrong())
    }
}

/// New identities, the same each time for the same one of the data.
struct Identities([u8; 32]);

impl Identities {
    fn new() -> Result<Identities> {
        let mut secret = [0; 32];
        fill(&mut secret)?;
        Ok(Identities(secret))
    }

    fn of(&self, id: &str) -> Id {
        let mut name = sha256(&[&self.0, id.as_bytes()].concat());
        name.truncate(20);
        name
    }
}

struct Writer<'a, O> {
    store: &'a Store,
    view: &'a View<'a>,
    /// The records the player knows of.
    known: BTreeSet<Id>,
    ids: Identities,
    safe: Safe,
    out: O,
    at: u64,
    files: BTreeMap<String, (u64, u64)>,
    /// The names of files that are written already, by those they have here.
    written: HashMap<String, Option<String>>,
    missing: BTreeSet<String>,
}

impl<O: Write> Writer<'_, O> {
    fn contents(
        &mut self,
        player: &Named,
        small: impl Fn(&str) -> Option<Vec<u8>>,
    ) -> Result<Contents> {
        let (view, store) = (self.view, self.store);
        let mut headings = HashMap::new();
        for (heading, records) in view.headings()? {
            headings.extend(records.into_iter().map(|r| (r, heading)));
        }
        let (mut records, mut maps) = (vec![], vec![]);
        for record in view.records()? {
            let page = view.page(&record.id)?;
            for map in &page.maps {
                maps.extend(self.map(&map.id)?);
            }
            let heading = headings.get(&record.id).copied();
            let mut record = self.record(page, heading.unwrap_or(Heading::Others))?;
            if let Some(first) = view.parts("picture", &record.0)?.first()
                && let Some(image) = first.body.image()
            {
                let made = || small(image).as_deref().and_then(without_remarks);
                record.1.small = self.file(&format!("small {image}"), made)?;
            }
            records.push(record.1);
        }
        let campaign = match store.get(view.campaign().unwrap_or_default())?.body {
            Body::Campaign { name, .. } => name,
            _ => String::new(),
        };
        Ok(Contents {
            campaign,
            player: Player {
                id: self.ids.of(&player.id),
                name: player.name.clone(),
            },
            made: store.clock.now(),
            calendar: store.calendar(view.world())?,
            week: store.week(view.world())?,
            today: view.today()?.map(|t| Day {
                date: t.date,
                hour: t.hour,
            }),
            records,
            maps,
            files: std::mem::take(&mut self.files),
        })
    }

    /// Encrypts something under a name and writes it.
    fn keep(&mut self, name: &str, open: &[u8]) -> Result<(u64, u64)> {
        let closed = self.safe.close(name, open)?;
        self.out.write_all(&closed)?;
        let place = (self.at, closed.len() as u64);
        self.at += place.1;
        Ok(place)
    }

    /// Writes a file once and gives its name in the copy, if there is such a file.
    fn file(
        &mut self,
        name: &str,
        read: impl FnOnce() -> Option<Vec<u8>>,
    ) -> Result<Option<String>> {
        if let Some(known) = self.written.get(name) {
            return Ok(known.clone());
        }
        let new = match read() {
            Some(bytes) => {
                let new = self.ids.of(name);
                let place = self.keep(&new, &bytes)?;
                self.files.insert(new.clone(), place);
                Some(new)
            }
            None => None,
        };
        self.written.insert(name.into(), new.clone());
        Ok(new)
    }

    fn picture(&mut self, image: &str) -> Result<Option<String>> {
        let store = self.store;
        let read = || without_remarks(&store.image(image).ok()?);
        let file = self.file(image, read)?;
        if file.is_none() {
            self.missing.insert(image.into());
        }
        Ok(file)
    }

    /// A file that the application made itself, such as the heights of a map. It holds
    /// numbers only.
    fn own_file(&mut self, name: Option<&str>) -> Result<Option<String>> {
        let Some(name) = name else {
            return Ok(None);
        };
        let store = self.store;
        let file = self.file(name, || store.image(name).ok())?;
        if file.is_none() {
            self.missing.insert(name.into());
        }
        Ok(file)
    }

    fn record(&mut self, page: Page, heading: Heading) -> Result<(Id, Record)> {
        let Body::Record { name, .. } = page.record.body else {
            return Err(Error::NotFound(page.record.id));
        };
        let mut pictures = vec![];
        for picture in page.pictures {
            let some = self.only_some(&picture);
            if let Body::Picture { image, caption, .. } = picture.body
                && let Some(file) = self.picture(&image)?
            {
                pictures.push(Picture {
                    file,
                    caption,
                    some,
                });
            }
        }
        let names = page.names.into_iter().filter_map(|n| match n.body {
            Body::Name {
                name, note, period, ..
            } => Some(Name {
                name,
                said: said(Truth::True, &period, note),
            }),
            _ => None,
        });
        let fields = page.fields.into_iter().map(|f| Field {
            name: f.name,
            values: f.values.into_iter().filter_map(|v| self.text(v)).collect(),
            links: self.links(f.records),
        });
        let record = Record {
            id: self.ids.of(&page.record.id),
            name,
            heading,
            small: None,
            names: names.collect(),
            when: page.event.and_then(|e| match e.body {
                Body::Event { when, truth, .. } => Some(moment(when, truth)),
                _ => None,
            }),
            fields: fields.collect(),
            sections: page
                .sections
                .into_iter()
                .filter_map(|s| self.text(s))
                .collect(),
            links: self.links(page.links),
            pictures,
        };
        Ok((page.record.id, record))
    }

    /// What is not open to all is shown to this player alone, or to some.
    fn only_some(&self, shown: &Shown) -> bool {
        shown.body.visibility() == Some(Visibility::Private)
    }

    fn text(&self, section: Shown) -> Option<Text> {
        let some = self.only_some(&section);
        let Body::Section {
            mut title,
            content,
            period,
            truth,
            ..
        } = section.body
        else {
            return None;
        };
        // It goes on with the names of the players who know it.
        if some && title.starts_with(&format!("{KNOWN} to ")) {
            title = KNOWN.into();
        }
        Some(Text {
            title,
            value: match content {
                Content::Text(text) => Value::Text(index::with_known_targets(&text, |id| {
                    self.known.contains(id).then(|| self.ids.of(id))
                })),
                Content::Number(number) => Value::Number(number),
                Content::YesNo(yes) => Value::YesNo(yes),
                Content::Date(when) => Value::Date(moment(when, Truth::True)),
            },
            said: said(truth, &period, period.note.clone()),
            some,
        })
    }

    fn links(&self, links: Vec<Related>) -> Vec<Link> {
        let link = |l: Related| match l.link.body {
            Body::Link {
                note,
                period,
                truth,
                ..
            } if self.known.contains(&l.record) => Some(Link {
                label: l.label,
                record: self.ids.of(&l.record),
                said: said(truth, &period, note),
            }),
            _ => None,
        };
        links.into_iter().filter_map(link).collect()
    }

    fn map(&mut self, id: &str) -> Result<Option<Map>> {
        let page = self.view.map(id)?;
        let Body::Map {
            record,
            name,
            image,
            relief,
            coast,
            size,
            pin_size,
            styles,
            painted,
            ..
        } = page.map.body
        else {
            return Ok(None);
        };
        // Without its picture there is nothing to show.
        let Some(image) = self.picture(&image)? else {
            return Ok(None);
        };
        let mut political = vec![];
        for shown in page.political {
            if let Body::PoliticalMap { name, colors, .. } = shown.body {
                political.push(Political {
                    id: self.ids.of(&shown.id),
                    name,
                    colors: self.own_file(colors.as_deref())?,
                });
            }
        }
        let pins = page.pins.into_iter().filter_map(|row| match row.pin.body {
            Body::Pin {
                record,
                note,
                x,
                y,
                icon,
                color,
                from_zoom,
                size,
                style,
                ..
            } => Some(Pin {
                id: self.ids.of(&row.pin.id),
                record: record
                    .filter(|r| self.known.contains(r))
                    .map(|r| self.ids.of(&r)),
                label: row.label,
                note,
                x,
                y,
                icon,
                color,
                from_zoom,
                size,
                style,
            }),
            _ => None,
        });
        let pins: Vec<Pin> = pins.collect();
        let roads = page
            .roads
            .into_iter()
            .filter_map(|row| match row.road.body {
                Body::Road {
                    from,
                    to,
                    points,
                    joints,
                    style,
                    ..
                } => Some(Road {
                    id: self.ids.of(&row.road.id),
                    label: row.label,
                    from: self.ids.of(&from),
                    to: self.ids.of(&to),
                    points,
                    joints,
                    style,
                }),
                _ => None,
            });
        Ok(Some(Map {
            id: self.ids.of(id),
            record: self.ids.of(&record),
            name,
            image,
            size,
            pin_size,
            styles,
            political,
            pins,
            roads: roads.collect(),
            party: page.party.map(|p| p.at),
            relief: self.own_file(relief.as_deref())?,
            coast: self.own_file(coast.as_deref())?,
            painted: self.own_file(painted.as_deref())?,
        }))
    }
}

fn said(truth: Truth, period: &Period, note: String) -> Said {
    Said {
        // Players are told of a falsehood that it is a rumor. See `View`.
        rumor: truth != Truth::True,
        from: period.from,
        to: period.to,
        note,
    }
}

fn moment(when: crate::model::When, truth: Truth) -> Moment {
    Moment {
        from: when.from,
        to: when.to,
        certainty: when.certainty,
        words: when.words,
        elsewhere: when.elsewhere,
        rumor: truth != Truth::True,
    }
}

/// The names of records the player does not know of, where they stand in the copy as
/// words. The owner opened these texts, and can read there what they give away.
fn closed_names(owner: &View, known: &BTreeSet<Id>, contents: &Contents) -> Result<Vec<String>> {
    let mut words = String::new();
    words_in(&serde_json::to_value(contents)?, &mut words);
    let words = turkish::plain(&words);
    let parts: BTreeSet<&str> = words.split(|c: char| !c.is_alphanumeric()).collect();
    // Everybody knows their own name, also while the page about them is closed.
    let mut open = BTreeSet::from([turkish::plain(contents.player.name.trim())]);
    let mut closed = BTreeSet::new();
    for record in owner.records()? {
        let Body::Record { name, .. } = record.body else {
            continue;
        };
        match known.contains(&record.id) {
            true => open.insert(turkish::plain(&name)),
            false => closed.insert(name),
        };
    }
    closed.retain(|name| {
        let name = turkish::plain(name.trim());
        let first = name.split(|c: char| !c.is_alphanumeric()).next();
        // Most names are not there, which their first word tells at once.
        !name.is_empty()
            && !open.contains(&name)
            && first.is_some_and(|f| parts.contains(f))
            && words.match_indices(&name).any(|(at, _)| {
                let free = |c: Option<char>| c.is_none_or(|c| !c.is_alphanumeric());
                free(words[..at].chars().next_back())
                    && free(words[at + name.len()..].chars().next())
            })
    });
    let mut closed: Vec<String> = closed.into_iter().collect();
    closed.sort_by_cached_key(|n| turkish::order(n));
    Ok(closed)
}

fn words_in(value: &serde_json::Value, to: &mut String) {
    use serde_json::Value::*;
    match value {
        String(words) => {
            to.push_str(words);
            to.push('\n');
        }
        Array(values) => values.iter().for_each(|v| words_in(v, to)),
        Object(values) => values.values().for_each(|v| words_in(v, to)),
        _ => {}
    }
}

/// A copy that was opened with its key, as the page for players does it.
pub struct OpenCopy {
    safe: Safe,
    bytes: Vec<u8>,
    pub contents: Contents,
}

impl OpenCopy {
    pub fn read(bytes: Vec<u8>, key: &str) -> Result<OpenCopy> {
        let damaged = || Error::Damaged("this is not a copy for a player".into());
        let key = BASE64_URL_SAFE_NO_PAD.decode(key.trim()).ok();
        let key: [u8; 32] = key.and_then(|k| k.try_into().ok()).ok_or_else(damaged)?;
        let safe = Safe::with(&key);
        let rest = bytes.strip_prefix(SIGN).ok_or_else(damaged)?;
        let (start, _) = rest.split_first_chunk::<8>().ok_or_else(damaged)?;
        let start = usize::try_from(u64::from_le_bytes(*start)).map_err(|_| damaged())?;
        let contents = safe.open(CONTENTS, bytes.get(start..).ok_or_else(damaged)?)?;
        Ok(OpenCopy {
            contents: serde_json::from_slice(&contents)?,
            safe,
            bytes,
        })
    }

    pub fn file(&self, name: &str) -> Result<Vec<u8>> {
        let (from, length) = *self
            .contents
            .files
            .get(name)
            .ok_or_else(|| Error::NotFound(name.into()))?;
        let closed = self
            .bytes
            .get(from as usize..)
            .and_then(|b| b.get(..length as usize));
        self.safe.open(name, closed.unwrap_or_default())
    }
}
