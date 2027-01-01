//! The date that the story of a world or of a campaign has come to, and what stands on
//! the timeline near it.

use crate::model::{Body, Date, Hour, Id, Month, Progress, When, id_for};
use crate::party::PartyPlace;
use crate::store::Store;
use crate::view::{View, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};

/// What is further ahead than this is not near.
const NEAR: i128 = 30;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Today {
    /// Always with a month and a day.
    pub date: Date,
    pub hour: Option<Hour>,
}

/// An event that is today, or soon.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Near {
    pub record: Id,
    pub name: String,
    /// How many days it is ahead. Nothing for what is today or going on.
    pub days: u32,
}

pub(crate) fn check_today(date: &Date) -> Result<()> {
    if matches!((date.month, date.day), (Some(1..), Some(1..))) {
        return Ok(());
    }
    Err(Error::NotAllowed("today needs a month and a day".into()))
}

fn length(months: &[Month]) -> i128 {
    months.iter().map(|m| i128::from(m.days)).sum()
}

/// Counts the days from the first one of the year 1, which is 0. A date that the calendar
/// does not have any more counts as the last day before it.
fn number(date: &Date, months: &[Month]) -> i128 {
    let year = (i128::from(date.year) - 1) * length(months);
    let month = usize::from(date.month.unwrap_or(1).max(1)) - 1;
    let Some(within) = months.get(month) else {
        return year + length(months) - 1;
    };
    let day = date.day.unwrap_or(1).clamp(1, within.days);
    year + length(&months[..month]) + i128::from(day) - 1
}

/// The date with this number.
fn date_of(number: i128, months: &[Month]) -> Option<Date> {
    let year = number.div_euclid(length(months)) + 1;
    let mut left = number.rem_euclid(length(months));
    for (i, month) in months.iter().enumerate() {
        let days = i128::from(month.days);
        if left < days {
            return Some(Date {
                year: year.try_into().ok()?,
                month: Some(i as u16 + 1),
                day: Some(left as u16 + 1),
            });
        }
        left -= days;
    }
    None
}

/// How many days something is ahead, if it has a day and is near. Nothing for
/// what began already.
pub(crate) fn days_until(when: &When, today: &Date, months: &[Month]) -> Option<u32> {
    let from = when.from.or(when.to)?;
    if from.day.is_none() || !from.fits(months) {
        return None;
    }
    let days = number(&from, months) - number(today, months);
    (0..=NEAR).contains(&days).then_some(days as u32)
}

impl View<'_> {
    pub fn today(&self) -> Result<Option<Today>> {
        let campaign = self.campaign().unwrap_or_default();
        let found = self.item(&id_for("today", self.world(), campaign))?;
        Ok(found.and_then(|item| match item.body {
            Body::Today { date, hour, .. } => Some(Today { date, hour }),
            _ => None,
        }))
    }

    /// What is on the timeline today and in the days after it, the nearest first. Events
    /// without a day are not among these, nor are those that go on for longer than a
    /// month, except on their first day.
    pub fn near_today(&self) -> Result<Vec<Near>> {
        let Some(today) = self.today()? else {
            return Ok(vec![]);
        };
        let months = self.store.calendar(self.world())?;
        if months.is_empty() {
            return Ok(vec![]);
        }
        let now = number(&today.date, &months);
        let mut near = vec![];
        for row in self.timeline()? {
            let Body::Event { when, progress, .. } = &row.event.body else {
                continue;
            };
            let exact = |date: Option<Date>| {
                let date = date.filter(|d| d.day.is_some() && d.fits(&months))?;
                Some(number(&date, &months))
            };
            let Some(from) = exact(when.from.or(when.to)) else {
                continue;
            };
            let to = exact(when.to)
                .filter(|to| to - from <= NEAR)
                .unwrap_or(from);
            let days = (from - now).max(0);
            if to >= now && days <= NEAR && *progress != Progress::Cancelled {
                near.push(Near {
                    record: row.record,
                    name: row.name,
                    days: days as u32,
                });
            }
        }
        // Those of one day stay in the order of the timeline.
        near.sort_by_key(|n| n.days);
        Ok(near)
    }
}

impl Store {
    /// Says which day it is in a world or campaign, or that no day is known. Gives back
    /// what was said before, for undoing it.
    pub fn set_today(&mut self, place: &str, to: Option<Today>) -> Result<Option<Today>> {
        self.atomically(|s| {
            let (world, campaign, before) = {
                let view = s.view(s.scope_of(place)?, Viewer::Owner)?;
                let campaign = view.campaign().map(Id::from);
                (view.world().to_string(), campaign, view.today()?)
            };
            let id = id_for("today", &world, campaign.as_deref().unwrap_or_default());
            let Some(Today { date, hour }) = to else {
                if before.is_some() {
                    s.delete(&id)?;
                }
                return Ok(before);
            };
            // One from before the calendar changed can stay.
            let known = before.is_some_and(|b| b.date == date);
            let months = s.calendar(&world)?;
            if !known && !months.is_empty() && !date.fits(&months) {
                return Err(Error::NotAllowed(
                    "this date is not in the world's calendar".into(),
                ));
            }
            let body = Body::Today {
                world,
                campaign,
                date,
                hour,
            };
            s.put(&id, &body)?;
            Ok(before)
        })
    }

    /// Goes some days on, or back. Without a date nothing happens. Gives back what was
    /// there before, for [`Store::set_today`] to undo it.
    pub fn pass_days(&mut self, place: &str, days: i64) -> Result<Option<Today>> {
        self.atomically(|s| {
            let (today, months) = {
                let view = s.view(s.scope_of(place)?, Viewer::Owner)?;
                (view.today()?, s.calendar(view.world())?)
            };
            let Some(now) = today.filter(|_| days != 0 && !months.is_empty()) else {
                return Ok(today);
            };
            let date = date_of(number(&now.date, &months) + i128::from(days), &months)
                .ok_or_else(|| Error::NotAllowed("no calendar goes that far".into()))?;
            s.set_today(place, Some(Today { date, ..now }))
        })
    }

    /// Moves the party on a map and lets the days pass that it travelled. Gives back where
    /// it was and which day it was.
    pub fn travel(
        &mut self,
        campaign: &str,
        map: &str,
        to: [u32; 2],
        days: i64,
    ) -> Result<(Option<PartyPlace>, Option<Today>)> {
        self.atomically(|s| {
            // First, because it refuses a world, which has no party.
            let place = s.move_party(campaign, map, to)?;
            Ok((place, s.pass_days(campaign, days)?))
        })
    }

    /// Undoes [`Store::travel`].
    pub fn travel_back(
        &mut self,
        campaign: &str,
        map: &str,
        (place, today): (Option<PartyPlace>, Option<Today>),
    ) -> Result<()> {
        self.atomically(|s| {
            s.set_party(campaign, map, place)?;
            s.set_today(campaign, today).map(|_| ())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_day_has_a_number_of_its_own() {
        let months: Vec<Month> = [31, 28, 1, 40]
            .into_iter()
            .map(|days| Month {
                name: "Month".into(),
                days,
            })
            .collect();
        let first = Date {
            year: 1,
            month: Some(1),
            day: Some(1),
        };
        assert_eq!(number(&first, &months), 0);
        for n in -250..250 {
            let date = date_of(n, &months).unwrap();
            assert!(date.fits(&months));
            assert_eq!(number(&date, &months), n);
        }
        // There is a year 0, as everywhere in the application.
        assert_eq!(date_of(-1, &months).unwrap().year, 0);
    }
}
