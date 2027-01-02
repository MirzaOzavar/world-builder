//! Dates and links that cannot all be true, such as somebody who takes part in an event
//! after their death. Only what the owner wrote is compared, nothing is guessed: a date
//! that is known only in part contradicts another one only if no day would fit both.

use crate::defaults::{date_fields, template_id};
use crate::model::{Body, Certainty, Content, Date, FieldKind, Id, Progress, Truth, When, id_for};
use crate::store::Store;
use crate::structure::STEP;
use crate::turkish::{order, plain};
use crate::view::{Named, Tie, View, Viewer};
use crate::{Error, Result};
use serde::Serialize;
use std::cmp::Ordering;
use std::collections::{BTreeSet, HashMap, HashSet};

/// "About 250" can be some years away from it.
const ABOUT: i64 = 5;
/// Somebody younger than this has no children.
const GROWN: i64 = 12;
/// Two ages of one record, or an age and a date of birth, may be from different years.
const WRITTEN_LATER: i64 = 2;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Clash {
    /// The end of something is before its beginning.
    EndsFirst,
    TwoBeginnings,
    TwoEnds,
    /// The status says alive, but there is a date of death.
    AliveAfterEnd,
    TwoAges,
    /// An age that does not fit the date of birth and the date of today.
    AgeAndBirth,
    /// The parent was born after the child.
    ParentIsYounger,
    ParentIsTooYoung,
    /// The parent died more than a year before the child was born.
    ParentWasGone,
    /// The same from the ages written in the texts.
    AgesOfParent,
    EventAfterEnd,
    EventBeforeBeginning,
    PlaceWasGone,
    PlaceWasNotThere,
    /// Born in a place before it was founded.
    BornBeforePlace,
    /// An event that is part of another one, at another time.
    OutsideOfWhole,
    /// `about` was gone before `other` began, and still they are linked.
    NeverTogether,
    LinkBeforeBeginning,
    LinkAfterEnd,
    /// Dead, and still the leader.
    StillLeads,
    MadeBeforeMaker,
    /// Somebody is their own ancestor.
    CircleOfParents,
    /// A place lies in itself.
    CircleOfPlaces,
    /// A place with several rulers at the same time, who are not of one family.
    TwoRulers,
    FriendAndEnemy,
    ThreeParents,
    /// Born in two places, neither of which lies in the other.
    TwoBirthplaces,
}

/// A date for the screen. `to` is only there if it is another one.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Span {
    pub from: Option<Date>,
    pub to: Option<Date>,
    /// The owner called it estimated.
    pub about: bool,
}

/// What does not fit together.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Contradiction {
    pub clash: Clash,
    /// The record that it is about, and the others.
    pub about: Named,
    pub others: Vec<Named>,
    /// The dates in question, that of `about` first.
    pub dates: Vec<Span>,
    /// Ages, or the age at which something happened.
    pub years: Vec<i64>,
    /// What the link between them says, seen from `about`.
    pub link: String,
    /// Whether `about` lives, and is not a place or an organization, and the same for the other.
    pub lives: [bool; 2],
}

/// How much there was to compare. Without dates nothing can be found.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Compared {
    pub found: Vec<Contradiction>,
    pub beginnings: usize,
    pub ends: usize,
    pub events: usize,
    pub ages: usize,
    /// Templates of this world that could get fields for these dates.
    pub without_fields: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Role {
    /// Of something that lives, or of anything else.
    Begin(bool),
    End(bool),
    Age,
    Status,
}

/// In plain letters, in English and Turkish.
#[rustfmt::skip]
const ROLES: [(Role, &[&str]); 6] = [
    (Role::Begin(true), &["born", "birth", "birthday", "birthdate", "birth date", "date of birth", "born on", "born in year", "dogum", "dogdu", "dogum tarihi"]),
    (Role::Begin(false), &["founded", "founded in", "date of founding", "established", "built", "formed", "kurulus", "kuruldu", "kurulus tarihi", "yapim tarihi"]),
    (Role::End(true), &["died", "death", "death date", "date of death", "died on", "olum", "oldu", "olum tarihi"]),
    (Role::End(false), &["ended", "destroyed", "dissolved", "abandoned", "fell", "yikildi", "yikilis", "yikilis tarihi", "dagildi", "dagilis"]),
    (Role::Age, &["age", "yas"]),
    (Role::Status, &["status", "durum"]),
];
const ALIVE: [&str; 5] = ["alive", "living", "hayatta", "yasiyor", "canli"];
pub(crate) const DEAD: [&str; 6] = ["dead", "deceased", "killed", "olu", "oldu", "olmus"];

