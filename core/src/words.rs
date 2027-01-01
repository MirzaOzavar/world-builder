//! Finding words in everything that was written in a world and its campaigns, and
//! putting others in their place, such as the right spelling of a name.

use crate::campaign::changed_fields;
use crate::index::{LINK, WRITTEN, in_words, opening_bracket, with_names};
use crate::model::{self, Body, Change, Content, FieldKind, Id, Item};
use crate::similar::Joined;
use crate::store::Store;
use crate::view::{Named, Scope, View, Viewer};
use crate::{Error, Result};
use serde::Deserialize;
use std::ops::Range;
use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

/// More than this nobody looks through at once. The rest is found after these.
pub const MOST_PASSAGES: usize = 3000;
/// Letters that are shown on each side of what was found.
const AROUND: usize = 60;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Wanted {
    pub words: String,
    /// Not inside a longer word. "Ada'nın" is the word Ada with an ending.
    pub whole: bool,
    /// Capital and small letters are the same.
    pub any_case: bool,
}

/// A place where the words stand.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Passage {
    pub item: Id,
    /// Which one it is in this item, counted from 0.
    pub number: usize,
    /// How the item was when it was found, for [`Chosen`].
    pub seen: String,
    /// What the item is, or what the campaign has its own version of.
    pub kind: &'static str,
    /// Whether this is a name, not a text.
    pub is_name: bool,
    /// The page on which it stands.
    pub page: Option<Named>,
    /// The part of the page.
    pub title: String,
    /// The campaign it is in, if it is not in the world.
    pub campaign: Option<Named>,
    pub before: String,
    pub found: String,
    pub after: String,
}

/// Which places of an item are to be changed.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Chosen {
    pub item: Id,
    pub seen: String,
    pub numbers: Vec<usize>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Form {
    Name,
    /// A name in which records can be linked. The links stay as they are.
    LinkedName,
    Plain,
    Markdown,
}

/// One text of an item, under the name its field has in the saved format.
struct Text<'a> {
    field: &'static str,
    form: Form,
    text: &'a mut String,
}

const KINDS: &str = "'world','campaign','category','record','name','section','link','event',\
    'step','card','happening','creature','random_table','combat','fighter','map','political_map','picture',\
    'pin','road','note','difference'";

/// Everything in an item that the user wrote in their own words. What only repeats the
/// name of a record is left out, and what a choice or a calculation depends on.
fn texts(body: &mut Body) -> Vec<Text<'_>> {
    use Form::{LinkedName, Markdown, Name, Plain};
    fn one<'a>(field: &'static str, form: Form, text: &'a mut String) -> Text<'a> {
        Text { field, form, text }
    }
    match body {
        Body::World { name }
        | Body::Campaign { name, .. }
        | Body::Category { name, .. }
        | Body::Record { name, .. }
        | Body::Combat { name, .. }
        | Body::Fighter { name, .. }
        | Body::Map { name, .. }
        | Body::PoliticalMap { name, .. }
        | Body::Road { name, .. } => vec![one("name", Name, name)],
        Body::Name {
            name, note, period, ..
        } => vec![
            one("name", Name, name),
            one("note", Plain, note),
            one("period", Plain, &mut period.note),
        ],
        Body::Section {
            title,
            content,
            believed_by,
            period,
            ..
        } => {
            let mut found = vec![one("title", Name, title)];
            match content {
                Content::Text(text) => found.push(one("content", Markdown, text)),
                Content::Date(when) => found.push(one("content", Plain, &mut when.words)),
                Content::Number(_) | Content::YesNo(_) => {}
            }
            found.push(one("believed_by", Plain, believed_by));
            found.push(one("period", Plain, &mut period.note));
            found
        }
        Body::Link { note, period, .. } => vec![
            one("note", Plain, note),
            one("period", Plain, &mut period.note),
        ],
        Body::Event { when, .. } => vec![
            one("when", Plain, &mut when.words),
            one("when", Plain, &mut when.elsewhere),
        ],
        Body::Step { name, text, .. } => {
            vec![one("name", LinkedName, name), one("text", Markdown, text)]
        }
        Body::Card {
            name,
            about,
            record,
            combat,
            ..
        } => {
            let mut found = vec![];
            if record.is_none() && combat.is_none() {
                found.push(one("name", Name, name));
            }
            found.push(one("about", Plain, about));
            found
        }
        Body::Happening { text, .. } | Body::Note { text, .. } => vec![one("text", Plain, text)],
        Body::Creature {
            name, about, text, ..
        } => vec![
            one("name", Name, name),
            one("about", Plain, about),
            one("text", Plain, text),
        ],
        Body::RandomTable {
            name,
            people,
            entries,
            ..
        } => vec![
            one("name", Name, name),
            one("people", Plain, people),
            one("entries", Plain, entries),
        ],
        Body::Picture { caption, .. } => vec![one("caption", Plain, caption)],
        Body::Pin {
            record,
            title,
            note,
            ..
        } => {
            let mut found = vec![];
            if record.is_none() {
                found.push(one("title", Name, title));
            }
            found.push(one("note", Plain, note));
            found
        }
        _ => vec![],
    }
}

