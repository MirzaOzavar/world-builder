//! Dates that the texts tell already: an age, "born in 231", or an event called "Death of
//! Ada". Contradictions are found only between dates, and most people write a sentence
//! before they fill in a field. Nothing here is written by itself. Each is offered with
//! the words it was read from, and the user decides.

use crate::contradictions::{Role, ages_in, role_of};
use crate::defaults::{date_fields, template_id};
use crate::index::linked_parts;
use crate::model::{
    Body, Certainty, Content, Date, FieldKind, Home, Id, Item, Month, Period, Progress, Truth, When,
};
use crate::store::Store;
use crate::structure::new_section;
use crate::turkish::{lower, plain, split};
use crate::view::{Mark, Named, Scope, Shown, View, Viewer};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// A passage that is shown is about this long.
const PASSAGE: usize = 160;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Fact {
    /// A birth, or a founding.
    Begins,
    /// A death, or another end.
    Ends,
    /// Dead, and nobody knows since when.
    Dead,
    /// The date of an event that has only words for it.
    Happened,
}

/// A date that could be written on a page.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Offer {
    pub record: Named,
    pub fact: Fact,
    /// Whether it is a person, and not a place or an organization.
    pub lives: bool,
    /// Nothing for [`Fact::Dead`].
    pub when: Option<When>,
    /// The youngest and oldest age that the date was counted from.
    pub ages: Option<[i64; 2]>,
    /// The words that say it.
    pub passage: String,
    /// The event whose name says it, if it is not on the page itself.
    pub read_in: Option<Named>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct Offers {
    pub offers: Vec<Offer>,
    /// The year in which the ages are taken to be true.
    pub year: Option<i64>,
    /// How many pages tell an age, while no year is known to count from.
    pub without_year: usize,
    /// In a campaign: how many more there are in what belongs to the world.
    pub in_world: usize,
}

/// An offer that the user approved.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Approved {
    pub record: Id,
    pub fact: Fact,
    pub when: Option<When>,
}

// ---- reading a text ------------------------------------------------------------------------

/// A word in its plain form, and in lower case: "öldü" (died) and "oldu" (became) are
/// the same in plain letters.
pub(crate) struct Word {
    pub plain: String,
    pub lower: String,
    /// As it was written.
    pub raw: String,
    /// What stands before it, after the word before.
    pub gap: String,
}

impl Word {
    fn number(&self) -> Option<i64> {
        let digits = self.plain.bytes().all(|b| b.is_ascii_digit());
        // Nobody writes longer years, and they are kept small enough to count with.
        (digits && self.plain.len() <= 6)
            .then(|| self.plain.parse().ok())
            .flatten()
    }

    pub fn is(&self, one_of: &[&str]) -> bool {
        one_of.contains(&self.plain.as_str())
    }

    fn says(&self, one_of: &[&str]) -> bool {
        one_of.contains(&self.lower.as_str())
    }
}

/// The words of a sentence. Letters and digits are kept apart: "40s" and "259'da" are two.
pub(crate) fn words_of(text: &str) -> Vec<Word> {
    let mut words: Vec<Word> = vec![];
    let mut gap = String::new();
    let mut word = String::new();
    let mut close = |word: &mut String, gap: &mut String| {
        if !word.is_empty() {
            words.push(Word {
                plain: plain(word),
                lower: lower(word),
                raw: std::mem::take(word),
                gap: std::mem::take(gap),
            });
        }
    };
    for c in text.chars() {
        let is_mark = unicode_normalization::char::is_combining_mark(c);
        if !c.is_alphanumeric() && !is_mark {
            close(&mut word, &mut gap);
            gap.push(c);
            continue;
        }
        let other = |last: char| last.is_ascii_digit() != c.is_ascii_digit();
        if !is_mark && word.chars().last().is_some_and(other) {
            close(&mut word, &mut gap);
        }
        word.push(c);
    }
    close(&mut word, &mut gap);
    words
}

/// The sentences of a text, and the cells of its tables.
fn sentences(text: &str) -> impl Iterator<Item = &str> {
    text.split(['\n', '|']).flat_map(in_sentences)
}

pub(crate) fn in_sentences(line: &str) -> impl Iterator<Item = &str> {
    let mut rest = line;
    std::iter::from_fn(move || {
        if rest.is_empty() {
            return None;
        }
        let end = rest.char_indices().find(|(i, c)| {
            matches!(c, '.' | '!' | '?' | ';')
                && rest[i + 1..].chars().next().is_none_or(char::is_whitespace)
        });
        let (one, after) = rest.split_at(end.map_or(rest.len(), |(i, _)| i + 1));
        rest = after;
        Some(one)
    })
}

#[rustfmt::skip]
const MONTHS: [[&str; 12]; 2] = [
    ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"],
    ["ocak", "subat", "mart", "nisan", "mayis", "haziran", "temmuz", "agustos", "eylul", "ekim", "kasim", "aralik"],
];
const ABOUT: [&str; 8] = [
    "about",
    "around",
    "approximately",
    "circa",
    "roughly",
    "nearly",
    "almost",
    "yaklasik",
];

/// What is needed to read dates.
struct Calendar {
    months: Vec<Month>,
    /// Names of months in plain letters, with their number.
    names: HashMap<String, u16>,
    /// The year from which "300 years ago" counts.
    year: Option<i64>,
}

impl Calendar {
    fn new(months: Vec<Month>, year: Option<i64>) -> Calendar {
        let numbered = |names: Vec<String>| names.into_iter().zip(1..);
        let own: Vec<String> = months.iter().map(|m| plain(&m.name)).collect();
        let mut names: HashMap<String, u16> = HashMap::new();
        // A calendar like ours is often named in one language and written in another.
        if MONTHS.iter().any(|m| own.iter().eq(m.iter())) {
            for language in MONTHS {
                names.extend(numbered(language.map(String::from).into()));
            }
        }
        // A name of several words, such as "Month 3", is not looked for.
        names.extend(numbered(own).filter(|(n, _)| n.chars().all(char::is_alphabetic)));
        Calendar {
            months,
            names,
            year,
        }
    }

