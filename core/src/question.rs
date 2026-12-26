//! The words of a question, in Turkish and English: which ones only ask, and
//! what the others ask for. All are in plain form, as `turkish::plain` gives it.
//! A `*` at the end stands for any ending.

use crate::turkish;

/// Words that only ask, in Turkish.
#[rustfmt::skip]
const TURKISH: &[&str] = &[
    "konu", "konusu", "konusunu", "konuda", "konusunda", "konusundaki", "hakkinda", "hakkindaki", "ilgili", "ile", "ilgi", "dair",
    "bilgi*", "ver", "verir", "verin", "veriniz", "verebilir", "misin", "misiniz", "mi", "mu", "miyim", "miydi", "muydu",
    "bana", "bize", "anlat*", "acikla", "aciklar", "aciklayin", "soyle", "soyler", "soyleyin", "goster*", "getir*", "bul", "cikar",
    "sirala", "listele*", "liste", "listesi", "listesini", "ozet", "ozetle", "ozeti", "ozetini", "kisaca", "detay*", "lutfen",
    "ne", "nedir", "neydi", "neler", "nelerdir", "neyi", "neye", "kim", "kimdir", "kimdi", "kimi", "kime", "kimin", "kimler", "kimlerdir",
    "nasil", "nasildir", "neden", "nicin", "niye", "hangi", "hangisi", "hangileri", "hangisidir", "kac", "kacinci", "tane", "adet",
    "var", "vardir", "varmi", "yok", "ve", "veya", "ya", "da", "de", "ki", "bu", "su", "o", "bir", "biraz", "tum", "butun", "hepsi", "hepsini", "her",
    "sey", "seyi", "seyler", "seyleri", "biliyor", "biliyorsun", "biliyoruz", "musun", "musunuz", "icin", "olan", "olarak", "oldu", "olur", "olmus", "oluyor",
    "yapti", "yapar", "yapiyor", "yapmis", "eder", "etti", "peki", "tamam", "simdi", "acaba", "daha", "en", "gibi", "kadar", "arasinda", "arasindaki", "arasi",
    "dunyada", "dunyadaki", "dunyamda", "dunyamdaki", "istiyorum", "merak", "ediyorum", "ogrenmek", "isterim", "toplam", "mevcut", "adi", "ismi",
    "bahs*", "yaz", "yazar", "yazdir", "adam", "adami", "kadin", "kadini",
    "onun", "onu", "ona", "onlar", "onlarin", "onlari", "onda", "ondan", "onunla", "bunun", "bunu", "buna", "bunlar", "orada", "orasi", "oranin", "kendisi", "sunun",
];

/// The same in English.
#[rustfmt::skip]
const ENGLISH: &[&str] = &[
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "am", "do", "does", "did", "done", "has", "have", "had", "of", "in", "to", "for", "from", "with", "by",
    "about", "regarding", "concerning", "tell", "give", "show", "explain", "describe", "summarize", "summary", "find", "list", "me", "us", "my", "i", "we", "you", "your",
    "what", "whats", "who", "whos", "whom", "whose", "which", "how", "why", "many", "much", "all", "every", "any", "some", "there", "here", "and", "or", "between",
    "know", "known", "information", "info", "details", "please", "can", "could", "would", "will", "want", "learn", "that", "this", "these", "those", "as",
    "happened", "happen", "happens", "so", "then", "ok", "okay", "now", "world", "name", "named", "called", "everything", "anything", "something", "subject", "topic", "man", "woman", "guy",
    "it", "its", "he", "him", "his", "she", "her", "they", "them", "their", "theirs",
];

/// Words that stand for what was talked about before.
#[rustfmt::skip]
const BEFORE: &[&str] = &[
    "onun", "onu", "ona", "onlarin", "onlari", "onda", "ondan", "onunla", "bunun", "bunu", "buna", "orada", "orasi", "oranin", "kendisi", "sunun", "peki",
    "it", "its", "he", "him", "his", "she", "her", "they", "them", "their", "theirs",
];

/// Words that ask for more than a language, but only in one.
const ONLY_TURKISH: &[&str] = &[
    "nerede",
    "nerededir",
    "neresi",
    "nerden",
    "nereli",
    "yasiyor",
    "hayatta",
    "zaman",
];
const ONLY_ENGLISH: &[&str] = &["where", "when", "live", "lives", "member", "alive", "dead"];
const GREETINGS: &[&str] = &[
    "merhaba*",
    "selam*",
    "tesekkur*",
    "sagol*",
    "yardim",
    "hello",
    "hi",
    "hey",
    "thanks",
    "thank",
    "help",
];