pub(crate) fn role_of(name: &str) -> Option<Role> {
    let name = plain(name);
    let name = name.trim().trim_end_matches(':');
    let known = ROLES.iter().find(|(_, names)| names.contains(&name));
    known.map(|(role, _)| *role)
}

pub(crate) fn is_dead(status: &str) -> bool {
    DEAD.contains(&plain(status.trim()).as_str())
}

/// Whether it is usual that a field has no value: most of what there is has not ended.
pub(crate) fn is_end(field: &str) -> bool {
    matches!(role_of(field), Some(Role::End(_)))
}

impl Span {
    /// The time that something took.
    fn of(when: &When) -> Span {
        Span {
            from: when.from,
            to: when.to.or(when.from),
            about: when.certainty == Certainty::Estimated,
        }
    }

    /// One moment, known only to be between two dates.
    fn moment(when: &When) -> Option<Span> {
        let span = Span::of(when);
        let from = span.from.or(span.to)?;
        Some(Span {
            from: Some(from),
            ..span
        })
    }

    fn year(year: i64) -> Span {
        Span::on(Date {
            year,
            month: None,
            day: None,
        })
    }

    fn on(date: Date) -> Span {
        Span {
            from: Some(date),
            to: Some(date),
            about: false,
        }
    }

    /// Over before the other one begins, however the dates are read.
    fn is_before(&self, other: &Span) -> bool {
        let (Some(end), Some(begin)) = (self.to, other.from) else {
            return false;
        };
        if self.about || other.about {
            return end.year.saturating_add(ABOUT) < begin.year;
        }
        end.about(&begin) == Ordering::Less
    }

    /// The most whole years that can lie between this and a later moment.
    fn years_until(&self, later: &Span) -> Option<i64> {
        let (a, b) = (self.from?, later.to?);
        let mut years = b.year.checked_sub(a.year)?;
        let whole = |d: &Date| d.month.map(|m| (m, d.day));
        if let (Some((m, d)), Some((n, e))) = (whole(&a), whole(&b))
            && (n < m || n == m && matches!((d, e), (Some(d), Some(e)) if e < d))
        {
            years -= 1;
        }
        let loose = i64::from(self.about || later.about);
        years.checked_add(loose * ABOUT)
    }
}

/// What is known about the time of a record.
#[derive(Default)]
pub(crate) struct Life {
    begins: Vec<Span>,
    ends: Vec<Span>,
    ages: Vec<i64>,
    pub lives: bool,
    pub alive: bool,
    pub dead: bool,
    pub event: Option<Span>,
}

impl Life {
    pub fn begin(&self) -> Option<&Span> {
        self.begins.first()
    }
    /// Whether the page says two ages that cannot both be right.
    pub fn ages_differ(&self) -> bool {
        let (low, high) = (self.ages.iter().min(), self.ages.iter().max());
        low.zip(high)
            .is_some_and(|(low, high)| high - low > WRITTEN_LATER)
    }
    pub fn end(&self) -> Option<&Span> {
        self.ends.first()
    }
}

/// Ages in a text, each at the beginning of a line or between upright strokes: "Age: 25",
/// "- Age 25, quiet", "Male, 25.", "25 years old", "25 yaşında". Not "about 160" or "late 40s".
pub(crate) fn ages_in(text: &str) -> Vec<i64> {
    let parts = text.split(['\n', '|']);
    parts.filter_map(age_in).collect()
}