    /// The first date in a sentence. With `bare` a number alone is a year, as after "Born:".
    fn date_in(&self, words: &[Word], bare: bool) -> Option<When> {
        self.with_month(words)
            .or_else(|| self.years_ago(words))
            .or_else(|| year_in(words, bare))
    }

    /// "17 May 259", "May 17, 259", "17th of May, 259" or "May 259".
    fn with_month(&self, words: &[Word]) -> Option<When> {
        let number = |i: usize| words.get(i).and_then(Word::number);
        words.iter().enumerate().find_map(|(i, word)| {
            let month = *self.names.get(&word.plain)?;
            let before = (0..i)
                .rev()
                .find(|n| !words[*n].is(&["of", "th", "st", "nd", "rd"]));
            let before = before.and_then(number);
            let mut next = i + 1;
            if words.get(next).is_some_and(|w| w.is(&["of"])) {
                next += 1;
            }
            let first = number(next)?;
            let mut after = next + 1;
            if words
                .get(after)
                .is_some_and(|w| w.is(&["th", "st", "nd", "rd"]))
            {
                after += 1;
            }
            let near = words.get(after).is_some_and(|w| w.gap.trim().len() <= 1);
            let (day, year) = match (before, number(after).filter(|_| near)) {
                (None, Some(year)) => (Some(first), year),
                (day, _) => (day, first),
            };
            let date = Date {
                year,
                month: Some(month),
                day: day.and_then(|d| d.try_into().ok()),
            };
            date.fits(&self.months).then(|| exact(date))
        })
    }

    fn years_ago(&self, words: &[Word]) -> Option<When> {
        let now = self.year?;
        words.windows(3).find_map(|w| {
            let ago = w[1].is(&["years", "year"]) && w[2].is(&["ago"]);
            let once = w[1].is(&["yil", "sene"]) && w[2].is(&["once"]);
            // Not the second half of "1,000".
            let whole = !w[0].gap.ends_with([',', '.', '-', '–']);
            let years = w[0].number().filter(|_| (ago || once) && whole)?;
            Some(about(now.checked_sub(years)?, None))
        })
    }
}

/// "in 257", "257 yılında", "257'de" or "early 257".
fn year_in(words: &[Word], bare: bool) -> Option<When> {
    words.iter().enumerate().find_map(|(i, word)| {
        let year = word.number()?;
        let before = i.checked_sub(1).map(|n| &words[n]);
        let after = words.get(i + 1);
        let whole = !word.gap.ends_with([',', '.'])
            && after.is_none_or(|a| !(a.number().is_some() && a.gap.trim() == ","));
        #[rustfmt::skip]
        let cue = before.is_some_and(|w| w.is(&["in", "year", "since", "early", "late", "mid", "circa", "ca"])
                || w.is(&ABOUT))
            // Not "in 3 days" or "in 12 battles".
            && after.is_none_or(|a| !a.gap.trim().is_empty() || a.is(&[
                "at", "in", "during", "when", "while", "after", "and", "by", "near", "on", "as", "from", "with", "but",
            ]));
        #[rustfmt::skip]
        let turkish = after.is_some_and(|a| {
            let ending = a.gap.chars().eq(['\'']) || a.gap.chars().eq(['’']);
            a.is(&["yilinda", "yili", "senesinde", "basi", "basinda", "sonu", "sonunda", "ortasi", "ortasinda"])
                || ending && a.is(&["da", "de", "ta", "te"])
        });
        let alone = bare && i == 0 && after.is_none_or(|a| !a.gap.trim().is_empty());
        if !whole || !(cue || turkish || alone || bare && before.is_some_and(|w| w.is(&ABOUT))) {
            return None;
        }
        Some(match before.is_some_and(|w| w.is(&ABOUT) || w.is(&["circa", "ca"])) {
            true => about(year, None),
            false => exact(year_of(year)),
        })
    })
}

fn year_of(year: i64) -> Date {
    Date {
        year,
        month: None,
        day: None,
    }
}

fn exact(from: Date) -> When {
    When {
        from: Some(from),
        certainty: Certainty::Exact,
        ..When::default()
    }
}

fn about(from: i64, to: Option<i64>) -> When {
    When {
        from: Some(year_of(from)),
        to: to.filter(|to| *to != from).map(year_of),
        certainty: Certainty::Estimated,
        ..When::default()
    }
}

/// What a sentence says happened, and whether to somebody or to a place.
#[rustfmt::skip]
fn deed(words: &[Word]) -> Option<(Fact, bool)> {
    let doubt = ["not", "never", "if", "would", "will", "almost", "nearly", "could", "neredeyse", "eger"];
    if words.iter().any(|w| w.is(&doubt)) {
        return None;
    }
    words.iter().enumerate().find_map(|(i, word)| {
        let before = |one_of: &[&str]| i > 0 && words[i - 1].is(one_of);
        let after = |starts: &[&str]| words.get(i + 1).is_some_and(|w| starts.iter().any(|s| w.lower.starts_with(s)));
        let was = before(&["was", "were", "is", "been", "got", "being"]);
        if word.is(&["born"]) && !before(&["first", "low", "high", "well", "noble"])
            || word.says(&["doğdu", "doğmuş", "doğmuştur", "doğmuştu", "doğumlu"])
        {
            return Some((Fact::Begins, true));
        }
        if word.is(&["died", "perished"])
            || word.is(&["away"]) && before(&["passed"])
            || was && word.is(&["killed", "slain", "murdered", "executed", "assassinated"])
            || word.says(&[
                "öldü", "ölmüş", "ölmüştür", "ölmüştü", "öldürüldü", "öldürülmüş", "öldürülmüştür", "öldürülmüştü", "vefat",
            ])
            || word.says(&["hayatını", "yaşamını"]) && after(&["kaybe", "yitir"])
        {
            return Some((Fact::Ends, true));
        }
        if was && word.is(&["founded", "established", "built", "constructed", "formed"])
            || word.says(&["kuruldu", "kurulmuş", "kurulmuştur", "kurulmuştu"])
            || word.says(&["inşa"]) && after(&["edil"])
        {
            return Some((Fact::Begins, false));
        }
        if was && word.is(&["destroyed", "abandoned", "dissolved", "disbanded", "razed"])
            || word.says(&["yıkıldı", "yıkılmış", "yıkılmıştır", "yıkılmıştı"])
            || word.says(&["yok", "terk"]) && after(&["edildi", "edilmiş"])
        {
            return Some((Fact::Ends, false));
        }
        None
    })
}

