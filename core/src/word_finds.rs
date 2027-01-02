//! Species and languages that the texts tell already: "Human, 46, farmer", "She is an old
//! elf" or "Ada, Ejderce konuşur". Nothing here is written by itself. Each is offered with
//! the words it was read from, and the user decides.
//!
//! An offer that is left out costs less than a wrong one. So a word counts only where the
//! sentence says it of the character itself, and not in "killed by an orc".

use crate::defaults::template_id;
use crate::index::linked_parts;
use crate::model::{Body, Content, Id, Period, Truth};
use crate::store::Store;
use crate::structure::new_section;
use crate::told::{FAMILY, in_sentences, passage, words_of};
use crate::turkish::order;
use crate::view::{Named, Scope, View, Viewer};
use crate::word_lists::{WordList, clean, key};
use crate::{Error, Result};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

/// A species or a language that a text tells of a character.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WordFind {
    pub record: Named,
    pub word: String,
    /// Whether it is on the list. If not, it is put there with the character's.
    pub listed: bool,
    /// The words that say it.
    pub passage: String,
    /// The page that says it, if it is not the character's own.
    pub read_in: Option<Named>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct WordFinds {
    pub offers: Vec<WordFind>,
    /// In a campaign: how many more there are in what belongs to the world.
    pub in_world: usize,
}

// ---- words that mean something -------------------------------------------------------------

/// A name has no more words than this, as with "Common Sign Language".
const LONGEST: usize = 4;

/// Known beside the lists, in the spelling that is offered.
const MORE_SPECIES: [&str; 6] = [
    "Drow",
    "Tiefling",
    "High Elf",
    "Wood Elf",
    "Dark Elf",
    "Half-Giant",
];
/// What they are called in Turkish, in plain letters.
#[rustfmt::skip]
const TURKISH_SPECIES: [(&str, &str); 9] = [
    ("insan", "Human"), ("cuce", "Dwarf"), ("yari elf", "Half-Elf"), ("yarim elf", "Half-Elf"), ("yari ork", "Half-Orc"),
    ("yarim ork", "Half-Orc"), ("ork", "Orc"), ("bucukluk", "Halfling"), ("kertenkele adam", "Lizardfolk"),
];
#[rustfmt::skip]
const TURKISH_LANGUAGES: [(&str, &str); 15] = [
    ("ortak dil", "Common"), ("ortak lisan", "Common"), ("ortakca", "Common"), ("elfce", "Elvish"), ("elf dili", "Elvish"),
    ("cucece", "Dwarvish"), ("cuce dili", "Dwarvish"), ("ejderce", "Draconic"), ("ejderhaca", "Draconic"),
    ("ejderha dili", "Draconic"), ("orkca", "Orc"), ("goblince", "Goblin"), ("devce", "Giant"), ("cehennemce", "Infernal"),
    ("elvce", "Elvish"),
];

const SPECIES_LABELS: [&str; 6] = ["race", "species", "ancestry", "irk", "irki", "racespecies"];
#[rustfmt::skip]
const LANGUAGE_LABELS: [&str; 16] = [
    "language", "languages", "knownlanguages", "languagesknown", "spokenlanguages", "languagesspoken", "speaks", "dil",
    "dili", "diller", "dilleri", "bildigidil", "bildigidiller", "konustugudil", "konustugudiller", "bilinendiller",
];

