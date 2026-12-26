//! One word that was typed into the search, and which words of the data it means.

use crate::store::Store;
use crate::{Result, turkish};
use std::collections::{BTreeSet, HashMap};

/// How far a word may be from the one that was typed.
pub(crate) const SAME: u32 = 0;
pub(crate) const INFLECTED: u32 = 1;
const SAME_ROOT: u32 = 2;
/// It begins with what was typed.
pub(crate) const BEGINS: u32 = 3;
/// What was typed is somewhere inside it.
pub(crate) const INSIDE: u32 = 4;
pub(crate) const ONE_SLIP: u32 = 5;
const TWO_SLIPS: u32 = 6;

/// Shorter parts of words are in too many of them.
const PART: usize = 3;
/// More words than this are not looked for with one that was typed.
const MOST_WORDS: usize = 400;

/// Nobody types more on purpose, but may paste a whole page.
const MOST_TYPED: usize = 16;

/// How freely words are compared. The later ones only when the earlier find little.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub(crate) enum Reach {
    /// Parts of words count in names only.
    Near,
    /// Parts of words count everywhere, slips of the hand in names.
    Wide,
    /// Slips count everywhere.
    Any,
}

#[derive(Debug)]
pub(crate) struct Term {
    /// As it was typed, for telling the user.
    pub typed: String,
    pub plain: String,
    /// A word that only asks, such as "who". It need not be found.
    pub optional: bool,
    near: HashMap<String, u32>,
    /// "akcakale" is also "akca kale".
    apart: Vec<(String, String)>,
    slips: HashMap<String, u32>,
    inside: Vec<String>,
}

impl Term {
    pub fn new(store: &Store, typed: &str) -> Result<Term> {
        let plain = turkish::plain(typed);
        let mut term = Term {
            typed: typed.into(),
            optional: only_asks(&plain),
            near: HashMap::new(),
            apart: vec![],
            slips: HashMap::new(),
            inside: vec![],
            plain,
        };
        term.find_near(store)?;
        term.find_inside(store)?;
        Ok(term)
    }

    fn find_inside(&mut self, store: &Store) -> Result<()> {
        if self.optional || self.plain.chars().count() < PART {
            return Ok(());
        }
        // The shorter a word, the more of it was typed.
        let mut query = store.db.prepare_cached(
            "SELECT word FROM word WHERE instr(word, ?1) > 1 ORDER BY length(word) LIMIT ?2",
        )?;
        let words = query.query_map(rusqlite::params![self.plain, MOST_WORDS as i64], |r| {
            r.get(0)
        })?;
        self.inside = words.collect::<rusqlite::Result<_>>()?;
        Ok(())
    }

    fn find_near(&mut self, store: &Store) -> Result<()> {
        let word = self.plain.clone();
        let mut add = |sql: &str, arg: &str, distance: u32| -> Result<()> {
            let mut query = store.db.prepare_cached(sql)?;
            for w in query.query_map([arg], |r| r.get::<_, String>(0))? {
                let d = self.near.entry(w?).or_insert(distance);
                *d = (*d).min(distance);
            }
            Ok(())
        };
        const WORD: &str = "SELECT word FROM word WHERE word = ?1";
        const OF_STEM: &str = "SELECT word FROM stem WHERE stem = ?1";
        add(WORD, &word, SAME)?;
        add(OF_STEM, &word, INFLECTED)?;
        for stem in turkish::stems(&word) {
            add(WORD, &stem, INFLECTED)?;
            if stem.len() >= 3 {
                add(OF_STEM, &stem, SAME_ROOT)?;
            }
        }
        let mut known = store.db.prepare_cached(WORD)?;
        for (at, _) in word.char_indices().skip(2) {
            let (first, second) = word.split_at(at);
            if second.chars().count() >= 2 && known.exists([first])? && known.exists([second])? {
                self.apart.push((first.into(), second.into()));
            }
        }
        Ok(())
    }