/// Whether a text tells that somebody came back to life. Their death is then no end.
#[rustfmt::skip]
fn is_back(text: &str) -> bool {
    let words = words_of(text);
    words.iter().enumerate().any(|(i, w)| {
        let next = |starts: &str| words.get(i + 1).is_some_and(|n| n.plain.starts_with(starts));
        ["reviv", "resurrect", "reincarnat", "diril"].iter().any(|s| w.plain.starts_with(s))
            || w.is(&["hayata", "geri"]) && next("don")
            || w.is(&["back"]) && (next("to") && words.get(i + 2).is_some_and(|n| n.is(&["life"])))
            || w.is(&["raised"]) && next("from")
    })
}

/// Somebody else's birth or death, told on this page.
#[rustfmt::skip]
pub(crate) const FAMILY: [&str; 40] = [
    "father", "mother", "parents", "brother", "sister", "son", "daughter", "wife", "husband", "child", "children",
    "uncle", "aunt", "grandfather", "grandmother", "friend", "king", "queen", "twin", "family",
    "babasi", "annesi", "kardesi", "agabeyi", "ablasi", "oglu", "kizi", "esi", "karisi", "kocasi", "cocugu", "cocuklari",
    "amcasi", "dayisi", "dedesi", "ailesi", "arkadasi", "ikizi", "ebeveynleri", "halasi",
];

/// How old somebody is, as far as a text says it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Age {
    low: i64,
    high: i64,
}

/// "Late 40s", "40's ages", "about 130 years old", "Age: 40-50", "50'li yaşlarının
/// sonlarında", at the beginning of a line or between upright strokes.
fn rough_age(part: &str) -> Option<Age> {
    let start: String = part.chars().take(80).collect();
    let words = words_of(&start);
    let mut rest = words.iter().peekable();
    let mut named = false;
    let mut loose = false;
    let mut part_of_it = None;
    while let Some(word) = rest.peek() {
        match word.plain.as_str() {
            "age" | "aged" | "yas" => named = true,
            w if ABOUT.contains(&w) => loose = true,
            "early" => part_of_it = Some((0, 3)),
            "mid" | "middle" => part_of_it = Some((4, 6)),
            "late" => part_of_it = Some((7, 9)),
            "in" | "his" | "her" | "their" | "the" | "is" => {}
            _ => break,
        }
        rest.next();
    }
    let n = rest.next()?.number().filter(|n| (1..10_000).contains(n))?;
    let round = n >= 10 && n % 10 == 0;
    let years = |from: i64, to: i64| {
        Some(Age {
            low: n + from,
            high: n + to,
        })
    };
    let Some(next) = rest.next() else {
        return (named && loose).then_some(Age { low: n, high: n });
    };
    if next.is(&["s"]) && round {
        let after = rest.next();
        let complete =
            named || part_of_it.is_some() || after.is_some_and(|w| w.is(&["age", "ages", "yas"]));
        let (from, to) = part_of_it.unwrap_or((0, 9));
        return complete.then(|| years(from, to)).flatten();
    }
    // 50'li yaşlarının sonlarında
    if next.is(&["li", "lu"]) && round {
        let age = rest.next().is_some_and(|w| w.plain.starts_with("yas"));
        let which = rest.next().map(|w| w.plain.as_str()).unwrap_or_default();
        let (from, to) = match which {
            w if w.starts_with("bas") => (0, 3),
            w if w.starts_with("orta") => (4, 6),
            w if w.starts_with("son") => (7, 9),
            _ => (0, 9),
        };
        return age.then(|| years(from, to)).flatten();
    }
    if named
        && matches!(next.gap.trim(), "-" | "–")
        && let Some(high) = next.number()
    {
        return (high > n && high < 10_000).then_some(Age { low: n, high });
    }
    let old = next.is(&["yasinda"])
        || next.is(&["years", "year"]) && rest.next().is_some_and(|w| w.is(&["old"]));
    let ends = !next.gap.trim().is_empty();
    (loose && (old || named && ends)).then_some(Age { low: n, high: n })
}

/// "(231-257)" at the beginning of a text, as in an encyclopedia.
fn lifespan(text: &str) -> Option<(i64, i64)> {
    let start: String = text.chars().take(120).collect();
    start.split('(').skip(1).find_map(|part| {
        let (inside, _) = part.split_once(')')?;
        let (from, to) = inside.split_once(['-', '–'])?;
        // "(40-50)" may be an age or a number of people.
        let year = |t: &str| t.trim().parse().ok().filter(|y| *y >= 100);
        let (from, to): (i64, i64) = (year(from)?, year(to)?);
        (from < to).then_some((from, to))
    })
}