/// The letters by which two texts are compared.
fn letters(c: char, any_case: bool) -> impl Iterator<Item = char> {
    let (small, same) = match any_case {
        true => (Some(c.to_lowercase()), None),
        false => (None, Some(c)),
    };
    let small = small.into_iter().flatten();
    // I and İ are both capitals of what is written i.
    let small = small.filter(|c| !is_combining_mark(*c));
    let small = small.map(|c| if c == 'ı' { 'i' } else { c });
    small.chain(same)
}

/// Where the words stand in a text, but for the parts that are `closed`.
fn places(text: &str, wanted: &Wanted, closed: &[Range<usize>]) -> Vec<Range<usize>> {
    let needle: Vec<char> = wanted
        .words
        .trim()
        .nfc()
        .flat_map(|c| letters(c, wanted.any_case))
        .collect();
    let mut found = vec![];
    if needle.is_empty() {
        return found;
    }
    let in_word = |c: char| c.is_alphanumeric() || is_combining_mark(c);
    let (mut before, mut from) = (None, 0);
    for (start, first) in text.char_indices() {
        let inside = before.replace(first).is_some_and(in_word);
        if start < from || wanted.whole && inside && in_word(first) {
            continue;
        }
        let Some(end) = end_of(&text[start..], &needle, wanted.any_case).map(|e| e + start) else {
            continue;
        };
        let goes_on = text[..end].chars().next_back().is_some_and(in_word)
            && text[end..].chars().next().is_some_and(in_word);
        let is_closed = closed.iter().any(|c| c.start < end && start < c.end);
        if !(wanted.whole && goes_on || is_closed) {
            found.push(start..end);
            from = end;
        }
    }
    found
}

/// Where the letters end, if the text begins with them.
fn end_of(text: &str, needle: &[char], any_case: bool) -> Option<usize> {
    let mut rest = needle;
    for (at, c) in text.char_indices() {
        if rest.is_empty() {
            return Some(at);
        }
        for letter in letters(c, any_case) {
            rest = rest.strip_prefix(&[letter])?;
        }
    }
    rest.is_empty().then_some(text.len())
}

/// The parts of a Markdown text that are no words of the user: what links lead to, and
/// the names in those that show the name of their record.
fn closed_parts(text: &str) -> Vec<Range<usize>> {
    let mut closed = vec![];
    for (at, _) in text.match_indices("](") {
        let Some(length) = text[at..].find(')') else {
            continue;
        };
        let end = at + length;
        let follows = text[at..].starts_with(LINK) && !text[..end].ends_with(WRITTEN);
        let start = opening_bracket(&text[..at]).filter(|_| follows);
        closed.push(start.unwrap_or(at)..end + 1);
    }
    for start in ["http://", "https://"] {
        for (at, _) in text.match_indices(start) {
            let end = text[at..].find(|c: char| c.is_whitespace() || c == ')');
            closed.push(at..end.map_or(text.len(), |e| at + e));
        }
    }
    closed
}

/// The links in a name.
fn links(text: &str) -> Vec<Range<usize>> {
    let ends = text.match_indices(LINK);
    ends.filter_map(|(at, _)| Some(opening_bracket(&text[..at])?..at + text[at..].find(')')? + 1))
        .collect()
}

fn places_in(text: &Text, wanted: &Wanted) -> Vec<Range<usize>> {
    let closed = match text.form {
        Form::Markdown => closed_parts(text.text),
        Form::LinkedName => links(text.text),
        _ => vec![],
    };
    places(text.text, wanted, &closed)
}

/// The cells of a table as words in a row.
fn without_table(text: &str) -> String {
    if !text.contains('|') {
        return text.into();
    }
    let is_rule = |line: &str| {
        line.contains("--") && line.chars().all(|c| matches!(c, '|' | '-' | ':' | ' '))
    };
    let lines = text.split('\n').filter(|line| !is_rule(line));
    let lines: Vec<_> = lines
        .map(|line| {
            let line = line.strip_prefix("| ").unwrap_or(line);
            let line = line.strip_suffix(" |").unwrap_or(line);
            line.replace(" | ", " · ").replace("<br>", " ")
        })
        .collect();
    lines.join("\n")
}

