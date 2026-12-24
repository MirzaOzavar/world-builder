//! Categories, order, and quick notes: how the owner arranges what is there.

use crate::model::{Body, Content, Home, Id, Period, Truth, Visibility, Writing, id_for};
use crate::store::Store;
use crate::{Error, Result};

/// Room between neighbours, so that moving one item rarely changes others.
pub(crate) const STEP: i64 = 1 << 20;

impl Store {
    /// Puts a record in a category or takes it out. A record can be in several.
    pub fn set_category(&mut self, record: &str, category: &str, member: bool) -> Result<()> {
        let id = id_for("membership", record, category);
        let body = Body::Membership {
            record: record.into(),
            category: category.into(),
        };
        if member {
            self.put(&id, &body)
        } else if self.get(&id).is_ok() {
            self.delete(&id)
        } else {
            Ok(())
        }
    }

    /// Puts a category under another one, or makes it a main category.
    pub fn set_parent_category(&mut self, id: &str, new_parent: Option<&str>) -> Result<()> {
        let mut body = self.get(id)?.body;
        let Body::Category {
            world,
            campaign,
            parent,
            ..
        } = &mut body
        else {
            return Err(Error::NotFound(format!("category {id}")));
        };
        let mut above = new_parent.map(String::from);
        // A damaged tree could have a circle of its own, so this has an end.
        for _ in 0..1000 {
            let Some(up) = above else { break };
            if up == id {
                return Err(Error::NotAllowed(
                    "a category cannot be inside itself".into(),
                ));
            }
            above = match self.get(&up)?.body {
                Body::Category {
                    world: w,
                    campaign: c,
                    parent,
                    ..
                } if w == *world && c == *campaign => parent,
                _ => {
                    return Err(Error::NotAllowed(
                        "both categories must be in the same workspace".into(),
                    ));
                }
            };
        }
        *parent = new_parent.map(String::from);
        self.put(id, &body)
    }

    /// Moves an item to just after `after`, or to the start. Works for
    /// everything that has a position; both must be parts of the same thing.
    pub fn move_after(&mut self, id: &str, after: Option<&str>) -> Result<()> {
        self.atomically(|s| {
            let item = s.get(id)?;
            let mut row = s.siblings(&item.body)?;
            row.retain(|(sibling, _)| sibling != id);
            let index = match after {
                None => 0,
                Some(after) => {
                    1 + row
                        .iter()
                        .position(|(sibling, _)| sibling == after)
                        .ok_or(Error::NotFound(format!("{after} beside {id}")))?
                }
            };
            let before = index.checked_sub(1).map(|i| row[i].1);
            let next = row.get(index).map(|(_, position)| *position);
            let place = match (before, next) {
                (None, None) => Some(0),
                (Some(b), None) => b.checked_add(STEP),
                (None, Some(n)) => n.checked_sub(STEP),
                (Some(b), Some(n)) if n - b > 1 => Some(b + (n - b) / 2),
                _ => None,
            };
            if let Some(place) = place {
                return s.set_position(id, place);
            }
            row.insert(index, (id.to_string(), 0));
            for (i, (sibling, _)) in row.into_iter().enumerate() {
                s.set_position(&sibling, i as i64 * STEP)?;
            }
            Ok(())
        })
    }

    /// Position for a new item at the end of those beside it.
    pub fn next_position(&self, like: &Body) -> Result<i64> {
        Ok(self
            .siblings(like)?
            .last()
            .map_or(0, |(_, position)| position.saturating_add(STEP)))
    }

    fn set_position(&mut self, id: &str, to: i64) -> Result<()> {
        let mut body = self.get(id)?.body;
        *body.position_mut().ok_or(Error::NotAllowed(format!(
            "a {} has no position",
            self.get(id)?.body.kind()
        )))? = to;
        self.write(id, &body, false)
    }

    /// Items of the same kind in the same place, in order.
    fn siblings(&self, body: &Body) -> Result<Vec<(Id, i64)>> {
        let refs = body.refs();
        let (owner, _) = refs
            .first()
            .ok_or(Error::NotAllowed("nothing is beside this".into()))?;
        let mut found: Vec<(Id, i64)> = vec![];
        for item in self.children(body.kind(), owner)? {
            let beside = match (&item.body, body) {
                (
                    Body::Category {
                        parent: a,
                        campaign: b,
                        ..
                    },
                    Body::Category {
                        parent: c,
                        campaign: d,
                        ..
                    },
                ) => (a, b) == (c, d),
                _ => true,
            };
            if beside && let Some(position) = item.body.position() {
                found.push((item.id, position));
            }
        }
        found.sort_by_key(|(id, position)| (*position, id.clone()));
        Ok(found)
    }

    /// Files a quick note as a section of a record. The note is then gone from
    /// the list, and can still be found in the trash.
    pub fn file_note(&mut self, note: &str, record: &str, title: &str, home: Home) -> Result<Id> {
        self.atomically(|s| {
            let Body::Note { text, .. } = s.get(note)?.body else {
                return Err(Error::NotFound(format!("note {note}")));
            };
            let mut section = new_section(record, title, Content::Text(text), home);
            let place = s.next_position(&section)?;
            if let Some(position) = section.position_mut() {
                *position = place;
            }
            let id = s.add(section)?;
            s.delete(note)?;
            Ok(id)
        })
    }
}

/// A section as it starts: private, a draft, always valid.
pub fn new_section(record: &str, title: &str, content: Content, home: Home) -> Body {
    Body::Section {
        record: record.into(),
        field: None,
        tab: String::new(),
        title: title.into(),
        content,
        period: Period::default(),
        position: 0,
        visibility: Visibility::default(),
        truth: Truth::default(),
        believed_by: String::new(),
        writing: Writing::default(),
        home,
    }
}
