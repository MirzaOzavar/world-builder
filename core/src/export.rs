//! Taking everything out of the application, and reading it back (design
//! document, 7 and 7.4): complete data as JSON, and pages as Markdown that can
//! be read without the application.
//!
//! ```text
//! data.json                    every item, the trash included
//! images/                      maps and pictures
//! text/World/Record.md         one page per record
//! text/World/index.md          categories, with links to the pages
//! text/World/timeline.md
//! text/World/Campaigns/Name/   what the campaign adds or says differently
//! ```

use crate::atlas::MapPage;
use crate::model::{
    Body, Certainty, Content, Date, FieldKind, Home, Id, Month, Period, Progress, Truth,
    Visibility, When, Writing, new_id, sha256,
};
use crate::store::{Store, write_whole_file};
use crate::view::{Mark, Page, Related, Scope, Shown, View, Viewer};
use crate::{DATA_VERSION, Error, Result, index, turkish, upgrade};
use base64::prelude::{BASE64_STANDARD, Engine};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::fmt::Write;
use std::fs;
use std::path::Path;

#[derive(Serialize)]
struct Data<'a> {
    format: &'a str,
    data_version: u32,
    /// In milliseconds since 1970.
    exported_at: i64,
    items: Vec<Entry>,
}

#[derive(Serialize, Deserialize)]
struct Entry {
    id: Id,
    at: i64,
    deleted: bool,
    body: Body,
}

const FORMAT: &str = "world-builder";

/// The items of a `data.json`, brought up to date.
fn entries(data: &mut Value) -> Result<Vec<Entry>> {
    let version = data["data_version"].as_u64().unwrap_or(0) as u32;
    if data["format"] != FORMAT || version == 0 {
        return Err(Error::Damaged(
            "this is not an export of Eä the World Builder".into(),
        ));
    }
    if version > DATA_VERSION {
        return Err(Error::UpdateRequired { needed: version });
    }
    let mut entries = vec![];
    for entry in data["items"].as_array_mut().into_iter().flatten() {
        upgrade::body(&mut entry["body"], version);
        entries.push(serde_json::from_value(entry.take())?);
    }
    Ok(entries)
}

/// A file that is added to what is already here: complete, and with every item
/// once.
struct AddedFile {
    entries: Vec<Entry>,
    images: Vec<Vec<u8>>,
}

impl AddedFile {
    fn read(file: &[u8]) -> Result<AddedFile> {
        let damaged = |why: &str| Error::Damaged(why.into());
        let mut data = serde_json::from_slice(file)
            .map_err(|_| damaged("this is not a file of Eä the World Builder"))?;
        let entries = entries(&mut data)?;
        let needed: BTreeSet<&str> = entries.iter().flat_map(|e| e.body.images()).collect();
        let mut images = vec![];
        for name in needed {
            let text = data["images"][name]
                .as_str()
                .ok_or_else(|| Error::NotFound(format!("image {name}")))?;
            match BASE64_STANDARD.decode(text) {
                Ok(bytes) if sha256(&bytes) == name => images.push(bytes),
                _ => return Err(Error::Damaged(format!("image {name}"))),
            }
        }
        let file = AddedFile { entries, images };
        if file.ids().len() != file.entries.len() {
            return Err(damaged("the file has the same item twice"));
        }
        Ok(file)
    }

    fn ids(&self) -> HashSet<&str> {
        self.entries.iter().map(|e| e.id.as_str()).collect()
    }
}

impl Store {
    /// Writes everything into a new folder. It has its name only when it is
    /// complete.
    pub fn export(&self, to: &Path) -> Result<()> {
        if to.exists() {
            return Err(Error::NotAllowed("this folder exists already".into()));
        }
        let mut part = to.as_os_str().to_owned();
        part.push(format!(".{}.part", new_id()));
        let part = Path::new(&part);
        let result = self.export_into(part).and_then(|()| {
            fs::rename(part, to)?;
            Ok(())
        });
        if result.is_err() && part.exists() {
            fs::remove_dir_all(part)?;
        }
        result
    }

    fn export_into(&self, dir: &Path) -> Result<()> {
        fs::create_dir_all(dir.join("images"))?;
        let items = self.items(
            "SELECT id, body, deleted, at, device FROM item ORDER BY id",
            &[],
        )?;
        let mut images: BTreeMap<String, String> = BTreeMap::new();
        for name in items.iter().flat_map(|i| i.body.images()) {
            if !images.contains_key(name) {
                let bytes = self.image(name)?;
                let file = format!("{name}.{}", extension(&bytes));
                write_whole_file(&dir.join("images").join(&file), &bytes)?;
                images.insert(name.into(), file);
            }
        }
        let data = Data {
            format: FORMAT,
            data_version: DATA_VERSION,
            exported_at: self.corrected_now()?,
            items: items
                .into_iter()
                .map(|i| Entry {
                    id: i.id,
                    at: i.at,
                    deleted: i.deleted,
                    body: i.body,
                })
                .collect(),
        };
        let json = serde_json::to_string_pretty(&data)?;
        write_whole_file(&dir.join("data.json"), json.as_bytes())?;

        let mut taken = Names::default();
        for world in self.all("world")? {
            let Body::World { name } = &world.body else {
                continue;
            };
            let folder = dir.join("text").join(taken.file_name(name));
            self.write_world(&world.id, name, &folder, &images)?;
        }
        Ok(())
    }