fn age_in(part: &str) -> Option<i64> {
    let decoration = |c: char| c.is_whitespace() || matches!(c, '*' | '-' | '_' | '#' | '•' | ':');
    // Long texts are not read to their end for this.
    let start: String = part
        .trim_start_matches(decoration)
        .chars()
        .take(40)
        .collect();
    let start = plain(&start);
    let word = ["age", "yas"].iter().find_map(|w| {
        let rest = start.strip_prefix(w)?;
        rest.starts_with(decoration).then_some(rest)
    });
    let word = word.or_else(|| {
        let mut kinds = ["male", "female", "man", "woman", "erkek", "kadin"].iter();
        kinds.find_map(|w| start.strip_prefix(w)?.strip_prefix(", "))
    });
    let rest = word.unwrap_or(&start).trim_start_matches(decoration);
    let digits = rest.len() - rest.trim_start_matches(|c: char| c.is_ascii_digit()).len();
    let age = rest[..digits].parse().ok()?;
    let after = &rest[digits..];
    let complete = match word {
        // Not "40s", "40-50", "3,683" or "5 years ago".
        Some(_) => {
            let after = after.trim_start_matches(['*', '_']);
            let mut next = after.chars();
            let first = next.next();
            let second = next.next();
            let years = ["year", "years", "years old", "yasinda"].contains(&after.trim());
            years
                || first.is_none_or(|c| {
                    matches!(c, ',' | '.' | ';' | '(' | ')')
                        && second.is_none_or(|c| !c.is_ascii_digit())
                })
                || after.trim().is_empty()
                || after.trim_start().starts_with('(')
        }
        None => ["years old", "year old", "yasinda", "age"].iter().any(|w| {
            let rest = after.trim_start().strip_prefix(w);
            rest.is_some_and(|r| !r.starts_with(char::is_alphanumeric))
        }),
    };
    complete.then_some(age)
}

impl View<'_> {
    /// Everything in dates and links that cannot all be true. For the owner only.
    pub fn contradictions(&self) -> Result<Compared> {
        if self.viewer() != Viewer::Owner {
            return Ok(Compared::default());
        }
        let mut names = HashMap::new();
        let mut people = HashSet::new();
        let character = template_id(self.world(), "character");
        for record in self.records()? {
            if let Body::Record { name, template, .. } = record.body {
                if template.as_ref() == Some(&character) {
                    people.insert(record.id.clone());
                }
                names.insert(record.id, name);
            }
        }
        let today = self.today()?.map(|t| Span::on(t.date));
        let lives = self.lives()?;
        let ties: Vec<Tie> = self
            .network()?
            .into_iter()
            .filter(|t| {
                matches!(
                    t.link.body,
                    Body::Link {
                        truth: Truth::True,
                        ..
                    }
                )
            })
            .collect();
        let mut search = Search {
            names,
            people,
            lives,
            today,
            found: vec![],
        };
        search.look_at_records();
        for tie in &ties {
            search.look_at(tie);
        }
        search.compare_links(&ties);
        search.find_circles(&ties, &["parent_of"], Clash::CircleOfParents);
        search.find_circles(&ties, &["located_in", "part_of"], Clash::CircleOfPlaces);
        let mut found = search.found;
        found.sort_by_cached_key(|c| {
            let others: Vec<_> = c.others.iter().map(|o| order(&o.name)).collect();
            (order(&c.about.name), c.about.id.clone(), c.clash, others)
        });
        // The same link can be there twice.
        found.dedup();
        let count = |has: fn(&Life) -> bool| search.lives.values().filter(|l| has(l)).count();
        Ok(Compared {
            found,
            beginnings: count(|l| !l.begins.is_empty()),
            ends: count(|l| !l.ends.is_empty()),
            events: count(|l| l.event.is_some()),
            ages: count(|l| !l.ages.is_empty()),
            without_fields: self.store.templates_without_dates(self.world())?,
        })
    }

    pub(crate) fn lives(&self) -> Result<HashMap<Id, Life>> {
        let mut roles: HashMap<Id, Role> = HashMap::new();
        for field in self.store.all("field")? {
            if let Body::Field { name, key, .. } = &field.body
                && let Some(role) = role_of(name).or_else(|| key.as_deref().and_then(role_of))
            {
                roles.insert(field.id, role);
            }
        }
        let role_in = |body: &Body| match body {
            Body::Section {
                field: Some(field), ..
            } => roles.get(field).copied(),
            Body::Section { title, .. } => role_of(title),
            _ => None,
        };
        // Most texts say nothing of this. What a campaign says instead is only seen later.
        let in_campaign = self.campaign().is_some();
        let matters = |body: &Body| {
            in_campaign
                || role_in(body).is_some()
                || matches!(body, Body::Section { content: Content::Text(t), .. } if !ages_in(t).is_empty())
        };
        let mut sections = self.store.all("section")?;
        sections.retain(|s| matters(&s.body));
        let mut lives: HashMap<Id, Life> = HashMap::new();
        for section in self.shown(sections)? {
            let role = role_in(&section.body);
            let Body::Section {
                record,
                content,
                period,
                truth: Truth::True,
                ..
            } = section.body
            else {
                continue;
            };
            let life = lives.entry(record).or_default();
            let moment = || match &content {
                Content::Date(when) => Span::moment(when),
                Content::Text(t) | Content::Number(t) => t.trim().parse().ok().map(Span::year),
                Content::YesNo(_) => None,
            };
            match (role, &content) {
                (Some(Role::Begin(alive)), _) => {
                    life.begins.extend(moment());
                    life.lives |= alive;
                }
                (Some(Role::End(alive)), _) => {
                    life.ends.extend(moment());
                    life.lives |= alive;
                }
                (Some(Role::Age), Content::Text(t) | Content::Number(t)) => {
                    life.ages.extend(t.trim().parse::<i64>().ok());
                    life.lives = true;
                }
                (Some(Role::Status), Content::Text(t)) if period.to.is_none() => {
                    let status = plain(t.trim());
                    life.alive |= ALIVE.contains(&status.as_str());
                    if DEAD.contains(&status.as_str()) {
                        life.dead = true;
                        life.lives = true;
                        // Dead since then.
                        life.ends.extend(period.from.map(Span::on));
                    }
                }
                (None, Content::Text(t)) => {
                    let ages = ages_in(t);
                    life.lives |= !ages.is_empty();
                    life.ages.extend(ages);
                }
                _ => {}
            }
        }
        for event in self.shown(self.store.all("event")?)? {
            if let Body::Event {
                record,
                when,
                progress: Progress::Planned | Progress::Happened,
                truth: Truth::True,
                ..
            } = event.body
                && when.from.or(when.to).is_some()
            {
                lives.entry(record).or_default().event = Some(Span::of(&when));
            }
        }
        Ok(lives)
    }
}