/// What may stand around a species without changing what it says.
#[rustfmt::skip]
const AROUND: [&str; 48] = [
    "a", "an", "the", "bir", "male", "female", "man", "woman", "boy", "girl", "lady", "gentleman", "nonbinary", "non", "binary",
    "erkek", "kadin", "kiz", "oglan", "adam", "old", "young", "elderly", "aged", "middle", "adult", "teenage", "year", "years",
    "yas", "yasinda", "yaslarinda", "yasli", "genc", "orta", "yetiskin", "very", "cok", "former", "retired", "tall", "short",
    "emekli", "eski", "m", "f", "s", "her",
];
/// What a character does, after the species: "human wizard".
#[rustfmt::skip]
const TRADES: [&str; 62] = [
    "barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "sorceress", "warlock",
    "wizard", "artificer", "mage", "warrior", "knight", "priest", "priestess", "soldier", "merchant", "trader", "farmer", "noble",
    "nobleman", "noblewoman", "blacksmith", "smith", "innkeeper", "sailor", "captain", "scholar", "thief", "assassin", "healer",
    "vampire", "lich", "werewolf", "necromancer", "veteran", "mercenary", "adventurer", "alchemist", "guard",
    "barbar", "ozan", "rahip", "rahibe", "savasci", "kesis", "sovalye", "buyucu", "simyaci", "asker", "tuccar", "ciftci",
    "demirci", "denizci", "hirsiz", "suikastci", "vampir", "korucu",
];
/// After these the sentence speaks of something else.
#[rustfmt::skip]
const ELSEWHERE: [&str; 42] = [
    "not", "no", "never", "of", "by", "with", "without", "to", "from", "who", "whom", "whose", "that", "which", "for", "in", "on", "at",
    "against", "into", "than", "like", "as", "his", "her", "their", "its", "or", "between", "among", "near", "under", "over",
    "ile", "icin", "gibi", "kadar", "olan", "degil", "karsi", "gore", "ya",
];
/// What may follow a species that is told of the character.
#[rustfmt::skip]
const GOES_ON: [&str; 26] = [
    "who", "whose", "that", "which", "in", "from", "with", "and", "living", "of", "by", "at", "on", "known", "named", "called",
    "born", "but", "now", "he", "she", "ve", "olan", "olup", "ama", "fakat",
];
const IS: [&str; 7] = ["is", "was", "are", "were", "s", "re", "am"];
#[rustfmt::skip]
const SINCE_WHEN: [&str; 15] = [
    "once", "actually", "originally", "secretly", "now", "also", "still", "really", "only", "just", "half", "aslinda",
    "eskiden", "mostly", "probably",
];
const SPEAKS: [&str; 4] = ["speaks", "speak", "spoke", "understands"];
#[rustfmt::skip]
const SPEAKS_TURKISH: [&str; 11] = [
    "konusur", "konusuyor", "konusabilir", "konusabiliyor", "bilir", "biliyor", "anlar", "anliyor", "konusurdu", "bilirdi",
    "bilmektedir",
];
/// Between a verb and a language, and around languages.
#[rustfmt::skip]
const HOW_WELL: [&str; 47] = [
    "fluent", "fluently", "only", "both", "some", "broken", "perfect", "perfectly", "a", "little", "bit", "of", "the", "language",
    "languages", "tongue", "tongues", "and", "or", "in", "ancient", "old", "also", "well", "even", "very", "basic", "plus", "as",
    "dilini", "dillerini", "dili", "dilleri", "dilinde", "ve", "da", "de", "hem", "akici", "bir", "sekilde", "iyi", "cok", "az", "biraz",
    "anadili", "ayrica",
];
#[rustfmt::skip]
const NO_LANGUAGE: [&str; 26] = [
    "none", "no", "unknown", "any", "all", "telepathy", "yok", "bilinmiyor", "understands", "can", "cannot", "but", "see", "other",
    "others", "etc", "one", "two", "choice", "her", "hepsi", "tum", "tumu", "n", "its", "many",
];
const NO_SPECIES: [&str; 8] = [
    "unknown",
    "none",
    "bilinmiyor",
    "yok",
    "belirsiz",
    "various",
    "mixed",
    "any",
];

// ---- a sentence ----------------------------------------------------------------------------

struct Token {
    plain: String,
    lower: String,
    raw: String,
    gap: String,
    link: Option<Id>,
}

impl Token {
    fn is(&self, one_of: &[&str]) -> bool {
        one_of.contains(&self.plain.as_str())
    }

    fn is_number(&self) -> bool {
        self.plain.bytes().all(|b| b.is_ascii_digit())
    }

    /// Whether something new begins here, as after a comma.
    fn is_apart(&self) -> bool {
        let gap = &self.gap;
        gap.contains([
            ',', ';', ':', '(', ')', '/', '|', '–', '—', '.', '!', '?', '=', '"', '“', '”',
        ]) || gap.contains(" - ")
    }

    fn after_apostrophe(&self) -> bool {
        self.gap.contains(['\'', '’', '‘', 'ʼ', '´'])
    }
}

fn tokens(text: &str) -> Vec<Token> {
    let mut all: Vec<Token> = vec![];
    let mut before = String::new();
    for (part, link) in linked_parts(text) {
        let end = part.trim_end_matches(|c: char| !c.is_alphanumeric()).len();
        for word in words_of(&part) {
            all.push(Token {
                gap: std::mem::take(&mut before) + &word.gap,
                plain: word.plain,
                lower: word.lower,
                raw: word.raw,
                link: link.clone(),
            });
        }
        before.push_str(&part[end..]);
    }
    all
}

fn joined(tokens: &[Token]) -> String {
    tokens.iter().map(|t| t.plain.as_str()).collect()
}

/// Names by their letters alone, for "Half-Elf" is "half elf" too.
struct Known<'a> {
    which: WordList,
    names: &'a HashMap<String, String>,
}

