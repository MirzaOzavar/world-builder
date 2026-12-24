//! Question 4: Turkish letters and word endings, and who may find what.

mod common;
use common::*;
use world_builder_core::*;

/// Word as the user types it, and a form that occurs in a text.
const SHOULD_FIND: &[(&str, &str)] = &[
    // İ/ı in both directions, capitals, and an English keyboard
    ("ışık", "IŞIK"),
    ("IŞIK", "ışık"),
    ("isik", "Işık"),
    ("İzmir", "izmir"),
    ("izmir", "İZMİR"),
    ("ISPARTA", "ısparta"),
    ("ığdır", "Iğdır"),
    ("KILIÇ", "kılıç"),
    ("kilic", "KILIÇ"),
    ("çağ", "cag"),
    ("gölge", "GÖLGE"),
    ("golge", "Gölge"),
    ("rüzgâr", "rüzgar"),
    // Plain endings
    ("kale", "kaleler"),
    ("kale", "kaleden"),
    ("kale", "kalesinin"),
    ("kale", "kalelerimizdeki"),
    ("orman", "ormanın"),
    ("orman", "ormandaki"),
    ("krallık", "krallıklar"),
    ("ejderha", "ejderhanın"),
    ("deniz", "denizci"),
    ("büyü", "büyücülerin"),
    ("büyü", "büyüsü"),
    ("tanrı", "tanrıların"),
    ("köprü", "köprüyü"),
    ("savaş", "savaşta"),
    ("su", "suyu"),
    ("su", "suların"),
    ("kral", "kraldır"),
    ("kral", "kralın"),
    ("ada", "adaya"),
    ("ordu", "ordusuyla"),
    ("güç", "güçsüz"),
    ("yıldız", "yıldızlardan"),
    ("lonca", "loncasında"),
    ("harita", "haritadaki"),
    // The last consonant softens
    ("kitap", "kitabı"),
    ("kitap", "kitabında"),
    ("renk", "rengi"),
    ("köpek", "köpeği"),
    ("ağaç", "ağacın"),
    ("kanat", "kanadı"),
    ("krallık", "krallığın"),
    ("mezarlık", "mezarlığı"),
    ("kılıç", "kılıcını"),
    ("toprak", "toprağa"),
    ("yurt", "yurdu"),
    // A vowel drops
    ("şehir", "şehrin"),
    ("şehir", "şehri"),
    ("oğul", "oğlu"),
    ("burun", "burnu"),
    ("nehir", "nehre"),
    ("akıl", "aklını"),
    ("isim", "ismi"),
    ("beyin", "beynine"),
    ("boyun", "boynunda"),
    // Typed with an ending, or both have one
    ("kaleler", "kale"),
    ("şehrin", "şehir"),
    ("kitabı", "kitap"),
    ("ormanda", "orman"),
    ("şehirde", "şehrin"),
    ("kitabın", "kitaplar"),
    ("krallığın", "krallıklar"),
    // Names, with straight and curly apostrophes
    ("Vadisu", "Vadisu'nun"),
    ("Vadisu", "Vadisu’da"),
    ("Orhun", "ORHUN'UN"),
    ("Orhun'un", "Orhun"),
    ("Heron", "Heron's"),
    // English
    ("dragon", "dragons"),
    ("castle", "castles"),
];

/// Different words. Finding them is allowed only as a word that starts alike.
const DIFFERENT: &[(&str, &str)] = &[
    ("at", "atölye"),
    ("el", "elma"),
    ("kara", "karargah"),
    ("deniz", "denge"),
    ("yol", "yoldaş"),
    ("göl", "gölge"),
    ("kız", "kızıl"),
    ("taş", "tabak"),
    ("kale", "kalkan"),
    ("orman", "ordu"),
    ("şehir", "şehvet"),
    ("su", "suç"),
    ("kral", "karal"),
    ("ay", "ayna"),
    ("ok", "okul"),
    ("buz", "buzağı"),
];

/// Different words that are also regular inflections: kan-un is "of the blood"
/// and "law". Without a dictionary they cannot be told apart. They are found,
/// but after the word itself.
const AMBIGUOUS: &[(&str, &str)] = &[
    ("kan", "kanun"),
    ("bal", "balta"),
    ("ada", "adam"),
    ("diş", "dişi"),
];

/// Known limits. If one of these starts to pass, move it up.
const KNOWN_MISSES: &[(&str, &str)] = &[
    // Verb stems with other endings share no noun ending.
    ("gitmek", "gidiyor"),
    ("yazmak", "yazdı"),
    ("ölmek", "öldü"),
    // Pronouns are irregular.
    ("ben", "bana"),
    // Typing mistakes are not corrected.
    ("krallık", "karllık"),
];

fn distance(query: &str, text: &str) -> Option<u32> {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let record = s.pc.add_record(&world, "Zz").unwrap();
    s.pc.add_section(&record, "", text).unwrap();
    let hits =
        s.pc.search(query, Scope::World(&world), Viewer::Owner)
            .unwrap();
    hits.first().map(|h| h.distance)
}

#[test]
fn letters_and_endings_are_found() {
    let failed: Vec<_> = SHOULD_FIND
        .iter()
        .filter(|(q, t)| distance(q, t).is_none_or(|d| d > 2))
        .collect();
    assert!(
        failed.is_empty(),
        "{} of {}: {failed:?}",
        failed.len(),
        SHOULD_FIND.len()
    );
}

