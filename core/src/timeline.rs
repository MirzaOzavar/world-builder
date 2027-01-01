//! The world's calendar, dates in it, and events in order.

use crate::model::{Body, Content, Date, Id, Item, Month, Period, Week, When, id_for};
use crate::store::Store;
use crate::structure::STEP;
use crate::view::{Scope, Shown, View, Viewer};
use crate::{Error, Result, turkish};
use std::cmp::Ordering;

impl Date {
    /// Compares only as far as both are known: 256 and spring 256 are equal.
    pub(crate) fn about(&self, other: &Date) -> Ordering {
        self.year
            .cmp(&other.year)
            .then_with(|| match (self.month, other.month) {
                (Some(a), Some(b)) => a.cmp(&b),
                _ => Ordering::Equal,
            })
            .then_with(|| match (self.day, other.day) {
                (Some(a), Some(b)) if self.month == other.month && self.month.is_some() => {
                    a.cmp(&b)
                }
                _ => Ordering::Equal,
            })
    }

    /// Whether both can be the same day, as far as they are known.
    pub(crate) fn is_about(&self, other: &Date) -> bool {
        self.about(other).is_eq()
    }

    pub(crate) fn fits(&self, months: &[Month]) -> bool {
        let Some(month) = self.month else {
            return self.day.is_none();
        };
        let month = usize::from(month)
            .checked_sub(1)
            .and_then(|m| months.get(m));
        month.is_some_and(|m| self.day.is_none_or(|d| (1..=m.days).contains(&d)))
    }
}

impl Period {
    /// Whether something was valid at a date. An open end reaches forever.
    pub fn includes(&self, date: &Date) -> bool {
        self.from.is_none_or(|from| from.about(date).is_le())
            && self.to.is_none_or(|to| to.about(date).is_ge())
    }
}

type DateKey = Option<(i64, u16, u16)>;

impl When {
    /// Where it belongs before the order number decides.
    fn key(&self) -> DateKey {
        let date = self.from.or(self.to)?;
        Some((date.year, date.month.unwrap_or(0), date.day.unwrap_or(0)))
    }
}

/// One line of the timeline.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EventRow {
    pub record: Id,
    pub name: String,
    pub event: Shown,
}

impl EventRow {
    pub fn when(&self) -> &When {
        match &self.event.body {
            Body::Event { when, .. } => when,
            _ => unreachable!("only events are put in rows"),
        }
    }
}

/// Every date in an item.
fn dates(body: &Body) -> Vec<(Option<Date>, Option<Date>)> {
    let period = |p: &Period| (p.from, p.to);
    match body {
        Body::Event { when, .. } => vec![(when.from, when.to)],
        Body::Section {
            content, period: p, ..
        } => {
            let mut all = vec![period(p)];
            if let Content::Date(when) = content {
                all.push((when.from, when.to));
            }
            all
        }
        Body::Name { period: p, .. } | Body::Link { period: p, .. } => vec![period(p)],
        _ => vec![],
    }
}

/// Refuses dates that no calendar could hold.
pub(crate) fn check_dates(body: &Body) -> Result<()> {
    for (from, to) in dates(body) {
        for date in [from, to].into_iter().flatten() {
            if date.month == Some(0)
                || date.day == Some(0)
                || (date.day.is_some() && date.month.is_none())
            {
                return Err(Error::NotAllowed(
                    "a day needs its month, and both count from 1".into(),
                ));
            }
        }
        if let (Some(from), Some(to)) = (from, to)
            && from.about(&to).is_gt()
        {
            return Err(Error::NotAllowed("the end is before the beginning".into()));
        }
    }
    Ok(())
}

impl Store {
    pub fn calendar(&self, world: &str) -> Result<Vec<Month>> {
        Ok(self.months_and_week(world)?.0)
    }

    pub fn week(&self, world: &str) -> Result<Week> {
        Ok(self.months_and_week(world)?.1)
    }

    fn months_and_week(&self, world: &str) -> Result<(Vec<Month>, Week)> {
        Ok(match self.get_any(&id_for("calendar", world, ""))? {
            Some(Item {
                body: Body::Calendar { months, week, .. },
                ..
            }) => (months, week),
            _ => Default::default(),
        })
    }

    /// Changes the months and weekdays of a world. Dates stay as they were written; those
    /// the new calendar does not have are listed by [`View::outside_calendar`].
    pub fn set_calendar(&mut self, world: &str, months: Vec<Month>, week: Week) -> Result<()> {
        self.put(
            &id_for("calendar", world, ""),
            &Body::Calendar {
                world: world.into(),
                months,
                week,
            },
        )
    }