impl Known<'_> {
    fn get(&self, tokens: &[Token]) -> Option<String> {
        self.names.get(&joined(tokens)).cloned()
    }

    /// The longest name that begins here, with how many words it has, and whether an ending
    /// of Turkish says that somebody is that: "cücedir".
    fn at(&self, tokens: &[Token]) -> Option<(String, usize, bool)> {
        let most = tokens
            .iter()
            .skip(1)
            .take_while(|t| !t.is_apart() && !t.after_apostrophe() || t.plain == "cant")
            .count();
        (1..=(most + 1).min(tokens.len()).min(LONGEST))
            .rev()
            .find_map(|n| {
                if let Some(name) = self.get(&tokens[..n]) {
                    return Some((name, n, false));
                }
                let all = joined(&tokens[..n]);
                let endings: &[&str] = match self.which {
                    WordList::Species => &["dir", "tir", "dur", "tur", "ydi", "di", "ti", "du"],
                    WordList::Languages => &["yi", "i", "ni", "u"],
                };
                let stem = endings.iter().find_map(|e| {
                    let stem = all.strip_suffix(e).filter(|s| s.len() >= 3)?;
                    self.names.get(stem)
                })?;
                Some((stem.clone(), n, true))
            })
    }
}

/// Parts of a sentence between commas and the like.
fn segments(tokens: &[Token]) -> Vec<&[Token]> {
    let mut all = vec![];
    let mut from = 0;
    for i in 1..=tokens.len() {
        if i == tokens.len() || tokens[i].is_apart() {
            if i > from {
                all.push(&tokens[from..i]);
            }
            from = i;
        }
    }
    all
}

#[derive(Clone, Copy, PartialEq)]
enum How {
    /// The sentence begins with the name.
    Named,
    /// "She is …"
    Pronoun,
    /// "Human, 46, farmer"
    Bare,
}