struct Search {
    names: HashMap<Id, String>,
    /// Those that have the template of characters.
    people: HashSet<Id>,
    lives: HashMap<Id, Life>,
    today: Option<Span>,
    found: Vec<Contradiction>,
}

impl Search {
    /// Whether a date has come, as far as it is known which day it is.
    fn has_come(&self, span: &Span) -> bool {
        self.today.is_none_or(|today| !today.is_before(span))
    }

    fn add(&mut self, clash: Clash, records: &[&Id], dates: &[&Span], years: &[i64], link: &str) {
        let named: Option<Vec<Named>> = records
            .iter()
            .map(|id| {
                Some(Named {
                    id: (*id).clone(),
                    name: self.names.get(*id)?.clone(),
                })
            })
            .collect();
        let Some(mut named) = named else {
            return;
        };
        let lives = |n: usize| {
            let life = records.get(n).and_then(|id| self.lives.get(*id));
            life.is_some_and(|l| l.lives)
        };
        let of_both = [lives(0), lives(1)];
        let about = named.remove(0);
        let shown = |s: &&Span| Span {
            to: s.to.filter(|to| s.from != Some(*to)),
            ..**s
        };
        self.found.push(Contradiction {
            clash,
            about,
            others: named,
            dates: dates.iter().map(shown).collect(),
            years: years.to_vec(),
            link: link.into(),
            lives: of_both,
        });
    }

    fn look_at_records(&mut self) {
        let lives = std::mem::take(&mut self.lives);
        // `add` asks for them, so they go back as soon as what is wrong is known.
        let mut wrong: Vec<(Clash, Id, Vec<Span>, Vec<i64>)> = vec![];
        for (id, life) in &lives {
            let mut say = |clash, dates: &[&Span], years: &[i64]| {
                let dates = dates.iter().map(|d| **d).collect();
                wrong.push((clash, id.clone(), dates, years.to_vec()));
            };
            for (clash, all) in [
                (Clash::TwoBeginnings, &life.begins),
                (Clash::TwoEnds, &life.ends),
            ] {
                if let Some((first, rest)) = all.split_first()
                    && let Some(other) = rest
                        .iter()
                        .find(|o| o.is_before(first) || first.is_before(o))
                {
                    say(clash, &[first, other], &[]);
                }
            }
            if let (Some(begin), Some(end)) = (life.begin(), life.end())
                && end.is_before(begin)
            {
                say(Clash::EndsFirst, &[end, begin], &[]);
            }
            if let Some(end) = life.end()
                && life.alive
                && !life.dead
                && self.has_come(end)
            {
                say(Clash::AliveAfterEnd, &[end], &[]);
            }
            let (low, high) = (life.ages.iter().min(), life.ages.iter().max());
            if let (Some(low), Some(high)) = (low, high) {
                if high - low > WRITTEN_LATER {
                    say(Clash::TwoAges, &[], &[*low, *high]);
                } else if let (Some(begin), Some(today)) = (life.begin(), &self.today)
                    && !life.dead
                    && life.end().is_none()
                    && let (Some(year), Some(now)) = (begin.from, today.from)
                {
                    let (born_later, loose) = (
                        begin.to.map_or(year.year, |to| to.year),
                        i64::from(begin.about) * ABOUT,
                    );
                    let oldest = now.year - year.year + WRITTEN_LATER + loose;
                    let youngest = now.year - born_later - 1 - WRITTEN_LATER - loose;
                    if *high > oldest || *low < youngest {
                        say(
                            Clash::AgeAndBirth,
                            &[begin, today],
                            &[*high, now.year - year.year],
                        );
                    }
                }
            }
        }
        self.lives = lives;
        for (clash, id, dates, years) in wrong {
            let dates: Vec<&Span> = dates.iter().collect();
            self.add(clash, &[&id], &dates, &years, "");
        }
    }