    /// For what the user enters now: the date must be in the calendar, unless
    /// it was there before the calendar changed.
    pub(crate) fn check_calendar(
        &self,
        world: &str,
        before: Option<&Body>,
        new: &Body,
    ) -> Result<()> {
        let (old, new) = (before.map(dates).unwrap_or_default(), dates(new));
        if new.iter().all(|d| *d == (None, None) || old.contains(d)) {
            return Ok(());
        }
        let months = self.calendar(world)?;
        let known: Vec<Date> = old
            .into_iter()
            .flat_map(|(a, b)| [a, b])
            .flatten()
            .collect();
        for date in new.into_iter().flat_map(|(a, b)| [a, b]).flatten() {
            // Without a calendar any date is taken as it is.
            if !months.is_empty() && !date.fits(&months) && !known.contains(&date) {
                return Err(Error::NotAllowed(
                    "this date is not in the world's calendar".into(),
                ));
            }
        }
        Ok(())
    }

    /// Puts an event just after another, or first, among those the dates alone
    /// cannot order.
    pub fn place_event_after(
        &mut self,
        scope: Scope,
        event: &str,
        after: Option<&str>,
    ) -> Result<()> {
        self.atomically(|s| {
            let mut row: Vec<(Shown, i64)> = {
                let view = s.view(scope, Viewer::Owner)?;
                let own = view.need_placed(event)?;
                let Body::Event { when, .. } = &own.body else {
                    return Err(Error::NotFound(format!("event {event}")));
                };
                let key = when.key();
                let rows = view.timeline()?.into_iter();
                rows.filter(|r| r.when().key() == key)
                    .map(|r| (r.when().order, r.event))
                    .map(|(order, event)| (event, order))
                    .collect()
            };
            let at = row
                .iter()
                .position(|(e, _)| e.id == event)
                .ok_or(Error::NotFound(event.into()))?;
            let moved = row.remove(at);
            let index = match after {
                None => 0,
                Some(after) => {
                    1 + row
                        .iter()
                        .position(|(e, _)| e.id == after)
                        .ok_or(Error::NotAllowed(
                            "the dates already say which one is first".into(),
                        ))?
                }
            };
            let before = index.checked_sub(1).map(|i| row[i].1);
            let next = row.get(index).map(|(_, order)| *order);
            let place = match (before, next) {
                (None, None) => return Ok(()),
                (Some(b), None) => b.checked_add(STEP),
                (None, Some(n)) => n.checked_sub(STEP),
                (Some(b), Some(n)) if n - b > 1 => Some(b + (n - b) / 2),
                _ => None,
            };
            if let Some(place) = place {
                return s.set_order(scope, &moved.0, place);
            }
            row.insert(index, moved);
            for (i, (event, _)) in row.iter().enumerate() {
                s.set_order(scope, event, i as i64 * STEP)?;
            }
            Ok(())
        })
    }

    fn set_order(&mut self, scope: Scope, event: &Shown, to: i64) -> Result<()> {
        let mut body = event.body.clone();
        if let Body::Event { when, .. } = &mut body {
            when.order = to;
        }
        self.edit(scope, &event.id, &event.body, &body)
    }
}

impl View<'_> {
    /// All events in order: by date, then by the order the user gave, and
    /// those without any date at the end.
    pub fn timeline(&self) -> Result<Vec<EventRow>> {
        let mut rows = vec![];
        for item in self.store.all("event")? {
            rows.extend(self.event_row(&item.id)?);
        }
        sort_events(&mut rows);
        Ok(rows)
    }

    fn event_row(&self, event: &str) -> Result<Option<EventRow>> {
        let Some(event) = self.item(event)? else {
            return Ok(None);
        };
        let Body::Event { record, .. } = &event.body else {
            return Ok(None);
        };
        let record = record.clone();
        Ok(self.name(&record)?.map(|name| EventRow {
            record,
            name,
            event,
        }))
    }

    /// The events among some records, in order.
    pub(crate) fn events_among<'a>(
        &self,
        records: impl Iterator<Item = &'a Id>,
    ) -> Result<Vec<EventRow>> {
        let mut rows: Vec<EventRow> = vec![];
        for record in records {
            for event in self.store.children("event", record)? {
                if rows.iter().all(|r| r.event.id != event.id) {
                    rows.extend(self.event_row(&event.id)?);
                }
            }
        }
        sort_events(&mut rows);
        Ok(rows)
    }

    /// Items with a date that the calendar does not have, for example after a
    /// month was shortened.
    pub fn outside_calendar(&self) -> Result<Vec<Shown>> {
        let months = self.store.calendar(&self.world)?;
        let mut found = vec![];
        for kind in ["event", "section", "name", "link"] {
            for item in self.store.all(kind)? {
                // A campaign's own version can hold a date too, so the item is
                // looked at as it is shown here.
                if let Some(shown) = self.item(&item.id)?
                    && dates(&shown.body)
                        .into_iter()
                        .flat_map(|(a, b)| [a, b])
                        .flatten()
                        .any(|d| !d.fits(&months))
                {
                    found.push(shown);
                }
            }
        }
        Ok(found)
    }
}

fn sort_events(rows: &mut [EventRow]) {
    rows.sort_by_cached_key(|r| {
        let when = r.when();
        let key = when.key();
        (
            key.is_none(),
            key,
            when.order,
            turkish::order(&r.name),
            r.record.clone(),
        )
    });
}