/// The part of a sentence to show, without the signs of its formatting.
pub(crate) fn passage(text: &str) -> String {
    let words = crate::index::in_words(text).replace(['*', '#', '`'], "");
    let words = words.trim_matches(|c: char| c.is_whitespace() || matches!(c, '-' | '•' | '>'));
    let mut short: String = words.chars().take(PASSAGE).collect();
    if short.len() < words.len() {
        short.push('…');
    }
    short
}

// ---- looking through a world ---------------------------------------------------------------

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    Person,
    /// A place or an organization, which is founded.
    Thing,
    /// Something without a template. It counts as a person if its page says an age.
    Unknown,
    Other,
}

struct Subject {
    name: String,
    kind: Kind,
    template: Option<Id>,
}

/// The better ones come first: a date, then an age, then an age that is not exact.
type Found = HashMap<(Id, Fact), (u8, bool, Offer)>;

struct Reader<'a> {
    subjects: &'a HashMap<Id, Subject>,
    calendar: Calendar,
    found: Found,
}

impl Reader<'_> {
    fn offer(&mut self, rank: u8, of_world: bool, record: &Id, offer: impl FnOnce(Named) -> Offer) {
        let key_of = |fact| (record.clone(), fact);
        let Some(subject) = self.subjects.get(record) else {
            return;
        };
        let offer = offer(Named {
            id: record.clone(),
            name: subject.name.clone(),
        });
        let key = key_of(offer.fact);
        if self.found.get(&key).is_none_or(|(known, ..)| rank < *known) {
            self.found.insert(key, (rank, of_world, offer));
        }
    }

    /// Births, deaths, foundings and ends with their dates on the page of who it is.
    fn read(&mut self, record: &Id, text: &str, of_world: bool, back: bool) {
        let kind = self.subjects[record].kind;
        let lives = match kind {
            Kind::Person => true,
            Kind::Thing => false,
            _ => return,
        };
        let dated = |fact, when, sentence: &str| {
            let passage = passage(sentence);
            move |record| Offer {
                record,
                fact,
                lives,
                when: Some(when),
                ages: None,
                passage,
                read_in: None,
            }
        };
        if let (Kind::Person, Some((from, to))) = (kind, lifespan(text)) {
            let first = text.trim().split('\n').next().unwrap_or_default();
            let born = dated(Fact::Begins, exact(year_of(from)), first);
            self.offer(1, of_world, record, born);
            if !back {
                let died = dated(Fact::Ends, exact(year_of(to)), first);
                self.offer(1, of_world, record, died);
            }
        }
        for sentence in sentences(text) {
            if !sentence.bytes().any(|b| b.is_ascii_digit()) {
                continue;
            }
            // "Born: 12 May 231"
            let label = sentence.split_once(':').and_then(|(label, rest)| {
                let label = label.trim_matches(|c: char| !c.is_alphanumeric());
                let fact = match role_of(label)? {
                    Role::Begin(_) => Fact::Begins,
                    Role::End(_) => Fact::Ends,
                    _ => return None,
                };
                let when = self.calendar.date_in(&words_of(rest), true)?;
                Some((fact, when))
            });
            let told = label.or_else(|| {
                let parts = linked_parts(sentence);
                // "Their brother Bo died in 240" says nothing about the one on this page.
                let other = parts.iter().filter_map(|(_, to)| to.as_ref()).any(|to| {
                    to != record && self.subjects.get(to).is_some_and(|s| s.kind == kind)
                });
                let words: String = parts.into_iter().map(|(words, _)| words).collect();
                let words = words_of(&words);
                if other || lives && words.iter().any(|w| w.is(&FAMILY)) {
                    return None;
                }
                let (fact, of_living) = deed(&words)?;
                let when = self.calendar.date_in(&words, false)?;
                (of_living == lives).then_some((fact, when))
            });
            if let Some((fact, when)) = told
                && !(back && fact == Fact::Ends)
            {
                self.offer(0, of_world, record, dated(fact, when, sentence));
            }
        }
    }

    /// The year of birth of somebody whose age is told. Answers whether one is.
    fn read_age(&mut self, record: &Id, text: &str, of_world: bool) -> bool {
        for part in text.split(['\n', '|']) {
            let (rank, age) = match (ages_in(part).first(), rough_age(part)) {
                (Some(n), _) => (2, Age { low: *n, high: *n }),
                (None, Some(age)) => (3, age),
                (None, None) => continue,
            };
            let Some(now) = self.calendar.year else {
                return true;
            };
            let year = |age| now.checked_sub(age);
            let (Some(from), to) = (year(age.high), year(age.low)) else {
                continue;
            };
            self.offer(rank, of_world, record, |record| Offer {
                record,
                fact: Fact::Begins,
                lives: true,
                when: Some(about(from, to)),
                ages: Some([age.low, age.high]),
                passage: passage(part),
                read_in: None,
            });
            return true;
        }
        false
    }

    /// "Death of Ada", "Ada'nın ölümü" or "Bo is killed", as the name of a dated event.
    fn read_event(
        &mut self,
        event: &Named,
        when: &When,
        names: &Names,
        of_world: bool,
        back: &HashSet<Id>,
    ) {
        let words: Vec<(String, String)> = split(&event.name)
            .into_iter()
            .map(|w| (plain(w), lower(w)))
            .collect();
        let Some((record, fact)) = names.in_event(&words) else {
            return;
        };
        let Some(subject) = self.subjects.get(&record) else {
            return;
        };
        let lives = subject.kind == Kind::Person;
        if fact == Fact::Ends && back.contains(&record) {
            return;
        }
        let when = When {
            order: 0,
            words: String::new(),
            elsewhere: String::new(),
            // One that went on for some time began or ended somewhere in it.
            ..when.clone()
        };
        self.offer(0, of_world, &record, |record| Offer {
            record,
            fact,
            lives,
            when: Some(when),
            ages: None,
            passage: event.name.clone(),
            read_in: Some(event.clone()),
        });
    }
}