    /// Reads an export into an application that is still empty.
    pub fn import(&mut self, from: &Path) -> Result<usize> {
        if !self.content()?.is_empty() {
            return Err(Error::NotAllowed(
                "an export can only be read into an empty application".into(),
            ));
        }
        let mut data = serde_json::from_slice(&fs::read(from.join("data.json"))?)?;
        let entries = entries(&mut data)?;
        let mut files = BTreeMap::new();
        for file in fs::read_dir(from.join("images"))? {
            let path = file?.path();
            if let Some(name) = path.file_stem().and_then(|n| n.to_str()) {
                files.insert(name.to_string(), path);
            }
        }
        let images: BTreeSet<&str> = entries.iter().flat_map(|e| e.body.images()).collect();
        for name in images {
            let missing = || Error::NotFound(format!("image {name}"));
            let bytes = fs::read(files.get(name).ok_or_else(missing)?)?;
            if sha256(&bytes) != name {
                return Err(Error::Damaged(format!("image {name}")));
            }
            self.save_image(&bytes)?;
        }
        self.atomically(|s| {
            for e in &entries {
                s.write_at(&e.id, &e.body, e.deleted, e.at, true)?;
            }
            Ok(entries.len())
        })
    }

    /// Adds the worlds of one file to what is already here, and returns the
    /// first of them. The file is the `data.json` of an export with one more
    /// field, `images`: the pictures by name, in base64.
    ///
    /// Nothing that is here changes, and a file that is refused leaves nothing
    /// behind. What is added counts as written now, so it synchronizes like
    /// everything else.
    pub fn add_worlds(&mut self, file: &[u8]) -> Result<Id> {
        let file = AddedFile::read(file)?;
        let world = file
            .entries
            .iter()
            .find(|e| !e.deleted && matches!(e.body, Body::World { .. }))
            .ok_or_else(|| Error::Damaged("there is no world in this file".into()))?;
        self.none_is_here(
            &file,
            "this world is here already, perhaps among the deleted worlds",
        )?;
        let ids = file.ids();
        // Otherwise a file could put something into a world that is here.
        for (target, kind) in file.entries.iter().flat_map(|e| e.body.refs()) {
            if !ids.contains(target.as_str()) {
                return Err(Error::NotFound(format!("{kind} {target}")));
            }
        }
        self.add_file(&file)?;
        Ok(world.id.clone())
    }

    /// Adds the campaign of one file to its world, which is here already, and
    /// returns it. The file is like that of [`Store::add_worlds`], but holds
    /// only the campaign and what belongs to it. It refers to the records and
    /// categories of the world by their identity.
    ///
    /// As there, nothing that is here changes. What the file refers to may be
    /// in the trash: a link to it is seen when it is brought back.
    pub fn add_campaign(&mut self, file: &[u8]) -> Result<Id> {
        let damaged = |why: &str| Err(Error::Damaged(why.into()));
        let file = AddedFile::read(file)?;
        let mut campaigns = file.entries.iter().filter_map(|e| match &e.body {
            Body::Campaign { world, .. } if !e.deleted => Some((&e.id, world)),
            _ => None,
        });
        let (Some((campaign, world)), None) = (campaigns.next(), campaigns.next()) else {
            return damaged("there must be one campaign in this file");
        };
        self.none_is_here(
            &file,
            "this campaign is here already, perhaps among the deleted campaigns",
        )?;
        if !matches!(self.get(world).map(|w| w.body), Ok(Body::World { .. })) {
            return Err(Error::NotAllowed(
                "the world of this campaign is not here".into(),
            ));
        }
        let ids = file.ids();
        for e in &file.entries {
            let refs = e.body.refs();
            let of_campaign = match e.body.home() {
                _ if e.id == *campaign => true,
                Some(Home::Campaign { campaign: of, .. }) => of == campaign,
                Some(Home::World) => false,
                None => refs.iter().any(|(id, _)| ids.contains(id.as_str())),
            };
            if !of_campaign {
                return damaged("something in this file does not belong to the campaign");
            }
            for (target, kind) in refs {
                if !ids.contains(target.as_str()) && self.world_of(target)?.as_ref() != Some(world)
                {
                    return Err(Error::NotFound(format!("{kind} {target}")));
                }
            }
        }
        self.add_file(&file)?;
        Ok(campaign.clone())
    }

