//! The timeline as the window shows it, and dates in words.

use crate::campaigns;
use crate::view::{Marks, Named, marks};
use serde::{Deserialize, Serialize};
use world_builder_core::{
    Body, Certainty, Date, Id, Month, Progress, Result, Shown, Source, View, WaitingLine, When,
};

#[derive(Debug, Serialize)]
pub struct TimelineView {
    /// In order, those without a date last.
    pub events: Vec<EventRow>,
    /// Records with a date that the calendar does not have.
    pub outside: Vec<Named>,
    /// Lines of sessions that the user may want on it.
    pub waiting: Vec<WaitingLine>,
}

/// A line of a session that the user takes over.
#[derive(Debug, Deserialize)]
pub struct Taken {
    pub id: Id,
    pub name: String,
    pub date: Date,
}

#[derive(Debug, Serialize)]
pub struct EventRow {
    pub record: Id,
    pub name: String,
    pub standing: Option<&'static str>,
    #[serde(flatten)]
    pub event: EventView,
}

#[derive(Debug, Serialize)]
pub struct EventView {
    pub id: Id,
    #[serde(flatten)]
    pub marks: Marks,
    pub when: When,
    pub progress: Progress,
    /// What wrote it down, if it was not the user.
    pub source: Option<Source>,
}

pub fn event(shown: Shown) -> Option<EventView> {
    let marks = marks(&shown);
    match shown.body {
        Body::Event {
            when,
            progress,
            source,
            ..
        } => Some(EventView {
            id: shown.id,
            marks,
            when,
            progress,
            source,
        }),
        _ => None,
    }
}

pub fn rows(events: Vec<world_builder_core::EventRow>, in_campaign: bool) -> Vec<EventRow> {
    let rows = events.into_iter().filter_map(|row| {
        Some(EventRow {
            record: row.record,
            name: row.name,
            standing: campaigns::standing(&row.event.mark, in_campaign),
            event: event(row.event)?,
        })
    });
    rows.collect()
}

pub fn timeline(view: &View) -> Result<TimelineView> {
    let events = rows(view.timeline()?, view.campaign().is_some());
    let mut outside: Vec<Named> = vec![];
    for item in view.outside_calendar()? {
        let refs = item.body.refs();
        let Some((record, _)) = refs.into_iter().find(|(_, kind)| *kind == "record") else {
            continue;
        };
        if let Some(name) = view.name(record)?
            && outside.iter().all(|r| r.id != *record)
        {
            outside.push(Named {
                id: record.clone(),
                name,
            });
        }
    }
    Ok(TimelineView {
        events,
        outside,
        waiting: view.waiting_lines()?,
    })
}

/// A date as a person would write it, such as "about 12 Harvest 256".
pub fn in_words(when: &When, calendar: &[Month]) -> String {
    let date = |date: &Date| {
        let month = date.month.map(|m| {
            let known = calendar.get(usize::from(m).wrapping_sub(1));
            known.map_or(m.to_string(), |known| known.name.clone())
        });
        let parts = [date.day.map(|d| d.to_string()), month];
        let parts = parts.into_iter().flatten().chain([date.year.to_string()]);
        parts.collect::<Vec<_>>().join(" ")
    };
    let ends = [&when.from, &when.to].into_iter().flatten();
    let mut text = ends.map(date).collect::<Vec<_>>().join(" to ");
    if when.certainty == Certainty::Estimated && !text.is_empty() {
        text = format!("about {text}");
    }
    match (text.is_empty(), when.words.is_empty()) {
        (false, false) => format!("{text} ({})", when.words),
        (true, _) => when.words.clone(),
        _ => text,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_in_words() {
        let calendar = [Month {
            name: "Harvest".into(),
            days: 30,
        }];
        let date = |year, month, day| Some(Date { year, month, day });
        let mut when = When {
            from: date(256, Some(1), Some(12)),
            certainty: Certainty::Estimated,
            ..When::default()
        };
        assert_eq!(in_words(&when, &calendar), "about 12 Harvest 256");
        when.certainty = Certainty::Exact;
        // The calendar was shortened after this date was written.
        when.to = date(257, Some(2), None);
        assert_eq!(in_words(&when, &calendar), "12 Harvest 256 to 2 257");
        when.words = "the long siege".into();
        assert!(in_words(&when, &calendar).ends_with(" (the long siege)"));
        assert_eq!(in_words(&When::default(), &calendar), "");
    }
}
