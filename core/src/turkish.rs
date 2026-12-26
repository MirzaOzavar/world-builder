//! Turkish letters and word endings, for search.
//!
//! Words are compared in a plain form: lower case, without accents, and with
//! I, İ, ı and i treated as one letter. So SAVAŞ, savaş and savas are equal,
//! and names typed on an English keyboard are found.
//!
//! Endings are handled by listing every way a word could be a shorter word plus
//! a valid chain of noun endings, instead of guessing one root. Real and
//! invented names work alike, because no dictionary is needed.

use std::collections::BTreeSet;
use unicode_normalization::UnicodeNormalization;
use unicode_normalization::char::is_combining_mark;

/// The plain form of a text. Mac file names and some editors store ş as s plus
/// a separate mark; those come out the same.
pub fn plain(text: &str) -> String {
    text.nfkd()
        .filter(|c| !is_combining_mark(*c))
        .flat_map(char::to_lowercase)
        .filter(|c| !is_combining_mark(*c))
        .map(|c| if c == 'ı' { 'i' } else { c })
        .collect()
}

/// Lower case by Turkish rules, keeping the letters apart.
pub fn lower(text: &str) -> String {
    text.nfc()
        .flat_map(|c| match c {
            'I' => vec!['ı'],
            'İ' => vec!['i'],
            c => c.to_lowercase().collect(),
        })
        .collect()
}

/// Words of a text as they are written. An ending after an apostrophe is left
/// out: "Vadi'nin" gives "Vadi".
pub fn split(text: &str) -> Vec<&str> {
    let mut words = vec![];
    for chunk in
        text.split(|c: char| !(c.is_alphanumeric() || is_combining_mark(c) || apostrophe(c)))
    {
        for (i, part) in chunk
            .split(apostrophe)
            .filter(|p| !p.is_empty())
            .enumerate()
        {
            let p = plain(part);
            if i == 0 || !(p == "s" || is_ending(&p)) {
                words.push(part);
            }
        }
    }
    words
}

fn apostrophe(c: char) -> bool {
    matches!(c, '\'' | '’' | '‘' | 'ʼ' | '`' | '´')
}

/// Words of a text in plain form.
pub fn words(text: &str) -> Vec<String> {
    split(text).into_iter().map(plain).collect()
}

/// Shorter words that `word` (in plain form) could be an inflection of.
pub fn stems(word: &str) -> BTreeSet<String> {
    let mut found = BTreeSet::new();
    if !word.is_ascii() || word.bytes().any(|b| b.is_ascii_digit()) {
        return found;
    }
    // English plurals: dragons, castles
    if word.len() >= 4 && word.ends_with('s') && !word.ends_with("ss") {
        found.insert(word[..word.len() - 1].to_string());
    }
    for cut in 2..word.len() {
        let (stem, ending) = word.split_at(cut);
        let last = stem.as_bytes()[cut - 1];
        if !fits(last, ending) || !is_ending(ending) {
            continue;
        }
        found.insert(stem.to_string());
        if !vowel(ending.as_bytes()[0]) {
            continue;
        }
        // kitap → kitabı, kanat → kanadı, renk → rengi, köpek → köpeği
        let hard = match last {
            b'b' => "p",
            b'd' => "t",
            b'g' => "k",
            _ => "",
        };
        if !hard.is_empty() && cut > 2 {
            found.insert(format!("{}{hard}", &stem[..cut - 1]));
        }
        // şehir → şehri, oğul → oğlu, burun → burnu
        if cut >= 3 && !vowel(last) && !vowel(stem.as_bytes()[cut - 2]) {
            for v in ["i", "u"] {
                found.insert(format!("{}{v}{}", &stem[..cut - 1], last as char));
            }
        }
    }
    found
}

fn vowel(c: u8) -> bool {
    matches!(c, b'a' | b'e' | b'i' | b'o' | b'u')
}

/// Whether an ending can follow a word that ends in this letter.
fn fits(last: u8, ending: &str) -> bool {
    let e = ending.as_bytes();
    if vowel(e[0]) {
        return !vowel(last);
    }
    // Buffer letters and short possessives need a vowel before them.
    let needs_vowel = match e[0] {
        b'm' | b'n' | b'y' => true,
        b's' => !(ending.starts_with("siz") || ending.starts_with("suz")),
        _ => false,
    };
    !needs_vowel || vowel(last)
}

/// Endings in the order they can follow each other. `I` stands for i or u, `A`
/// for a or e, `D` for d or t. Each group may be skipped.
const ENDINGS: [&[&str]; 6] = [
    &[
        "lI", "sIz", "lIk", "lIg", "cI", "lIlIk", "lIlIg", "cIlIk", "cIlIg", "sIzlIk", "sIzlIg",
    ],
    &["lAr"],
    &[
        "Im", "m", "In", "n", "I", "sI", "ImIz", "mIz", "InIz", "nIz",
    ],
    &[
        "I", "yI", "nI", "A", "yA", "nA", "DA", "nDA", "DAn", "nDAn", "In", "nIn", "lA", "ylA",
        "cA", "ncA",
    ],
    &[
        "ki", "kiler", "kilerin", "kinin", "kini", "kine", "kinde", "kinden",
    ],
    &["DIr", "DI", "yDI", "ymIs", "DIlAr", "ydIlAr", "sA", "ysA"],
];

pub(crate) fn is_ending(text: &str) -> bool {
    text.len() <= 16 && matches_from(text.as_bytes(), 0)
}

fn matches_from(rest: &[u8], group: usize) -> bool {
    rest.is_empty()
        || (group < ENDINGS.len()
            && (matches_from(rest, group + 1)
                || ENDINGS[group].iter().any(|e| {
                    starts_with(rest, e.as_bytes()) && matches_from(&rest[e.len()..], group + 1)
                })))
}

fn starts_with(text: &[u8], pattern: &[u8]) -> bool {
    text.len() >= pattern.len()
        && pattern.iter().zip(text).all(|(p, c)| match p {
            b'I' => matches!(c, b'i' | b'u'),
            b'A' => matches!(c, b'a' | b'e'),
            b'D' => matches!(c, b'd' | b't'),
            p => p == c,
        })
}

/// Turkish alphabetical order: ç after c, ı before i. Other letters come after
/// their nearest relative, signs and digits first.
pub fn order(text: &str) -> Vec<u32> {
    const ALPHABET: &str = "abcçdefgğhıijklmnoöpqrsştuüvwxyz";
    let place = |c: char| {
        ALPHABET
            .chars()
            .position(|a| a == c)
            .map(|p| 10_000 + 10 * p as u32)
    };
    lower(text)
        .chars()
        .map(|c| {
            place(c)
                .or_else(|| {
                    let simple = c.nfkd().next()?;
                    place(simple).map(|p| p + 5)
                })
                .unwrap_or(if c.is_alphabetic() {
                    20_000 + c as u32
                } else {
                    (c as u32).min(9_999)
                })
        })
        .collect()
}