/// Whether the words stand in something that the user wrote.
pub(crate) fn has_words(body: &mut Body, wanted: &Wanted) -> bool {
    texts(body).iter().any(|t| !places_in(t, wanted).is_empty())
}

/// A piece of a text as it is read, without the signs of the stored form.
fn as_read(text: &str) -> String {
    let mut rest = text;
    let mut result = String::new();
    while let Some(at) = rest.find("](") {
        result.push_str(&rest[..at]);
        rest = rest[at..].split_once(')').map_or("", |(_, after)| after);
    }
    result.push_str(rest);
    let mut result = without_table(&result);
    result.retain(|c| !matches!(c, '[' | ']' | '*' | '#' | '\\'));
    result.replace(['\n', '\t'], " ")
}

fn last_letters(text: &str) -> String {
    let count = text.chars().count();
    if count <= AROUND {
        return text.trim_start().into();
    }
    let cut: String = text.chars().skip(count - AROUND).collect();
    // No word is cut.
    format!("…{}", cut.split_once(' ').map_or("", |(_, rest)| rest))
}

fn first_letters(text: &str) -> String {
    if text.chars().count() <= AROUND {
        return text.trim_end().into();
    }
    let cut: String = text.chars().take(AROUND).collect();
    format!("{}…", cut.rsplit_once(' ').map_or("", |(rest, _)| rest))
}

/// Signs that would mean something in Markdown.
fn escaped(text: &str) -> String {
    let mut result = String::new();
    for c in text.chars() {
        if matches!(c, '[' | ']' | '\\' | '*' | '_' | '`' | '~' | '|') {
            result.push('\\');
        }
        result.push(c);
    }
    result
}

fn seal(body: &Body) -> Result<String> {
    Ok(model::sha256(serde_json::to_string(body)?.as_bytes()))
}

/// The words of an item that can be changed. Of a campaign's own version these are only
/// what it says differently; the rest follows the world.
fn body_with_texts(item: &mut Item) -> Result<(&mut Body, Option<Vec<String>>)> {
    if !matches!(item.body, Body::Difference { .. }) {
        return Ok((&mut item.body, None));
    }
    match &mut item.body {
        Body::Difference {
            change: Change::Instead(instead),
            world_version,
            ..
        } => {
            let own = changed_fields(world_version, instead)?;
            Ok((instead, Some(own)))
        }
        other => Ok((other, Some(vec![]))),
    }
}

/// The page of an item in one world or campaign, and the part of it.
struct Whereabouts {
    page: Option<Named>,
    title: String,
}

impl View<'_> {
    /// Where an item stands, if it is shown here at all.
    fn whereabouts(&self, item: &Item) -> Result<Option<Whereabouts>> {
        let id = match &item.body {
            Body::Difference { campaign, item, .. }
                if Some(campaign.as_str()) == self.campaign() =>
            {
                item
            }
            Body::Difference { .. } => return Ok(None),
            _ => &item.id,
        };
        let Some(shown) = self.item(id)? else {
            return Ok(None);
        };
        let of_map = |map: &Id| -> Result<Option<(Id, String)>> {
            Ok(match self.item(map)?.map(|m| m.body) {
                Some(Body::Map { record, name, .. }) => Some((record, name)),
                _ => None,
            })
        };
        let (page, title) = match &shown.body {
            Body::Record { .. } => (Some(shown.id.clone()), String::new()),
            Body::Name { record, .. }
            | Body::Event { record, .. }
            | Body::Map { record, .. }
            | Body::Picture { record, .. } => (Some(record.clone()), String::new()),
            Body::Section {
                record,
                title,
                field,
                ..
            } => {
                let field = match field {
                    Some(field) if title.is_empty() => self.item(field)?.map(|f| f.body),
                    _ => None,
                };
                let title = match field {
                    Some(Body::Field { name, .. }) => name,
                    _ => title.clone(),
                };
                (Some(record.clone()), title)
            }
            Body::Link { from, to, .. } => (Some(from.clone()), self.name(to)?.unwrap_or_default()),
            Body::Step { session, name, .. } => (Some(session.clone()), in_words(name)),
            Body::Card { session, name, .. } => (Some(session.clone()), name.clone()),
            Body::Happening { session, .. } => (Some(session.clone()), String::new()),
            Body::Pin {
                record: Some(record),
                ..
            } => (Some(record.clone()), String::new()),
            Body::Pin { map, .. } | Body::PoliticalMap { map, .. } | Body::Road { map, .. } => {
                match of_map(map)? {
                    Some((record, name)) => (Some(record), name),
                    None => (None, String::new()),
                }
            }
            Body::Creature { name, .. }
            | Body::RandomTable { name, .. }
            | Body::Combat { name, .. } => (None, name.clone()),
            Body::Fighter { combat, .. } => match self.item(combat)?.map(|c| c.body) {
                Some(Body::Combat { name, .. }) => (None, name),
                _ => (None, String::new()),
            },
            _ => (None, String::new()),
        };
        let page = match page {
            Some(id) => self.name(&id)?.map(|name| Named { id, name }),
            None => None,
        };
        Ok(Some(Whereabouts { page, title }))
    }
}