    /// Adds the maps of one file, with their pins, to a world that is here
    /// already, and returns the first of them. The file is like that of
    /// [`Store::add_worlds`], but holds only maps and what belongs to them:
    /// pins, roads, painted colors, and records that the world does not have
    /// yet. Pins refer to the records of the world by their identity.
    ///
    /// As with a campaign, nothing that is here changes, and what the file
    /// refers to may be in the trash.
    pub fn add_maps(&mut self, world: &str, file: &[u8]) -> Result<Id> {
        let damaged = |why: &str| Err(Error::Damaged(why.into()));
        let file = AddedFile::read(file)?;
        let maps = file.entries.iter().filter(|e| !e.deleted);
        let maps = maps.filter(|e| matches!(e.body, Body::Map { .. }));
        let Some(first) = maps.min_by_key(|e| e.body.position()) else {
            return damaged("there is no map in this file");
        };
        self.none_is_here(
            &file,
            "these maps are here already, perhaps in the trash of this world",
        )?;
        if !matches!(self.get(world).map(|w| w.body), Ok(Body::World { .. })) {
            return Err(Error::NotFound(format!("world {world}")));
        }
        let ids = file.ids();
        for e in &file.entries {
            let of_maps = matches!(
                e.body,
                Body::Map { .. }
                    | Body::PoliticalMap { .. }
                    | Body::Pin { .. }
                    | Body::Road { .. }
                    | Body::Record { .. }
                    | Body::Name { .. }
                    | Body::Section { .. }
                    | Body::Link { .. }
                    | Body::Membership { .. }
            );
            if !of_maps || matches!(e.body.home(), Some(Home::Campaign { .. })) {
                return damaged("something in this file does not belong to its maps");
            }
            let refs = e.body.refs();
            // Otherwise a file could add a text or a pin to what is here.
            let of_file = match &e.body {
                Body::Map { .. } | Body::Record { .. } => true,
                Body::Link { from, to, .. } => {
                    ids.contains(from.as_str()) || ids.contains(to.as_str())
                }
                _ => refs
                    .first()
                    .is_some_and(|(id, _)| ids.contains(id.as_str())),
            };
            if !of_file {
                return damaged("something in this file would change what is here");
            }
            for (target, kind) in refs {
                if ids.contains(target.as_str()) {
                    continue;
                }
                match self.world_of(target)? {
                    Some(of) if of == world => {}
                    Some(_) => {
                        return Err(Error::NotAllowed(
                            "these maps were made for another world: open that one first".into(),
                        ));
                    }
                    None => return Err(Error::NotFound(format!("{kind} {target}"))),
                }
            }
        }
        self.add_file(&file)?;
        Ok(first.id.clone())
    }

    /// The world that an item is in, also if the item is in the trash.
    fn world_of(&self, id: &str) -> Result<Option<Id>> {
        let Some(item) = self.get_any(id)? else {
            return Ok(None);
        };
        // The first thing that an item refers to is what it is a part of.
        match item.body.refs().first() {
            None => Ok(matches!(item.body, Body::World { .. }).then_some(item.id)),
            Some((above, _)) => self.world_of(above),
        }
    }

    fn none_is_here(&self, file: &AddedFile, why: &str) -> Result<()> {
        for e in &file.entries {
            if self.get_any(&e.id)?.is_some() {
                return Err(Error::NotAllowed(why.into()));
            }
        }
        Ok(())
    }

    fn add_file(&mut self, file: &AddedFile) -> Result<()> {
        for image in &file.images {
            self.save_image(image)?;
        }
        self.atomically(|s| {
            for e in &file.entries {
                s.write(&e.id, &e.body, e.deleted)?;
            }
            // Only now, because the items of a file can be in any order.
            for e in &file.entries {
                s.check(&e.id, &e.body)?;
            }
            Ok(())
        })
    }

