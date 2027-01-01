//! Tables that are made from the items and can be made again at any time: words
//! for search, and which item points to which.

use crate::Result;
use crate::model::{Body, Change, Content, Id, Item};
use crate::store::Store;
use crate::turkish;
use rusqlite::{Connection, params};
use std::collections::BTreeSet;

/// Raise this when the tables or the rules for words change. They are then
/// made again when the application opens.
const VERSION: &str = "1";

const TABLES: &str = "
DROP TABLE IF EXISTS fts;
DROP TABLE IF EXISTS word;
DROP TABLE IF EXISTS stem;
DROP TABLE IF EXISTS reference;
-- Names of records have a column of their own, because they are looked up while
-- the user types.
CREATE VIRTUAL TABLE fts USING fts5(names, words, tokenize = 'unicode61 remove_diacritics 0');
CREATE TABLE word (word TEXT PRIMARY KEY) WITHOUT ROWID;
CREATE TABLE stem (stem TEXT, word TEXT, PRIMARY KEY (stem, word)) WITHOUT ROWID;
-- `n` is the number of the item that points to `target`.
CREATE TABLE reference (
    n INTEGER NOT NULL,
    target TEXT NOT NULL,
    PRIMARY KEY (n, target)
) WITHOUT ROWID;
CREATE INDEX reference_target ON reference (target);
";

impl Store {
    pub(crate) fn prepare_index(&mut self) -> Result<()> {
        if self.meta("index_version")?.as_deref() == Some(VERSION) {
            return Ok(());
        }
        self.atomically(|s| {
            s.db.execute_batch(TABLES)?;
            for item in s.items("SELECT id, body, deleted, at, device FROM item", &[])? {
                let n =
                    s.db.prepare_cached("SELECT n FROM item WHERE id = ?1")?
                        .query_row([&item.id], |r| r.get(0))?;
                update(&s.db, n, &item)?;
            }
            s.set_meta("index_version", VERSION)
        })
    }

    /// Items of a kind that point to `target`, the trash left out.
    pub fn pointing_to(&self, kind: &str, target: &str) -> Result<Vec<Item>> {
        self.items(
            // CROSS JOIN fixes the order: from the few references to their items.
            "SELECT id, body, deleted, at, device FROM reference CROSS JOIN item USING (n)
             WHERE target = ?2 AND kind = ?1 AND NOT deleted ORDER BY n",
            &[&kind, &target],
        )
    }
}

/// Runs in the same transaction as the change of the item.
pub(crate) fn update(db: &Connection, n: i64, item: &Item) -> Result<()> {
    db.prepare_cached("DELETE FROM fts WHERE rowid = ?1")?
        .execute([n])?;
    db.prepare_cached("DELETE FROM reference WHERE n = ?1")?
        .execute([n])?;
    if item.deleted {
        return Ok(());
    }
    let mut targets: BTreeSet<Id> = item
        .body
        .refs()
        .into_iter()
        .map(|(id, _)| id.clone())
        .collect();
    targets.extend(mentions(&item.body));
    for target in targets {
        db.prepare_cached("INSERT INTO reference VALUES (?1, ?2)")?
            .execute(params![n, target])?;
    }
    let words = words(&item.body);
    if words.is_empty() {
        return Ok(());
    }
    let column = if is_name(&item.body) {
        "INSERT INTO fts (rowid, names) VALUES (?1, ?2)"
    } else {
        "INSERT INTO fts (rowid, words) VALUES (?1, ?2)"
    };
    db.prepare_cached(column)?
        .execute(params![n, words.join(" ")])?;
    for word in words.iter().collect::<BTreeSet<_>>() {
        if db
            .prepare_cached("INSERT OR IGNORE INTO word VALUES (?1)")?
            .execute([word])?
            == 1
        {
            for stem in turkish::stems(word) {
                db.prepare_cached("INSERT OR IGNORE INTO stem VALUES (?1, ?2)")?
                    .execute([&stem, word])?;
            }
        }
    }
    Ok(())
}

/// The words of an item in the form in which they are compared.
pub(crate) fn words(body: &Body) -> Vec<String> {
    let text = searchable(body).unwrap_or_default();
    turkish::words(&without_link_targets(&text))
}

fn is_name(body: &Body) -> bool {
    match body {
        Body::Record { .. } | Body::Name { .. } => true,
        Body::Difference {
            change: Change::Instead(body),
            ..
        } => is_name(body),
        _ => false,
    }
}