/// Names of people and places in plain words. Nothing for a name that two of them have.
struct Names(HashMap<Vec<String>, Option<(Id, Kind)>>);

impl Names {
    fn add(&mut self, name: &str, id: &Id, kind: Kind) {
        let words: Vec<String> = split(name).into_iter().map(plain).collect();
        if words.is_empty() || !matches!(kind, Kind::Person | Kind::Thing) {
            return;
        }
        let known = self
            .0
            .entry(words)
            .or_insert_with(|| Some((id.clone(), kind)));
        if known.as_ref().is_some_and(|(one, _)| one != id) {
            *known = None;
        }
    }

    fn get(&self, words: &[(String, String)], kind: Kind) -> Option<Id> {
        let words: Vec<String> = words.iter().map(|(plain, _)| plain.clone()).collect();
        let (id, of) = self.0.get(&words)?.as_ref()?;
        (*of == kind).then(|| id.clone())
    }

    /// The longest name that ends before this word.
    fn before(&self, words: &[(String, String)], kind: Kind) -> Option<Id> {
        (0..words.len()).find_map(|from| self.get(&words[from..], kind))
    }

    /// The longest name that begins here.
    fn after(&self, words: &[(String, String)], kind: Kind) -> Option<Id> {
        let words = match words.first() {
            Some((the, _)) if the == "the" && self.get(words, kind).is_none() => &words[1..],
            _ => words,
        };
        (1..=words.len())
            .rev()
            .find_map(|to| self.get(&words[..to], kind))
    }

    #[rustfmt::skip]
    fn in_event(&self, words: &[(String, String)]) -> Option<(Id, Fact)> {
        use Fact::{Begins, Ends};
        use Kind::{Person, Thing};
        // In Turkish and for verbs the name stands before, and after "death of" behind.
        let turkish: [(Fact, Kind, &[&str]); 4] = [
            (Ends, Person, &["ölümü", "öldürülür", "öldürüldü", "öldürülmesi", "ölür", "öldü", "vefatı", "katli"]),
            (Begins, Person, &["doğumu", "doğar", "doğdu"]),
            (Begins, Thing, &["kuruluşu", "kurulur", "kuruldu"]),
            (Ends, Thing, &["yıkılışı", "yıkılır", "yıkıldı"]),
        ];
        let english: [(Fact, Kind, &[&str]); 4] = [
            (Ends, Person, &["death", "murder", "assassination", "execution", "dies", "died"]),
            (Begins, Person, &["birth"]),
            (Begins, Thing, &["founding", "foundation"]),
            (Ends, Thing, &["fall", "destruction"]),
        ];
        (0..words.len()).find_map(|i| {
            let (said, lower) = (words[i].0.as_str(), words[i].1.as_str());
            for (fact, kind, ends) in turkish {
                if ends.contains(&lower) {
                    return Some((self.before(&words[..i], kind)?, fact));
                }
            }
            for (fact, kind, signs) in english {
                if !signs.contains(&said) {
                    continue;
                }
                return match words.get(i + 1) {
                    Some((of, _)) if of == "of" => Some((self.after(&words[i + 2..], kind)?, fact)),
                    _ => Some((self.before(&words[..i], kind)?, fact)),
                };
            }
            let was = i > 0 && ["is", "was"].contains(&words[i - 1].0.as_str());
            let (fact, kind) = match said {
                "killed" | "slain" | "murdered" | "executed" | "assassinated" => (Ends, Person),
                "born" => (Begins, Person),
                "founded" | "built" => (Begins, Thing),
                "destroyed" | "razed" => (Ends, Thing),
                _ => return None,
            };
            if !was { return None; }
            Some((self.before(&words[..i - 1], kind)?, fact))
        })
    }
}