    fn write_world(
        &self,
        world: &str,
        name: &str,
        folder: &Path,
        images: &BTreeMap<String, String>,
    ) -> Result<()> {
        fs::create_dir_all(folder)?;
        let view = self.view(Scope::World(world), Viewer::Owner)?;
        let months = self.calendar(world)?;
        let mut names = Names::for_pages();
        let mut files = BTreeMap::new();
        for record in view.records()? {
            files.insert(record.id.clone(), names.file_name(&title(&record)) + ".md");
        }
        let writer = Writer {
            view: &view,
            months: &months,
            files: &files,
            images,
            to_images: "../../images/",
        };
        for (record, file) in &files {
            write_whole_file(&folder.join(file), writer.page(record)?.as_bytes())?;
        }
        write_whole_file(
            &folder.join("index.md"),
            writer.index(name, &[])?.as_bytes(),
        )?;
        write_whole_file(&folder.join("timeline.md"), writer.timeline()?.as_bytes())?;

        let mut taken = Names::default();
        for campaign in self.children("campaign", world)? {
            let Body::Campaign { name, .. } = &campaign.body else {
                continue;
            };
            let folder = folder.join("Campaigns").join(taken.file_name(name));
            fs::create_dir_all(&folder)?;
            let view = self.view(Scope::Campaign(&campaign.id), Viewer::Owner)?;
            let mut names = Names::for_pages();
            // The world's page is enough where the campaign adds nothing.
            let mut here: BTreeMap<Id, String> = BTreeMap::new();
            let mut links = files
                .iter()
                .map(|(id, file)| (id.clone(), format!("../../{file}")))
                .collect::<BTreeMap<_, _>>();
            for record in view.records()? {
                if is_of_campaign(&view.page(&record.id)?) {
                    let file = names.file_name(&title(&record)) + ".md";
                    links.insert(record.id.clone(), file.clone());
                    here.insert(record.id, file);
                }
            }
            let mut removed = vec![];
            for id in files.keys() {
                if view.name(id)?.is_none()
                    && let Some(Body::Difference { .. }) = self
                        .get(&crate::model::id_for("difference", &campaign.id, id))
                        .ok()
                        .map(|d| d.body)
                {
                    removed.push(id.clone());
                }
            }
            let writer = Writer {
                view: &view,
                months: &months,
                files: &links,
                images,
                to_images: "../../../../images/",
            };
            for (record, file) in &here {
                write_whole_file(&folder.join(file), writer.page(record)?.as_bytes())?;
            }
            let index = writer.index(name, &removed)?;
            write_whole_file(&folder.join("index.md"), index.as_bytes())?;
            let timeline = writer.timeline()?;
            write_whole_file(&folder.join("timeline.md"), timeline.as_bytes())?;
        }
        Ok(())
    }
}

/// Whether a page shows anything that the world's page does not.
fn is_of_campaign(page: &Page) -> bool {
    let own = |s: &Shown| {
        matches!(
            s.mark,
            Mark::CampaignOnly | Mark::NotYetCanon(_) | Mark::Differs
        )
    };
    own(&page.record)
        || page.names.iter().any(own)
        || page.sections.iter().any(own)
        || page.maps.iter().chain(&page.pictures).any(own)
        || page.event.iter().any(own)
        || page.links.iter().any(|l| own(&l.link))
        || page
            .fields
            .iter()
            .any(|f| f.values.iter().any(own) || f.records.iter().any(|l| own(&l.link)))
}

fn title(record: &Shown) -> String {
    match &record.body {
        Body::Record { name, .. } => name.clone(),
        _ => String::new(),
    }
}

struct Writer<'a> {
    view: &'a View<'a>,
    months: &'a [Month],
    /// Where each record's page is, seen from the page being written.
    files: &'a BTreeMap<Id, String>,
    images: &'a BTreeMap<String, String>,
    to_images: &'a str,
}

// Writing to a string cannot fail.
macro_rules! line {
    ($out:expr) => { $out.push('\n') };
    ($out:expr, $($part:tt)*) => {{ let _ = writeln!($out, $($part)*); }};
}

