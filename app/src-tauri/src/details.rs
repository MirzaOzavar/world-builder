//! What is said about a text, link, name or date besides its content: whether it
//! is true, who believes it, while it is valid, and a remark.

use crate::timeline::in_words;
use serde::{Deserialize, Serialize};
use world_builder_core::{Body, Certainty, Date, Month, Period, Truth, When};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Details {
    pub truth: Truth,
    pub believed_by: String,
    pub from: Option<Date>,
    pub to: Option<Date>,
    pub note: String,
}

impl Details {
    pub fn of(body: &Body) -> Details {
        let during = |period: &Period, note: &String| Details {
            from: period.from,
            to: period.to,
            note: note.clone(),
            ..Details::default()
        };
        match body {
            Body::Section {
                truth,
                believed_by,
                period,
                ..
            } => Details {
                truth: *truth,
                believed_by: believed_by.clone(),
                ..during(period, &period.note)
            },
            Body::Link {
                truth,
                period,
                note,
                ..
            } => Details {
                truth: *truth,
                ..during(period, note)
            },
            Body::Name { period, note, .. } => during(period, note),
            Body::Event { truth, .. } => Details {
                truth: *truth,
                ..Details::default()
            },
            _ => Details::default(),
        }
    }

    /// Writes as much of it as this kind of item can hold. Answers whether it is
    /// one that has details at all.
    pub fn put(self, body: &mut Body) -> bool {
        let during = |period: &mut Period| (period.from, period.to) = (self.from, self.to);
        match body {
            Body::Section {
                truth,
                believed_by,
                period,
                ..
            } => {
                during(period);
                *truth = self.truth;
                *believed_by = self.believed_by.trim().into();
                period.note = self.note.trim().into();
            }
            Body::Link {
                truth,
                period,
                note,
                ..
            } => {
                during(period);
                *truth = self.truth;
                *note = self.note.trim().into();
            }
            Body::Name { period, note, .. } => {
                during(period);
                *note = self.note.trim().into();
            }
            Body::Event { truth, .. } => *truth = self.truth,
            _ => return false,
        }
        true
    }

    /// Such as "Rumor, believed by the guild, from 12 Harvest 256". Empty if there
    /// is nothing to say.
    pub fn in_words(&self, calendar: &[Month]) -> String {
        let date = |date: Option<Date>| {
            let when = When {
                from: date,
                certainty: Certainty::Exact,
                ..When::default()
            };
            in_words(&when, calendar)
        };
        let truth = match self.truth {
            Truth::True => "",
            Truth::Rumor => "Rumor",
            Truth::False => "Not true",
        };
        let mut parts = vec![truth.to_string()];
        if !self.believed_by.is_empty() {
            parts.push(format!("believed by {}", self.believed_by));
        }
        if self.from.is_some() {
            parts.push(format!("from {}", date(self.from)));
        }
        if self.to.is_some() {
            parts.push(format!("until {}", date(self.to)));
        }
        parts.push(self.note.clone());
        parts.retain(|p| !p.is_empty());
        parts.join(", ")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use world_builder_core::{Content, new_section};

    #[test]
    fn details_are_kept_and_said_in_words() {
        let year = |year| {
            Some(Date {
                year,
                month: None,
                day: None,
            })
        };
        let details = Details {
            truth: Truth::False,
            believed_by: "the guild".into(),
            from: year(200),
            to: year(240),
            note: "until the flood".into(),
        };
        let mut section = new_section("inn", "Description", Content::default());
        assert_eq!(Details::of(&section), Details::default());
        assert_eq!(Details::of(&section).in_words(&[]), "");
        assert!(details.clone().put(&mut section));
        assert_eq!(Details::of(&section), details);
        assert_eq!(
            details.in_words(&[]),
            "Not true, believed by the guild, from 200, until 240, until the flood"
        );
        let mut world = Body::World {
            name: "Sample World".into(),
        };
        assert!(!details.put(&mut world));
    }
}
