//! Answers to questions in the user's own words, from what is written.
//!
//! It finds the records a question is about and the parts of them that it asks
//! for. It never writes a sentence of its own, so it cannot say what is not there.
//! What may be seen is decided by [`View`], as everywhere.

use crate::index::{mentions, with_addresses, with_names};
use crate::model::{Body, Content, FieldKind, Id, Progress};
use crate::question::{self, Concept, Listed};
use crate::search::{Term, expression};
use crate::similar::Written;
use crate::timeline::EventRow;
use crate::view::{Named, Page, Related, Shown, View};
use crate::{Result, template_id, turkish};
use std::collections::{BTreeMap, BTreeSet};

/// Names and texts that are looked at for one question.
const LOOK_AT: usize = 400;
/// More would not be read.
const PASSAGES: usize = 8;
const CHOICES: usize = 12;
/// In letters. A longer text is cut around what was asked.
const LONG: usize = 420;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Answer {
    /// The language of the question, if it can be told.
    pub turkish: Option<bool>,
    pub reply: Reply,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Reply {
    About(About),
    /// What is between two records.
    Between {
        first: Named,
        second: Named,
        /// As seen from the first.
        links: Vec<Related>,
        /// Records that both are linked to.
        shared: Vec<Named>,
        /// Texts that tell of both.
        passages: Vec<Passage>,
    },
    List {
        /// The category, if it is one.
        name: Option<String>,
        listed: Listed,
        /// Only those linked to this record.
        of: Option<Named>,
        records: Vec<Named>,
    },
    /// Several records fit the question equally well.
    Which(Vec<Named>),
    /// No record is what was asked about, but these texts tell of it.
    Passages(Vec<Passage>),
    Nothing,
    /// It was only a greeting.
    Greeting,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct About {
    pub record: Named,
    /// Its name was written with another letter.
    pub guessed: bool,
    pub asked: Asked,
    /// Where other records tell of it.
    pub elsewhere: Vec<Passage>,
    /// Whether there are more of those.
    pub more: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Asked {
    Everything,
    /// The sections, links, names, dates and fields of its page that answer.
    Parts(BTreeSet<Id>),
    /// Something that its page does not tell.
    NotWritten,
}

/// A part of a text, without its links.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Passage {
    pub record: Named,
    pub section: Id,
    pub title: String,
    pub text: String,
}

/// The question, with what is known of its words so far.
struct Question {
    words: Vec<String>,
    /// Whether a word belongs to the name of a record that was found.
    named: Vec<bool>,
}

impl Question {
    /// The words that are in no name and do not only ask.
    fn rest(&self) -> Vec<&String> {
        let rest = self
            .words
            .iter()
            .zip(&self.named)
            .filter(|(_, named)| !**named);
        rest.map(|(w, _)| w)
            .filter(|w| !question::only_asks(w))
            .collect()
    }
}

/// A record whose name is in the question.
struct Found {
    record: Id,
    at: usize,
    words: usize,
    /// How far their endings differ from the name's.
    inflected: usize,
}

/// Whether two words in plain form are the same but for their endings.
fn same(a: &str, b: &str) -> bool {
    a == b || turkish::stems(a).contains(b) || turkish::stems(b).contains(a)
}

/// The same for words of a text, where both may have an ending.
fn alike(a: &str, b: &str) -> bool {
    let long = |stem: &String| stem.len() >= 4;
    same(a, b) || turkish::stems(a).intersection(&turkish::stems(b)).any(long)
}

/// Where a name stands among words, and how far the endings of its words differ.
fn places(words: &[String], name: &[String]) -> Vec<(usize, usize)> {
    if name.is_empty() {
        return vec![];
    }
    // One word alone is too easily another that only begins alike.
    let slips = |w: &String, n: &String| match () {
        () if w == n => Some(0),
        () if same(w, n) => Some(1),
        () if name.len() > 1 && alike(w, n) => Some(2),
        () => None,
    };
    let here = |(at, part): (usize, &[String])| {
        let slips: Option<usize> = part.iter().zip(name).map(|(w, n)| slips(w, n)).sum();
        Some((at, slips?))
    };
    words
        .windows(name.len())
        .enumerate()
        .filter_map(here)
        .collect()
}

/// Whether a title or a type of link tells what a word asks for.
fn tells(title: &str, word: &str, concepts: &[&Concept]) -> bool {
    turkish::words(title)
        .iter()
        .any(|t| alike(t, word) || concepts.iter().any(|c| question::is_in(t, c.words)))
}

/// Whether anything is written in a section.
fn has_content(section: &Shown) -> bool {
    match &section.body {
        Body::Section { content, .. } => match content {
            Content::Text(text) | Content::Number(text) => !text.trim().is_empty(),
            Content::Date(when) => {
                when.from.is_some() || when.to.is_some() || !when.words.is_empty()
            }
            Content::YesNo(_) => true,
        },
        _ => false,
    }
}

impl View<'_> {
    /// `before` is the record that the last answer was about.
    pub fn ask(&self, asked: &str, before: Option<&str>) -> Result<Answer> {
        let words = question::words(asked);
        let named = vec![false; words.len()];
        let mut question = Question { words, named };
        let reply = self.reply(&mut question, before)?;
        let written = turkish::split(asked);
        let rest = written
            .iter()
            .zip(&question.named)
            .filter(|(_, named)| !**named);
        let rest: Vec<&str> = rest.map(|(w, _)| *w).collect();
        Ok(Answer {
            turkish: question::is_turkish(&rest),
            reply,
        })
    }

    fn reply(&self, question: &mut Question, before: Option<&str>) -> Result<Reply> {
        if question.words.is_empty() {
            return Ok(Reply::Nothing);
        }
        if question::greets(&question.words) {
            return Ok(Reply::Greeting);
        }
        if let Some(number) = question::session(&question.words)
            && let Some(session) = self.session_numbered(number)?
        {
            return self.about(session, false, Asked::Everything);
        }
        let mut subjects = match self.subjects(question)? {
            Subjects::Several(which) => return Ok(Reply::Which(which)),
            Subjects::Found(subjects) => subjects,
        };
        let before = match before {
            Some(id) => self.named(id)?,
            None => None,
        };
        let between = question::asks_between(&question.words);
        let rest = question.rest();
        let asks_known = rest
            .iter()
            .any(|w| question::concepts(w).next().is_some() || question::asks_for_links(w));
        let all_known = asks_known
            && rest
                .iter()
                .all(|w| question::concepts(w).next().is_some() || question::asks_for_links(w));
        let back = question::means_the_one_before(&question.words);
        if let Some(before) = before
            && !subjects.contains(&before)
            && ((subjects.len() == 1 && between)
                || (subjects.is_empty()
                    && (all_known || back && rest.is_empty() || back && asks_known)))
        {
            subjects.insert(0, before);
        }
        if subjects.len() >= 2 {
            let second = subjects.swap_remove(1);
            return self.between(subjects.swap_remove(0), second);
        }
        let subject = subjects.pop();
        if let Some(list) = self.list(question, subject.as_ref())? {
            return Ok(list);
        }
        if let Some(subject) = subject {
            return self.about_part(subject, question, false);
        }
        self.without_subject(question)
    }

    fn named(&self, record: &str) -> Result<Option<Named>> {
        Ok(self.name(record)?.map(|name| Named {
            id: record.into(),
            name,
        }))
    }

    fn all_named<'b>(&self, records: impl IntoIterator<Item = &'b Id>) -> Result<Vec<Named>> {
        let mut found = vec![];
        for record in records {
            found.extend(self.named(record)?);
        }
        found.sort_by_cached_key(|n| (turkish::order(&n.name), n.id.clone()));
        Ok(found)
    }

    // ---- whom it is about ----------------------------------------------------

    /// Items with a word from each term, or with one from any, best first.
    fn holding(
        &self,
        column: &str,
        terms: &[Term],
        all: bool,
        furthest: u32,
    ) -> Result<Vec<Shown>> {
        let parts: Vec<String> = terms
            .iter()
            .filter_map(|t| expression(std::slice::from_ref(t), furthest))
            .collect();
        if parts.is_empty() || all && parts.len() < terms.len() {
            return Ok(vec![]);
        }
        let question = format!(
            "{column} : ({})",
            parts.join(if all { " AND " } else { " OR " })
        );
        let mut statement = self.store.db.prepare_cached(
            "SELECT item.id, item.body FROM fts CROSS JOIN item ON item.n = fts.rowid
             WHERE fts MATCH ?1 ORDER BY bm25(fts), item.id LIMIT ?2",
        )?;
        let mut rows = statement.query((question, LOOK_AT as i64))?;
        let mut seen = BTreeSet::new();
        let mut found = vec![];
        while let Some(row) = rows.next()? {
            let mut id: Id = row.get(0)?;
            if let Body::Difference { item, .. } = serde_json::from_str(&row.get::<_, String>(1)?)?
            {
                id = item;
            }
            if seen.insert(id.clone()) {
                found.extend(self.item(&id)?);
            }
        }
        Ok(found)
    }

    fn terms<'b>(&self, words: impl IntoIterator<Item = &'b String>) -> Result<Vec<Term>> {
        words
            .into_iter()
            .map(|w| self.store.similar_words(w))
            .collect()
    }

    /// The names of records that share a word with these, with their records.
    fn names_like(&self, words: &[&String]) -> Result<Vec<(Id, Vec<String>)>> {
        let terms = self.terms(words.iter().copied())?;
        let items = self.holding("names", &terms, false, 1)?;
        let names = items.into_iter().filter_map(|shown| match shown.body {
            Body::Record { name, .. } => Some((shown.id, turkish::words(&name))),
            Body::Name { record, name, .. } => Some((record, turkish::words(&name))),
            _ => None,
        });
        Ok(names.collect())
    }

    /// The records named in the question, longest names first.
    fn subjects(&self, question: &mut Question) -> Result<Subjects> {
        let words = &question.words;
        let mut telling: Vec<&String> = words.iter().filter(|w| !question::only_asks(w)).collect();
        if telling.is_empty() {
            telling = words.iter().collect();
        }
        let mut found = vec![];
        for (record, name) in self.names_like(&telling)? {
            // A record called "World" is meant only if nothing else is asked.
            let only_asks = name.iter().all(|w| question::only_asks(w));
            // "Characters" is a record too, but "which characters" asks for a list.
            let lists = name.len() == 1
                && question::asks_for_list(words)
                && words.iter().any(|w| {
                    same(w, &name[0]) && (question::noun(w).is_some() || question::is_plural(w))
                });
            if lists || only_asks && name.len() != words.len() {
                continue;
            }
            for (at, inflected) in places(words, &name) {
                // "Adam" is a man, and only by its look a form of "ada".
                let part = &words[at..at + name.len()];
                if inflected > 0 && !only_asks && part.iter().all(|w| question::only_asks(w)) {
                    continue;
                }
                let words = name.len();
                found.push(Found {
                    record: record.clone(),
                    at,
                    words,
                    inflected,
                });
            }
        }
        found.sort_by_key(|f| (std::cmp::Reverse(f.words), f.inflected, f.at));
        let mut subjects: Vec<Named> = vec![];
        let mut taken: Vec<(usize, usize, usize)> = vec![];
        let mut several = BTreeSet::new();
        for one in &found {
            let equal = (one.at, one.words, one.inflected);
            if taken.first() == Some(&equal) {
                several.insert(&one.record);
            }
            if question.named[one.at..one.at + one.words]
                .iter()
                .any(|n| *n)
            {
                continue;
            }
            question.named[one.at..one.at + one.words].fill(true);
            taken.push(equal);
            if taken.len() == 1 {
                several.insert(&one.record);
            }
            if let Some(named) = self.named(&one.record)?
                && !subjects.contains(&named)
            {
                subjects.push(named);
            }
        }
        if several.len() > 1 && subjects.len() == 1 {
            return Ok(Subjects::Several(self.all_named(several)?));
        }
        // In the order in which they were written.
        let mut order: Vec<_> = subjects.into_iter().zip(taken).collect();
        order.sort_by_key(|(_, (at, ..))| *at);
        Ok(Subjects::Found(order.into_iter().map(|(s, _)| s).collect()))
    }

    /// "Session 5", or the last one that was played.
    fn session_numbered(&self, wanted: Option<i64>) -> Result<Option<Named>> {
        let mut best: Option<(bool, i64, Id)> = None;
        for shown in self.shown(self.store.all("session")?)? {
            let Body::Session {
                record,
                number,
                progress,
                ..
            } = shown.body
            else {
                continue;
            };
            let this = (progress == Progress::Happened, number, record);
            if wanted.is_none_or(|w| w == number) && best.as_ref().is_none_or(|b| *b < this) {
                best = Some(this);
            }
        }
        match best {
            Some((_, _, record)) => self.named(&record),
            None => Ok(None),
        }
    }

    // ---- one record --------------------------------------------------------------

    fn about(&self, record: Named, guessed: bool, asked: Asked) -> Result<Reply> {
        let (elsewhere, more) = match asked {
            Asked::Parts(_) => (vec![], false),
            _ => self.elsewhere(&record, &[])?,
        };
        Ok(Reply::About(About {
            record,
            guessed,
            asked,
            elsewhere,
            more,
        }))
    }

    /// The part of a record that the rest of the question asks for.
    fn about_part(&self, record: Named, question: &Question, guessed: bool) -> Result<Reply> {
        // "The realm of X" is X itself.
        let rest: Vec<&String> = question
            .rest()
            .into_iter()
            .filter(|w| question::noun(w).is_none() || question::concepts(w).next().is_some())
            .collect();
        if rest.is_empty() {
            return self.about(record, guessed, Asked::Everything);
        }
        let page = self.page(&record.id)?;
        let mut parts = BTreeSet::new();
        for word in &rest {
            self.parts_for(&page, word, &mut parts)?;
        }
        if !parts.is_empty() {
            return self.about(record, guessed, Asked::Parts(parts));
        }
        // Not a heading, but perhaps a text tells of it.
        let every_text = || {
            page.sections
                .iter()
                .chain(page.fields.iter().flat_map(|f| &f.values))
        };
        for section in every_text().filter(|s| has_content(s)) {
            let words = crate::index::words(&section.body);
            let told = |w: &&String| {
                words.iter().any(|t| {
                    alike(t, w) || question::concepts(w).any(|c| question::is_in(t, c.words))
                })
            };
            if rest.iter().any(told) {
                parts.insert(section.id.clone());
            }
        }
        let telling: Vec<&String> = rest
            .into_iter()
            .filter(|w| question::concepts(w).next().is_none() && !question::asks_for_links(w))
            .collect();
        if !telling.is_empty() {
            let (elsewhere, more) = self.elsewhere(&record, &telling)?;
            if !elsewhere.is_empty() {
                let asked = Asked::Parts(parts);
                return Ok(Reply::About(About {
                    record,
                    guessed,
                    asked,
                    elsewhere,
                    more,
                }));
            }
        }
        if !parts.is_empty() {
            return self.about(record, guessed, Asked::Parts(parts));
        }
        self.about(record, guessed, Asked::NotWritten)
    }

    /// Adds what a page says to one word of a question.
    fn parts_for(&self, page: &Page, word: &str, parts: &mut BTreeSet<Id>) -> Result<()> {
        let concepts: Vec<_> = question::concepts(word).collect();
        let every_link = question::asks_for_links(word);
        let link_tells = |link: &Related| {
            every_link
                || tells(&link.label, word, &concepts)
                    && !concepts.iter().any(|c| !c.relations.is_empty())
                || concepts
                    .iter()
                    .flat_map(|c| c.relations)
                    .any(|(key, to_it)| {
                        link.relation == crate::relation_id(&self.world, key)
                            && to_it.is_none_or(|t| t == link.inverse)
                    })
        };
        for field in &page.fields {
            let key = self.key_of(&field.field)?;
            let known = concepts
                .iter()
                .flat_map(|c| c.fields)
                .any(|f| Some(*f) == key.as_deref());
            // A field for records tells by its links, also in which direction.
            let named = tells(&field.name, word, &concepts)
                && !(matches!(field.expects, FieldKind::Records { .. })
                    && concepts.iter().any(|c| !c.relations.is_empty()));
            for value in field.values.iter().filter(|v| has_content(v)) {
                if known || named {
                    parts.insert(value.id.clone());
                }
            }
            for link in &field.records {
                if named || link_tells(link) {
                    parts.insert(link.link.id.clone());
                }
            }
        }
        for section in &page.sections {
            if let Body::Section { title, .. } = &section.body
                && has_content(section)
                && tells(title, word, &concepts)
            {
                parts.insert(section.id.clone());
            }
        }
        parts.extend(
            page.links
                .iter()
                .filter(|l| link_tells(l))
                .map(|l| l.link.id.clone()),
        );
        if concepts.iter().any(|c| c.date) {
            parts.extend(page.event.iter().map(|e| e.id.clone()));
        }
        Ok(())
    }

    /// Which ready field it is.
    fn key_of(&self, field: &str) -> Result<Option<String>> {
        Ok(match self.store.get_any(field)?.map(|f| f.body) {
            Some(Body::Field { key, .. }) => key,
            _ => None,
        })
    }

    /// Texts of other records that tell of this one, and of one of these words if
    /// there are any.
    fn elsewhere(&self, record: &Named, also: &[&String]) -> Result<(Vec<Passage>, bool)> {
        let names = self.names_of(record)?;
        let mut sections = BTreeMap::new();
        for shown in self.shown(self.store.pointing_to("section", &record.id)?)? {
            sections.insert(shown.id.clone(), shown);
        }
        for name in &names {
            for shown in self.holding("words", &self.terms(name)?, true, 1)? {
                sections.insert(shown.id.clone(), shown);
            }
        }
        let mut found = vec![];
        for shown in sections.into_values() {
            let Body::Section {
                record: of,
                content: Content::Text(_),
                ..
            } = &shown.body
            else {
                continue;
            };
            if *of == record.id {
                continue;
            }
            let words = crate::index::words(&shown.body);
            let named = names.iter().any(|n| !places(&words, n).is_empty());
            if !named && !mentions(&shown.body).contains(&record.id) {
                continue;
            }
            let told = also
                .iter()
                .filter(|a| words.iter().any(|w| alike(w, a)))
                .count();
            if also.is_empty() || told > 0 {
                found.push((std::cmp::Reverse(told), shown));
            }
        }
        found.sort_by_key(|(told, shown)| (*told, std::cmp::Reverse(shown.at)));
        let more = found.len() > PASSAGES;
        let mut wanted: Vec<Vec<String>> = names;
        wanted.extend(also.iter().map(|w| vec![(*w).clone()]));
        let mut passages = vec![];
        for (_, shown) in found.iter().take(PASSAGES) {
            passages.extend(self.passage(shown, &wanted)?);
        }
        Ok((passages, more))
    }

    /// Every name of a record, in words.
    fn names_of(&self, record: &Named) -> Result<Vec<Vec<String>>> {
        let mut names = vec![turkish::words(&record.name)];
        for other in self.parts("name", &record.id)? {
            if let Body::Name { name, .. } = &other.body {
                names.push(turkish::words(name));
            }
        }
        names.retain(|n| !n.is_empty());
        Ok(names)
    }

    /// The part of a section that tells most of what is wanted.
    fn passage(&self, shown: &Shown, wanted: &[Vec<String>]) -> Result<Option<Passage>> {
        let Body::Section {
            record,
            title,
            content: Content::Text(text),
            field,
            ..
        } = &shown.body
        else {
            return Ok(None);
        };
        let Some(record) = self.named(record)? else {
            return Ok(None);
        };
        let mut title = title.clone();
        if title.is_empty()
            && let Some(field) = field
            && let Some(Body::Field { name, .. }) = self.store.get_any(field)?.map(|f| f.body)
        {
            title = name;
        }
        let text = with_addresses(&with_names(text, |id| self.name(id))?, |_| None);
        Ok(Some(Passage {
            record,
            section: shown.id.clone(),
            title,
            text: excerpt(&text, wanted),
        }))
    }

    // ---- two records -------------------------------------------------------------

    fn between(&self, first: Named, second: Named) -> Result<Reply> {
        let of_first = self.links(&first.id)?;
        let of_second: BTreeSet<Id> = self
            .links(&second.id)?
            .into_iter()
            .map(|l| l.record)
            .collect();
        let shared: BTreeSet<Id> = of_first
            .iter()
            .map(|l| &l.record)
            .filter(|r| of_second.contains(*r) && **r != first.id && **r != second.id)
            .cloned()
            .collect();
        let links = of_first
            .into_iter()
            .filter(|l| l.record == second.id)
            .collect();
        let (names, others) = (self.names_of(&first)?, self.names_of(&second)?);
        let mut sections = BTreeMap::new();
        for (record, other) in [(&first, &second), (&second, &first)] {
            // In a text of the one, naming the other is enough.
            for shown in self.shown(self.store.children("section", &record.id)?)? {
                let words = crate::index::words(&shown.body);
                let other_names = if other.id == first.id {
                    &names
                } else {
                    &others
                };
                if mentions(&shown.body).contains(&other.id)
                    || other_names.iter().any(|n| !places(&words, n).is_empty())
                {
                    sections.insert(shown.id.clone(), shown);
                }
            }
        }
        for name in &names {
            for shown in self.holding("words", &self.terms(name)?, true, 1)? {
                let words = crate::index::words(&shown.body);
                let has =
                    |names: &[Vec<String>]| names.iter().any(|n| !places(&words, n).is_empty());
                if has(&names) && has(&others) {
                    sections.insert(shown.id.clone(), shown);
                }
            }
        }
        let mut wanted = names;
        wanted.extend(others);
        let mut sections: Vec<_> = sections.into_values().collect();
        sections.sort_by_key(|s| std::cmp::Reverse(s.at));
        let mut passages = vec![];
        for shown in sections.iter().take(PASSAGES) {
            passages.extend(self.passage(shown, &wanted)?);
        }
        Ok(Reply::Between {
            shared: self.all_named(&shared)?,
            first,
            second,
            links,
            passages,
        })
    }

    // ---- lists -------------------------------------------------------------------

    /// All of a kind, if the question asks for that.
    fn list(&self, question: &Question, of: Option<&Named>) -> Result<Option<Reply>> {
        let rest = question.rest();
        let asks = question::asks_for_list(&question.words);
        // Of a record, its own words go first: "which guild is X a member of".
        if of.is_some() && (!asks || rest.iter().any(|w| question::noun(w).is_none())) {
            return Ok(None);
        }
        let nouns: Vec<Listed> = rest.iter().filter_map(|w| question::noun(w)).collect();
        // The user's own categories go before what the words usually mean.
        let mut own = None;
        for row in self.categories()? {
            let Body::Category { name, .. } = &row.category.body else {
                continue;
            };
            let name_words = turkish::words(name);
            let whole = !name_words.is_empty()
                && name_words.iter().all(|n| rest.iter().any(|w| same(w, n)))
                && rest.iter().all(|w| name_words.iter().any(|n| same(w, n)));
            if whole {
                own = Some((name.clone(), row.category.id));
                break;
            }
        }
        // "Which towers are there", where no category is of towers.
        let called = match rest[..] {
            [one] if of.is_none() && asks && question::is_plural(one) => self.called(one)?,
            _ => BTreeSet::new(),
        };
        if own.is_none()
            && (nouns.is_empty() && called.is_empty() || !asks && nouns.len() < rest.len())
        {
            return Ok(None);
        }
        let listed = nouns.first().copied().unwrap_or(Listed::Kind(&[], None));
        let mut name = None;
        let mut ordered = vec![];
        let mut records = BTreeSet::new();
        match (own, listed) {
            (Some((own, id)), _) => {
                records.extend(self.records_in(&id, true)?.into_iter().map(|r| r.id));
                name = Some(own);
            }
            (None, Listed::Events) => {
                let rows: Vec<EventRow> = self.timeline()?;
                ordered = rows
                    .into_iter()
                    .map(|r| Named {
                        id: r.record,
                        name: r.name,
                    })
                    .collect();
            }
            (None, Listed::Sessions) => {
                let mut rows = vec![];
                for shown in self.shown(self.store.all("session")?)? {
                    if let Body::Session { record, number, .. } = shown.body {
                        rows.push((number, record));
                    }
                }
                rows.sort();
                for (_, record) in rows {
                    ordered.extend(self.named(&record)?);
                }
            }
            (None, Listed::Kind(keys, template)) => {
                for wanted in keys {
                    let category = self.categories()?.into_iter().find(|row| {
                        matches!(&row.category.body, Body::Category { key: Some(key), .. } if key == wanted)
                    });
                    if let Some(row) = category {
                        records.extend(
                            self.records_in(&row.category.id, true)?
                                .into_iter()
                                .map(|r| r.id),
                        );
                    }
                    if !records.is_empty() {
                        break;
                    }
                }
                if let Some(template) = template.map(|t| template_id(&self.world, t)) {
                    let of_template = self.records()?.into_iter().filter(|r| {
                        matches!(&r.body, Body::Record { template: Some(t), .. } if *t == template)
                    });
                    records.extend(of_template.map(|r| r.id));
                }
            }
        }
        if records.is_empty() && name.is_none() {
            records = called;
        }
        if ordered.is_empty() {
            ordered = self.all_named(&records)?;
        }
        if let Some(of) = of {
            let linked: BTreeSet<Id> = self.links(&of.id)?.into_iter().map(|l| l.record).collect();
            ordered.retain(|r| linked.contains(&r.id));
        }
        // "Tell me about the realm" may mean one with this word in its name.
        if ordered.is_empty() && !asks && name.is_none() {
            return Ok(None);
        }
        // "Which dragon killed the king" has more to say than a list.
        let telling = rest.len() > nouns.len() && name.is_none();
        if telling
            && !rest
                .iter()
                .all(|w| question::noun(w).is_some() || question::concepts(w).next().is_some())
        {
            return Ok(None);
        }
        Ok(Some(Reply::List {
            name,
            listed,
            of: of.cloned(),
            records: ordered,
        }))
    }

    /// Records with a word in their name.
    fn called(&self, word: &str) -> Result<BTreeSet<Id>> {
        let mut found = BTreeSet::new();
        for record in self.records()? {
            if let Body::Record { name, .. } = &record.body
                && turkish::words(name).iter().any(|n| alike(n, word))
            {
                found.insert(record.id);
            }
        }
        Ok(found)
    }

    // ---- no record of this name --------------------------------------------------

    fn without_subject(&self, question: &Question) -> Result<Reply> {
        let rest = question.rest();
        let known =
            |w: &&&String| question::noun(w).is_some() || question::concepts(w).next().is_some();
        let mut telling: Vec<&String> = rest.iter().filter(|w| !known(w)).copied().collect();
        if telling.is_empty() {
            telling = rest;
        }
        if telling.is_empty() {
            return Ok(Reply::Nothing);
        }
        // A part of a name, if it says all that was asked for.
        let mut partly = BTreeSet::new();
        let mut besides = BTreeMap::new();
        for (record, name) in self.names_like(&telling)? {
            let (of_name, others): (Vec<&String>, Vec<&String>) = telling
                .iter()
                .partition(|w| name.iter().any(|n| same(w, n)));
            if others.is_empty() {
                partly.insert(record);
            } else if !of_name.is_empty() {
                besides.insert(record, of_name);
            }
        }
        let without = |of_name: &[&String]| Question {
            named: question
                .words
                .iter()
                .map(|w| of_name.contains(&w))
                .collect(),
            words: question.words.clone(),
        };
        if partly.len() == 1
            && let Some(record) = self.named(partly.first().expect("there is one"))?
        {
            return self.about_part(record, &without(&telling), false);
        }
        if (2..=CHOICES).contains(&partly.len()) {
            return Ok(Reply::Which(self.all_named(&partly)?));
        }
        if let Some(like) = self.name_with_a_slip(&telling)? {
            return self.about_part(like, &without(&telling), true);
        }
        // "What did Doran do to the dragon": the page of Doran Akkaya tells of it.
        if partly.is_empty() && besides.len() <= CHOICES {
            let mut answers = vec![];
            for (record, of_name) in besides {
                let Some(record) = self.named(&record)? else {
                    continue;
                };
                let reply = self.about_part(record, &without(&of_name), false)?;
                if matches!(&reply, Reply::About(a) if matches!(&a.asked, Asked::Parts(p) if !p.is_empty()))
                {
                    answers.push(reply);
                }
            }
            if answers.len() == 1 {
                return Ok(answers.remove(0));
            }
        }
        let passages = self.passages(&telling)?;
        Ok(if passages.is_empty() {
            Reply::Nothing
        } else {
            Reply::Passages(passages)
        })
    }

    /// The one record whose name differs by a letter.
    fn name_with_a_slip(&self, words: &[&String]) -> Result<Option<Named>> {
        let typed = words
            .iter()
            .map(|w| w.as_str())
            .collect::<Vec<_>>()
            .join(" ");
        let typed = Written::new(0, &typed);
        let mut like = BTreeSet::new();
        for record in self.records()? {
            if let Body::Record { name, .. } = &record.body
                && Written::new(0, name).is_like(&typed)
            {
                like.insert(record.id);
            }
        }
        for other in self.shown(self.store.all("name")?)? {
            if let Body::Name { record, name, .. } = &other.body
                && Written::new(0, name).is_like(&typed)
            {
                like.insert(record.clone());
            }
        }
        match like.first() {
            Some(one) if like.len() == 1 => self.named(one),
            _ => Ok(None),
        }
    }

    /// The texts that hold most of the words, at least half of them.
    fn passages(&self, wanted: &[&String]) -> Result<Vec<Passage>> {
        let terms = self.terms(wanted.iter().copied())?;
        let mut found = vec![];
        for shown in self.holding("words", &terms, false, 2)? {
            if !matches!(
                &shown.body,
                Body::Section {
                    content: Content::Text(_),
                    ..
                }
            ) {
                continue;
            }
            let words = crate::index::words(&shown.body);
            let distance = |t: &Term| {
                words
                    .iter()
                    .filter_map(|w| t.get(w))
                    .filter(|d| **d <= 2)
                    .min()
                    .copied()
            };
            let near: Vec<u32> = terms.iter().filter_map(distance).collect();
            if near.len() * 2 >= terms.len() && !near.is_empty() {
                found.push((
                    std::cmp::Reverse(near.len()),
                    near.iter().sum::<u32>(),
                    shown,
                ));
            }
        }
        // One that tells much less than another only distracts.
        let most = found.iter().map(|(count, ..)| count.0).max().unwrap_or(0);
        found.retain(|(count, ..)| count.0 * 3 >= most * 2);
        // Those that are equal stay in the order of the index.
        found.sort_by_key(|(count, distance, _)| (*count, *distance));
        let wanted: Vec<Vec<String>> = wanted.iter().map(|w| vec![(*w).clone()]).collect();
        let mut passages = vec![];
        for (_, _, shown) in found.iter().take(PASSAGES) {
            passages.extend(self.passage(shown, &wanted)?);
        }
        Ok(passages)
    }
}

