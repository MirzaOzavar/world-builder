//! An invented campaign, "Sönmeyen Fener" in the world Lumira, with the players Boran and
//! Derin. Each of them knows something that the other one does not, and the owner knows
//! much that neither does.

use super::*;
use Audience::{Everyone, Only};

pub struct Lumira {
    pub world: Id,
    pub campaign: Id,
    pub boran: Id,
    pub derin: Id,
    pub harbor: Id,
    pub keeper: Id,
}

const LAND: &[u8] = include_bytes!("../lumira/land.coast");
const REALMS: &[u8] = include_bytes!("../lumira/realms.colors");
pub const MAP: &[u8] = include_bytes!("../lumira/map.webp");
pub const HARBOR: &[u8] = include_bytes!("../lumira/harbor.webp");

/// What only the owner knows, in words that stand nowhere else.
pub const SECRETS: [&str; 20] = [
    "Sis Avcıları",
    "Gri Pelerinli Yol",
    "köz parçası",
    "gizlice yönetir",
    "Kor Tapınağı",
    "Üçüncü Oturum",
    "Kaptan Ruhan",
    "Ejderha Mağarası",
    "Kadim Ejder",
    "Casusun",
    "Sırlar Haritası",
    "İşgal Planı",
    "kaçış tüneli",
    "Batık Gemi",
    "Gizli Örgütler",
    "Lanetli",
    "Yalancı",
    "hancı inanıyor",
    "Pusu",
    "silinmiş",
];
pub const ONLY_BORAN: [&str; 3] = ["Pirinç Anahtar", "ağır bir anahtar", "fener kabartması"];
pub const ONLY_DERIN: [&str; 2] = ["kardeşinden bir mektup", "Mektup"];

/// A file of the application: numbers that only look like one.
fn numbers(s: &Store, n: u8) -> Option<String> {
    Some(s.save_image(&[n; 40]).unwrap())
}