impl Writer<'_> {
    fn link(&self, record: &str, name: &str) -> String {
        match self.files.get(record) {
            Some(file) => format!("[{}]({})", plain(name), address(file)),
            None => plain(name),
        }
    }

    fn page(&self, record: &str) -> Result<String> {
        let page = self.view.page(record)?;
        let mut out = String::new();
        line!(out, "# {}\n", plain(&title(&page.record)));
        let origin = match &page.record.mark {
            Mark::World | Mark::Differs => None,
            Mark::From(c) => Some(format!("From the campaign {}", self.campaign(c)?)),
            Mark::NotYetCanon(c) => Some(format!("Not yet canon, from {}", self.campaign(c)?)),
            Mark::CampaignOnly => Some("Only in this campaign".into()),
        };
        if let Some(origin) = origin {
            line!(out, "*{}*\n", origin);
        }
        for name in &page.names {
            if let Body::Name {
                name, note, period, ..
            } = &name.body
            {
                let more = self.remarks([note.clone(), self.period(period)]);
                line!(out, "- Also: {}{more}", plain(name));
            }
        }
        if let Some(Shown {
            body:
                Body::Event {
                    when,
                    progress,
                    truth,
                    ..
                },
            ..
        }) = &page.event
        {
            let more = self.remarks([
                when.elsewhere.clone(),
                progress_word(*progress).into(),
                truth_word(*truth).into(),
            ]);
            line!(out, "- Date: {}{more}", self.when(when));
        }
        if let Some(Shown {
            body:
                Body::Session {
                    number,
                    played_on,
                    progress,
                    ..
                },
            ..
        }) = &page.session
        {
            let more = self.remarks([
                played_on.clone().unwrap_or_default(),
                progress_word(*progress).into(),
            ]);
            line!(out, "- Session {number}{more}");
        }
        if !page.stops.is_empty() {
            let way = page
                .stops
                .iter()
                .map(|s| self.link(&s.place.id, &s.place.name));
            line!(out, "- Journey: {}", way.collect::<Vec<_>>().join(" → "));
        }
        for secret in &page.learned {
            let title = match &secret.section.body {
                Body::Section { title, .. } => plain(title),
                _ => String::new(),
            };
            let of = self.link(&secret.record.id, &secret.record.name);
            line!(out, "- The players learned: {title} ({of})");
        }
        for field in &page.fields {
            for value in &field.values {
                self.field(&mut out, &field.name, value);
            }
            if matches!(field.expects, FieldKind::Records { .. }) {
                for link in &field.records {
                    let name = self.link(&link.record, &link.name);
                    line!(out, "- {}: {name}{}", plain(&field.name), self.about(link));
                }
            }
        }
        for section in &page.sections {
            self.section(&mut out, section);
        }
        self.plan(&mut out, record)?;
        if !page.links.is_empty() {
            line!(out, "\n## Links\n");
            for link in &page.links {
                let name = self.link(&link.record, &link.name);
                line!(out, "- {} {name}{}", plain(&link.label), self.about(link));
            }
        }
        for picture in page.pictures.iter().chain(&page.maps) {
            let caption = match &picture.body {
                Body::Picture { caption, .. } => caption,
                Body::Map { name, .. } => name,
                _ => continue,
            };
            let Some(file) = picture.body.image().and_then(|i| self.images.get(i)) else {
                continue;
            };
            line!(out, "\n![{}]({}{file})", plain(caption), self.to_images);
        }
        for map in &page.maps {
            let MapPage {
                pins,
                political,
                roads,
                ..
            } = self.view.map(&map.id)?;
            if !pins.is_empty() || !political.is_empty() {
                line!(out);
            }
            for shown in political {
                if let Body::PoliticalMap { name, .. } = &shown.body {
                    line!(out, "- Political map: {}", plain(name));
                }
            }
            for row in pins {
                if let Body::Pin { record, note, .. } = &row.pin.body {
                    let label = match record {
                        Some(record) => self.link(record, &row.label),
                        None => plain(&row.label),
                    };
                    line!(out, "- On the map: {label}{}", self.remarks([note.clone()]));
                }
            }
            for row in roads {
                line!(out, "- Road: {}", plain(&row.label));
            }
        }
        if !page.mentioned_in.is_empty() {
            line!(out, "\n## Mentioned in\n");
            for other in &page.mentioned_in {
                line!(out, "- {}", self.link(&other.id, &other.name));
            }
        }
        Ok(out)
    }

    fn campaign(&self, id: &str) -> Result<String> {
        Ok(match self.view.store.get_any(id)?.map(|c| c.body) {
            Some(Body::Campaign { name, .. }) => plain(&name),
            _ => String::new(),
        })
    }

    fn field(&self, out: &mut String, name: &str, value: &Shown) {
        let Body::Section {
            content, period, ..
        } = &value.body
        else {
            return;
        };
        let mut remarks = remarks_of(value);
        remarks.insert(0, self.period(period));
        // Several paragraphs in one field stay part of its list entry.
        let text = self.content(content).replace('\n', "\n  ");
        line!(out, "- {}: {text}{}", plain(name), self.remarks(remarks));
    }

    fn section(&self, out: &mut String, section: &Shown) {
        let Body::Section {
            tab,
            title,
            content,
            period,
            ..
        } = &section.body
        else {
            return;
        };
        let heading: Vec<_> = [tab, title]
            .into_iter()
            .filter(|t| !t.is_empty())
            .map(|t| plain(t))
            .collect();
        line!(
            out,
            "\n## {}\n",
            if heading.is_empty() {
                "Text".into()
            } else {
                heading.join(": ")
            }
        );
        let mut remarks = remarks_of(section);
        remarks.insert(0, self.period(period));
        remarks.retain(|r| !r.is_empty());
        if !remarks.is_empty() {
            line!(out, "*{}*\n", plain(&remarks.join(", ")));
        }
        line!(out, "{}", self.content(content));
    }

    fn content(&self, content: &Content) -> String {
        match content {
            Content::Text(text) => {
                index::with_addresses(text, |id| self.files.get(id).map(|f| address(f)))
            }
            Content::Number(number) => number.clone(),
            Content::YesNo(yes) => if *yes { "yes" } else { "no" }.into(),
            Content::Date(when) => self.when(when),
        }
    }

    fn about(&self, link: &Related) -> String {
        match &link.link.body {
            Body::Link { note, period, .. } => {
                let mut remarks = remarks_of(&link.link);
                remarks.splice(0..0, [note.clone(), self.period(period)]);
                self.remarks(remarks)
            }
            _ => String::new(),
        }
    }

    fn remarks(&self, all: impl IntoIterator<Item = String>) -> String {
        let all: Vec<_> = all.into_iter().filter(|r| !r.is_empty()).collect();
        if all.is_empty() {
            String::new()
        } else {
            format!(" ({})", plain(&all.join(", ")))
        }
    }

    fn date(&self, date: &Date) -> String {
        let mut words = vec![];
        words.extend(date.day.map(|d| d.to_string()));
        words.extend(date.month.map(|m| {
            let month = usize::from(m)
                .checked_sub(1)
                .and_then(|m| self.months.get(m));
            month.map_or(format!("month {m}"), |m| m.name.clone())
        }));
        words.push(date.year.to_string());
        words.join(" ")
    }

    fn range(&self, from: Option<&Date>, to: Option<&Date>) -> String {
        match (from, to) {
            (Some(a), Some(b)) if a == b => self.date(a),
            (Some(a), Some(b)) => format!("{} to {}", self.date(a), self.date(b)),
            (Some(a), None) => format!("from {}", self.date(a)),
            (None, Some(b)) => format!("until {}", self.date(b)),
            (None, None) => String::new(),
        }
    }

    fn period(&self, period: &Period) -> String {
        let range = self.range(period.from.as_ref(), period.to.as_ref());
        [range, period.note.clone()]
            .into_iter()
            .filter(|p| !p.is_empty())
            .collect::<Vec<_>>()
            .join(", ")
    }

    fn when(&self, when: &When) -> String {
        let dates = match (&when.from, &when.to) {
            (Some(only), None) => self.date(only),
            (from, to) => self.range(from.as_ref(), to.as_ref()),
        };
        let about = if when.certainty == Certainty::Estimated && !dates.is_empty() {
            "about "
        } else {
            ""
        };
        match (when.words.is_empty(), dates.is_empty()) {
            (true, true) => "date unknown".into(),
            (true, false) => format!("{about}{dates}"),
            (false, true) => plain(&when.words),
            (false, false) => format!("{} ({about}{dates})", plain(&when.words)),
        }
    }

    fn index(&self, name: &str, removed: &[Id]) -> Result<String> {
        let mut out = String::new();
        line!(out, "# {}\n", plain(name));
        line!(out, "These pages contain private sections.\n");
        line!(out, "[Timeline](timeline.md)\n");
        for row in self.view.categories()? {
            let records = self.view.records_in(&row.category.id, false)?;
            let Body::Category { name, .. } = &row.category.body else {
                continue;
            };
            // Empty subcategories would only make the list long.
            if records.is_empty() && row.depth > 0 {
                continue;
            }
            line!(
                out,
                "{} {}\n",
                "#".repeat((row.depth + 2).min(6)),
                plain(name)
            );
            for record in &records {
                line!(out, "- {}", self.link(&record.id, &title(record)));
            }
            if !records.is_empty() {
                line!(out);
            }
        }
        let rest = self.view.without_category()?;
        if !rest.is_empty() {
            line!(out, "## Without a category\n");
            for record in &rest {
                line!(out, "- {}", self.link(&record.id, &title(record)));
            }
        }
        // A world has its creatures, and a campaign uses them.
        if self.view.campaign().is_none() {
            self.creatures(&mut out)?;
            self.random_tables(&mut out)?;
        }
        for combat in self.view.combats()? {
            self.combat(&mut out, &combat.id)?;
        }
        if !removed.is_empty() {
            line!(out, "\n## Not in this campaign\n");
            for id in removed {
                if let Some(Body::Record { name, .. }) =
                    self.view.store.get_any(id)?.map(|r| r.body)
                {
                    line!(out, "- {}", self.link(id, &name));
                }
            }
        }
        Ok(out)
    }

    /// The creatures the user wrote, with all that is known of them.
    fn creatures(&self, out: &mut String) -> Result<()> {
        for creature in self.view.creatures()? {
            let Body::Creature {
                name,
                about,
                armor,
                hp,
                initiative,
                challenge,
                text,
                ..
            } = &creature.body
            else {
                continue;
            };
            line!(out, "\n## Creature: {}\n", plain(name));
            if !about.is_empty() {
                line!(out, "*{}*\n", plain(about));
            }
            let numbers = [
                ("AC", armor.map(|n| n.to_string())),
                ("HP", hp.map(|n| n.to_string())),
                ("Initiative", initiative.map(|n| format!("{n:+}"))),
                (
                    "CR",
                    Some(challenge.clone()).filter(|c| !c.trim().is_empty()),
                ),
            ];
            for (what, number) in numbers {
                if let Some(number) = number {
                    line!(out, "- {what} {}", plain(&number));
                }
            }
            lines_with_tables(out, text, "");
        }
        Ok(())
    }

    /// The random tables the user wrote, with all their entries.
    fn random_tables(&self, out: &mut String) -> Result<()> {
        for table in self.view.random_tables()? {
            let Body::RandomTable {
                name,
                people,
                entries,
                ..
            } = &table.body
            else {
                continue;
            };
            line!(out, "\n## Random table: {}\n", plain(name));
            if !people.is_empty() {
                line!(out, "*{}*\n", plain(people));
            }
            for entry in entries.lines().map(str::trim).filter(|l| !l.is_empty()) {
                line!(out, "- {}", plain(entry));
            }
        }
        Ok(())
    }

    /// What was prepared for a session, and what happened in it.
    fn plan(&self, out: &mut String, session: &str) -> Result<()> {
        let plan = self.view.plan(session)?;
        let cards = |out: &mut String, of: Option<&Id>, indent: &str| -> Result<()> {
            for card in &plan.cards {
                let Body::Card {
                    step,
                    name,
                    about,
                    record,
                    ..
                } = &card.body
                else {
                    continue;
                };
                if step.as_ref() != of {
                    continue;
                }
                let now = match record {
                    Some(record) => self.view.name(record)?.map(|name| self.link(record, &name)),
                    None => None,
                };
                let name = now.unwrap_or_else(|| plain(name));
                if about.lines().any(is_row) {
                    line!(out, "{indent}- {name}");
                    lines_with_tables(out, about, &format!("{indent}  "));
                    line!(out);
                    continue;
                }
                let about = match about.trim() {
                    "" => String::new(),
                    about => format!(": {}", plain(about)),
                };
                line!(out, "{indent}- {name}{about}");
            }
            Ok(())
        };
        if !plan.steps.is_empty() || !plan.cards.is_empty() {
            line!(out, "\n## Plan\n");
            cards(out, None, "")?;
        }
        for step in &plan.steps {
            let Body::Step {
                name,
                text,
                level,
                progress,
                ..
            } = &step.body
            else {
                continue;
            };
            let indent = "  ".repeat(usize::from(*level));
            let more = self.remarks([progress_word(*progress).into()]);
            let name: String = index::linked_parts(name)
                .iter()
                .map(|(words, record)| match record {
                    Some(record) => self.link(record, words),
                    None => plain(words),
                })
                .collect();
            line!(out, "{indent}- {name}{more}");
            let indent = format!("{indent}  ");
            let text = index::with_addresses(text, |id| self.files.get(id).map(|f| address(f)));
            let mut in_table = false;
            for text in text.lines().filter(|l| !l.trim().is_empty()) {
                // Without an empty line what follows would be one more row.
                if is_row(text) != in_table {
                    in_table = !in_table;
                    line!(out);
                }
                line!(out, "{indent}{text}");
            }
            if in_table {
                line!(out);
            }
            cards(out, Some(&step.id), &indent)?;
        }
        if !plan.happenings.is_empty() {
            line!(out, "\n## What happened\n");
        }
        for happening in &plan.happenings {
            if let Body::Happening { text, .. } = &happening.body {
                line!(out, "- {}", plain(text));
            }
        }
        Ok(())
    }

    /// A fight as a table, in the order of those who take part.
    fn combat(&self, out: &mut String, id: &str) -> Result<()> {
        let combat = self.view.combat(id)?;
        line!(out, "\n## Combat: {}\n", plain(&combat.name));
        line!(
            out,
            "| Initiative | Name | AC | HP | Temp HP | Conditions |"
        );
        line!(out, "| --- | --- | --- | --- | --- | --- |");
        for fighter in &combat.fighters {
            let Body::Fighter {
                name,
                initiative,
                armor,
                hp,
                max_hp,
                temp_hp,
                conditions,
                ..
            } = &fighter.body
            else {
                continue;
            };
            let number = |n: &Option<i64>| n.map(|n| n.to_string()).unwrap_or_default();
            let hp = match (hp, max_hp) {
                (None, None) => String::new(),
                (hp, most) => format!("{}/{}", number(hp), number(most)),
            };
            let conditions = conditions.iter().map(|c| {
                let level = c.level.map(|l| format!(" {l}")).unwrap_or_default();
                format!("{}{level}", c.name)
            });
            let conditions = conditions.collect::<Vec<_>>().join(", ");
            let cell = |text: &str| plain(text).replace('|', "\\|");
            line!(
                out,
                "| {} | {} | {} | {hp} | {temp_hp} | {} |",
                number(initiative),
                cell(name),
                number(armor),
                cell(&conditions)
            );
        }
        Ok(())
    }

    fn timeline(&self) -> Result<String> {
        let mut out = String::from("# Timeline\n\n");
        for row in self.view.timeline()? {
            let Body::Event {
                progress, truth, ..
            } = &row.event.body
            else {
                continue;
            };
            let more = self.remarks([progress_word(*progress).into(), truth_word(*truth).into()]);
            let name = self.link(&row.record, &row.name);
            line!(out, "- {}: {name}{more}", self.when(row.when()));
        }
        Ok(out)
    }
}

