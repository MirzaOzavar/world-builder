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
    for text in ["atölye", "atlar", "sinir", "at", "sınır"] {
        let record = s.pc.add_record(&world, "Notes").unwrap();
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
    // One page, however many of its parts have the words.
    assert_eq!(hits.len(), 1);
    assert_eq!((hits[0].place, &hits[0].item), (Place::Name, &None));
    assert!(hits[0].parts.contains(&both));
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
    let parts = |q: &str, v| {
        search(&s, q, Scope::World(&world), v).unwrap()[0]
            .parts
            .len()
    };
    assert_eq!(
        (
            parts("lunara goddess", Viewer::Player),
            parts("lunara mortal", Viewer::Owner)
        ),
        (2, 2)
    );
    // Not even that there is something more.
    let hits = search(&s, "lunara mortal", Scope::World(&world), Viewer::Player).unwrap();
    assert_eq!(hits[0].missing, ["mortal"]);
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

// ---- finding what is meant ---------------------------------------------------------

/// A small invented world.
struct Known {
    s: Setup,
    world: Id,
}

impl Known {
    fn new() -> Known {
        let mut s = setup();
        let world = s.pc.create_world("Sample World").unwrap();
        let mut known = Known { s, world };
        let heron = known.page("The Grey Heron", "A ship with a torn sail.");
        let yelda = known.page("Yelda", "Captain of a ship. Afraid of the storm.");
        let town = known.page("Akçakale", "A harbour town in the north.");
        known.page("Ozalliren", "An old tower.");
        known.page("Kuzey Kapısı", "A gate.");
        known.page("Lonely Hill", "Nobody has linked this to anything.");
        known.link("leads", &yelda, &heron);
        known.link("lives_in", &yelda, &town);
        let characters = category_id(&known.world, "characters");
        let record = yelda;
        known
            .s
            .pc
            .add(Body::Membership {
                record,
                category: characters,
            })
            .unwrap();
        known
    }

    fn page(&mut self, name: &str, text: &str) -> Id {
        let id = self.s.pc.add_record(&self.world, name).unwrap();
        self.s.pc.add_section(&id, "Description", text).unwrap();
        id
    }

    fn link(&mut self, relation: &str, from: &Id, to: &Id) {
        let body = Body::Link {
            from: from.clone(),
            to: to.clone(),
            relation: relation_id(&self.world, relation),
            note: String::new(),
            period: Period::default(),
            visibility: Visibility::Private,
            truth: Truth::default(),
            home: Home::World,
        };
        self.s.pc.add(body).unwrap();
    }

    fn all(&self, place: &str, query: &str) -> Vec<Match> {
        let found = self.s.pc.search(place, Viewer::Owner, query, 50);
        found.unwrap()
    }

    fn find(&self, query: &str) -> Vec<String> {
        let found = self.all(&self.world, query).into_iter();
        found.map(|m| m.name).collect()
    }

    fn first(&self, query: &str) -> String {
        self.find(query).into_iter().next().unwrap_or_default()
    }
}

#[test]
fn the_page_that_is_meant_comes_first() {
    let known = Known::new();
    for (query, name) in [
        // Slips of the hand, also before an ending
        ("akcakle", "Akçakale"),
        ("Akçaklaede", "Akçakale"),
        ("yleda", "Yelda"),
        ("Ozalirren", "Ozalliren"),
        // Parts of names, together or apart
        ("kale", "Akçakale"),
        ("heron", "The Grey Heron"),
        ("akça kale", "Akçakale"),
        ("kuzeykapısı", "Kuzey Kapısı"),
        ("greyheron", "The Grey Heron"),
        // Words in different places of a page
        ("yelda captain", "Yelda"),
        ("yelda description storm", "Yelda"),
        // Questions
        ("Yelda kimdir", "Yelda"),
        ("Akçakale hakkında bilgi", "Akçakale"),
        ("where is the Heron", "The Grey Heron"),
        // By its category, in both languages, and by a link
        ("karakter akçakale", "Yelda"),
        ("characters heron", "Yelda"),
        // A page that is linked to nothing
        ("lonely", "Lonely Hill"),
        ("nobody", "Lonely Hill"),
    ] {
        assert_eq!(known.first(query), name, "{query}");
    }
}

#[test]
fn what_is_linked_comes_after_what_has_the_words() {
    let known = Known::new();
    let found = known.all(&known.world, "heron");
    let short: Vec<_> = found.iter().map(|m| (m.name.as_str(), m.place)).collect();
    assert_eq!(
        short,
        [("The Grey Heron", Place::Name), ("Yelda", Place::Through)]
    );
    assert_eq!(found[1].through, [Through::Linked("The Grey Heron".into())]);
    // By a type of link
    let found = known.all(&known.world, "leads");
    assert_eq!(
        found[0].through,
        [Through::Says("leads The Grey Heron".into())]
    );
}

#[test]
fn it_is_told_which_words_were_found_and_which_were_not() {
    let known = Known::new();
    let found = known.all(&known.world, "gemi storm");
    assert_eq!(
        (found[0].name.as_str(), &found[0].missing),
        ("Yelda", &vec!["gemi".to_string()])
    );
    assert_eq!(
        (found[0].title.as_str(), &found[0].words),
        ("Description", &vec!["storm".to_string()])
    );
    assert!(known.find("zeppelin").is_empty());
}

#[test]
fn what_has_no_page_is_found_too() {
    let mut known = Known::new();
    let world = known.world.clone();
    let campaign = known
        .s
        .pc
        .create_campaign(&world, "Winter Nights", CampaignMode::KeepDifferences)
        .unwrap();
    known
        .s
        .pc
        .add(Body::Combat {
            campaign: campaign.clone(),
            name: "Combat 1".into(),
            position: 0,
            round: 0,
            turn: None,
        })
        .unwrap();
    known
        .s
        .pc
        .add(Body::Creature {
            world: world.clone(),
            name: "Mist Hound".into(),
            about: "Medium beast".into(),
            armor: None,
            hp: None,
            initiative: None,
            challenge: String::new(),
            text: "Howl. Everybody is frightened.".into(),
        })
        .unwrap();
    known
        .s
        .pc
        .add(Body::Note {
            world: Some(world.clone()),
            campaign: None,
            text: "Ask about the lantern".into(),
        })
        .unwrap();
    let own = Body::Record {
        world: world.clone(),
        name: "Hidden Cellar".into(),
        template: None,
        home: Home::World,
        copy_of: None,
        created: 0,
    };
    known
        .s
        .pc
        .create(Scope::Campaign(&campaign), own, true)
        .unwrap();

    let first = |place: &str, query: &str| {
        let found = known.all(place, query).into_iter().next();
        found.map(|m| (m.kind, m.campaign.map(|c| c.name)))
    };
    let winter = || Some("Winter Nights".to_string());
    // From the campaign, and from the world, which tells where it is.
    assert_eq!(first(&campaign, "Combat"), Some((MatchKind::Combat, None)));
    assert_eq!(first(&world, "Combat"), Some((MatchKind::Combat, winter())));
    assert_eq!(first(&campaign, "cellar"), Some((MatchKind::Record, None)));
    assert_eq!(first(&world, "cellar"), Some((MatchKind::Record, winter())));
    assert_eq!(first(&world, "winter"), Some((MatchKind::Campaign, None)));
    assert_eq!(first(&world, "hound"), Some((MatchKind::Creature, None)));
    assert_eq!(
        first(&world, "frightened"),
        Some((MatchKind::Creature, None))
    );
    assert_eq!(first(&world, "lantern"), Some((MatchKind::Note, None)));
    assert_eq!(first(&world, "deities"), Some((MatchKind::Category, None)));
    assert_eq!(first(&world, "combta"), None);
    assert_eq!(first(&campaign, "combta"), Some((MatchKind::Combat, None)));
    // A page of the world is not told of twice.
    assert_eq!(known.find("lonely"), ["Lonely Hill"]);
    // Players find pages only.
    for query in ["Combat", "hound", "lantern", "deities", "cellar", "lonely"] {
        let found = known
            .s
            .pc
            .search(&campaign, Viewer::Player, query, 50)
            .unwrap();
        assert!(found.is_empty(), "{query}");
    }
    // What a deleted campaign has is not found from the world.
    known.s.pc.delete(&campaign).unwrap();
    for query in ["Combat", "cellar", "winter"] {
        assert_eq!(known.find(query), Vec::<String>::new(), "{query}");
    }
}