#[test]
fn different_words_are_not_taken_for_inflections() {
    let failed: Vec<_> = DIFFERENT
        .iter()
        .filter(|(q, t)| distance(q, t).is_some_and(|d| d < 3))
        .collect();
    assert!(
        failed.is_empty(),
        "{} of {}: {failed:?}",
        failed.len(),
        DIFFERENT.len()
    );
}

#[test]
fn ambiguous_words_come_after_the_word_itself() {
    for (q, t) in AMBIGUOUS {
        assert_eq!((distance(q, q), distance(q, t)), (Some(0), Some(1)));
    }
}

#[test]
fn known_misses_are_written_down_correctly() {
    for (q, t) in KNOWN_MISSES {
        assert_eq!(distance(q, t), None, "{q} finds {t} now");
    }
}

#[test]
fn text_from_a_mac_with_separate_accents_is_the_same() {
    // "ş", "ğ" and "İ" written as a letter followed by a mark
    assert!(distance("şimşek", "s\u{327}ims\u{327}ek").is_some());
    assert!(distance("dağ", "dag\u{306}").is_some());
    assert!(distance("izmir", "I\u{307}zmir").is_some());
}

#[test]
fn closest_words_come_first() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let record = s.pc.add_record(&world, "Notes").unwrap();
    for text in ["atölye", "atlar", "sinir", "at", "sınır"] {
        s.pc.add_section(&record, "", text).unwrap();
    }
    let find = |q: &str| -> Vec<String> {
        let hits = s.pc.search(q, Scope::World(&world), Viewer::Owner).unwrap();
        hits.iter().map(|h| h.text.trim().to_string()).collect()
    };
    assert_eq!(find("at"), ["at", "atlar", "atölye"]);
    assert_eq!(find("sınır"), ["sınır", "sinir"]);
    assert_eq!(find("sinir"), ["sinir", "sınır"]);
}

#[test]
fn all_words_must_occur() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let record = s.pc.add_record(&world, "Kuzey Kapısı").unwrap();
    let both =
        s.pc.add_section(&record, "", "Kuzeydeki kalenin kapıları.")
            .unwrap();
    s.pc.add_section(&record, "", "Kuzey rüzgârı.").unwrap();
    let hits =
        s.pc.search("kuzey kapı", Scope::World(&world), Viewer::Owner)
            .unwrap();
    // The name first, then the section with both words.
    assert_eq!(hits.len(), 2);
    assert_eq!((&hits[0].section, &hits[1].section), (&None, &Some(both)));
}

#[test]
fn odd_input_is_harmless() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    s.pc.add_record(&world, "Kale").unwrap();
    for q in [
        "",
        " ",
        "\"",
        "* OR",
        "kale\" OR \"x",
        "(((",
        "'",
        "NEAR(",
        "-",
        "🐉",
    ] {
        s.pc.search(q, Scope::World(&world), Viewer::Owner).unwrap();
    }
}

#[test]
fn hidden_sections_cannot_be_found_by_a_player() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let god = s.pc.add_record(&world, "Lunara").unwrap();
    let open = s.pc.add_section(&god, "", "Goddess of the moon.").unwrap();
    s.pc.set_visibility(&open, Visibility::Open).unwrap();
    s.pc.add_section(&god, "", "Secretly mortal.").unwrap();
    let hidden = s.pc.add_record(&world, "Mortal Enemy").unwrap();
    s.pc.add_section(&hidden, "", "A plan.").unwrap();
    let count = |q: &str, v| s.pc.search(q, Scope::World(&world), v).unwrap().len();
    assert_eq!(count("moon", Viewer::Player), 1);
    assert_eq!(count("Lunara", Viewer::Player), 1);
    assert_eq!(count("mortal", Viewer::Owner), 2);
    assert_eq!(count("mortal", Viewer::Player), 0);
}

#[test]
fn a_campaign_finds_its_own_text_instead_of_the_worlds() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    let fate = s.pc.add_section(&king, "", "Sarayda yaşıyor.").unwrap();
    let campaign =
        s.pc.add_campaign(&world, "Main", CampaignMode::KeepDifferences)
            .unwrap();
    s.pc.set_campaign_text(&campaign, &fate, "Mezarda yatıyor.")
        .unwrap();
    let count = |q: &str, scope| s.pc.search(q, scope, Viewer::Owner).unwrap().len();
    assert_eq!(count("mezar", Scope::Campaign(&campaign)), 1);
    assert_eq!(count("saray", Scope::Campaign(&campaign)), 0);
    assert_eq!(count("mezar", Scope::World(&world)), 0);
    assert_eq!(count("saray", Scope::World(&world)), 1);
}

#[test]
fn deleted_records_are_not_found() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    s.pc.add_section(&town, "", "Liman").unwrap();
    s.pc.delete(&town).unwrap();
    assert!(
        s.pc.search("liman", Scope::World(&world), Viewer::Owner)
            .unwrap()
            .is_empty()
    );
    s.pc.restore_from_trash(&town).unwrap();
    assert_eq!(
        s.pc.search("liman", Scope::World(&world), Viewer::Owner)
            .unwrap()
            .len(),
        1
    );
}

#[test]
fn a_link_is_found_by_its_name_only() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let ship = s.pc.add_record(&world, "Heron").unwrap();
    s.pc.add_section(
        &ship,
        "",
        "Sails to [Akçakale](record:abcdef-123) in spring.",
    )
    .unwrap();
    let count = |q: &str| {
        let hits = s.pc.search(q, Scope::World(&world), Viewer::Owner);
        hits.unwrap().len()
    };
    assert_eq!((count("akçakale"), count("spring")), (1, 1));
    assert_eq!((count("abcdef"), count("record")), (0, 0));
}