impl View<'_> {
    /// Dates that the texts tell, and that are not written on the pages yet. `year` is the
    /// one in which the ages are true, if the user chose it. For the owner only.
    pub fn told(&self, year: Option<i64>) -> Result<Offers> {
        if self.viewer() != Viewer::Owner {
            return Ok(Offers::default());
        }
        let lives = self.lives()?;
        let year = match year {
            Some(year) => Some(year),
            None => self.year_now()?,
        };
        let mut events = vec![];
        let mut sessions: HashSet<Id> = HashSet::new();
        for event in self.shown(self.store.all("event")?)? {
            if let Body::Event { record, .. } = &event.body {
                sessions.insert(record.clone());
                events.push(event);
            }
        }
        for session in self.store.all("session")? {
            if let Body::Session { record, .. } = session.body {
                sessions.insert(record);
            }
        }
        let subjects = self.subjects(&sessions)?;
        let mut names = Names(HashMap::new());
        for (id, subject) in &subjects {
            names.add(&subject.name, id, subject.kind);
        }
        for name in self.shown(self.store.all("name")?)? {
            if let Body::Name { record, name, .. } = &name.body
                && let Some(subject) = subjects.get(record)
            {
                names.add(name, record, subject.kind);
            }
        }

        let mut texts: Vec<(Id, String, String, bool)> = vec![];
        let mut back: HashSet<Id> = HashSet::new();
        let mut sections = self.store.all("section")?;
        sections.retain(|s| {
            matches!(&s.body, Body::Section { record, content: Content::Text(text), .. }
                if !text.trim().is_empty() && subjects.contains_key(record))
        });
        for section in self.shown(sections)? {
            let of_world = self.is_of_world(&section);
            if let Body::Section {
                record,
                title,
                content: Content::Text(text),
                truth: Truth::True,
                believed_by,
                period: Period { to: None, .. },
                ..
            } = section.body
                && believed_by.is_empty()
            {
                if is_back(&text) {
                    back.insert(record.clone());
                }
                texts.push((record, title, text, of_world));
            }
        }
        for event in &events {
            if let Body::Event { record, .. } = &event.body
                && let Some(Subject { name, .. }) = subjects.get(record)
                && is_back(name)
            {
                let words: Vec<_> = split(name)
                    .into_iter()
                    .map(|w| (plain(w), String::new()))
                    .collect();
                let all = (0..words.len()).filter_map(|i| names.after(&words[i..], Kind::Person));
                back.extend(all);
            }
        }

        let mut reader = Reader {
            subjects: &subjects,
            calendar: Calendar::new(self.store.calendar(self.world())?, year),
            found: HashMap::new(),
        };
        let mut without_year: HashSet<&Id> = HashSet::new();
        for (record, title, text, of_world) in &texts {
            let (subject, life) = (&subjects[record], lives.get(record));
            if text.bytes().any(|b| b.is_ascii_digit()) {
                reader.read(record, text, *of_world, back.contains(record));
                // An age is no help for somebody who is dead, for it may be from any year.
                let dead = life.is_some_and(|l| l.dead || l.end().is_some());
                let person = match subject.kind {
                    Kind::Person => true,
                    Kind::Unknown => life.is_some_and(|l| l.lives),
                    _ => false,
                };
                if person
                    && !dead
                    && !life.is_some_and(|l| l.ages_differ() || l.begin().is_some())
                    && reader.read_age(record, text, *of_world)
                    && year.is_none()
                {
                    without_year.insert(record);
                }
            }
            if subject.kind == Kind::Person
                && matches!(role_of(title), Some(Role::End(_)))
                && !back.contains(record)
                && self.status_field(subject.template.as_ref())?.is_some()
            {
                reader.offer(0, *of_world, record, |record| Offer {
                    record,
                    fact: Fact::Dead,
                    lives: true,
                    when: None,
                    ages: None,
                    passage: passage(text),
                    read_in: None,
                });
            }
        }
        for event in &events {
            let Body::Event {
                record,
                when,
                progress: Progress::Happened,
                truth: Truth::True,
                ..
            } = &event.body
            else {
                continue;
            };
            let Some(subject) = subjects.get(record) else {
                continue;
            };
            let named = Named {
                id: record.clone(),
                name: subject.name.clone(),
            };
            let of_world = self.is_of_world(event);
            if when.from.or(when.to).is_some() {
                reader.read_event(&named, when, &names, of_world, &back);
            } else if let Some(told) = reader.calendar.date_in(&words_of(&when.words), true) {
                let passage = when.words.clone();
                let when = When {
                    from: told.from,
                    certainty: told.certainty,
                    ..when.clone()
                };
                reader.offer(0, of_world, record, |record| Offer {
                    record,
                    fact: Fact::Happened,
                    lives: false,
                    when: Some(when),
                    ages: None,
                    passage,
                    read_in: None,
                });
            }
        }

        let found = reader.found;
        let ends: HashSet<Id> = found
            .keys()
            .filter(|(_, fact)| *fact == Fact::Ends)
            .map(|(id, _)| id.clone())
            .collect();
        let mut offers = vec![];
        let mut in_world = 0;
        for ((id, fact), (_, of_world, offer)) in found {
            let life = lives.get(&id);
            let has = |what: fn(&crate::contradictions::Life) -> bool| life.is_some_and(what);
            let known = match fact {
                Fact::Begins => {
                    has(|l| l.begin().is_some()) || offer.ages.is_some() && ends.contains(&id)
                }
                Fact::Ends => has(|l| l.end().is_some()),
                // The date of a death says it too.
                Fact::Dead => has(|l| l.dead || l.alive || l.end().is_some()) || ends.contains(&id),
                Fact::Happened => false,
            };
            match known {
                true => {}
                false if of_world => in_world += 1,
                false => offers.push(offer),
            }
        }
        offers.sort_by_cached_key(|o| {
            (
                crate::turkish::order(&o.record.name),
                o.record.id.clone(),
                o.fact as u8,
            )
        });
        Ok(Offers {
            offers,
            year,
            without_year: without_year.len(),
            in_world,
        })
    }

    /// In a campaign, whether something is the world's and not the campaign's own. What
    /// the world says is not written into a campaign as if it were different there.
    pub(crate) fn is_of_world(&self, shown: &Shown) -> bool {
        self.campaign().is_some() && matches!(shown.mark, Mark::World | Mark::From(_))
    }

    /// The year of today, here or in the campaign that has come furthest. If nobody set
    /// that, the year of the last event, also of what a campaign keeps for itself.
    fn year_now(&self) -> Result<Option<i64>> {
        if let Some(today) = self.today()? {
            return Ok(Some(today.date.year));
        }
        let years = self.store.all("today")?.into_iter();
        let years = years.filter_map(|t| match t.body {
            Body::Today { world, date, .. } if world == self.world() => Some(date.year),
            _ => None,
        });
        if let Some(year) = years.max() {
            return Ok(Some(year));
        }
        let mut last = None;
        for event in self.store.all("event")? {
            let Body::Event {
                record,
                when,
                progress: Progress::Happened,
                truth: Truth::True,
                ..
            } = event.body
            else {
                continue;
            };
            let year = when.to.or(when.from).map(|d| d.year);
            if year > last
                && self.store.get_any(&record)?.is_some_and(|r| {
                    !r.deleted
                        && matches!(r.body, Body::Record { world, .. } if world == self.world())
                })
            {
                last = year;
            }
        }
        Ok(last)
    }

    fn subjects(&self, events: &HashSet<Id>) -> Result<HashMap<Id, Subject>> {
        let ready = |key| template_id(self.world(), key);
        let person = ready("character");
        let things = [ready("settlement"), ready("organization")];
        let mut subjects = HashMap::new();
        for record in self.records()? {
            let Body::Record { name, template, .. } = record.body else {
                continue;
            };
            let kind = match &template {
                _ if events.contains(&record.id) => Kind::Other,
                None => Kind::Unknown,
                Some(t) if *t == person => Kind::Person,
                Some(t) if things.contains(t) => Kind::Thing,
                // One that the user made for people or places has fields for these dates.
                Some(t) => self.kind_of_template(t)?,
            };
            let subject = Subject {
                name,
                kind,
                template,
            };
            subjects.insert(record.id, subject);
        }
        Ok(subjects)
    }

    fn kind_of_template(&self, template: &str) -> Result<Kind> {
        let fields = self.store.children("field", template)?;
        let begins = fields.iter().find_map(|f| match field_role(f)? {
            Role::Begin(lives) | Role::End(lives) => Some(lives),
            _ => None,
        });
        Ok(match begins {
            Some(true) => Kind::Person,
            Some(false) => Kind::Thing,
            None => Kind::Other,
        })
    }

    /// The field that says whether somebody is alive, and what it says of the dead.
    fn status_field(&self, template: Option<&Id>) -> Result<Option<(Id, String)>> {
        let Some(template) = template else {
            return Ok(None);
        };
        self.store.status_field(template)
    }
}