    /// Finds the words that differ from it by slips of the hand, among all words of
    /// the data.
    pub fn find_slips(&mut self, all: &[String]) {
        if self.optional {
            return;
        }
        // An ending that was typed must not hide a slip before it.
        let stems = turkish::stems(&self.plain);
        let typed: Vec<Vec<char>> = std::iter::once(&self.plain)
            .chain(stems.iter().filter(|s| s.len() >= 5))
            .map(|w| w.chars().collect())
            .collect();
        for word in all {
            if let Some(slips) = typed.iter().filter_map(|t| slips(t, word)).min() {
                self.slips.insert(word.clone(), INSIDE + slips);
            }
        }
    }

    fn is_inside(&self, word: &str) -> bool {
        self.plain.chars().count() >= PART && word.contains(&self.plain)
    }

    /// How far a word of the data is from it, if it is meant at all.
    pub fn distance(&self, word: &str, in_name: bool, reach: Reach) -> Option<u32> {
        if let Some(distance) = self.near.get(word) {
            return Some(*distance);
        }
        if self.plain.chars().count() >= 2 && word.starts_with(&self.plain) {
            return Some(BEGINS);
        }
        if (in_name || reach >= Reach::Wide) && self.is_inside(word) {
            return Some(INSIDE);
        }
        let slips = if in_name { Reach::Wide } else { Reach::Any };
        self.slips.get(word).copied().filter(|_| reach >= slips)
    }

    /// The same for a word that the index does not know, such as the name of a fight.
    pub fn distance_unknown(&self, word: &str, reach: Reach) -> Option<u32> {
        let of = |a: &str, b: &str| turkish::stems(a).contains(b);
        if word == self.plain {
            Some(SAME)
        } else if of(word, &self.plain) || of(&self.plain, word) {
            Some(INFLECTED)
        } else if self.plain.chars().count() >= 2 && word.starts_with(&self.plain) {
            Some(BEGINS)
        } else if self.is_inside(word) {
            Some(INSIDE)
        } else if reach >= Reach::Wide {
            let typed: Vec<char> = self.plain.chars().collect();
            slips(&typed, word).map(|slips| INSIDE + slips)
        } else {
            None
        }
    }

    /// Whether the word is written as two here.
    pub fn is_apart(&self, first: &str, second: &str) -> bool {
        self.apart.iter().any(|(a, b)| a == first && b == second)
    }

    /// Questions for the full-text index, each with the distance of what it finds.
    pub fn questions(&self, names: bool, reach: Reach) -> Vec<(u32, String)> {
        let mut found = vec![];
        for distance in [SAME, INFLECTED, SAME_ROOT] {
            let words = self.near.iter().filter(|(_, d)| **d == distance);
            let mut parts: Vec<_> = words.map(|(w, _)| format!("\"{w}\"")).collect();
            if distance == INFLECTED {
                parts.extend(self.apart.iter().map(|(a, b)| format!("\"{a} {b}\"")));
            }
            found.push((distance, parts.join(" OR ")));
        }
        if self.plain.chars().count() >= 2 {
            found.push((BEGINS, format!("\"{}\" *", self.plain)));
        }
        if names || reach >= Reach::Wide {
            let parts: Vec<_> = self.inside.iter().map(|w| format!("\"{w}\"")).collect();
            found.push((INSIDE, parts.join(" OR ")));
        }
        if reach >= (if names { Reach::Wide } else { Reach::Any }) {
            for distance in [ONE_SLIP, TWO_SLIPS] {
                let words = self.slips.iter().filter(|(_, d)| **d == distance);
                let parts: Vec<_> = words
                    .take(MOST_WORDS)
                    .map(|(w, _)| format!("\"{w}\""))
                    .collect();
                found.push((distance, parts.join(" OR ")));
            }
        }
        found.retain(|(_, question)| !question.is_empty());
        let column = if names { "names" } else { "words" };
        for (_, question) in &mut found {
            *question = format!("{column} : ({question})");
        }
        found
    }
}

/// Nobody looks for longer words by typing them whole.
const LONGEST: usize = 40;
const ROOM: usize = LONGEST + 3;