enum Subjects {
    Found(Vec<Named>),
    /// Different records with the same name.
    Several(Vec<Named>),
}

/// Whether words hold a name, or a single word in any form.
fn tells_of(words: &[String], wanted: &[String]) -> bool {
    match wanted {
        [one] => words.iter().any(|w| alike(w, one)),
        name => !places(words, name).is_empty(),
    }
}

/// The sentences around what is wanted, or the whole text if it is short.
fn excerpt(text: &str, wanted: &[Vec<String>]) -> String {
    let text = text.trim();
    let length = |t: &str| t.chars().count();
    if length(text) <= LONG {
        return text.into();
    }
    let sentences: Vec<&str> = text
        .split_inclusive('\n')
        .flat_map(|line| line.split_inclusive(". "))
        .collect();
    let told = |sentence: &str| {
        let words = turkish::words(sentence);
        wanted.iter().filter(|w| tells_of(&words, w)).count()
    };
    let mut best = 0;
    let mut most = 0;
    for (n, sentence) in sentences.iter().enumerate() {
        let now = told(sentence);
        if now > most {
            (best, most) = (n, now);
        }
    }
    let (mut from, mut to) = (best, best + 1);
    let mut size = length(sentences[best]);
    // What follows explains more than what came before.
    while to < sentences.len() && size + length(sentences[to]) <= LONG {
        size += length(sentences[to]);
        to += 1;
    }
    while from > 0 && size + length(sentences[from - 1]) <= LONG {
        from -= 1;
        size += length(sentences[from]);
    }
    let mut part = sentences[from..to].concat().trim().to_string();
    let cut = length(&part) > 2 * LONG;
    if cut {
        part = part.chars().take(2 * LONG).collect();
    }
    let (start, end) = (from > 0, cut || to < sentences.len());
    format!(
        "{}{part}{}",
        if start { "… " } else { "" },
        if end { " …" } else { "" }
    )
}