/// The text a search looks at.
fn searchable(body: &Body) -> Option<String> {
    Some(match body {
        Body::Record { name, .. } => name.clone(),
        Body::Name { name, note, .. } => format!("{name}\n{note}"),
        Body::Section {
            title,
            content,
            believed_by,
            ..
        } => {
            let content = match content {
                Content::Text(text) | Content::Number(text) => text,
                Content::Date(when) => &when.words,
                Content::YesNo(_) => "",
            };
            [title, content, believed_by].join("\n").trim().to_string()
        }
        Body::Link { note, .. } if !note.is_empty() => note.clone(),
        Body::Map { name, .. } | Body::PoliticalMap { name, .. } => name.clone(),
        Body::Road { name, .. } if !name.is_empty() => name.clone(),
        Body::Picture { caption, .. } if !caption.is_empty() => caption.clone(),
        Body::Pin { title, note, .. } => format!("{title}\n{note}").trim().to_string(),
        Body::Difference {
            change: Change::Instead(body),
            ..
        } => return searchable(body),
        _ => return None,
    })
}

pub(crate) const LINK: &str = "](record:";
/// Follows the identity in a link that keeps the words it was made from. Any other link
/// shows the name its record has now.
pub(crate) const WRITTEN: &str = "#written";

/// Parts what a link leads to into the identity of its record, and [`WRITTEN`] if it is
/// there.
fn identity(target: &str) -> (&str, &str) {
    let end = target.strip_suffix(WRITTEN).unwrap_or(target).len();
    target.split_at(end)
}

/// Records mentioned in a text with `[Name](record:identity)`.
pub(crate) fn mentions(body: &Body) -> Vec<Id> {
    let of = |text: &str| -> Vec<Id> {
        text.split(LINK)
            .skip(1)
            .filter_map(|part| Some(identity(part.split_once(')')?.0).0.to_string()))
            .collect()
    };
    match body {
        Body::Section {
            content: Content::Text(text),
            ..
        }
        | Body::Note { text, .. } => of(text),
        Body::Step { name, text, .. } => [of(name), of(text)].concat(),
        Body::Difference {
            change: Change::Instead(body),
            ..
        } => mentions(body),
        _ => vec![],
    }
}

/// Only the name in a link should be found, not the identity behind it.
pub(crate) fn without_link_targets(text: &str) -> String {
    let mut parts = text.split(LINK);
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        result.push(' ');
        result.push_str(part.split_once(')').map_or(part, |(_, rest)| rest));
    }
    // A new line in the cell of a table.
    result.replace("<br>", " ")
}

/// Rewrites the name in each link to a record, but for those that keep their words.
/// `name_of` gives the name to show, or nothing to leave it as it was written.
pub(crate) fn with_names(
    text: &str,
    mut name_of: impl FnMut(&str) -> Result<Option<String>>,
) -> Result<String> {
    let mut parts = text.split(LINK);
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        let name = match part.split_once(')') {
            Some((target, _)) if !target.ends_with(WRITTEN) => name_of(target)?,
            _ => None,
        };
        if let Some(name) = name
            && let Some(start) = opening_bracket(&result)
        {
            result.truncate(start + 1);
            for c in name.chars() {
                // A | would end the cell of a table.
                if matches!(c, '[' | ']' | '\\' | '|') {
                    result.push('\\');
                }
                result.push(c);
            }
        }
        result.push_str(LINK);
        result.push_str(part);
    }
    Ok(result)
}

/// Rewrites which record each link leads to, where `target_of` knows another.
pub(crate) fn with_targets(text: &str, target_of: impl Fn(&str) -> Option<Id>) -> String {
    let mut parts = text.split(LINK);
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        result.push_str(LINK);
        match part.split_once(')') {
            Some((target, rest)) => {
                let (id, written) = identity(target);
                result.push_str(target_of(id).as_deref().unwrap_or(id));
                result.push_str(written);
                result.push(')');
                result.push_str(rest);
            }
            None => result.push_str(part),
        }
    }
    result
}

/// Turns links to records into links to addresses, such as files. Where there
/// is no address, only the name stays.
pub(crate) fn with_addresses(text: &str, address_of: impl Fn(&str) -> Option<String>) -> String {
    let mut parts = text.split(LINK);
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        let Some((id, rest)) = part.split_once(')') else {
            result.push_str(LINK);
            result.push_str(part);
            continue;
        };
        match address_of(identity(id).0) {
            Some(address) => {
                result.push_str("](");
                result.push_str(&address);
                result.push(')');
            }
            None => {
                if let Some(start) = opening_bracket(&result) {
                    result.remove(start);
                }
            }
        }
        result.push_str(rest);
    }
    result
}