/// How many slips of the hand turn the typed word into this one or into its
/// beginning, if that is few for its length: a letter more, less or other, or two
/// neighbours that changed places.
fn slips(typed: &[char], word: &str) -> Option<u32> {
    let length = typed.len();
    let allowed = match length {
        4..8 => 1,
        8..LONGEST => 2,
        _ => return None,
    };
    // Numbers that are alike mean different things.
    if typed.iter().any(|c| c.is_numeric()) {
        return None;
    }
    // A short word is easily another one.
    if length < 6 && !word.starts_with(typed[0]) {
        return None;
    }
    if word.len() + allowed < length {
        return None;
    }
    // This runs for every word of the data, so nothing is allocated before the end.
    let mut letters = ['\0'; ROOM];
    let mut columns = 1;
    for (place, c) in letters.iter_mut().zip(word.chars().take(length + allowed)) {
        *place = c;
        columns += 1;
    }
    let mut before = [0; ROOM];
    let mut last: [usize; ROOM] = std::array::from_fn(|n| n);
    let mut row = [0; ROOM];
    for i in 1..=length {
        row[0] = i;
        for j in 1..columns {
            let same = typed[i - 1] == letters[j - 1]
                || i == length && softens(typed[i - 1], letters[j - 1]);
            let mut cost = (last[j] + 1)
                .min(row[j - 1] + 1)
                .min(last[j - 1] + usize::from(!same));
            if i > 1 && j > 1 && typed[i - 1] == letters[j - 2] && typed[i - 2] == letters[j - 1] {
                cost = cost.min(before[j - 2] + 1);
            }
            row[j] = cost;
        }
        if row[..columns]
            .iter()
            .min()
            .is_none_or(|least| *least > allowed)
        {
            return None;
        }
        std::mem::swap(&mut before, &mut last);
        std::mem::swap(&mut last, &mut row);
    }
    let fits = |end: usize| {
        let rest: String = word.chars().skip(end).collect();
        // The slip of a word is inside it, not where an ending would begin. Only a
        // longer one can be the beginning of any other, and not with another first
        // letter: "winter" is not meant by "international".
        rest.is_empty()
            || letters[end - 1] == typed[length - 1] && turkish::is_ending(&rest)
            || length >= 6 && letters[0] == typed[0]
    };
    (0..columns)
        .filter(|end| *end > 0 && last[*end] <= allowed && last[*end] > 0 && fits(*end))
        .map(|end| last[end] as u32)
        .min()
}

/// krallık → krallığı, kitap → kitabı, kanat → kanadı
fn softens(hard: char, soft: char) -> bool {
    matches!((hard, soft), ('k', 'g') | ('p', 'b') | ('t', 'd'))
}

/// Words that only ask or join others, in plain form. A search does not fail
/// because of them.
#[rustfmt::skip]
const ONLY_ASK: &[&str] = &[
    "hakkinda", "hakkindaki", "ilgili", "ile", "dair", "bilgi", "bilgiler", "anlat", "goster", "bul", "nedir", "neydi", "ne", "neler", "nelerdir",
    "kim", "kimdir", "kimdi", "kimin", "kimler", "kimlerdir", "nasil", "neden", "nicin", "hangi", "hangisi", "hangileri", "kac", "nerede", "nerededir",
    "neresi", "mi", "mu", "var", "vardir", "ve", "veya", "ya", "da", "de", "ki", "bu", "o", "bir", "icin", "olan", "gibi", "bana", "adi", "adli", "isimli",
    "a", "an", "the", "is", "are", "was", "were", "of", "in", "to", "for", "from", "with", "by", "about", "and", "or",
    "who", "whos", "what", "whats", "where", "wheres", "when", "which", "whose", "how", "why", "do", "does", "did", "i", "me", "my", "s",
];

fn only_asks(word: &str) -> bool {
    ONLY_ASK.contains(&word)
}