fn field_role(field: &Item) -> Option<Role> {
    match &field.body {
        Body::Field { name, key, .. } => role_of(name).or_else(|| key.as_deref().and_then(role_of)),
        _ => None,
    }
}

impl Store {
    fn status_field(&self, template: &str) -> Result<Option<(Id, String)>> {
        let fields = self.children("field", template)?;
        Ok(fields
            .into_iter()
            .find_map(|f| match (&f.body, field_role(&f)) {
                (
                    Body::Field {
                        expects: FieldKind::Choice { options },
                        ..
                    },
                    Some(Role::Status),
                ) => {
                    let dead = options.iter().find(|o| crate::contradictions::is_dead(o));
                    dead.cloned().map(|dead| (f.id.clone(), dead))
                }
                _ => None,
            }))
    }

    /// Writes dates that the user approved. What a page has by now is left as it is.
    /// Answers how many were written.
    pub fn write_told(&mut self, scope: Scope, approved: &[Approved]) -> Result<usize> {
        self.atomically(|s| {
            let world: Id = s.view(scope, Viewer::Owner)?.world().into();
            s.make_fields_for(scope, &world, approved)?;
            let mut written = 0;
            for one in approved {
                written += usize::from(s.write_one(scope, one)?);
            }
            Ok(written)
        })
    }

    /// A template of an older world gets its fields for dates with the first of them.
    fn make_fields_for(&mut self, scope: Scope, world: &str, approved: &[Approved]) -> Result<()> {
        let missing = {
            let ready: HashSet<Id> = date_fields()
                .map(|(key, _)| template_id(world, key))
                .collect();
            let without: HashSet<Id> = self.templates_missing_dates(world)?;
            let view = self.view(scope, Viewer::Owner)?;
            let mut needed = false;
            for one in approved
                .iter()
                .filter(|a| matches!(a.fact, Fact::Begins | Fact::Ends))
            {
                if let Body::Record {
                    template: Some(template),
                    ..
                } = view.need(&one.record)?.body
                {
                    needed |= ready.contains(&template) && without.contains(&template);
                }
            }
            needed
        };
        if missing {
            self.add_date_fields(world)
        } else {
            Ok(())
        }
    }

