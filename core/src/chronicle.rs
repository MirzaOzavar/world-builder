//! What is written on the timeline without the user writing it: that the party came to
//! a place, that a fight is over, and that the day of a planned event came. What was
//! written down in a session waits until the user takes it over.
//!
//! Events that are made here belong to the campaign alone, so that nobody is asked
//! whether the world shall have them.

use crate::defaults::{category_id, relation_id};
use crate::model::{
    Body, Certainty, Content, Date, Home, Id, Part, Progress, Source, Truth, Visibility, When,
};
use crate::party::PartyPlace;
use crate::store::Store;
use crate::structure::new_section;
use crate::today::{Today, number};
use crate::view::{Scope, View, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};

/// What happened when the date went on. [`Store::take_back`] undoes it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Passed {
    /// The date before.
    pub before: Option<Today>,
    /// Planned events whose day came.
    pub came: Vec<Id>,
}

/// How an arrival of the party is called on the timeline, and the page of the place.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Arrival {
    pub name: String,
    pub place: Option<Id>,
}

/// A line about what happened in a session, which is not on the timeline.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WaitingLine {
    pub id: Id,
    pub text: String,
    /// The record of the session, and its name.
    pub session: Id,
    pub session_name: String,
}

impl View<'_> {
    /// The record of the event that came from this.
    fn event_from(&self, source: &Source) -> Result<Option<Id>> {
        let found = self.timeline()?.into_iter().find(
            |row| matches!(&row.event.body, Body::Event { source: Some(s), .. } if s == source),
        );
        Ok(found.map(|row| row.record))
    }

    /// The record of a fight on the timeline, if it is there.
    pub fn combat_event(&self, combat: &str) -> Result<Option<Id>> {
        self.event_from(&Source::Combat {
            combat: combat.into(),
        })
    }

    /// Whether there are enemies in a fight, and all of them fell.
    pub fn all_enemies_fell(&self, combat: &str) -> Result<bool> {
        let fighters = self.combat(combat)?.fighters;
        let mut enemies = fighters.iter().filter_map(|f| match f.body {
            Body::Fighter {
                part: Part::Enemy,
                hp,
                ..
            } => Some(hp),
            _ => None,
        });
        Ok(enemies.next().is_some_and(|first| first == Some(0)) && enemies.all(|hp| hp == Some(0)))
    }

    /// What was written down in the sessions of the campaign, and is neither on the
    /// timeline nor left out of it. The first one first.
    pub fn waiting_lines(&self) -> Result<Vec<WaitingLine>> {
        if self.campaign().is_none() {
            return Ok(vec![]);
        }
        let taken: Vec<Id> = self
            .timeline()?
            .into_iter()
            .filter_map(|row| match row.event.body {
                Body::Event {
                    source: Some(Source::Line { happening }),
                    ..
                } => Some(happening),
                _ => None,
            })
            .collect();
        let mut waiting = vec![];
        for line in self.shown(self.store.all("happening")?)? {
            let Body::Happening {
                session,
                text,
                written,
                left_out: false,
                ..
            } = line.body
            else {
                continue;
            };
            if text.trim().is_empty() || taken.contains(&line.id) {
                continue;
            }
            if let Some(session_name) = self.name(&session)? {
                let line = WaitingLine {
                    id: line.id,
                    text,
                    session,
                    session_name,
                };
                waiting.push((written, line));
            }
        }
        waiting.sort_by_key(|(written, _)| *written);
        Ok(waiting.into_iter().map(|(_, line)| line).collect())
    }
}

/// An event on one day, without anything that says what it came from.
fn event_on(record: &str, date: Date, source: Source) -> Body {
    Body::Event {
        record: record.into(),
        when: When {
            from: Some(date),
            certainty: Certainty::Exact,
            ..When::default()
        },
        progress: Progress::Happened,
        source: Some(source),
        truth: Truth::True,
        visibility: Visibility::Private,
        home: Home::World,
    }
}

impl Store {
    // ---- the day of a planned event comes ------------------------------------------------