impl Known<'_> {
    /// After "Race:", "Diller:" and the like: what it is called, with the name as it was
    /// typed if it is new.
    fn labelled(&self, tokens: &[Token]) -> Vec<String> {
        let segments = segments(tokens);
        let at = segments.windows(2).position(|pair| {
            let said = joined(pair[0]);
            let gap = &pair[1][0].gap;
            (gap.contains([':', '=', '|']))
                && match self.which {
                    // "Tur" is a tour.
                    WordList::Species => {
                        SPECIES_LABELS.contains(&said.as_str())
                            || pair[0].len() == 1
                                && ["tür", "türü"].contains(&pair[0][0].lower.as_str())
                    }
                    WordList::Languages => LANGUAGE_LABELS.contains(&said.as_str()),
                }
        });
        let Some(at) = at else {
            return vec![];
        };
        let values = &segments[at + 1..];
        // A row of a table can be its head: "Race | Age".
        let in_table = values[0][0].gap.contains('|');
        let mut found = vec![];
        let mut aside = false;
        for (i, value) in values.iter().enumerate() {
            let gap = &value[0].gap;
            aside = gap.rfind('(') > gap.rfind(')') || aside && !gap.contains(')');
            let next_is_label = values
                .get(i + 1)
                .is_some_and(|n| n[0].gap.contains([':', '=']));
            if i > 0 && (next_is_label || gap.contains('|') || self.which == WordList::Species) {
                break;
            }
            if aside {
                continue;
            }
            for one in value.split(|t| t.is(&["and", "ve", "or"])) {
                let one = &one[one
                    .iter()
                    .take_while(|t| match self.which {
                        WordList::Species => t.is(&AROUND),
                        WordList::Languages => t.is(&["a", "the", "fluent", "native", "some"]),
                    })
                    .count()..];
                if one.is_empty() {
                    continue;
                }
                let known = (0..one.len()).find_map(|i| self.at(&one[i..]));
                let (most, never): (_, &[&str]) = match self.which {
                    WordList::Species => (3, &NO_SPECIES),
                    WordList::Languages => (2, &NO_LANGUAGE),
                };
                let typed = || {
                    let fits = !in_table
                        && one.len() <= most
                        && one[0].raw.starts_with(char::is_uppercase)
                        && !one.iter().any(|t| t.is_number() || t.is(never));
                    let mut name = String::new();
                    for (i, t) in one.iter().enumerate() {
                        name += if i == 0 { "" } else { &t.gap };
                        name += &t.raw;
                    }
                    fits.then(|| clean(&name))
                };
                found.extend(known.map(|(name, ..)| name).or_else(typed));
            }
        }
        if self.which == WordList::Species {
            found.truncate(1);
        }
        found
    }

    /// The species of who the sentence is about, from the first word after the name.
    fn species(&self, tokens: &[Token], how: How, begins_line: bool) -> Option<String> {
        self.is_one(tokens, how, begins_line)
            .or_else(|| self.described(tokens, how))
    }

    /// Whether what follows leaves it to be said of the character, and not of "orc hunters".
    fn ends_well(&self, after: &[Token]) -> bool {
        // "An elf and a dwarf came in"
        let and = |t: &Token| t.is(&["and", "ve", "ile", "or"]);
        if after.first().is_some_and(and)
            && (1..after.len().min(4)).any(|i| self.at(&after[i..]).is_some())
        {
            return false;
        }
        let next = after
            .iter()
            .position(|t| t.is_apart() || !(t.is(&AROUND) || t.is(&TRADES) || t.is_number()));
        next.is_none_or(|i| after[i].is_apart() || after[i].is(&GOES_ON))
    }

    /// "She was a very old elf", "A quiet, tall human woman", "yaşlı bir cüce".
    fn is_one(&self, tokens: &[Token], how: How, begins_line: bool) -> Option<String> {
        let first = tokens.first()?;
        let mut from = 0;
        let is =
            first.is(&IS) && (first.plain.len() > 2 || first.plain == "is" || how == How::Pronoun);
        if is && how != How::Bare {
            from = 1;
        }
        let mut article = false;
        for (i, t) in tokens.iter().enumerate().skip(from).take(8) {
            if let Some((name, n, ending)) = self.at(&tokens[i..]) {
                let after = &tokens[i + n..];
                let turkish = article && tokens[from..i].iter().any(|t| t.plain == "bir")
                    || after
                        .first()
                        .is_some_and(|t| t.plain == "bir" && !t.is_apart())
                    || ending;
                let close = tokens[from..i].iter().all(|t| t.is(&SINCE_WHEN));
                let fits = match how {
                    _ if turkish => how != How::Bare || begins_line,
                    How::Bare => begins_line && (article || tokens[0].is(&AROUND)),
                    // "She was reborn" says something else.
                    _ => from == 1 && (article || close && t.plain != "reborn"),
                };
                return (fits && (ending || self.ends_well(after))).then_some(name);
            }
            article |= t.is(&["a", "an", "the", "bir"]);
            let other = t.link.is_some() || t.is(&ELSEWHERE) || t.is(&FAMILY);
            if other || t.gap.contains([':', '|', '(', '"', '“', '/']) && i > 0 {
                return None;
            }
        }
        None
    }

    /// "Human, 46, farmer"
    fn described(&self, tokens: &[Token], how: How) -> Option<String> {
        if how == How::Pronoun || how == How::Named && !tokens.first()?.is_apart() {
            return None;
        }
        let segments = segments(tokens);
        let species = |segment: &[Token]| {
            let around = segment
                .iter()
                .take_while(|t| t.is(&AROUND) || t.is_number())
                .count();
            let (name, n, _) = self.at(&segment[around..])?;
            self.ends_well(&segment[around + n..]).then_some(name)
        };
        for (i, segment) in segments.iter().enumerate().take(4) {
            if i > 0 && segment[0].gap.contains([':', '=']) {
                return None;
            }
            if let Some(name) = species(segment) {
                // "Elves, orcs" and "Human, Elf" are no description.
                let more = segments.get(i + 1).and_then(|s| species(s));
                return more.is_none_or(|m| m == name).then_some(name);
            }
            let other = |t: &Token| t.link.is_some() || t.is(&FAMILY) || t.is(&ELSEWHERE);
            if segment.len() > 4 || segment.iter().any(other) {
                return None;
            }
        }
        None
    }

    /// "… speaks Elvish and a little Draconic", "… Elfçe ve Ejderce biliyor".
    fn spoken(&self, tokens: &[Token], how: How) -> Vec<String> {
        let other = |t: &Token| t.link.is_some() || t.is(&FAMILY) || t.is(&["who", "which"]);
        let Some(verb) = tokens.iter().enumerate().position(|(i, t)| {
            t.is(&SPEAKS)
                || t.is(&SPEAKS_TURKISH)
                || t.plain == "fluent" && tokens.get(i + 1).is_some_and(|n| n.plain == "in")
                || t.is(&["knows", "knew"])
        }) else {
            return vec![];
        };
        let before = &tokens[..verb];
        if before.iter().any(other) {
            return vec![];
        }
        if tokens[verb].is(&SPEAKS_TURKISH) {
            let mut i = 0;
            let mut found = vec![];
            while i < before.len() {
                if let Some((name, n, _)) = self.at(&before[i..]) {
                    found.push(name);
                    i += n;
                } else if before[i].is(&HOW_WELL) || found.is_empty() && i == 0 {
                    i += 1;
                } else {
                    return vec![];
                }
            }
            return found;
        }
        let no = ["not", "t", "never", "longer", "cannot", "nobody", "rarely"];
        if before.iter().rev().take(4).any(|t| t.is(&no)) {
            return vec![];
        }
        // "The guards speak Elvish": the verb must be that of who the sentence is about.
        let near = [
            "can", "also", "still", "fluently", "could", "is", "was", "and", "only", "both",
            "even", "he", "she", "they",
        ];
        let own = before.last().is_none_or(|t| t.is(&near)) || tokens[verb].is_apart() && verb > 0;
        if !own || how == How::Bare && before.last().is_some_and(|t| t.is(&["is", "was"])) {
            return vec![];
        }
        let mut i = verb + 1;
        let mut found = vec![];
        while i < tokens.len() {
            if let Some((name, n, _)) = self.at(&tokens[i..]) {
                i += n;
                // "understands goblin traps" is no language.
                let goes_on = |t: &Token| {
                    t.is_apart()
                        || t.is(&HOW_WELL)
                        || t.is(&GOES_ON)
                        || t.is(&["because", "though", "to"])
                };
                if !tokens.get(i).is_none_or(goes_on) {
                    break;
                }
                found.push(name);
            } else if tokens[i].is(&HOW_WELL) {
                i += 1;
            } else {
                break;
            }
        }
        found
    }
}