/// Keeps only the links to records for which `target_of` knows a new identity. Of the
/// others the words stay, and nothing tells that there was a record. Also of a link that
/// is not whole.
pub(crate) fn with_known_targets(text: &str, target_of: impl Fn(&str) -> Option<Id>) -> String {
    let text = with_addresses(text, |id| Some(format!("record:{}", target_of(id)?)));
    let mut parts = text.split(LINK);
    let mut result = parts.next().unwrap_or_default().to_string();
    for part in parts {
        match part.split_once(')') {
            Some(_) => {
                result.push_str(LINK);
                result.push_str(part);
            }
            None => {
                let rest = part.trim_start_matches(|c: char| c.is_ascii_hexdigit() || c == '-');
                result.push_str(rest);
            }
        }
    }
    result
}

/// A name in which records can be linked, such as that of a step, in its parts: the words
/// as they are read, and the record they lead to. All but the links is plain text.
pub(crate) fn linked_parts(text: &str) -> Vec<(String, Option<Id>)> {
    let mut parts = text.split(LINK);
    let mut found = vec![];
    let mut rest = parts.next().unwrap_or_default().to_string();
    for part in parts {
        match (part.split_once(')'), opening_bracket(&rest)) {
            (Some((target, after)), Some(start)) => {
                let mut words = String::new();
                let mut letters = rest[start + 1..].chars();
                while let Some(c) = letters.next() {
                    words.extend(if c == '\\' { letters.next() } else { Some(c) });
                }
                rest.truncate(start);
                found.push((std::mem::take(&mut rest), None));
                found.push((words, Some(identity(target).0.into())));
                rest.push_str(after);
            }
            _ => {
                rest.push_str(LINK);
                rest.push_str(part);
            }
        }
    }
    found.push((rest, None));
    found.retain(|(words, _)| !words.is_empty());
    found
}

/// A name in which records can be linked, as it is read.
pub fn in_words(text: &str) -> String {
    linked_parts(text)
        .into_iter()
        .map(|(words, _)| words)
        .collect()
}

/// The last `[` that is not written as `\[`.
pub(crate) fn opening_bracket(text: &str) -> Option<usize> {
    text.rmatch_indices('[').map(|(i, _)| i).find(|i| {
        let before = &text.as_bytes()[..*i];
        before.iter().rev().take_while(|b| **b == b'\\').count() % 2 == 0
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn renamed(text: &str) -> String {
        with_names(text, |id| {
            Ok((id == "known").then(|| "New [name]".to_string()))
        })
        .unwrap()
    }

    #[test]
    fn names_in_links_are_replaced_only_when_known() {
        assert_eq!(
            renamed("See [Old](record:known)'nin and [Other](record:gone)."),
            r"See [New \[name\]](record:known)'nin and [Other](record:gone)."
        );
        assert_eq!(
            renamed(r"[a \[b\]](record:known)"),
            r"[New \[name\]](record:known)"
        );
    }

    #[test]
    fn a_link_can_keep_its_words() {
        let text = "[the old king](record:known#written) of [Old](record:known)";
        assert_eq!(
            renamed(text),
            r"[the old king](record:known#written) of [New \[name\]](record:known)"
        );
        assert_eq!(
            with_targets(text, |id| (id == "known").then(|| "copy".into())),
            "[the old king](record:copy#written) of [Old](record:copy)"
        );
        assert_eq!(
            with_addresses(text, |id| (id == "known").then(|| "k.md".into())),
            "[the old king](k.md) of [Old](k.md)"
        );
        assert_eq!(with_addresses(text, |_| None), "the old king of Old");
        let note = Body::Note {
            world: None,
            campaign: None,
            text: text.into(),
        };
        assert_eq!(mentions(&note), ["known", "known"]);
    }

    #[test]
    fn a_name_with_links_is_read_in_words() {
        let name = r"[a] \ to [New \[name\]](record:known), by [it](record:other#written)";
        assert_eq!(in_words(name), r"[a] \ to New [name], by it");
        let part = |words: &str, id: Option<&str>| (words.to_string(), id.map(String::from));
        assert_eq!(
            linked_parts(name),
            [
                part(r"[a] \ to ", None),
                part("New [name]", Some("known")),
                part(", by ", None),
                part("it", Some("other")),
            ]
        );
    }

    #[test]
    fn odd_text_stays_as_it_is() {
        for text in ["", "](record:known)", "[x](record:known", "plain [text]"] {
            assert_eq!(renamed(text), text);
            assert_eq!(in_words(text), text);
        }
    }
}