/// What the ready categories are called in Turkish, and in English when that is not
/// their name, by key. A `*` stands for any ending.
#[rustfmt::skip]
const KINDS: &[(&[&str], &str)] = &[
    (&["karakter*", "kisi", "kisiler*", "kahraman*", "npc", "npcs", "npcler*", "person", "people"], "characters"),
    (&["sehir*", "sehri*", "kasaba*", "koy", "koyler*", "yerlesim*", "city", "cities", "town", "towns", "village*"], "world_atlas/settlements_locations"),
    (&["yer", "yerler*", "mekan*", "bolge*", "place", "places", "location*"], "world_atlas"),
    (&["krallik*", "krallig*", "ulke*", "devlet*", "imparatorluk*", "imparatorlug*", "kingdom*", "country", "countries", "empire*"], "nations_politics/nations_sovereignties"),
    (&["orgut*", "organizasyon*", "lonca*", "tarikat*", "guild*", "faction*"], "organizations_factions"),
    (&["tanri*", "ilah*", "god", "gods", "goddess*", "deity"], "beliefs_mythology/deities_divine_entities"),
    (&["din", "dinler*", "inanc*", "religion*"], "beliefs_mythology/religions_belief_systems"),
    (&["irk", "irklar*", "halk", "halklar*", "race", "races"], "species_peoples"),
    (&["yaratik*", "yaratig*", "canavar*", "creature*", "monster*"], "life_ecology"),
    (&["savas", "savaslar*", "war", "wars"], "history_chronology/major_wars_catastrophes"),
    (&["gorev", "gorevler*", "quest", "quests"], "quests_objectives"),
];

/// The key of the ready category that a word stands for.
pub(crate) fn kind(word: &str) -> Option<&'static str> {
    let is = |w: &&str| match w.strip_suffix('*') {
        Some(start) => word.starts_with(start),
        None => *w == word,
    };
    let found = KINDS.iter().find(|(words, _)| words.iter().any(is));
    found.map(|(_, key)| *key)
}

/// Every word of the data.
pub(crate) fn all_words(store: &Store) -> Result<Vec<String>> {
    let mut query = store.db.prepare_cached("SELECT word FROM word")?;
    let words = query.query_map([], |r| r.get(0))?;
    Ok(words.collect::<rusqlite::Result<_>>()?)
}

/// The words of a query, each once, in the order they were typed.
pub(crate) fn all_terms(store: &Store, query: &str) -> Result<Vec<Term>> {
    let mut seen = BTreeSet::new();
    let mut words = turkish::split(query);
    words.retain(|w| seen.insert(turkish::plain(w)));
    words.truncate(MOST_TYPED);
    let terms = words.into_iter().map(|w| Term::new(store, w));
    let mut terms: Vec<Term> = terms.collect::<Result<_>>()?;
    if terms.iter().all(|t| t.optional) {
        terms.iter_mut().for_each(|t| t.optional = false);
    }
    Ok(terms)
}

#[cfg(test)]
mod tests {
    use super::slips;

    fn between(typed: &str, word: &str) -> Option<u32> {
        slips(&typed.chars().collect::<Vec<_>>(), word)
    }

    #[test]
    fn slips_of_the_hand_are_counted() {
        for (typed, word, expected) in [
            ("karllik", "krallik", Some(1)),
            ("karllik", "kralligin", Some(1)),
            ("akcakle", "akcakale", Some(1)),
            ("akcakle", "akcakaleden", Some(1)),
            ("yleda", "yelda", Some(1)),
            ("yeldda", "yelda", Some(1)),
            ("ozalirren", "ozalliren", Some(2)),
            // Too short, or too far
            ("ada", "ama", None),
            ("kale", "gale", None),
            ("kale", "kule", Some(1)),
            ("kale", "kalkan", None),
            ("orman", "ordu", None),
            ("kara", "kargo", None),
            ("oda12", "oda13", None),
            ("winter", "international", None),
            ("akcakl", "akcakoyunlu", Some(1)),
        ] {
            assert_eq!(between(typed, word), expected, "{typed} {word}");
        }
    }
}