// ---- looking through a world ---------------------------------------------------------------

struct Reader<'a> {
    known: Known<'a>,
    /// The characters by their names. Nothing for a name that two of them have.
    names: &'a HashMap<String, Option<Id>>,
    /// Who is told of, what it is, how sure that is, and the sentence.
    found: Vec<(Id, String, u8, String)>,
}

impl Reader<'_> {
    /// Who has the name that begins here, and how many words it has.
    fn named(&self, tokens: &[Token]) -> Option<(Option<Id>, usize)> {
        if let Some(link) = &tokens.first()?.link {
            let n = tokens.iter().take_while(|t| t.link.as_ref() == Some(link));
            return Some((Some(link.clone()), n.count()));
        }
        let most = tokens.iter().skip(1).take_while(|t| !t.is_apart()).count();
        (1..=(most + 1).min(6)).rev().find_map(|n| {
            let id = self.names.get(&joined(&tokens[..n]))?;
            Some((id.clone(), n))
        })
    }

    /// Who a whole text is about that stands under this heading.
    fn headed(&self, heading: &str) -> Option<Id> {
        let tokens = tokens(heading);
        let (id, n) = self.named(&tokens)?;
        (n == tokens.len()).then_some(id).flatten()
    }

    fn read(&mut self, page: &Id, title: &str, text: &str) {
        let mut page = self.headed(title).unwrap_or_else(|| page.clone());
        let own = page.clone();
        // "Race" as the title of a section, and the species as its text.
        let first = text.trim().lines().next().unwrap_or_default();
        for name in self.known.labelled(&tokens(&format!("{title}: {first}"))) {
            if !title.is_empty() && tokens(title).len() <= 3 {
                self.found.push((page.clone(), name, 0, first.to_string()));
            }
        }
        for line in text.lines() {
            if line.trim_start().starts_with('#') {
                page = self.headed(line).unwrap_or_else(|| own.clone());
                continue;
            }
            self.read_line(&page, line);
        }
    }

    fn read_line(&mut self, page: &Id, line: &str) {
        // Whether the line spoke of somebody else, who can be meant by the next "she".
        let mut of_other = false;
        for (n, sentence) in in_sentences(line).enumerate() {
            let tokens = tokens(sentence);
            // "Innkeeper: Ada, human, 46"
            let label = tokens.iter().take(4).position(|t| t.gap.contains(':'));
            let named = [Some(0), label].into_iter().flatten().find_map(|i| {
                let (id, n) = self.named(&tokens[i..])?;
                Some((id, i + n))
            });
            let other = |t: &Token| t.link.as_ref().is_some_and(|l| l != page) || t.is(&FAMILY);
            let others = tokens.iter().any(other);
            let (who, from, how) = match named {
                // "Ada's sister", "Ada'nın kardeşi"
                Some((_, end)) if tokens.get(end).is_some_and(Token::after_apostrophe) => {
                    of_other = true;
                    continue;
                }
                Some((Some(id), end)) => (id, end, How::Named),
                Some((None, _)) => {
                    of_other = true;
                    continue;
                }
                None if of_other => continue,
                None if tokens
                    .first()
                    .is_some_and(|t| t.is(&["he", "she", "they", "o"])) =>
                {
                    (page.clone(), 1, How::Pronoun)
                }
                None => (page.clone(), 0, How::Bare),
            };
            of_other |= others || who != *page;
            let rest = &tokens[from..];
            let labelled = match how {
                How::Bare => self.known.labelled(rest),
                _ => vec![],
            };
            let (rank, names) = match self.known.which {
                _ if !labelled.is_empty() => (0, labelled),
                WordList::Species => {
                    let name = self.known.species(rest, how, n == 0);
                    (1, name.into_iter().collect())
                }
                WordList::Languages => (1, self.known.spoken(rest, how)),
            };
            for name in names {
                self.found
                    .push((who.clone(), name, rank, sentence.to_string()));
            }
        }
    }
}

