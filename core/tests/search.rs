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

fn search(s: &Setup, query: &str, scope: Scope, viewer: Viewer) -> Result<Vec<Hit>> {
    s.pc.view(scope, viewer)?.search(query, 50)
}

fn distance(query: &str, text: &str) -> Option<u32> {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let record = s.pc.add_record(&world, "Zz").unwrap();
    s.pc.add_section(&record, "", text).unwrap();
    let hits = search(&s, query, Scope::World(&world), Viewer::Owner).unwrap();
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
        let hits = search(&s, q, Scope::World(&world), Viewer::Owner).unwrap();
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
    let hits = search(&s, "kuzey kapı", Scope::World(&world), Viewer::Owner).unwrap();
    // The name first, then the section with both words.
    assert_eq!(hits.len(), 2);
    assert_eq!((&hits[0].item, &hits[1].item), (&None, &Some(both)));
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
        search(&s, q, Scope::World(&world), Viewer::Owner).unwrap();
    }
}

#[test]
fn hidden_sections_cannot_be_found_by_a_player() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let god = s.pc.add_record(&world, "Lunara").unwrap();
    let open = s.pc.add_section(&god, "", "Goddess of the moon.").unwrap();
    s.pc.open_up(&open).unwrap();
    s.pc.add_section(&god, "", "Secretly mortal.").unwrap();
    let hidden = s.pc.add_record(&world, "Mortal Enemy").unwrap();
    s.pc.add_section(&hidden, "", "A plan.").unwrap();
    let count = |q: &str, v| search(&s, q, Scope::World(&world), v).unwrap().len();
    assert_eq!(count("moon", Viewer::Player), 1);
    assert_eq!(count("Lunara", Viewer::Player), 1);
    assert_eq!(count("mortal", Viewer::Owner), 2);
    assert_eq!(count("mortal", Viewer::Player), 0);
}

#[test]
fn deleted_records_are_not_found() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    s.pc.add_section(&town, "", "Liman").unwrap();
    s.pc.delete(&town).unwrap();
    assert!(
        search(&s, "liman", Scope::World(&world), Viewer::Owner)
            .unwrap()
            .is_empty()
    );
    s.pc.restore_from_trash(&town).unwrap();
    assert_eq!(
        search(&s, "liman", Scope::World(&world), Viewer::Owner)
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
        let hits = search(&s, q, Scope::World(&world), Viewer::Owner);
        hits.unwrap().len()
    };
    assert_eq!((count("akçakale"), count("spring")), (1, 1));
    assert_eq!((count("abcdef"), count("record")), (0, 0));
}

#[test]
fn a_player_cannot_find_what_only_the_owner_reads() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let god = s.pc.add_record(&world, "Lunara").unwrap();
    let id = s.pc.add_section(&god, "", "Goddess of the moon.").unwrap();
    let mut body = s.pc.get(&id).unwrap().body;
    if let Body::Section {
        visibility,
        believed_by,
        ..
    } = &mut body
    {
        *visibility = Visibility::Open;
        *believed_by = "the deceived priests".into();
    }
    s.pc.put(&id, &body).unwrap();
    let count = |v| {
        search(&s, "priests", Scope::World(&world), v)
            .unwrap()
            .len()
    };
    assert_eq!((count(Viewer::Owner), count(Viewer::Player)), (1, 0));
}

#[test]
fn names_are_offered_while_typing() {
    let mut s = setup();
    let world = s.pc.add_world("Sample World").unwrap();
    let town = s.pc.add_record(&world, "Akçakale").unwrap();
    s.pc.add_section(&town, "", "Akşam pazarı").unwrap();
    s.pass(MINUTE);
    let king = s.pc.add_record(&world, "Orhun").unwrap();
    s.pc.add(Body::Name {
        record: king.clone(),
        name: "Ak Kral".into(),
        note: String::new(),
        period: Period::default(),
        visibility: Visibility::Private,
        home: Home::World,
    })
    .unwrap();
    let view = s.pc.view(Scope::World(&world), Viewer::Owner).unwrap();
    let offered = |typed: &str| -> Vec<Id> {
        let hits = view.suggest(typed, 5).unwrap();
        hits.into_iter().map(|h| h.record).collect()
    };
    assert_eq!(offered("ak"), [king.clone(), town.clone()]);
    assert_eq!(offered("akc"), std::slice::from_ref(&town));
    assert!(offered("pazar").is_empty());
    // Nothing typed yet: what was changed last.
    assert_eq!(offered(""), [king, town]);
}

#[test]
fn a_very_common_word_gives_the_best_results_only() {
    let mut s = setup();
    s.pc.do_not_wait_for_disk().unwrap();
    let world = s.pc.add_world("Sample World").unwrap();
    let kale =
        s.pc.atomically(|store| {
            for i in 0..300 {
                let r = store.add_record(&world, &format!("Record {i}"))?;
                store.add_section(&r, "", "kalenin kalesi")?;
            }
            store.add_record(&world, "Kale")
        })
        .unwrap();
    let hits = search(&s, "kale", Scope::World(&world), Viewer::Owner).unwrap();
    assert_eq!(hits.len(), 50);
    assert_eq!(hits[0].record, kale);
}