const BETWEEN: &[&str] = &["arasinda", "arasindaki", "arasi", "between"];
#[rustfmt::skip]
const LISTS: &[&str] = &[
    "hangi", "hangileri", "kac", "tane", "adet", "listele*", "liste", "listesi", "listesini", "sirala", "tum", "butun", "hepsi", "hepsini", "her", "var", "vardir", "neler", "nelerdir", "kimler", "kimlerdir", "toplam",
    "list", "which", "many", "all", "every", "any", "there",
];
#[rustfmt::skip]
const LAST: &[&str] = &["son", "sonuncu", "gecen", "last", "latest", "previous"];
const SESSION: &[&str] = &["oturum*", "seans*", "session", "sessions"];

/// Something that is often asked about a record, by the keys of what a new world
/// has ready. `words` also fit a title that the user gave a text or a type of link.
pub struct Concept {
    pub words: &'static [&'static str],
    /// The types of links that tell it, and whether only those that point to the
    /// record do, only those that start there, or both.
    pub relations: &'static [(&'static str, Option<bool>)],
    pub fields: &'static [&'static str],
    /// Whether the date of an event tells it.
    pub date: bool,
}

const fn concept(
    words: &'static [&'static str],
    relations: &'static [(&'static str, Option<bool>)],
    fields: &'static [&'static str],
) -> Concept {
    Concept {
        words,
        relations,
        fields,
        date: false,
    }
}

const TO_IT: Option<bool> = Some(true);
const FROM_IT: Option<bool> = Some(false);

#[rustfmt::skip]
const CONCEPTS: &[Concept] = &[
    concept(&["nerede", "neresi*", "nerededir", "nereye", "nereden", "nereli", "konum*", "where", "location", "located", "yeri"],
        &[("located_in", FROM_IT), ("lives_in", FROM_IT), ("happened_in", FROM_IT), ("part_of", FROM_IT)], &["home", "region", "headquarters", "place", "realm"]),
    concept(&["yasiyor", "yasar", "yasadig*", "yasamak*", "oturuyor", "ikamet*", "evi", "live", "lives", "living", "resides", "home"],
        &[("lives_in", None)], &["home", "residents", "realm", "status"]),
    Concept { words: &["zaman", "yil", "yili", "yilda", "yilinda", "when", "date", "year"], relations: &[], fields: &["founded", "holy_days"], date: true },
    Concept { words: &["tarih*", "gecmis*", "history", "past", "backstory"], relations: &[], fields: &["founded"], date: true },
    concept(&["lider*", "onder*", "baskan*", "yonet*", "hukumdar*", "hukmed*", "krali", "kralicesi", "sef", "sefi", "lead", "leads", "leader*", "led", "rule*", "govern*", "king", "queen"],
        &[("leads", None), ("governs", None)], &["leader", "ruler"]),
    concept(&["uye*", "member*", "belong*"], &[("member_of", None)], &["members", "member_of"]),
    concept(&["tapiyor", "tapar", "tapan*", "tapin*", "inanc*", "inaniyor", "inanan*", "worship*", "faith", "believes"],
        &[("worships", None)], &["worshippers"]),
    concept(&["baba*", "anne*", "ebeveyn*", "father", "mother", "parent*"], &[("parent_of", TO_IT)], &[]),
    concept(&["cocuk*", "cocug*", "ogul", "oglu", "ogullari", "kizi", "kizlari", "child", "children", "son", "sons", "daughter*"], &[("parent_of", FROM_IT)], &[]),
    concept(&["kardes*", "abi", "abisi", "abla", "ablasi", "agabey*", "brother*", "sister*", "sibling*"], &[("sibling_of", None)], &[]),
    concept(&["esi", "evli*", "karisi", "kocasi", "wife", "husband", "spouse", "married"], &[("married_to", None)], &[]),
    concept(&["aile*", "akraba*", "soyu", "family", "relatives"], &[("parent_of", None), ("sibling_of", None), ("married_to", None)], &[]),
    concept(&["arkadas*", "dost*", "friend*"], &[("friend_of", None)], &[]),
    concept(&["muttefik*", "muttefig*", "ittifak*", "ally", "allies", "allied"], &[("allied_with", None)], &[]),
    concept(&["dusman*", "hasim*", "hasmi", "enemy", "enemies", "foe*"], &[("enemy_of", None)], &[]),
    concept(&["rakip*", "rakib*", "rival*"], &[("rival_of", None)], &[]),
    concept(&["sahip*", "sahib*", "own", "owns", "owner*", "owned"], &[("owns", None)], &[]),
    concept(&["hizmet*", "serve*"], &[("serves", None)], &[]),
    concept(&["yaratan*", "yaratti", "yaratici*", "kurucu*", "kuran", "kurdu", "create*", "creator*", "made", "founder*", "founded"], &[("created", None)], &["founded"]),
    concept(&["ogretmen*", "hocasi", "hocalari", "ustasi", "teacher*", "mentor*"], &[("teacher_of", TO_IT)], &[]),
    concept(&["ogrenci*", "cirak*", "cirag*", "student*", "apprentice*"], &[("teacher_of", FROM_IT)], &[]),
    Concept { words: &["dogdu", "dogum*", "dogan", "born", "birth*"], relations: &[("born_in", None)], fields: &[], date: true },
    concept(&["katil*", "participant*", "participate*"], &[("took_part_in", None)], &["participants"]),
    concept(&["iceri*", "icinde", "contain*", "consist*"], &[("located_in", TO_IT), ("part_of", TO_IT)], &[]),
    concept(&["turu", "tur", "irk", "irki", "species", "race", "type", "kind"], &[], &["species", "type"]),
    concept(&["durum*", "hayatta", "olu", "alive", "dead", "status"], &[], &["status"]),
    Concept { words: DEATH, relations: &[], fields: &["status"], date: true },
    concept(&["unvan*", "meslek*", "mesleg*", "gorev*", "title*", "occupation", "job", "profession"], &[], &["title_or_occupation"]),
    concept(&["gorunus*", "gorunum*", "gorunuyor", "appearance", "look", "looks"], &[], &["appearance"]),
    concept(&["kisilik*", "kisilig*", "karakteri", "huyu", "personality"], &[], &["personality"]),
    concept(&["amac*", "hedef*", "goal*", "purpose", "aim*"], &[], &["goals", "goal", "purpose"]),
    concept(&["nufus*", "population"], &[], &["population"]),
    concept(&["ticaret*", "kaynak*", "kaynag*", "trade*", "resource*"], &[], &["trade_and_resources"]),
    concept(&["savunma*", "defen*"], &[], &["defenses"]),
    concept(&["merkez*", "karargah*", "headquarter*"], &[], &["headquarters"]),
    concept(&["sembol*", "simge*", "arma", "armasi", "symbol*"], &[], &["symbol"]),
    concept(&["ogreti*", "teaching*"], &[], &["teachings"]),
    concept(&["zorluk*", "zorlug*", "difficulty"], &[], &["difficulty"]),
    concept(&["odul*", "reward*"], &[], &["rewards"]),
    concept(&["sonuc*", "outcome", "result*"], &[], &["outcome"]),
    concept(&["sir", "sirri", "sirlar*", "gizli*", "secret*"], &[], &[]),
];

