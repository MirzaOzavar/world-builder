//! Categories, order, and quick notes: how the owner arranges what is there.

use crate::model::{Body, Content, Home, Id, Period, Truth, Visibility, Writing, id_for};
use crate::store::Store;
use crate::view::{Scope, Viewer};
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

    /// Gives a record a star, or takes it away. A world and each of its campaigns have
    /// stars of their own.
    pub fn set_star(&mut self, scope: Scope, record: &str, on: bool) -> Result<()> {
        let campaign = {
            let view = self.view(scope, Viewer::Owner)?;
            if !matches!(view.need(record)?.body, Body::Record { .. }) {
                return Err(Error::NotFound(format!("record {record}")));
            }
            view.campaign().map(String::from)
        };
        let id = id_for("star", record, campaign.as_deref().unwrap_or_default());
        let body = Body::Star {
            record: record.into(),
            campaign,
        };
        if on {
            self.put(&id, &body)
        } else if self.get(&id).is_ok() {
            self.delete(&id)
        } else {
            Ok(())
        }
    }

    /// Adds a main category to the world or to the campaign's own workspace, or
    /// a category under `parent`.
    pub fn add_category(&mut self, scope: Scope, parent: Option<&str>, name: &str) -> Result<Id> {
        self.atomically(|s| {
            let (world, own) = {
                let view = s.view(scope, Viewer::Owner)?;
                (view.world.clone(), view.campaign().map(String::from))
            };
            let mut body = Body::Category {
                world: world.clone(),
                campaign: own,
                parent: None,
                name: name.into(),
                key: None,
                position: 0,
                hidden: false,
                maps_to: None,
            };
            if let Some(parent) = parent {
                let above = s.get(parent)?.body;
                let (
                    Body::Category {
                        world: w,
                        campaign: of,
                        ..
                    },
                    Body::Category {
                        campaign,
                        parent: up,
                        ..
                    },
                ) = (above, &mut body)
                else {
                    return Err(Error::NotFound(format!("category {parent}")));
                };
                if w != world {
                    return Err(Error::NotAllowed("this is another world".into()));
                }
                if campaign.is_some() && of.is_none() {
                    return Err(Error::NotAllowed(
                        "the structure of the world is changed in the world".into(),
                    ));
                }
                *campaign = of;
                *up = Some(parent.into());
            }
            let end = s.next_position(&body)?;
            body.position_mut().into_iter().for_each(|p| *p = end);
            s.add(body)
        })
    }

    /// Links two records. The same link is not made twice, also not from the
    /// other side when its direction does not matter.
    pub fn connect(&mut self, scope: Scope, from: &str, relation: &str, to: &str) -> Result<Id> {
        self.atomically(|s| {
            if from == to {
                return Err(Error::NotAllowed(
                    "a record cannot be linked to itself".into(),
                ));
            }
            {
                let view = s.view(scope, Viewer::Owner)?;
                view.need(relation)?;
                let known = view.links(from)?.into_iter().find(|l| {
                    l.record == to
                        && l.relation == relation
                        && (!l.inverse || view.is_mutual(relation))
                });
                if let Some(known) = known {
                    return Ok(known.link.id);
                }
            }
            let body = Body::Link {
                from: from.into(),
                to: to.into(),
                relation: relation.into(),
                note: String::new(),
                period: Period::default(),
                visibility: Visibility::default(),
                truth: Truth::default(),
                home: Home::World,
            };
            s.create(scope, body, false)
        })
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

    /// Moves a section or other part of a record to just after `after`, or to
    /// the start, as the campaign's mode requires: the world keeps its order.
    pub fn arrange(&mut self, scope: Scope, id: &str, after: Option<&str>) -> Result<()> {
        self.atomically(|s| {
            let (item, row) = {
                let view = s.view(scope, Viewer::Owner)?;
                let item = view.need(id)?;
                let refs = item.body.refs();
                let (whole, _) = refs
                    .first()
                    .ok_or(Error::NotAllowed("nothing is beside this".into()))?;
                let row = view.parts(item.body.kind(), whole)?;
                (item, row)
            };
            let mut order: Vec<_> = row.iter().filter(|p| p.id != id).collect();
            let index = match after {
                None => 0,
                Some(after) => {
                    1 + order
                        .iter()
                        .position(|p| p.id == after)
                        .ok_or(Error::NotFound(format!("{after} beside {id}")))?
                }
            };
            let place = |i: usize| order.get(i).and_then(|p| p.body.position());
            let to = between(index.checked_sub(1).and_then(place), place(index));
            order.insert(index, &item);
            for (i, part) in order.into_iter().enumerate() {
                let to = match to {
                    Some(_) if part.id != id => continue,
                    Some(place) => place,
                    None => i as i64 * STEP,
                };
                let mut new = part.body.clone();
                new.position_mut().into_iter().for_each(|p| *p = to);
                s.edit(scope, &part.id, &part.body, &new)?;
            }
            Ok(())
        })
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
            if let Some(place) = between(before, next) {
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
    pub fn file_note(&mut self, scope: Scope, note: &str, record: &str, title: &str) -> Result<Id> {
        self.atomically(|s| {
            let Body::Note { text, .. } = s.get(note)?.body else {
                return Err(Error::NotFound(format!("note {note}")));
            };
            let section = new_section(record, title, Content::Text(text));
            let id = s.create(scope, section, false)?;
            s.delete(note)?;
            Ok(id)
        })
    }
}

/// A position between two others, if there is room.
fn between(before: Option<i64>, next: Option<i64>) -> Option<i64> {
    match (before, next) {
        (None, None) => Some(0),
        (Some(b), None) => b.checked_add(STEP),
        (None, Some(n)) => n.checked_sub(STEP),
        (Some(b), Some(n)) if n - b > 1 => Some(b + (n - b) / 2),
        _ => None,
    }
}

/// A section as it starts: private, a draft, always valid. [`Store::create`]
/// decides whether it belongs to the world or to a campaign.
pub fn new_section(record: &str, title: &str, content: Content) -> Body {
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
        home: Home::World,
    }
}