    fn look_at(&mut self, tie: &Tie) {
        let Body::Link { period, .. } = &tie.link.body else {
            return;
        };
        let lives = std::mem::take(&mut self.lives);
        let none = Life::default();
        let (from, to) = (&tie.from, &tie.to);
        let of = |id: &Id| lives.get(id).unwrap_or(&none);
        let (a, b) = (of(from), of(to));
        let both = [from, to];
        type Said<'a> = (Clash, Vec<&'a Id>, Vec<Span>, Vec<i64>, &'a str);
        let mut wrong: Vec<Said> = vec![];
        let mut say = |clash, records: [&'_ Id; 2], dates: &[&Span], years: &[i64], link| {
            let records = match records[0] == from {
                true => vec![from, to],
                false => vec![to, from],
            };
            let dates = dates.iter().map(|d| **d).collect();
            wrong.push((clash, records, dates, years.to_vec(), link));
        };
        let key = tie.key.as_deref().unwrap_or_default();
        match key {
            "parent_of" => {
                if let (Some(parent), Some(child)) = (a.begin(), b.begin()) {
                    if child.is_before(parent) {
                        say(Clash::ParentIsYounger, both, &[parent, child], &[], "");
                    } else if a.lives
                        && let Some(years) = parent.years_until(child)
                        && years < GROWN
                    {
                        say(
                            Clash::ParentIsTooYoung,
                            both,
                            &[parent, child],
                            &[years.max(0)],
                            "",
                        );
                    }
                } else if let (Some(parent), Some(child)) = (a.ages.first(), b.ages.first())
                    && !(a.dead || b.dead || a.end().is_some() || b.end().is_some())
                    && parent - child < GROWN
                {
                    say(Clash::AgesOfParent, both, &[], &[*parent, *child], "");
                }
                if let (Some(end), Some(child)) = (a.end(), b.begin())
                    && end.is_before(child)
                    && end
                        .to
                        .zip(child.from)
                        .is_some_and(|(e, c)| c.year - e.year > 1)
                {
                    say(Clash::ParentWasGone, both, &[end, child], &[], "");
                }
            }
            "took_part_in" => {
                if let Some(event) = &b.event {
                    if let Some(end) = a.end() {
                        if end.is_before(event) {
                            say(Clash::EventAfterEnd, both, &[event, end], &[], "");
                        }
                    } else if a.dead && self.today.is_some_and(|t| t.is_before(event)) {
                        say(Clash::EventAfterEnd, both, &[event], &[], "");
                    }
                    if let Some(begin) = a.begin()
                        && event.is_before(begin)
                    {
                        say(Clash::EventBeforeBeginning, both, &[event, begin], &[], "");
                    }
                }
            }
            "happened_in" => {
                if let Some(event) = &a.event {
                    if let Some(end) = b.end()
                        && end.is_before(event)
                    {
                        say(Clash::PlaceWasGone, both, &[event, end], &[], "");
                    }
                    if let Some(begin) = b.begin()
                        && event.is_before(begin)
                    {
                        say(Clash::PlaceWasNotThere, both, &[event, begin], &[], "");
                    }
                }
            }
            "born_in" => {
                if let (Some(born), Some(begin)) = (a.begin(), b.begin())
                    && born.is_before(begin)
                {
                    say(Clash::BornBeforePlace, both, &[born, begin], &[], "");
                }
            }
            "created" => {
                if let (Some(maker), Some(made)) = (a.begin(), b.begin())
                    && made.is_before(maker)
                {
                    say(Clash::MadeBeforeMaker, both, &[maker, made], &[], "");
                }
            }
            "part_of" => {
                if let (Some(part), Some(whole)) = (&a.event, &b.event)
                    && (part.is_before(whole) || whole.is_before(part))
                {
                    say(Clash::OutsideOfWhole, both, &[part, whole], &[], "");
                }
            }
            _ => {}
        }
        // Those that only something can have that is there.
        let together = [
            "lives_in",
            "member_of",
            "part_of",
            "leads",
            "governs",
            "owns",
            "serves",
            "teacher_of",
            "married_to",
            "friend_of",
            "rival_of",
            "allied_with",
            "enemy_of",
        ];
        if together.contains(&key) {
            let sides = [(from, a, to, b, &tie.name), (to, b, from, a, &tie.inverse)];
            let mut apart = false;
            for (one, life, other, other_life, label) in sides {
                if let (Some(end), Some(begin)) = (life.end(), other_life.begin())
                    && end.is_before(begin)
                {
                    apart = true;
                    say(
                        Clash::NeverTogether,
                        [one, other],
                        &[end, begin],
                        &[],
                        label,
                    );
                }
            }
            let dated = Span {
                from: period.from,
                to: period.to,
                about: false,
            };
            for (one, life, other, _, label) in sides {
                let starts = period.from.map(Span::on);
                let stops = period.to.map(Span::on);
                if let (Some(begin), Some(starts)) = (life.begin(), &starts.or(stops))
                    && starts.is_before(begin)
                {
                    say(
                        Clash::LinkBeforeBeginning,
                        [one, other],
                        &[&dated, begin],
                        &[],
                        label,
                    );
                }
                if let (Some(end), Some(stops)) = (life.end(), &stops.or(starts))
                    && end.is_before(stops)
                {
                    say(
                        Clash::LinkAfterEnd,
                        [one, other],
                        &[&dated, end],
                        &[],
                        label,
                    );
                }
            }
            let gone = a.dead || a.end().is_some_and(|end| self.has_come(end));
            if matches!(key, "leads" | "governs")
                && a.lives
                && gone
                && !apart
                && period.to.is_none()
            {
                let end: Vec<&Span> = a.end().into_iter().collect();
                say(Clash::StillLeads, both, &end, &[], &tie.name);
            }
        }
        let wrong: Vec<_> = wrong;
        self.lives = lives;
        for (clash, records, dates, years, link) in wrong {
            let dates: Vec<&Span> = dates.iter().collect();
            self.add(clash, &records, &dates, &years, link);
        }
    }