const DEATH: &[&str] = &[
    "olum", "olumu", "olumun*", "olen", "oldur*", "death", "die", "died", "dies", "killed", "dead",
];

/// Asks for every link of a record.
#[rustfmt::skip]
const LINKS: &[&str] = &["iliski*", "baglanti*", "baglari", "bagi", "relation*", "connection*", "connected", "linked", "links"];

/// What can be listed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Listed {
    /// Records of the first category that is there and holds some, by its key, or of
    /// the ready template with this key.
    Kind(&'static [&'static str], Option<&'static str>),
    Events,
    Sessions,
}

#[rustfmt::skip]
const NOUNS: &[(&[&str], Listed)] = &[
    (&["karakter*", "kisi", "kisiler*", "kahraman*", "insanlar*", "npc", "npcler*", "npcs", "character*", "person", "people", "hero", "heroes"], Listed::Kind(&["characters"], Some("character"))),
    (&["sehir*", "sehri", "kasaba*", "koy", "koyler*", "yerlesim*", "city", "cities", "town*", "village*", "settlement*"], Listed::Kind(&["world_atlas/settlements_locations"], Some("settlement"))),
    (&["krallik*", "krallig*", "ulke*", "devlet*", "imparatorluk*", "imparatorlug*", "ulus*", "kingdom*", "nation*", "country", "countries", "empire*", "realm*"], Listed::Kind(&["nations_politics/nations_sovereignties", "nations_politics"], None)),
    (&["orgut*", "organizasyon*", "lonca*", "tarikat*", "fraksiyon*", "organization*", "organisation*", "guild*", "faction*"], Listed::Kind(&["organizations_factions"], Some("organization"))),
    (&["tanri*", "ilah*", "god", "gods", "goddess*", "deity", "deities"], Listed::Kind(&["beliefs_mythology/deities_divine_entities"], Some("deity"))),
    (&["din", "dinler*", "religion*"], Listed::Kind(&["beliefs_mythology/religions_belief_systems", "beliefs_mythology"], None)),
    (&["tur", "turler*", "irk", "irklar*", "halk", "halklar*", "species", "race*", "peoples"], Listed::Kind(&["species_peoples"], None)),
    (&["yaratik*", "yaratig*", "canavar*", "creature*", "monster*"], Listed::Kind(&["life_ecology"], None)),
    (&["yer", "yerler*", "mekan*", "bolge*", "place*", "location*", "region*"], Listed::Kind(&["world_atlas"], None)),
    (&["savas", "savasl*", "war", "wars"], Listed::Kind(&["history_chronology/major_wars_catastrophes"], None)),
    (&["gorev", "gorevler*", "quest*"], Listed::Kind(&["quests_objectives"], None)),
    (&["olay*", "event*"], Listed::Events),
    (SESSION, Listed::Sessions),
];