/// What the owner noted about an item, apart from its content.
fn remarks_of(shown: &Shown) -> Vec<String> {
    let mut remarks: Vec<String> = vec![];
    match shown.mark {
        Mark::NotYetCanon(_) => remarks.push("not yet canon".into()),
        Mark::CampaignOnly => remarks.push("only in this campaign".into()),
        Mark::Differs => remarks.push("differs from the world".into()),
        Mark::World | Mark::From(_) => {}
    }
    if shown.body.visibility() == Some(Visibility::Private) {
        remarks.push("private".into());
    }
    match &shown.body {
        Body::Section {
            truth,
            believed_by,
            writing,
            ..
        } => {
            remarks.push(truth_word(*truth).into());
            if !believed_by.is_empty() {
                remarks.push(format!("believed by {believed_by}"));
            }
            if *writing == Writing::Undecided {
                remarks.push("not decided yet".into());
            }
        }
        Body::Link { truth, .. } => remarks.push(truth_word(*truth).into()),
        _ => {}
    }
    remarks.retain(|r| !r.is_empty());
    remarks
}

fn truth_word(truth: Truth) -> &'static str {
    match truth {
        Truth::True => "",
        Truth::Rumor => "rumor",
        Truth::False => "false",
    }
}

fn progress_word(progress: Progress) -> &'static str {
    match progress {
        Progress::Planned => "planned",
        Progress::Happened => "",
        Progress::Cancelled => "cancelled",
    }
}