    /// Links that cannot all be true beside each other. These need no dates.
    fn compare_links(&mut self, ties: &[Tie]) {
        let period = |tie: &Tie| match &tie.link.body {
            Body::Link { period, .. } => (period.from, period.to),
            _ => (None, None),
        };
        let before = |end: Option<Date>, begin: Option<Date>| {
            let both = end.zip(begin);
            both.is_some_and(|(end, begin)| end.about(&begin) == Ordering::Less)
        };
        // One that ends in the year in which the other begins has made room for it.
        let together = |a: &Tie, b: &Tie| {
            let ((a, end), (b, other_end)) = (period(a), period(b));
            let follows = |end: Option<Date>, begin: Option<Date>| {
                let both = end.zip(begin);
                both.is_some_and(|(end, begin)| end.about(&begin) == Ordering::Equal)
            };
            !(before(end, b) || before(other_end, a) || follows(end, b) || follows(other_end, a))
        };
        let of = |keys: &'static [&str]| {
            ties.iter()
                .filter(move |t| t.key.as_deref().is_some_and(|k| keys.contains(&k)))
        };
        let pair = |t: &Tie| match t.from < t.to {
            true => (t.from.clone(), t.to.clone()),
            false => (t.to.clone(), t.from.clone()),
        };
        let mut wrong: Vec<(Clash, Vec<Id>)> = vec![];