    fn write_one(&mut self, scope: Scope, one: &Approved) -> Result<bool> {
        let refused = || Error::NotAllowed("this offer has no date".into());
        let view = self.view(scope, Viewer::Owner)?;
        let Body::Record { template, .. } = view.need(&one.record)?.body else {
            return Err(Error::NotFound(one.record.clone()));
        };
        if one.fact == Fact::Happened {
            let event = view.parts("event", &one.record)?.into_iter().next();
            let Some(event) = event else {
                return Ok(false);
            };
            let mut new = event.body.clone();
            let Body::Event { when, .. } = &mut new else {
                return Ok(false);
            };
            if when.from.or(when.to).is_some() {
                return Ok(false);
            }
            let told = one.when.clone().ok_or_else(refused)?;
            when.from = told.from;
            when.to = told.to;
            when.certainty = told.certainty;
            self.edit(scope, &event.id, &event.body, &new)?;
            return Ok(true);
        }
        let begins = one.fact == Fact::Begins;
        let fits = |role: Option<Role>| match role {
            Some(Role::Begin(_)) => begins,
            Some(Role::End(_)) => one.fact == Fact::Ends,
            Some(Role::Status) => one.fact == Fact::Dead,
            _ => false,
        };
        let (field, content) = if one.fact == Fact::Dead {
            let status = template
                .as_ref()
                .map(|t| self.status_field(t))
                .transpose()?;
            let Some((field, dead)) = status.flatten() else {
                return Ok(false);
            };
            (Some(field), Content::Text(dead))
        } else {
            let fields = match &template {
                Some(template) => self.children("field", template)?,
                None => vec![],
            };
            let field = fields.into_iter().find(|f| {
                fits(field_role(f))
                    && matches!(
                        &f.body,
                        Body::Field {
                            expects: FieldKind::Date,
                            ..
                        }
                    )
            });
            let when = one.when.clone().ok_or_else(refused)?;
            (field.map(|f| f.id), Content::Date(when))
        };
        let mut empty = None;
        for section in view.parts("section", &one.record)? {
            let Body::Section {
                field: of,
                title,
                content: now,
                ..
            } = &section.body
            else {
                continue;
            };
            // A page that says how somebody died, under that title, has no date yet.
            let same = match of {
                Some(of) => Some(of) == field.as_ref(),
                None => fits(role_of(title)) && !matches!(now, Content::Text(_)),
            };
            let is_empty = match now {
                Content::Date(when) => when.from.or(when.to).is_none(),
                Content::Text(text) | Content::Number(text) => text.trim().is_empty(),
                Content::YesNo(_) => false,
            };
            match same {
                true if !is_empty => return Ok(false),
                true if empty.is_none() => empty = Some(section),
                _ => {}
            }
        }
        if let Some(section) = empty {
            let mut new = section.body.clone();
            if let Body::Section { content: now, .. } = &mut new {
                *now = content;
            }
            self.edit(scope, &section.id, &section.body, &new)?;
            return Ok(true);
        }
        let things = ["settlement", "organization"].map(|key| template_id(view.world(), key));
        let thing = template.is_some_and(|t| things.contains(&t));
        let title = match (&field, begins, thing) {
            (Some(_), ..) => "",
            (None, true, false) => "Born",
            (None, true, true) => "Founded",
            (None, false, false) => "Died",
            (None, false, true) => "Ended",
        };
        let mut body = new_section(&one.record, title, content);
        if let Body::Section {
            field: of, home, ..
        } = &mut body
        {
            *of = field;
            *home = Home::World;
        }
        self.create(scope, body, false)?;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn calendar(names: &[&str]) -> Calendar {
        let months = names.iter().map(|n| Month {
            name: (*n).into(),
            days: 30,
        });
        Calendar::new(months.collect(), Some(260))
    }

    /// As "year-month-day", with a wave before it if it is not exact.
    fn short(when: Option<When>) -> String {
        let Some(when) = when else {
            return String::new();
        };
        let from = when.from.unwrap();
        let parts = [
            Some(from.year),
            from.month.map(i64::from),
            from.day.map(i64::from),
        ];
        let parts: Vec<_> = parts.into_iter().flatten().map(|n| n.to_string()).collect();
        let wave = if when.certainty == Certainty::Estimated {
            "~"
        } else {
            ""
        };
        format!("{wave}{}", parts.join("-"))
    }

    #[test]
    fn a_sentence_tells_what_happened_and_when() {
        use Fact::{Begins, Ends};
        let calendar = calendar(&MONTHS[1]);
        for (text, fact, lives, date) in [
            ("Ada was born in 231.", Begins, true, "231"),
            ("She died in 257, far from home", Ends, true, "257"),
            ("Died on 17 May 259 in a storm", Ends, true, "259-5-17"),
            ("He passed away on May 17th, 259", Ends, true, "259-5-17"),
            ("He was killed in 250 by wolves", Ends, true, "250"),
            ("4 Haziran 248'de denizde öldü", Ends, true, "248-6-4"),
            ("257'de hayatını kaybetti", Ends, true, "257"),
            ("231 yılında doğdu", Begins, true, "231"),
            ("The mill was built around 120.", Begins, false, "~120"),
            ("300 yıl önce kuruldu", Begins, false, "~-40"),
            ("It was founded about 300 years ago", Begins, false, "~-40"),
            ("The tower was destroyed in Nisan 244", Ends, false, "244-4"),
        ] {
            let words = words_of(text);
            assert_eq!(deed(&words), Some((fact, lives)), "{text}");
            assert_eq!(short(calendar.date_in(&words, false)), date, "{text}");
        }
        // "oldu" is "became", and not "öldü".
        for text in [
            "256'da kral oldu",
            "He almost died in 250",
            "He killed a wolf in 250",
            "Her first born, in 250",
        ] {
            assert_eq!(deed(&words_of(text)), None, "{text}");
        }
        for text in [
            "He died in 3 days",
            "She died with 300 men",
            "in 1,200 he died",
            "Died on 45 May 250 or so",
        ] {
            assert_eq!(calendar.date_in(&words_of(text), false), None, "{text}");
        }
    }

    #[test]
    fn months_are_those_of_the_world() {
        let own = calendar(&["Seedtime", "Harvest"]);
        assert_eq!(
            short(own.date_in(&words_of("4 Harvest 230"), false)),
            "230-2-4"
        );
        assert_eq!(own.date_in(&words_of("4 May 230"), false), None);
        assert_eq!(short(own.date_in(&words_of("230, or so"), true)), "230");
    }

    #[test]
    fn an_age_can_be_rough() {
        for (text, low, high) in [
            ("Age: Late 40s", 47, 49),
            ("Late40's age, cheerful", 47, 49),
            ("40's ages, quiet", 40, 49),
            ("30s age, tall", 30, 39),
            ("Age: 40-50", 40, 50),
            ("- 50'li yaşlarının sonlarında, neşeli", 57, 59),
            ("40'lı yaşlarında bir asker", 40, 49),
            ("Yaklaşık 130 yaşında, balıkçı", 130, 130),
            ("about 130 years old", 130, 130),
            ("In her early 30s", 30, 33),
        ] {
            assert_eq!(rough_age(text), Some(Age { low, high }), "{text}");
        }
        for text in [
            "40s",
            "12 ships",
            "about 40 men",
            "300'lü yıllarda",
            "In 250 he left",
            "Aged wood",
            "40 soldiers in their 30s",
        ] {
            assert_eq!(rough_age(text), None, "{text}");
        }
    }

    #[test]
    fn a_life_can_stand_in_brackets() {
        assert_eq!(lifespan("Ada (201–257) was a miller"), Some((201, 257)));
        assert_eq!(lifespan("Guards (40-50) at the gate"), None);
        assert_eq!(lifespan("Ada (see 201) – and (257)"), None);
    }

    #[test]
    fn coming_back_to_life_is_no_end() {
        for text in [
            "Marta cast Revivify",
            "she was resurrected",
            "Ertesi gün dirildi",
            "ölür ve geri döner",
            "brought back to life",
        ] {
            assert!(is_back(text), "{text}");
        }
        assert!(!is_back("He came back to the town"));
    }
}