impl Store {
    /// Every place in a world and its campaigns where the words stand, whichever of them
    /// is open. Says also whether there are more than the most that are gathered.
    pub fn find_words(&self, place: &str, wanted: &Wanted) -> Result<(Vec<Passage>, bool)> {
        let mut found = vec![];
        if wanted.words.trim().is_empty() {
            return Ok((found, false));
        }
        let world = self.view(self.scope_of(place)?, Viewer::Owner)?;
        let world = world.world().to_string();
        let mut views = vec![(self.view(Scope::World(&world), Viewer::Owner)?, None)];
        for campaign in self.children("campaign", &world)? {
            if let Body::Campaign { name, .. } = campaign.body {
                let id = campaign.id;
                let view = self.view(Scope::Campaign(&id), Viewer::Owner)?;
                views.push((view, Some(Named { id, name })));
            }
        }
        for id in self.items_with(wanted)? {
            // Enough to say that the words are too common.
            if found.len() > MOST_PASSAGES {
                break;
            }
            let Some(mut item) = self.get_any(&id)? else {
                continue;
            };
            let seen = seal(&item.body)?;
            let mut here = self.passages(&mut item, wanted, &seen)?;
            if here.is_empty() {
                continue;
            }
            // The world comes first, so what is in both is of the world.
            for (view, campaign) in &views {
                let Some(at) = view.whereabouts(&item)? else {
                    continue;
                };
                for passage in &mut here {
                    passage.page.clone_from(&at.page);
                    passage.title.clone_from(&at.title);
                    passage.campaign.clone_from(campaign);
                }
                found.append(&mut here);
                break;
            }
        }
        // By page, its own name first. One without a page comes last.
        found.sort_by_cached_key(|p| {
            let page = p.page.as_ref();
            (
                page.is_none(),
                page.map(|n| crate::turkish::order(&n.name)),
                page.map(|n| n.id.clone()),
                p.campaign.as_ref().map(|c| c.name.clone()),
                p.kind != "record",
                p.kind,
                p.item.clone(),
                p.number,
            )
        });
        let more = found.len() > MOST_PASSAGES;
        found.truncate(MOST_PASSAGES);
        Ok((found, more))
    }

    /// Sections and steps that may have some of the words, read once for all of them. A
    /// campaign's own version stands for the item it changes.
    pub(crate) fn sections_and_steps_with(&self, wanted: &[Wanted]) -> Result<Vec<Id>> {
        let mut needles = vec![];
        for one in wanted {
            let written = serde_json::to_string(one.words.trim())?;
            needles.push(written[1..written.len() - 1].to_string());
        }
        let mut query = self.db.prepare(
            "SELECT id, kind, body FROM item
             WHERE kind IN ('section', 'step', 'difference') AND NOT deleted",
        )?;
        let mut rows = query.query([])?;
        let mut found = vec![];
        while let Some(row) = rows.next()? {
            let body = row.get_ref(2)?.as_str().map_err(rusqlite::Error::from)?;
            if needles.iter().any(|n| body.contains(n.as_str())) {
                let id: Id = row.get(0)?;
                found.push(match row.get_ref(1)?.as_str() {
                    Ok("difference") => match self.get_any(&id)?.map(|i| i.body) {
                        Some(Body::Difference { item, .. }) => item,
                        _ => continue,
                    },
                    _ => id,
                });
            }
        }
        Ok(found)
    }

    /// Items that may have the words. Most are left out before they are taken apart.
    fn items_with(&self, wanted: &Wanted) -> Result<Vec<Id>> {
        let written = serde_json::to_string(wanted.words.trim())?;
        let anywhere = Wanted {
            words: written[1..written.len() - 1].into(),
            whole: false,
            any_case: wanted.any_case,
        };
        let mut query = self.db.prepare(&format!(
            "SELECT id, body FROM item WHERE kind IN ({KINDS}) AND NOT deleted ORDER BY n"
        ))?;
        let rows = query.query_map([], |r| Ok((r.get::<_, Id>(0)?, r.get::<_, String>(1)?)))?;
        let mut found = vec![];
        for row in rows {
            let (id, body) = row?;
            let may_have = match wanted.any_case {
                true => !places(&body, &anywhere, &[]).is_empty(),
                false => body.contains(&anywhere.words),
            };
            if may_have {
                found.push(id);
            }
        }
        Ok(found)
    }