/// A line of a table, as the editor writes it.
fn is_row(line: &str) -> bool {
    let line = line.trim();
    line.len() > 1 && line.starts_with('|') && line.ends_with('|')
}

/// The lines of a text without other signs, each a paragraph, but for its tables.
fn lines_with_tables(out: &mut String, text: &str, indent: &str) {
    let mut in_table = false;
    for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if !(is_row(line) && in_table) {
            line!(out);
        }
        in_table = is_row(line);
        // The signs between the cells stay, and so do new lines in them.
        let words = plain(&line.replace("\\|", "\0").replace("<br>", "\u{1}"));
        let words = words.replace('\0', "\\|").replace('\u{1}', "<br>");
        line!(out, "{indent}{words}");
    }
}

/// A name or remark as plain text inside Markdown.
fn plain(text: &str) -> String {
    let mut out = String::new();
    for c in text.chars() {
        match c {
            '\n' | '\r' => out.push(' '),
            '\\' | '[' | ']' | '*' | '_' | '`' | '<' | '#' => {
                out.push('\\');
                out.push(c);
            }
            c => out.push(c),
        }
    }
    out
}

/// A file name as the address of a link. Letters stay readable.
fn address(file: &str) -> String {
    let mut out = String::new();
    for c in file.chars() {
        match c {
            ' ' | '(' | ')' | '%' | '#' | '?' | '<' | '>' | '\\' => {
                let _ = write!(out, "%{:02X}", c as u32);
            }
            c => out.push(c),
        }
    }
    out
}