/// How good it is, whether it is the world's own in a campaign, and what is offered.
type Best = ((u8, bool), bool, WordFind);

impl View<'_> {
    /// What the texts tell of characters that is not in the field yet. `ready` are words
    /// that are known beside those of the list. For the owner only.
    pub fn told_words(&self, which: WordList, ready: &[String]) -> Result<WordFinds> {
        let nothing = WordFinds::default();
        if self.viewer() != Viewer::Owner {
            return Ok(nothing);
        }
        let Some((field, listed)) = self.word_list(which)? else {
            return Ok(nothing);
        };
        let person = template_id(self.world(), "character");
        let mut records: HashMap<Id, (String, bool)> = HashMap::new();
        for record in self.records()? {
            if let Body::Record { name, template, .. } = record.body {
                records.insert(record.id, (name, template.as_ref() == Some(&person)));
            }
        }
        let is_character = |id: &Id| records.get(id).is_some_and(|(_, is)| *is);

        // What each has, and which names are known. The spelling of the list comes first.
        let mut has: HashMap<Id, HashSet<String>> = HashMap::new();
        let mut written = vec![];
        for section in self.said_in(&field)? {
            if let Body::Section {
                record,
                content: Content::Text(text),
                ..
            } = section.body
                && !clean(&text).is_empty()
            {
                has.entry(record).or_default().insert(key(&clean(&text)));
                written.push(clean(&text));
            }
        }
        written.sort();
        let never: &[&str] = &NO_SPECIES;
        written.retain(|w| !never.contains(&key(w).as_str()));
        let more = match which {
            WordList::Species => MORE_SPECIES.map(String::from).to_vec(),
            WordList::Languages => vec![],
        };
        let mut known: HashMap<String, String> = HashMap::new();
        for name in listed.iter().chain(&written).chain(ready).chain(&more) {
            known.entry(key(name)).or_insert_with(|| name.clone());
        }
        known.remove("");
        let turkish: &[(&str, &str)] = match which {
            WordList::Species => &TURKISH_SPECIES,
            WordList::Languages => &TURKISH_LANGUAGES,
        };
        for (word, name) in turkish {
            let found = known.get(&key(name)).cloned();
            let name = found.unwrap_or_else(|| (*name).into());
            known.entry(key(word)).or_insert(name);
        }

        let mut names: HashMap<String, Option<Id>> = HashMap::new();
        let mut call = |name: &str, id: &Id| {
            let name = joined(&tokens(name));
            if name.is_empty() || known.contains_key(&name) {
                return;
            }
            let one = names.entry(name).or_insert_with(|| Some(id.clone()));
            if one.as_ref() != Some(id) {
                *one = None;
            }
        };
        for (id, (name, _)) in &records {
            call(name, id);
        }
        for name in self.shown(self.store.all("name")?)? {
            if let Body::Name { record, name, .. } = &name.body
                && records.contains_key(record)
            {
                call(name, record);
            }
        }

        // The better ones come first: what a label says, then the character's own page.
        let mut best: HashMap<(Id, String), Best> = HashMap::new();
        let on_list: HashSet<String> = listed.iter().map(|l| key(l)).collect();
        let mut sections = self.store.all("section")?;
        sections.retain(|s| {
            matches!(&s.body, Body::Section { record, field: of, content: Content::Text(text), .. }
                if of.as_ref() != Some(&field) && !text.trim().is_empty() && records.contains_key(record))
        });
        for section in self.shown(sections)? {
            let of_world = self.is_of_world(&section);
            let Body::Section {
                record,
                title,
                content: Content::Text(text),
                truth: Truth::True,
                believed_by,
                period: Period { to: None, .. },
                ..
            } = section.body
            else {
                continue;
            };
            if !believed_by.is_empty() {
                continue;
            }
            let mut reader = Reader {
                known: Known {
                    which,
                    names: &known,
                },
                names: &names,
                found: vec![],
            };
            reader.read(&record, &title, &text);
            for (id, word, rank, sentence) in reader.found {
                let has = has.get(&id);
                let known = match which {
                    WordList::Species => has.is_some(),
                    WordList::Languages => has.is_some_and(|h| h.contains(&key(&word))),
                };
                if known || !is_character(&id) {
                    continue;
                }
                let named = |id: &Id| Named {
                    id: id.clone(),
                    name: records[id].0.clone(),
                };
                let elsewhere = id != record;
                let of = match which {
                    WordList::Species => String::new(),
                    WordList::Languages => key(&word),
                };
                let rank = (rank, elsewhere);
                let place = (id.clone(), of);
                if best.get(&place).is_some_and(|(known, ..)| *known <= rank) {
                    continue;
                }
                let find = WordFind {
                    record: named(&id),
                    listed: on_list.contains(&key(&word)),
                    word,
                    passage: passage(&sentence),
                    read_in: elsewhere.then(|| named(&record)),
                };
                best.insert(place, (rank, of_world, find));
            }
        }
        let in_world = best.values().filter(|(_, of_world, _)| *of_world).count();
        let mut offers: Vec<WordFind> = best
            .into_values()
            .filter(|(_, of_world, _)| !of_world)
            .map(|(.., find)| find)
            .collect();
        offers.sort_by_cached_key(|o| (order(&o.record.name), o.record.id.clone(), order(&o.word)));
        Ok(WordFinds { offers, in_world })
    }
}