    /// The places in one item, without where it stands.
    fn passages(&self, item: &mut Item, wanted: &Wanted, seen: &str) -> Result<Vec<Passage>> {
        let id = item.id.clone();
        let (body, own) = body_with_texts(item)?;
        let kind = body.kind();
        let is_choice = self.is_choice(body)?;
        let mut found = vec![];
        for text in texts(body) {
            if !may_change(&text, own.as_deref(), is_choice) {
                continue;
            }
            for at in places_in(&text, wanted) {
                let read = |part: &str| -> Result<String> {
                    if !matches!(text.form, Form::Markdown | Form::LinkedName) {
                        return Ok(part.replace('\n', " "));
                    }
                    let name = |id: &str| {
                        Ok(match self.get_any(id)?.map(|r| r.body) {
                            Some(Body::Record { name, .. }) => Some(name),
                            _ => None,
                        })
                    };
                    let part = with_names(part, name)?;
                    Ok(match text.form {
                        Form::LinkedName => in_words(&part),
                        _ => as_read(&part),
                    })
                };
                found.push(Passage {
                    item: id.clone(),
                    number: found.len(),
                    seen: seen.into(),
                    kind,
                    is_name: matches!(text.form, Form::Name | Form::LinkedName),
                    page: None,
                    title: String::new(),
                    campaign: None,
                    before: last_letters(&read(&text.text[..at.start])?),
                    found: text.text[at.clone()].into(),
                    after: first_letters(&read(&text.text[at.end..])?),
                });
            }
        }
        Ok(found)
    }

    /// Whether the text of a section is one of those its field offers.
    fn is_choice(&self, body: &Body) -> Result<bool> {
        let Body::Section {
            field: Some(field), ..
        } = body
        else {
            return Ok(false);
        };
        Ok(matches!(
            self.get_any(field)?.map(|f| f.body),
            Some(Body::Field {
                expects: FieldKind::Choice { .. },
                ..
            })
        ))
    }

    /// Puts `to` in the chosen places, all of them or none. Something that was changed
    /// since it was found is an error, and has to be looked at again.
    pub fn replace_words(
        &mut self,
        wanted: &Wanted,
        to: &str,
        chosen: &[Chosen],
    ) -> Result<Joined> {
        self.atomically(|s| {
            let mut joined = Joined::default();
            let mut corrected = vec![];
            for Chosen {
                item,
                seen,
                numbers,
            } in chosen
            {
                let mut item = s.get(item)?;
                if seal(&item.body)? != *seen {
                    return Err(Error::NotAllowed(
                        "a text was changed meanwhile; look for the words again".into(),
                    ));
                }
                let before = item.body.clone();
                let (body, own) = body_with_texts(&mut item)?;
                let is_choice = s.is_choice(body)?;
                let mut number = 0;
                for text in texts(body) {
                    if !may_change(&text, own.as_deref(), is_choice) {
                        continue;
                    }
                    let places = places_in(&text, wanted);
                    let first = number;
                    number += places.len();
                    let new = match text.form {
                        Form::Markdown => escaped(to),
                        _ => to.to_string(),
                    };
                    for (i, at) in places.into_iter().enumerate().rev() {
                        if numbers.contains(&(first + i)) {
                            text.text.replace_range(at, &new);
                        }
                    }
                }
                if !matches!(before, Body::Difference { .. }) {
                    corrected.push((item.id.clone(), before, item.body.clone()));
                }
                // A campaign's version that says the same as the world is none.
                let same = matches!(&item.body, Body::Difference { change: Change::Instead(own), world_version, .. }
                    if changed_fields(world_version, own)?.is_empty());
                s.join_change(&mut joined, &item.id, &item.body, same)?;
            }
            for (item, old, new) in corrected {
                for difference in s.pointing_to("difference", &item)? {
                    if matches!(&difference.body, Body::Difference { item: of, .. } if *of == item)
                    {
                        s.follow_correction(&difference, &old, &new, &mut joined)?;
                    }
                }
            }
            Ok(joined)
        })
    }
}

fn may_change(text: &Text, own: Option<&[String]>, is_choice: bool) -> bool {
    own.is_none_or(|own| own.iter().any(|f| f == text.field))
        && !(is_choice && text.field == "content")
}