/// File names already used in one folder.
#[derive(Default)]
struct Names(HashSet<String>);

impl Names {
    fn for_pages() -> Self {
        Names(["index", "timeline", "campaigns"].map(String::from).into())
    }

    /// A name that Windows and macOS both accept, and that differs from the
    /// others by more than capitals or accents, which they may not tell apart.
    fn file_name(&mut self, name: &str) -> String {
        use unicode_normalization::UnicodeNormalization;
        let mut clean: String = name
            .nfc()
            .map(|c| {
                if c.is_control() || "<>:\"/\\|?*".contains(c) {
                    '-'
                } else {
                    c
                }
            })
            .take(80)
            .collect();
        clean = clean
            .trim()
            .trim_start_matches('.')
            .trim_end_matches(['.', ' '])
            .to_string();
        let device = clean
            .split('.')
            .next()
            .unwrap_or_default()
            .trim()
            .to_uppercase();
        let reserved = ["CON", "PRN", "AUX", "NUL"].contains(&device.as_str())
            || (device.chars().count() == 4
                && (device.starts_with("COM") || device.starts_with("LPT"))
                && device.ends_with(|c: char| c.is_ascii_digit() || "¹²³".contains(c)));
        if clean.is_empty() || reserved {
            clean.insert(0, '_');
        }
        let mut result = clean.clone();
        let mut n = 1;
        while !self.0.insert(turkish::plain(&result)) {
            n += 1;
            result = format!("{clean} ({n})");
        }
        result
    }
}

fn extension(bytes: &[u8]) -> &'static str {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => "png",
        [0xff, 0xd8, 0xff, ..] => "jpg",
        [b'G', b'I', b'F', b'8', ..] => "gif",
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
        ] => "webp",
        _ => "bin",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn file_names_work_on_both_systems() {
        let mut names = Names::for_pages();
        for (name, file) in [
            ("Akçakale", "Akçakale"),
            ("akçakale", "akçakale (2)"),
            ("Akcakale", "Akcakale (3)"),
            ("War: the \"end\"?", "War- the -end--"),
            ("a/b\\c", "a-b-c"),
            ("con", "_con"),
            ("COM1.backup", "_COM1.backup"),
            ("Combat", "Combat"),
            ("The end...", "The end"),
            ("...", "_"),
            ("Index", "Index (2)"),
        ] {
            assert_eq!(names.file_name(name), file);
        }
        assert_eq!(names.file_name(&"ş".repeat(300)).chars().count(), 80);
    }
}