impl Store {
    /// Writes what the user approved, and puts on the list what is new there. A character
    /// that has a species by now keeps it. Answers how many were written.
    pub fn write_found_words(
        &mut self,
        scope: Scope,
        which: WordList,
        approved: &[(Id, String)],
    ) -> Result<usize> {
        self.atomically(|s| {
            let mut written = 0;
            for (record, word) in approved {
                let word = clean(word);
                written += match which {
                    _ if word.is_empty() => 0,
                    WordList::Languages => s.add_languages(scope, record, &[word])?,
                    WordList::Species => usize::from(s.give_species(scope, record, word)?),
                };
            }
            Ok(written)
        })
    }

    fn give_species(&mut self, scope: Scope, record: &str, word: String) -> Result<bool> {
        let (field, listed, empty) = {
            let view = self.view(scope, Viewer::Owner)?;
            view.need(record)?;
            let (field, listed) = view
                .word_list(WordList::Species)?
                .ok_or_else(|| Error::NotFound("the field for the species".into()))?;
            let mut empty = None;
            for section in view.parts("section", record)? {
                if let Body::Section {
                    field: Some(of),
                    content: Content::Text(text),
                    ..
                } = &section.body
                    && *of == field
                {
                    if !clean(text).is_empty() {
                        return Ok(false);
                    }
                    empty = Some(section);
                }
            }
            (field, listed, empty)
        };
        let on_list = listed.into_iter().find(|l| key(l) == key(&word));
        if on_list.is_none() {
            self.write_list(&field, std::slice::from_ref(&word), &[])?;
        }
        let said = Content::Text(on_list.unwrap_or(word));
        if let Some(section) = empty {
            let mut new = section.body.clone();
            if let Body::Section { content, .. } = &mut new {
                *content = said;
            }
            self.edit(scope, &section.id, &section.body, &new)?;
        } else {
            let mut body = new_section(record, "", said);
            if let Body::Section { field: of, .. } = &mut body {
                *of = Some(field);
            }
            self.create(scope, body, false)?;
        }
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(which: WordList, line: &str) -> String {
        let species = [
            "Human", "Elf", "Dwarf", "Orc", "Half-Elf", "Halfling", "Reborn", "Tortle",
        ];
        let languages = [
            "Common",
            "Elvish",
            "Draconic",
            "Giant",
            "Goblin",
            "Celestial",
        ];
        let (words, turkish): (&[&str], &[(&str, &str)]) = match which {
            WordList::Species => (&species, &TURKISH_SPECIES),
            WordList::Languages => (&languages, &TURKISH_LANGUAGES),
        };
        let mut known: HashMap<_, _> = words.iter().map(|w| (key(w), w.to_string())).collect();
        known.extend(turkish.iter().map(|(w, name)| (key(w), name.to_string())));
        let names = [("adareed", "ada"), ("borkan", "borkan")];
        let names = names.map(|(n, id)| (n.to_string(), Some(id.to_string())));
        let mut reader = Reader {
            known: Known {
                which,
                names: &known,
            },
            names: &names.into(),
            found: vec![],
        };
        reader.read(&"page".into(), "", line);
        let found = reader.found.iter().map(|(id, word, ..)| match id.as_str() {
            "page" => word.clone(),
            other => format!("{other}: {word}"),
        });
        found.collect::<Vec<_>>().join(", ")
    }

    #[test]
    fn a_species_counts_only_if_it_is_that_of_the_character() {
        let mut wrong = vec![];
        for (line, species) in [
            ("Human, 46, farmer", "Human"),
            ("Female half elf ranger, 120.", "Half-Elf"),
            ("Captain, human, 46", "Human"),
            ("**Race:** Elf", "Elf"),
            ("Age: 30, Race: Skarling (northern)", "Skarling"),
            ("Irk: Cüce", "Dwarf"),
            ("| Race | Elf |", "Elf"),
            (
                "She is a very old and wise tortle who leads the order.",
                "Tortle",
            ),
            ("He's an elf.", "Elf"),
            ("He was once human.", "Human"),
            (
                "A handsome, soft-spoken human man in his 30s, head of the guild",
                "Human",
            ),
            (
                "Very wise and old tortle who is head of the school",
                "Tortle",
            ),
            ("Yaşlı bir cüce.", "Dwarf"),
            ("O bir elftir", "Elf"),
            ("İnsan bir kadın, 30 yaşında", "Human"),
            ("Ada Reed is an elf.", "ada: Elf"),
            ("- Ada Reed (human, 46)", "ada: Human"),
            ("[Ada](record:ada), yarı elf, demirci", "ada: Half-Elf"),
            ("Innkeeper: Ada Reed, a human woman", "ada: Human"),
            (
                "Innkeeper: Ada Reed, a half-elf woman who laughs a lot.",
                "ada: Half-Elf",
            ),
            ("Ada Reed, human and elf friends", ""),
            ("| Ada Reed | Human | 46 |", "ada: Human"),
            ("## Borkan\nDwarf, 200", "borkan: Dwarf"),
            // Of somebody or something else.
            ("Was killed by an orc.", ""),
            ("She was killed by an orc.", ""),
            ("She is a famous orc hunter.", ""),
            ("He is not a human.", ""),
            ("He is in love with an elf.", ""),
            ("He was reborn in 240.", ""),
            ("Her brother is an elf.", ""),
            ("Ada Reed's sister is an elf. She is a human.", ""),
            ("Ada Reed came here. She is an elf.", ""),
            ("Father: human, farmer", ""),
            ("Enemies: orc, elf", ""),
            ("Human, Elf, Dwarf", ""),
            ("| Race | Age |", ""),
            ("Race: unknown", ""),
            ("Bir elf tarafından öldürüldü", ""),
            ("Bir ork köyünde yaşıyor", ""),
            ("Bir elf ve bir cüce içeri girdi", ""),
            ("The human kingdom lies in the north", ""),
        ] {
            let got = read(WordList::Species, line);
            if got != species {
                wrong.push(format!("{line}: {got}"));
            }
        }
        assert!(wrong.is_empty(), "{wrong:#?}");
    }

    #[test]
    fn a_language_counts_only_if_the_character_knows_it() {
        let mut wrong = vec![];
        for (line, languages) in [
            (
                "Languages: Common, Elvish (poorly) and Old Reed",
                "Common, Elvish, Old Reed",
            ),
            ("Bildiği diller: Ortak Dil, Ejderce", "Common, Draconic"),
            ("Speaks Common and a little Draconic.", "Common, Draconic"),
            ("She speaks Elvish fluently, but hates it", "Elvish"),
            ("Human, 46, speaks Giant", "Giant"),
            ("He is fluent in Draconic.", "Draconic"),
            ("Elfçe ve Ejderce biliyor", "Elvish, Draconic"),
            ("O, Draconic dilini akıcı konuşur", "Draconic"),
            ("Ada Reed can speak Goblin", "ada: Goblin"),
            ("Languages: none", ""),
            ("He does not speak Elvish", ""),
            ("She cannot speak Elvish", ""),
            ("Her brother speaks Elvish", ""),
            ("The guards speak Elvish", ""),
            ("He understands goblin traps", ""),
            ("She speaks in metaphors", ""),
            ("A celestial being speaks to her", ""),
            ("He speaks to the giant", ""),
            ("Elfçe bilmiyor", ""),
            ("Elfçe konuşabilen insanlar azdı", ""),
        ] {
            let got = read(WordList::Languages, line);
            if got != languages {
                wrong.push(format!("{line}: {got}"));
            }
        }
        assert!(wrong.is_empty(), "{wrong:#?}");
    }
}