        let family: HashSet<(Id, Id)> = of(&["married_to", "parent_of", "sibling_of", "serves"])
            .map(pair)
            .collect();
        let surname = |id: &Id| {
            let name = self.names.get(id).map(|n| plain(n)).unwrap_or_default();
            let (_, last) = name.rsplit_once(' ')?;
            Some(last.to_string())
        };
        let related = |a: &Tie, b: &Tie| {
            let (one, other) = (
                a.from.clone().min(b.from.clone()),
                a.from.clone().max(b.from.clone()),
            );
            let names = surname(&one).zip(surname(&other));
            family.contains(&(one, other)) || names.is_some_and(|(a, b)| a == b)
        };
        let is_gone = |id: &Id| {
            let life = self.lives.get(id);
            life.is_some_and(|l| l.dead || l.end().is_some_and(|end| self.has_come(end)))
        };
        // An organization can govern beside a person.
        let is_person = |id: &Id| self.people.contains(id);
        let mut rulers: HashMap<&Id, Vec<&Tie>> = HashMap::new();
        for tie in of(&["governs"]).filter(|t| is_person(&t.from) && !is_gone(&t.from)) {
            rulers.entry(&tie.to).or_default().push(tie);
        }
        for (place, ties) in rulers {
            let mut at_once: BTreeSet<&Id> = BTreeSet::new();
            for (i, a) in ties.iter().enumerate() {
                for b in &ties[i + 1..] {
                    if a.from != b.from && together(a, b) && !related(a, b) {
                        at_once.extend([&a.from, &b.from]);
                    }
                }
            }
            if !at_once.is_empty() {
                let all = [place].into_iter().chain(at_once).cloned().collect();
                wrong.push((Clash::TwoRulers, all));
            }
        }

        let mut friends: HashMap<(Id, Id), Vec<&Tie>> = HashMap::new();
        for tie in of(&["friend_of", "allied_with"]) {
            friends.entry(pair(tie)).or_default().push(tie);
        }
        for enemy in of(&["enemy_of"]) {
            let both = pair(enemy);
            let friendly = friends.get(&both).into_iter().flatten();
            if friendly.into_iter().any(|f| together(f, enemy)) {
                wrong.push((Clash::FriendAndEnemy, vec![both.0, both.1]));
            }
        }

        let mut parents: HashMap<&Id, BTreeSet<&Id>> = HashMap::new();
        for tie in of(&["parent_of"]) {
            parents.entry(&tie.to).or_default().insert(&tie.from);
        }
        for (child, all) in parents.into_iter().filter(|(_, p)| p.len() > 2) {
            let all = [child].into_iter().chain(all).cloned().collect();
            wrong.push((Clash::ThreeParents, all));
        }

        let mut lies_in: HashMap<&Id, Vec<&Id>> = HashMap::new();
        for tie in of(&["located_in", "part_of"]) {
            lies_in.entry(&tie.from).or_default().push(&tie.to);
        }
        let is_within = |place: &Id, whole: &Id| {
            let (mut next, mut seen) = (vec![place], HashSet::new());
            while let Some(at) = next.pop() {
                if at == whole {
                    return true;
                }
                if seen.insert(at) {
                    next.extend(lies_in.get(at).into_iter().flatten());
                }
            }
            false
        };
        let mut births: HashMap<&Id, BTreeSet<&Id>> = HashMap::new();
        for tie in of(&["born_in"]) {
            births.entry(&tie.from).or_default().insert(&tie.to);
        }
        for (who, places) in births {
            let apart = |a: &Id, b: &Id| !is_within(a, b) && !is_within(b, a);
            if places.iter().any(|a| places.iter().any(|b| apart(a, b))) {
                let all = [who].into_iter().chain(places).cloned().collect();
                wrong.push((Clash::TwoBirthplaces, all));
            }
        }
        for (clash, records) in wrong {
            let records: Vec<&Id> = records.iter().collect();
            self.add(clash, &records, &[], &[], "");
        }
    }

    /// Ways that lead back to where they began, each of them once.
    fn find_circles(&mut self, ties: &[Tie], keys: &[&str], clash: Clash) {
        let mut next: HashMap<&Id, Vec<&Id>> = HashMap::new();
        for tie in ties {
            if tie.key.as_deref().is_some_and(|k| keys.contains(&k)) {
                next.entry(&tie.from).or_default().push(&tie.to);
            }
        }
        let mut starts: Vec<&Id> = next.keys().copied().collect();
        starts.sort();
        let mut done: HashSet<&Id> = HashSet::new();
        let mut known: BTreeSet<Vec<&Id>> = BTreeSet::new();
        for start in starts {
            if done.contains(start) {
                continue;
            }
            // The way from the start to here, with how many of its turns were tried.
            let mut way: Vec<(&Id, usize)> = vec![(start, 0)];
            let mut on_way: HashSet<&Id> = HashSet::from([start]);
            while let Some((at, tried)) = way.last_mut() {
                let turn = next.get(*at).and_then(|n| n.get(*tried)).copied();
                *tried += 1;
                match turn {
                    None => {
                        on_way.remove(*at);
                        done.insert(at);
                        way.pop();
                    }
                    Some(to) if on_way.contains(to) => {
                        let from = way.iter().position(|(id, _)| *id == to).unwrap_or(0);
                        let mut circle: Vec<&Id> = way[from..].iter().map(|(id, _)| *id).collect();
                        let first = circle.iter().enumerate().min_by_key(|(_, id)| **id);
                        let first = first.map_or(0, |(i, _)| i);
                        circle.rotate_left(first);
                        known.insert(circle);
                    }
                    Some(to) if !done.contains(to) => {
                        on_way.insert(to);
                        way.push((to, 0));
                    }
                    Some(_) => {}
                }
            }
        }
        for circle in known {
            self.add(clash, &circle, &[], &[], "");
        }
    }
}