pub fn lumira(s: &mut Store) -> Lumira {
    let world = s.create_world("Lumira").unwrap();
    let mode = CampaignMode::KeepDifferences;
    let campaign = s.create_campaign(&world, "Sönmeyen Fener", mode).unwrap();
    let here = Scope::Campaign(&campaign);
    let page = |s: &mut Store, name: &str, template: Option<&str>| {
        let mut body = record(&world, name);
        if let Body::Record { template: of, .. } = &mut body {
            *of = template.map(|t| template_id(&world, t));
        }
        s.create(here, body, true).unwrap()
    };
    let text = |s: &mut Store, of: &str, title: &str, text: &str, to: &Audience| {
        let id = s.create(here, section(of, title, text), true).unwrap();
        s.show_parts(here, &[(id.clone(), to.clone())]).unwrap();
        id
    };
    let category = |s: &mut Store, record: &str, key: &str| {
        s.set_category(record, &category_id(&campaign, key), true)
            .unwrap();
    };
    let to = |record: &str, words: &str| format!("[{words}](record:{record})");
    let all = Everyone;
    let nobody = Audience::Nobody;

    let boran = page(s, "Boran Taşel", Some("character"));
    let derin = page(s, "Derin Aksu", Some("character"));
    for player in [&boran, &derin] {
        s.add_player(&campaign, player).unwrap();
    }
    let (only_boran, only_derin) = (Only(vec![boran.clone()]), Only(vec![derin.clone()]));

    let hunters = page(s, "Sis Avcıları", Some("organization"));
    text(s, &hunters, "Description", "Pusu kuran bir çete.", &nobody);
    let harbor = page(s, "Kumru Limanı", Some("settlement"));
    category(s, &harbor, "campaign_locations");
    let keeper = page(s, "Toren Askal", Some("character"));
    category(s, &keeper, "characters_npcs");
    let chief = page(s, "Sela Marven", Some("character"));
    category(s, &chief, "characters_npcs");
    let own = s.add_category(here, None, "Gizli Örgütler").unwrap();
    s.set_category(&chief, &own, true).unwrap();

    text(
        s,
        &boran,
        "Description",
        "Az konuşan, sözünü tutan yaşlı bir madenci.",
        &all,
    );
    let about = format!(
        "{} limanında büyüyen genç bir **denizci**.",
        to(&harbor, "Kumru")
    );
    text(s, &derin, "Description", &about, &all);
    let about = "Adanın en büyük limanı.\n\n- Balık\n- Tuz\n- Gemi yapımı";
    text(s, &harbor, "Description", about, &all);
    text(
        s,
        &harbor,
        "Altı",
        "Bir kaçış tüneli feneri limana bağlar.",
        &nobody,
    );
    let about = format!("{} bekçisi. Feneri o yakar.", to(&harbor, "Liman"));
    text(s, &keeper, "Description", &about, &all);
    let about = "Limana giren her gemiyi defterine yazan güler yüzlü bir kadın.";
    text(s, &chief, "Description", about, &all);
    let secret = format!(
        "Aslında {} örgütünü gizlice yönetir.",
        to(&hunters, "Sis Avcıları")
    );
    let secret = text(s, &chief, "Lanetli sır", &secret, &nobody);
    s.set_secret(&campaign, &secret, Audience::Nobody, None)
        .unwrap();

    // What was learned during play, by one or by both.
    let key = page(s, "Pirinç Anahtar", None);
    let about = "Üzerinde fener kabartması olan ağır bir anahtar.";
    text(s, &key, "Description", about, &only_boran);
    text(
        s,
        &key,
        "Ne açar",
        "Kor Tapınağı kapısını, köz parçası orada.",
        &nobody,
    );
    let told = format!("{} bekçiden alındı.", to(&key, "Pirinç Anahtar"));
    s.tell_players(here, &boran, &told, only_boran.clone())
        .unwrap();
    s.tell_players(
        here,
        &derin,
        "Kayıp kardeşinden bir mektup aldı.",
        only_derin,
    )
    .unwrap();
    let both = Only(vec![boran.clone(), derin.clone()]);
    s.tell_players(here, &keeper, "Bir şey saklıyor.", both)
        .unwrap();

    // Other names, a link and a date that say too much.
    let hidden_name = Body::Name {
        record: keeper.clone(),
        name: "Kaptan Ruhan".into(),
        note: "Yalancı".into(),
        period: Period::default(),
        visibility: Visibility::Private,
        home: Home::World,
    };
    s.create(here, hidden_name, true).unwrap();
    let title = Body::Name {
        record: keeper.clone(),
        name: "Fener Bekçisi".into(),
        note: String::new(),
        period: Period::default(),
        visibility: Visibility::Open,
        home: Home::World,
    };
    s.create(here, title, true).unwrap();
    let lives = relation_id(&world, "lives_in");
    let link = |s: &mut Store, from: &str, to: &str, note: &str, open: bool| {
        let id = s.connect(here, from, &lives, to).unwrap();
        let seen = s.get(&id).unwrap().body;
        let mut new = seen.clone();
        if let Body::Link { note: n, .. } = &mut new {
            *n = note.into();
        }
        new.set_visibility(match open {
            true => Visibility::Open,
            false => Visibility::Private,
        });
        s.edit(here, &id, &seen, &new).unwrap();
    };
    link(s, &keeper, &harbor, "çocukluğundan beri", true);
    link(s, &chief, &harbor, "Casusun evi", false);
    // Open itself, but to a page of which the players do not know.
    link(s, &hunters, &harbor, "", true);

    let rumor = text(s, &harbor, "Söylenti", "Gece bir ışık görünür.", &all);
    let seen = s.get(&rumor).unwrap().body;
    let mut new = seen.clone();
    if let Body::Section {
        truth, believed_by, ..
    } = &mut new
    {
        (*truth, *believed_by) = (Truth::False, "hancı inanıyor".into());
    }
    s.edit(here, &rumor, &seen, &new).unwrap();

    let fog = page(s, "Büyük Sis", None);
    category(s, &fog, "campaign_chronicle");
    let event = Body::Event {
        record: fog.clone(),
        when: When {
            words: "256 kışı".into(),
            ..When::default()
        },
        progress: Progress::Happened,
        source: None,
        truth: Truth::True,
        visibility: Visibility::Open,
        home: Home::World,
    };
    s.create(here, event, true).unwrap();

    // The map, with what belongs to it, and another one.
    let image = s.save_image(MAP).unwrap();
    let a_map = |name: &str, open: bool, s: &Store| Body::Map {
        record: harbor.clone(),
        name: name.into(),
        image: image.clone(),
        relief: None,
        coast: open.then(|| s.save_image(LAND).unwrap()),
        size: Some([60_000, 41_000]),
        pin_size: 100,
        styles: None,
        painted: match open {
            true => None,
            false => numbers(s, 7),
        },
        position: 0,
        visibility: match open {
            true => Visibility::Open,
            false => Visibility::Private,
        },
        home: Home::World,
    };
    let map = s.create(here, a_map("Lumira", true, s), true).unwrap();
    let plans = s
        .create(here, a_map("Sırlar Haritası", false, s), true)
        .unwrap();
    let cave = page(s, "Ejderha Mağarası", None);
    text(s, &cave, "Description", "Kadim Ejder uyuyor.", &nobody);
    let pin = |s: &mut Store, on: &str, record: Option<&Id>, title: &str, at: [u32; 2], open| {
        let id = s
            .create(
                here,
                Body::Pin {
                    map: on.into(),
                    record: record.cloned(),
                    title: title.into(),
                    note: String::new(),
                    x: at[0],
                    y: at[1],
                    icon: String::new(),
                    color: String::new(),
                    from_zoom: 0,
                    size: 100,
                    style: None,
                    lettering: None,
                    visibility: Visibility::Private,
                    home: Home::World,
                },
                true,
            )
            .unwrap();
        s.show_parts(here, &[(id.clone(), open)]).unwrap();
        id
    };
    let at_harbor = pin(s, &map, Some(&harbor), "", [756_000, 574_000], Everyone);
    let old_mine = pin(s, &map, None, "Eski Maden", [250_000, 465_000], Everyone);
    let wreck = pin(
        s,
        &map,
        None,
        "Batık Gemi",
        [875_000, 762_000],
        nobody.clone(),
    );
    let at_cave = pin(s, &map, Some(&cave), "", [351_000, 272_000], nobody.clone());
    // Open itself, on a map that is not.
    pin(s, &plans, Some(&cave), "", [500_000, 500_000], Everyone);
    for (to, name) in [
        (&old_mine, "Maden Yolu"),
        (&at_cave, ""),
        (&wreck, "Gri Pelerinli Yol"),
    ] {
        let road = Body::Road {
            map: map.clone(),
            from: at_harbor.clone(),
            to: to.clone(),
            name: name.into(),
            points: vec![[756_000, 574_000], [600_000, 540_000], [250_000, 465_000]],
            joints: None,
            automatic: false,
            style: None,
            visibility: Visibility::Open,
            home: Home::World,
        };
        s.create(here, road, true).unwrap();
    }
    let realms = Body::PoliticalMap {
        map: map.clone(),
        name: "Beylikler".into(),
        colors: Some(s.save_image(REALMS).unwrap()),
        position: 0,
        visibility: Visibility::Open,
        home: Home::World,
    };
    s.create(here, realms, true).unwrap();
    let invasion = Body::PoliticalMap {
        map: map.clone(),
        name: "İşgal Planı".into(),
        colors: numbers(s, 9),
        position: 0,
        visibility: Visibility::Private,
        home: Home::World,
    };
    s.create(here, invasion, true).unwrap();
    s.move_party(&campaign, &map, [836_000, 792_000]).unwrap();

    let image = s.save_image(HARBOR).unwrap();
    for (caption, visibility) in [
        ("Sabah limanı", Visibility::Open),
        ("Casusun penceresi", Visibility::Private),
    ] {
        let picture = Body::Picture {
            record: harbor.clone(),
            image: image.clone(),
            caption: caption.into(),
            position: 0,
            visibility,
            home: Home::World,
        };
        s.create(here, picture, true).unwrap();
    }

    let session = s.create_session(&campaign, "Üçüncü Oturum").unwrap();
    text(s, &session, "Plan", "Pusu limanda başlar.", &nobody);
    let gone = page(s, "silinmiş sayfa", None);
    text(s, &gone, "Description", "silinmiş bir yazı", &all);
    s.delete(&gone).unwrap();
    Lumira {
        world,
        campaign,
        boran,
        derin,
        harbor,
        keeper,
    }
}