/// The words of a question. In plain form some that differ look the same: "öldü"
/// and "oldu", or "iş" and the English "is".
pub fn words(asked: &str) -> Vec<String> {
    let word = |w: &str| {
        let typed = turkish::lower(w);
        if typed.starts_with("öldü") && !typed.starts_with("öldür") || typed.starts_with("ölmü")
        {
            return "olum".into();
        }
        match typed.as_str() {
            "iş" | "işi" => "meslek".into(),
            _ => turkish::plain(w),
        }
    };
    turkish::split(asked).into_iter().map(word).collect()
}

pub fn greets(words: &[String]) -> bool {
    let polite = |w: &String| is_in(w, GREETINGS);
    words.iter().any(polite) && words.iter().all(|w| polite(w) || only_asks(w))
}

/// Whether a word stands for more than one, such as "savaşlar" or "wars".
pub fn is_plural(word: &str) -> bool {
    let many = |end: &str| word.len() > end.len() + 1 && word.contains(end);
    many("lar") || many("ler") || word.ends_with('s')
}

/// Whether a word is one of these, or begins like one that ends in `*`.
pub fn is_in(word: &str, list: &[&str]) -> bool {
    list.iter().any(|w| match w.strip_suffix('*') {
        Some(start) => word.starts_with(start),
        None => *w == word,
    })
}

pub fn only_asks(word: &str) -> bool {
    is_in(word, TURKISH) || is_in(word, ENGLISH)
}

pub fn concepts(word: &str) -> impl Iterator<Item = &'static Concept> {
    CONCEPTS.iter().filter(move |c| is_in(word, c.words))
}

pub fn asks_for_links(word: &str) -> bool {
    is_in(word, LINKS)
}

pub fn noun(word: &str) -> Option<Listed> {
    let found = NOUNS.iter().find(|(words, _)| is_in(word, words));
    found.map(|(_, listed)| *listed)
}

pub fn asks_for_list(words: &[String]) -> bool {
    words.iter().any(|w| is_in(w, LISTS))
}

pub fn asks_between(words: &[String]) -> bool {
    words.iter().any(|w| is_in(w, BETWEEN))
}

pub fn means_the_one_before(words: &[String]) -> bool {
    words.iter().any(|w| is_in(w, BEFORE))
}

/// Which session is meant by "the last session" or "session 5": its number, or
/// nothing for the last.
pub fn session(words: &[String]) -> Option<Option<i64>> {
    let at = words.iter().position(|w| is_in(w, SESSION))?;
    let beside = [at.checked_sub(1), Some(at + 1)];
    let mut beside = beside.into_iter().flatten().filter_map(|n| words.get(n));
    let number = beside.clone().find_map(|w| {
        let digits = w.trim_end_matches(|c: char| !c.is_ascii_digit());
        digits.parse().ok()
    });
    if number.is_some() {
        return Some(number);
    }
    beside.any(|w| is_in(w, LAST)).then_some(None)
}

/// The language of a question: Turkish, English, or not to be told from it.
/// `rest` is the question without the names of records in it.
pub fn is_turkish(rest: &[&str]) -> Option<bool> {
    let words: Vec<String> = rest.iter().map(|w| turkish::plain(w)).collect();
    let count = |list: &[&str]| words.iter().filter(|w| is_in(w, list)).count();
    let turkish = count(TURKISH) + count(ONLY_TURKISH);
    match turkish.cmp(&(count(ENGLISH) + count(ONLY_ENGLISH))) {
        std::cmp::Ordering::Greater => Some(true),
        std::cmp::Ordering::Less => Some(false),
        std::cmp::Ordering::Equal => rest
            .iter()
            .any(|w| w.contains(|c| "çğışöüÇĞİŞÖÜ".contains(c)))
            .then_some(true),
    }
}