impl Store {
    /// The ready date fields, such as a character's birth, that a template of this world never
    /// had. Nothing for one that the user deleted, or that has one of their own for it.
    fn missing_date_fields(&self, world: &str) -> Result<Vec<(Id, String, Id, Body)>> {
        let mut missing = vec![];
        for (template_key, fields) in date_fields() {
            let template = template_id(world, template_key);
            let Some(Body::Template { name, .. }) = self
                .get_any(&template)?
                .filter(|t| !t.deleted)
                .map(|t| t.body)
            else {
                continue;
            };
            let there = self.children("field", &template)?;
            let has = |role| {
                there.iter().any(|f| {
                    matches!(&f.body, Body::Field { name, key, .. }
                        if role_of(name).or_else(|| key.as_deref().and_then(role_of)) == role)
                })
            };
            for (key, field) in fields {
                let id = id_for("field", &template, &key);
                if has(role_of(field)) || self.get_any(&id)?.is_some() {
                    continue;
                }
                let body = Body::Field {
                    template: template.clone(),
                    name: field.into(),
                    key: Some(key),
                    expects: FieldKind::Date,
                    position: 0,
                };
                missing.push((template.clone(), name.clone(), id, body));
            }
        }
        Ok(missing)
    }

    /// The ready templates that could get fields for dates.
    pub(crate) fn templates_missing_dates(&self, world: &str) -> Result<HashSet<Id>> {
        let missing = self.missing_date_fields(world)?;
        Ok(missing.into_iter().map(|(id, ..)| id).collect())
    }

    fn templates_without_dates(&self, world: &str) -> Result<Vec<String>> {
        let missing = self.missing_date_fields(world)?;
        let mut names: Vec<String> = missing.into_iter().map(|(_, name, ..)| name).collect();
        names.dedup();
        Ok(names)
    }

    /// Gives the ready templates of an older world the fields for birth, death, founding and
    /// end that new worlds have. Made on two computers, they are the same.
    pub fn add_date_fields(&mut self, world: &str) -> Result<()> {
        if !matches!(self.get(world)?.body, Body::World { .. }) {
            return Err(Error::NotFound(format!("world {world}")));
        }
        self.atomically(|s| {
            for (template, _, id, mut body) in s.missing_date_fields(world)? {
                let places = s.children("field", &template)?;
                let last = places.iter().filter_map(|f| f.body.position()).max();
                if let Some(position) = body.position_mut() {
                    *position = last.map_or(0, |l| l + STEP);
                }
                s.put(&id, &body)?;
            }
            Ok(())
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ages_are_read_only_where_they_are_sure() {
        for (text, age) in [
            ("Age: 25", 25),
            ("**Age:** 25", 25),
            ("- Age 25, quiet", 25),
            ("Race: High Elf | Age: 1527 | Judge", 1527),
            ("Yaş: 40", 40),
            ("438 yaşında, 177 cm", 438),
            ("20 years old.", 20),
            ("Male, 71.", 71),
            ("Female, 19, tall", 19),
            ("64 age, tired", 64),
            ("A quiet man.\nAge 31 (in 250)", 31),
        ] {
            assert_eq!(ages_in(text), [age], "{text}");
        }
        for text in [
            "Age: late 40s",
            "Age: 40s",
            "Age: 40-50",
            "Age: 3,683",
            "about 160 years old",
            "Age of 12 kings",
            "Ages: 25",
            "12 ships",
            "Agent 25",
            "Age 12 when the war began",
            "Yaşlı 40",
            "Male, 40s",
            "Woman, 2 swords",
        ] {
            assert!(ages_in(text).is_empty(), "{text}");
        }
    }
}