    /// Planned events become what happened, if their day lies between the date that was
    /// and the one that is now. Going back changes nothing.
    fn let_days_come(&mut self, place: &str, before: Option<Today>) -> Result<Vec<Id>> {
        let due = {
            let view = self.view(self.scope_of(place)?, Viewer::Owner)?;
            let months = self.calendar(view.world())?;
            let (Some(before), Some(now)) = (before, view.today()?) else {
                return Ok(vec![]);
            };
            if months.is_empty() {
                return Ok(vec![]);
            }
            let passed = number(&before.date, &months)..=number(&now.date, &months);
            let rows = view.timeline()?.into_iter();
            rows.filter(|row| match &row.event.body {
                Body::Event {
                    when,
                    progress: Progress::Planned,
                    ..
                } => when
                    .from
                    .or(when.to)
                    .filter(|d| d.day.is_some() && d.fits(&months))
                    .is_some_and(|d| passed.contains(&number(&d, &months))),
                _ => false,
            })
            .map(|row| row.event.id)
            .collect::<Vec<_>>()
        };
        for event in &due {
            self.change_progress(place, event, Progress::Happened, Some(Source::Day))?;
        }
        Ok(due)
    }

    /// Players who saw it still do, also where the campaign now differs from the world.
    fn change_progress(
        &mut self,
        place: &str,
        event: &str,
        to: Progress,
        from: Option<Source>,
    ) -> Result<()> {
        let seen = {
            let view = self.view(self.scope_of(place)?, Viewer::Owner)?;
            view.need_placed(event)?.body
        };
        let mut new = seen.clone();
        let Body::Event {
            progress, source, ..
        } = &mut new
        else {
            return Err(Error::NotFound(format!("event {event}")));
        };
        (*progress, *source) = (to, from);
        self.edit(self.scope_of(place)?, event, &seen, &new)?;
        let now = {
            let view = self.view(self.scope_of(place)?, Viewer::Owner)?;
            view.need_placed(event)?.body
        };
        if now.visibility() != new.visibility() {
            self.edit(self.scope_of(place)?, event, &now, &new)?;
        }
        Ok(())
    }

    /// [`Store::set_today`], after which the days of planned events may have come.
    pub fn go_to_day(&mut self, place: &str, to: Option<Today>) -> Result<Passed> {
        self.atomically(|s| {
            let before = s.set_today(place, to)?;
            let came = s.let_days_come(place, before)?;
            Ok(Passed { before, came })
        })
    }

    /// The same for [`Store::pass_days`].
    pub fn go_days(&mut self, place: &str, days: i64) -> Result<Passed> {
        self.atomically(|s| {
            let before = s.pass_days(place, days)?;
            let came = s.let_days_come(place, before)?;
            Ok(Passed { before, came })
        })
    }

    /// Undoes [`Store::go_to_day`] and [`Store::go_days`].
    pub fn take_back(&mut self, place: &str, passed: &Passed) -> Result<()> {
        self.atomically(|s| {
            s.set_today(place, passed.before)?;
            for event in &passed.came {
                let still = {
                    let view = s.view(s.scope_of(place)?, Viewer::Owner)?;
                    view.placed(event)?.is_some()
                };
                // Meanwhile it may have been deleted.
                if still {
                    s.change_progress(place, event, Progress::Planned, None)?;
                }
            }
            Ok(())
        })
    }

    /// [`Store::travel`], with what is written down about it. Gives back where the party
    /// was, what the days brought, and the record of the arrival.
    pub fn travel_and_tell(
        &mut self,
        campaign: &str,
        map: &str,
        to: [u32; 2],
        days: i64,
        events: bool,
        arrival: Option<Arrival>,
    ) -> Result<(Option<PartyPlace>, Passed, Option<Id>)> {
        self.atomically(|s| {
            let (place, before) = s.travel(campaign, map, to, days)?;
            let came = match events {
                true => s.let_days_come(campaign, before)?,
                false => vec![],
            };
            let record = match arrival {
                Some(arrival) => s.tell_arrival(campaign, arrival)?,
                None => None,
            };
            Ok((place, Passed { before, came }, record))
        })
    }

    /// Undoes [`Store::travel_and_tell`].
    pub fn travel_back(
        &mut self,
        campaign: &str,
        map: &str,
        (place, passed, record): (Option<PartyPlace>, Passed, Option<Id>),
    ) -> Result<()> {
        self.atomically(|s| {
            s.set_party(campaign, map, place)?;
            s.take_back(campaign, &passed)?;
            match record {
                Some(record) if s.get_any(&record)?.is_some_and(|r| !r.deleted) => {
                    s.delete(&record)
                }
                _ => Ok(()),
            }
        })
    }

    // ---- new events -----------------------------------------------------------------------

    /// Makes an event of the campaign on the day that it is there. Without such a day
    /// nothing is made.
    fn tell(&mut self, campaign: &str, name: &str, source: Source) -> Result<Option<Id>> {
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let Some(today) = view.today()? else {
            return Ok(None);
        };
        drop(view);
        self.tell_on(campaign, name, "", today.date, source)
            .map(Some)
    }

    fn tell_on(
        &mut self,
        campaign: &str,
        name: &str,
        text: &str,
        date: Date,
        source: Source,
    ) -> Result<Id> {
        self.atomically(|s| {
            let scope = Scope::Campaign(campaign);
            let world = s.view(scope, Viewer::Owner)?.world().to_string();
            let record = s.create(
                scope,
                Body::Record {
                    world,
                    name: name.trim().into(),
                    template: None,
                    home: Home::World,
                    copy_of: None,
                    created: 0,
                },
                true,
            )?;
            let text = Content::Text(text.into());
            s.create(scope, new_section(&record, "Description", text), true)?;
            s.create(scope, event_on(&record, date, source), true)?;
            let category = category_id(campaign, "chronological_timeline");
            // The user may have deleted it.
            if s.get(&category).is_ok() {
                s.set_category(&record, &category, true)?;
            }
            Ok(record)
        })
    }

    fn tell_arrival(&mut self, campaign: &str, arrival: Arrival) -> Result<Option<Id>> {
        let (known, relation) = {
            let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
            let Some(today) = view.today()? else {
                return Ok(None);
            };
            let known = view.timeline()?.into_iter().any(|row| {
                row.name == arrival.name.trim()
                    && row.when().from == Some(today.date)
                    && matches!(
                        row.event.body,
                        Body::Event {
                            source: Some(Source::Party),
                            ..
                        }
                    )
            });
            (known, relation_id(view.world(), "happened_in"))
        };
        if known {
            return Ok(None);
        }
        let record = self.tell(campaign, &arrival.name, Source::Party)?;
        // Its page then lists what happened there.
        if let (Some(record), Some(place)) = (&record, arrival.place)
            && self.get(&relation).is_ok()
        {
            let link = Body::Link {
                from: record.clone(),
                to: place,
                relation,
                note: String::new(),
                period: Default::default(),
                visibility: Visibility::Private,
                truth: Truth::True,
                home: Home::World,
            };
            self.create(Scope::Campaign(campaign), link, true)?;
        }
        Ok(record)
    }

    /// Puts a fight on the timeline today, under its own name. Nothing is made without a
    /// date, or if it is there.
    pub fn tell_combat(&mut self, campaign: &str, combat: &str) -> Result<Option<Id>> {
        self.atomically(|s| {
            let name = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                if view.combat_event(combat)?.is_some() {
                    return Ok(None);
                }
                view.combat(combat)?.name
            };
            let combat = combat.into();
            s.tell(campaign, &name, Source::Combat { combat })
        })
    }

    /// Puts a line of a session on the timeline. What the user made of it is its name,
    /// and the whole line stands on its page if that is not the same.
    pub fn take_line(
        &mut self,
        campaign: &str,
        happening: &str,
        name: &str,
        date: Date,
    ) -> Result<Id> {
        self.atomically(|s| {
            let text = {
                let view = s.view(Scope::Campaign(campaign), Viewer::Owner)?;
                let lines = view.waiting_lines()?.into_iter();
                let line = lines.into_iter().find(|l| l.id == happening);
                line.ok_or(Error::NotFound(format!("line {happening}")))?
                    .text
            };
            if name.trim().is_empty() {
                return Err(Error::NotAllowed("a name is needed".into()));
            }
            let more = if text.trim() == name.trim() {
                ""
            } else {
                &text
            };
            let happening = happening.into();
            s.tell_on(campaign, name, more, date, Source::Line { happening })
        })
    }

    /// Leaves a line of a session out of the timeline, or asks about it again.
    pub fn leave_line(&mut self, campaign: &str, happening: &str, leave: bool) -> Result<()> {
        let view = self.view(Scope::Campaign(campaign), Viewer::Owner)?;
        let mut body = view.need(happening)?.body;
        drop(view);
        match &mut body {
            Body::Happening { left_out, .. } => *left_out = leave,
            _ => return Err(Error::NotFound(format!("line {happening}"))),
        }
        self.put(happening, &body)
    }
}
