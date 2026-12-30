// What the application knows about the parts of a world: which words say what a
// heading or a line is about, in English and in Turkish.

/** Where records of each kind go: the ready template, and the category of a world and
 * of a campaign. `words` are the headings under which they stand. */
type About = { template?: string; category?: string; campaign?: string; words: string };

const ABOUT = {
  person: {
    template: "character", category: "characters", campaign: "characters_npcs",
    words: "character|characters|npc|npcs|people|heroes|villains|antagonists|protagonists|main characters|side characters|player characters|notable people|important people|important characters|notable figures|important figures|notable npcs|karakterler|karakter|kisiler|kahramanlar|kotuler|onemli kisiler|onemli karakterler|ana karakterler|yan karakterler|oyuncu karakterleri|npcler|npc ler",
  },
  place: {
    template: "settlement", category: "world_atlas/settlements_locations", campaign: "campaign_locations",
    words: "place|places|location|locations|city|cities|town|towns|village|villages|settlement|settlements|cities and towns|towns and cities|cities and settlements|region|regions|province|provinces|points of interest|important places|important locations|notable locations|notable places|dungeons|buildings|castles|yerler|yer|mekanlar|sehirler|kentler|kasabalar|koyler|yerlesimler|sehirler ve kasabalar|bolgeler|eyaletler|onemli yerler|onemli mekanlar|zindanlar|kaleler|binalar",
  },
  nation: {
    category: "nations_politics/nations_sovereignties", campaign: "campaign_locations/nations",
    words: "nation|nations|country|countries|kingdoms|empires|realms|states|nations and politics|ulkeler|devletler|kralliklar|imparatorluklar|uluslar|milletler",
  },
  organization: {
    template: "organization", category: "organizations_factions", campaign: "factions_reputation",
    words: "organization|organizations|organisations|faction|factions|guild|guilds|orders|groups|factions and organizations|organizations and factions|secret societies|houses|noble houses|companies|orgutler|orgut|organizasyonlar|gruplar|loncalar|tarikatlar|topluluklar|hizipler|fraksiyonlar|birlikler|aileler|haneler",
  },
  deity: {
    template: "deity", category: "beliefs_mythology/deities_divine_entities",
    words: "god|gods|deity|deities|pantheon|gods and goddesses|divine beings|tanrilar|tanri|ilahlar|panteon|tanrilar ve tanricalar",
  },
  event: {
    category: "history_chronology", campaign: "campaign_chronicle",
    words: "event|events|history|timeline|chronology|wars|battles|major events|historical events|important events|eras|ages|olaylar|tarih|tarihce|zaman cizelgesi|kronoloji|savaslar|onemli olaylar|tarihi olaylar|caglar|donemler",
  },
  species: {
    category: "species_peoples/species_lineages",
    words: "species|race|races|peoples|ancestries|playable races|races and peoples|species and peoples|irklar|irk|turler|halklar",
  },
  creature: {
    category: "life_ecology",
    words: "creature|creatures|monster|monsters|beasts|bestiary|animals|flora|fauna|flora and fauna|plants|yaratiklar|yaratik|canavarlar|hayvanlar|bitkiler|canlilar",
  },
  item: {
    category: "world_systems_phenomena/special_materials_artifacts", campaign: "campaign_archive/artifacts",
    words: "item|items|artifact|artifacts|artefacts|magic items|relics|weapons|treasures|objects|esyalar|esya|buyulu esyalar|nesneler|kalintilar|eserler|silahlar|hazineler",
  },
  land: {
    category: "geography_environment",
    words: "geography|continents|landmarks|mountains|rivers|seas|oceans|lakes|forests|rivers and lakes|terrain|climate|cografya|kitalar|daglar|nehirler|denizler|goller|ormanlar|iklim",
  },
  magic: {
    category: "world_systems_phenomena",
    words: "magic|magic system|magic systems|schools of magic|spells|powers|natural laws|buyu|buyu sistemi|sihir|buyuler|gucler",
  },
  culture: {
    category: "society_cultures",
    words: "culture|cultures|society|customs|traditions|festivals|holidays|languages|religion|religions|beliefs|kultur|kulturler|toplum|gelenekler|bayramlar|festivaller|diller|din|dinler|inanclar",
  },
  other: { words: "" },
} satisfies Record<string, About>;

export type RecordKind = keyof typeof ABOUT;
export const RECORD_KINDS = Object.keys(ABOUT) as RecordKind[];
export const about = (kind: RecordKind): About => ABOUT[kind];

const BY_WORD = new Map<string, RecordKind>();
for (const kind of RECORD_KINDS) for (const word of ABOUT[kind].words.split("|")) if (word) BY_WORD.set(word, kind);

/** What a heading such as "Characters" or "3. Şehirler" is a list of. The name is
 * already plain. */
export const listed = (plain: string): RecordKind | undefined =>
  BY_WORD.get(plain.replace(/^(?:(?:chapter|part|section|bolum|kisim)\s+)?(?:\d+|[ivx]+)\s+/, "").replace(/^(?:the|list of|major|notable|important|other|onemli|diger)\s+(?=.)/, ""));

const PLURALS = /^(?:characters|npcs|heroes|villains|cities|towns|villages|settlements|locations|gods|deities|pantheon|factions|guilds|organizations|kingdoms|nations|countries|empires|races|monsters|creatures|artifacts|karakterler|karakterleri|sehirler|sehirleri|kasabalar|kasabalari|koyler|koyleri|yerler|yerleri|tanrilar|tanrilari|panteonu|orgutler|orgutleri|loncalar|loncalari|kralliklar|ulkeler|irklar|irklari|yaratiklar|yaratiklari|canavarlar|esyalar|esyalari)$/;
/** What a longer heading such as "Cities of the North" is a list of. */
export function listedIn(plain: string): RecordKind | undefined {
  const all = plain.split(" ");
  const word = all.length < 8 ? all.find((w) => PLURALS.test(w)) : undefined;
  if (!word) return undefined;
  return BY_WORD.get(word) ?? BY_WORD.get(word.replace(/[iu]$/, ""));
}

/** Lists that can also stand inside the page of a place or an organization. */
export const LISTED_INSIDE: ReadonlySet<RecordKind> = new Set(["person", "place", "organization", "deity", "item", "creature"]);

/** Headings that say something about what stands above them. */
const PARTS = new Set(
  ("description|overview|introduction|summary|appearance|looks|physical description|personality|traits|character traits|history|background|backstory|biography|origin|origins|early life|goals|motivation|motivations|goals and motivations|ideals|bonds|flaws|secrets|secret|notes|dm notes|gm notes|relationships|relations|allies|enemies|allies and enemies|family|abilities|powers|skills|powers and abilities|equipment|inventory|possessions|stats|statistics|quotes|trivia|role|status|current status|culture|society|government|politics|economy|trade|resources|trade and resources|geography|climate|religion|military|defenses|defences|population|demographics|law|laws|language|landmarks|districts|structure|hierarchy|ranks|members|leadership|headquarters|symbol|symbols|purpose|activities|methods|teachings|worship|worshippers|domains|holy days|rituals|dogma|tenets|legends|rumors|rumours|plot hooks|hooks|adventure hooks|tactics|habitat|behavior|behaviour|properties|effects|aftermath|consequences|causes|cause|outcome|"
    + "aciklama|tanim|genel bakis|giris|ozet|gorunus|gorunum|dis gorunus|fiziksel ozellikler|kisilik|kisiligi|karakter ozellikleri|ozellikler|ozellikleri|tarih|tarihi|tarihce|gecmis|gecmisi|hikaye|hikayesi|hayati|biyografi|koken|kokeni|amac|amaci|amaclari|hedefler|hedefleri|motivasyon|sirlar|sirlari|sir|notlar|dm notlari|iliskiler|iliskileri|muttefikler|dusmanlar|aile|ailesi|yetenekler|yetenekleri|guclar|gucleri|ekipman|ekipmanlari|esyalari|sozleri|rolu|durumu|kultur|kulturu|toplum|yonetim|yonetimi|siyaset|ekonomi|ekonomisi|ticaret|kaynaklar|cografya|iklim|din|dini|ordu|ordusu|askeri guc|savunma|nufus|nufusu|yasalar|dil|mahalleler|yapi|yapisi|hiyerarsi|rutbeler|uyeler|uyeleri|liderlik|merkez|merkezi|sembol|sembolu|faaliyetler|ogretiler|ogretileri|ibadet|tapinma|alanlar|kutsal gunler|ayinler|efsaneler|soylentiler|dedikodular|gorev fikirleri|taktikler|yasam alani|davranis|etkileri|sonuclar|sonuc|nedenler").split("|"),
);
export const isPart = (plain: string) => PARTS.has(plain.replace(/^\d+\s+/, ""));

// ---- facts, such as "Population: 1,200" ------------------------------------------------------

/** What a fact says: the value of a field, or a link. `back` is a link that comes from
 * the other record: a ruler governs the town. */
type Fact = { field: string; number?: boolean } | { relation: string; back?: boolean };

const FACTS: [words: string, fact: Fact][] = [
  ["species|race|ancestry|irk|irki|tur|turu", { field: "species" }],
  ["status|durum|durumu", { field: "status" }],
  ["title|occupation|title or occupation|profession|job|rank|class|role|unvan|unvani|meslek|meslegi|rutbe|sinif|sinifi|gorevi", { field: "title_or_occupation" }],
  ["appearance|gorunus|gorunusu|dis gorunus", { field: "appearance" }],
  ["personality|kisilik|kisiligi", { field: "personality" }],
  ["goal|goals|motivation|amac|amaci|hedef|hedefi|hedefleri", { field: "goals" }],
  ["type|settlement type|cesit|cesidi|yerlesim turu", { field: "type" }],
  ["population|nufus|nufusu", { field: "population", number: true }],
  ["trade|resources|trade and resources|exports|ticaret|kaynaklar|gecim kaynagi", { field: "trade_and_resources" }],
  ["defenses|defences|savunma|savunmasi", { field: "defenses" }],
  ["purpose|kurulus amaci", { field: "purpose" }],
  ["symbol|holy symbol|sembol|sembolu|simge|simgesi", { field: "symbol" }],
  ["domain|domains|portfolio|alan|alani|alanlari|etki alani", { field: "domains" }],
  ["teachings|dogma|ogreti|ogretisi|ogretileri", { field: "teachings" }],
  ["holy days|holy day|kutsal gunler|kutsal gun", { field: "holy_days" }],
  ["home|lives in|residence|residing in|resides in|yasadigi yer|ikamet|evi|yurdu", { relation: "lives_in" }],
  ["born in|birthplace|place of birth|dogum yeri|dogdugu yer", { relation: "born_in" }],
  ["member of|affiliation|affiliations|faction|organization|guild|uyesi|uyelik|uyesi oldugu|bagli oldugu orgut|orgut|orgutu|lonca|loncasi", { relation: "member_of" }],
  ["located in|location|region|country|nation|kingdom|province|continent|headquarters|base|konum|konumu|bolge|bolgesi|ulke|ulkesi|kita|kitasi|eyalet|bulundugu yer|merkez|merkezi", { relation: "located_in" }],
  ["ruler|rulers|ruled by|governor|mayor|king|queen|lord|lady|baron|duke|emperor|empress|yonetici|yoneticisi|hukumdar|hukumdari|kral|krali|kralice|kralicesi|lordu|valisi|belediye baskani", { relation: "governs", back: true }],
  ["leader|leaders|led by|commander|guildmaster|head|lider|lideri|baskan|baskani|komutan|komutani", { relation: "leads", back: true }],
  ["members|notable members|uyeler|uyeleri|onemli uyeler", { relation: "member_of", back: true }],
  ["residents|notable residents|inhabitants|sakinler|sakinleri", { relation: "lives_in", back: true }],
  ["parents|parent|father|mother|child of|son of|daughter of|anne|annesi|baba|babasi|ebeveyn|ebeveynleri|anne babasi", { relation: "parent_of", back: true }],
  ["children|child|son|sons|daughter|daughters|parent of|cocuk|cocugu|cocuklari|oglu|kizi", { relation: "parent_of" }],
  ["spouse|husband|wife|married to|es|esi|kocasi|karisi|evli", { relation: "married_to" }],
  ["sibling|siblings|brother|brothers|sister|sisters|kardes|kardesi|kardesleri|abisi|ablasi", { relation: "sibling_of" }],
  ["friend|friends|arkadas|arkadasi|arkadaslari|dostlari", { relation: "friend_of" }],
  ["ally|allies|allied with|alliances|muttefik|muttefiki|muttefikler|muttefikleri", { relation: "allied_with" }],
  ["enemy|enemies|enemy of|dusman|dusmani|dusmanlar|dusmanlari", { relation: "enemy_of" }],
  ["rival|rivals|rakip|rakibi|rakipleri", { relation: "rival_of" }],
  ["deity|god|patron deity|worships|faith|tanrisi|taptigi tanri|inanci|inandigi tanri", { relation: "worships" }],
  ["worshippers|worshipers|worshipped by|tapanlar|muritleri", { relation: "worships", back: true }],
  ["serves|works for|hizmet ettigi|efendisi", { relation: "serves" }],
  ["mentor|teacher|master|hocasi|ustasi|ogretmeni", { relation: "teacher_of", back: true }],
  ["student|students|apprentice|ogrencisi|ogrencileri|ciragi", { relation: "teacher_of" }],
  ["owner|owned by|wielder|sahibi", { relation: "owns", back: true }],
  ["owns|possessions|sahip oldugu", { relation: "owns" }],
  ["creator|created by|maker|founder|founded by|yaratan|yaraticisi|kurucusu|kurucu|yapan", { relation: "created", back: true }],
  ["part of|parent organization|parcasi", { relation: "part_of" }],
  ["participants|combatants|katilanlar|taraflar", { relation: "took_part_in", back: true }],
  ["place|yer|yeri|happened in", { relation: "happened_in" }],
];
const BY_LABEL = new Map<string, Fact>();
for (const [words, fact] of FACTS) for (const word of words.split("|")) BY_LABEL.set(word, fact);

export const ALSO_CALLED = /^(also called|also known as|aka|a k a|alias|aliases|other names|other name|nickname|nicknames|diger adlari|diger adi|diger isimleri|lakabi|lakaplari|lakap|takma adi|namidiger)$/;

export const factOf = (plainLabel: string): Fact | undefined => BY_LABEL.get(plainLabel);

/** The fields of the ready templates that a fact can fill. */
const FIELDS: Record<string, string> = {
  character: "species|status|title_or_occupation|appearance|personality|goals",
  settlement: "type|population|trade_and_resources|defenses",
  organization: "type|purpose|symbol",
  deity: "domains|symbol|teachings|holy_days",
};
export const hasField = (template: string | undefined, field: string) => !!template && !!FIELDS[template]?.split("|").includes(field);

/** What the field "status" can hold. */
export const statusOf = (plain: string): string | undefined =>
  /^(alive|living|yasiyor|hayatta|sag)$/.test(plain) ? "Alive" : /^(dead|deceased|olu|oldu|vefat etti)$/.test(plain) ? "Dead" : /^(missing|kayip)$/.test(plain) ? "Missing" : undefined;

// ---- guessing from a name and its first sentences ----------------------------------------------

const IN_NAME: [RegExp, RecordKind][] = [
  [/^(king|queen|prince|princess|lord|lady|sir|dame|captain|governor|professor|sister|brother|father|mother|magister|chief|high priest|high priestess|duke|duchess|baron|baroness|commander|doctor|dr|elder|kral|kralice|prens|prenses|kaptan|komutan|vali|profesor|rahip|rahibe) (?!of )\p{L}+( \p{L}+){0,3}$|^\p{L}+( \p{L}+)? (usta|bey|hanim|hatun|pasa)$/u, "person"],
  [/^(kingdom|empire|republic|duchy|principality|sultanate) of\b|\b(kingdom|empire|republic|duchy|sultanate|kralligi|imparatorlugu|cumhuriyeti|dukaligi|beyligi|sultanligi|hanligi)$/, "nation"],
  [/^(battle|war|siege|fall|treaty|massacre) of\b|\b(war|battle|siege|rebellion|treaty|savasi|muharebesi|kusatmasi|isyani|antlasmasi)$/, "event"],
  [/^(order|guild|brotherhood|sisterhood|house|church|cult|circle) of\b|\b(guild|order|brotherhood|sisterhood|company|clan|cult|church|legion|syndicate|loncasi|tarikati|kardesligi|klani|birligi|sirketi|lejyonu|hanedani)$/, "organization"],
  [/^(mount|lake|river|sea|gulf|cape) |\b(mountains?|hills|river|sea|ocean|lake|forest|woods|desert|swamp|marsh|island|islands|isles|valley|daglari|dagi|nehri|irmagi|denizi|okyanusu|golu|ormani|colu|batakligi|adasi|adalari|vadisi)$/, "land"],
  [/^(city|town|village|port|fort|castle|tower|temple) of\b|\b(city|town|village|keep|castle|fortress|tower|inn|tavern|temple|harbou?r|sehri|kenti|kasabasi|koyu|kalesi|hisari|kulesi|hani|tapinagi|limani)$/, "place"],
  [/^(sword|blade|crown|ring|staff|book|amulet) of\b|\b(sword|blade|crown|amulet|kilici|taci|yuzugu|asasi|kitabi|tilsimi)$/, "item"],
];
const OF = "(?:(?:[\\p{L}'’-]+[ ,]+){0,4})";
/** Whole words, also with letters that `\\b` does not know. */
const words = (all: string) => `(?<!\\p{L})(?:${all})(?!\\p{L})`;
const IN_TEXT: [RegExp, RecordKind][] = [
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:god|goddess|deity)\\b|${words("tanrısı|tanrıçası|tanrısıdır|tanrıçasıdır")}`, "iu"), "deity"],
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:city|town|village|settlement|port|fortress|castle|capital|tavern|inn|temple|hamlet|outpost)\\b|${words("bir (?:şehir|kent|kasaba|köy|kale|liman|han)|(?:şehri|kenti|kasabası|köyü|kalesi|başkenti|limanı)dır|şehridir|kentidir|köyüdür|kalesidir|başkentidir|şehirdir|kenttir|kasabadır|köydür|kaledir")}`, "iu"), "place"],
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:kingdom|empire|nation|republic|country)\\b|${words("krallıktır|imparatorluktur|ülkedir|devlettir|cumhuriyettir")}`, "iu"), "nation"],
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:guild|order|organi[sz]ation|cult|faction|brotherhood|company|secret society)\\b|${words("örgüttür|örgütüdür|loncadır|loncasıdır|tarikattır|topluluktur")}`, "iu"), "organization"],
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:sword|blade|artifact|ring|amulet|crown|relic|weapon|ship|boat)\\b|${words("kılıçtır|eserdir|eşyadır|silahtır")}`, "iu"), "item"],
  [new RegExp(`\\b(?:is|was) (?:a|an|the) ${OF}(?:man|woman|king|queen|prince|princess|knight|wizard|mage|priest|priestess|merchant|soldier|captain|thief|warrior|smith|innkeeper|ruler|leader|human|elf|dwarf|orc|halfling|half-elf|tiefling|gnome)\\b|\\b(?:he|she) (?:is|was|has|had|lives|wants|works)\\b|${words("adam|adamdır|kadın|kadındır|kralı|kralıdır|kraliçesi|prensi|prensesi|şövalye|büyücü|büyücüdür|rahip|tüccar|savaşçı|yaşında|doğmuştur|doğdu|insandır|elftir|cücedir")}`, "iu"), "person"],
];
const IN_LABELS: [RegExp, RecordKind][] = [
  [/^(race|species|class|age|gender|occupation|hair|eyes|height|spouse|irk|irki|sinif|sinifi|yas|yasi|cinsiyet|meslek|meslegi|boy|sac|goz)$/, "person"],
  [/^(population|mayor|ruler|settlement type|nufus|nufusu|valisi|belediye baskani)$/, "place"],
  [/^(domain|domains|worship|worshippers|holy symbol|revered by|alanlari|tapinma|kutsal gunler)$/, "deity"],
  [/^(leader|headquarters|members|founded by|lideri|uyeleri|kurucusu)$/, "organization"],
];

/** Guesses what a record is. `undefined` when nothing says it. */
export function guess(plain: string, labels: string[], text: string): RecordKind | undefined {
  const find = (rules: [RegExp, RecordKind][], said: string) => rules.find(([rule]) => rule.test(said))?.[1];
  const byName = find(IN_NAME, plain);
  if (byName) return byName;
  for (const label of labels) {
    const kind = find(IN_LABELS, label);
    if (kind) return kind;
  }
  // Far into a story there are kings and towns in every text.
  return find(IN_TEXT, text.slice(0, 200));
}

// ---- links that sentences say ------------------------------------------------------------------

type Said = { relation: string; back?: boolean; of?: RecordKind[] };
/** What stands right before a name. */
const BEFORE: [RegExp, Said][] = [
  [/\b(?:lives|living|resides|dwells|dwelling) (?:in|at|on) (?:the )?$/i, { relation: "lives_in", of: ["person", "deity"] }],
  [/\bborn (?:in|at|on) (?:the )?$/i, { relation: "born_in", of: ["person"] }],
  [/\b(?:member|members|agent|captain|knight) of (?:the )?$/i, { relation: "member_of", of: ["person"] }],
  [/\b(?:leader|head|commander|guildmaster) of (?:the )?$|\bleads (?:the )?$/i, { relation: "leads", of: ["person"] }],
  [/\b(?:king|queen|ruler|lord|lady|governor|mayor|duke|duchess|baron|emperor|empress) of (?:the )?$|\b(?:rules|governs) (?:over )?(?:the )?$/i, { relation: "governs", of: ["person"] }],
  [/\b(?:capital|city|town|village|port|province|region) (?:of|in) (?:the )?$|\b(?:located|lies|lying|stands|situated) (?:in|on|at) (?:the )?$/i, { relation: "located_in", of: ["place", "nation", "land", "organization"] }],
  [/\bmarried to $|\b(?:wife|husband) of $|\bmarried $/i, { relation: "married_to", of: ["person"] }],
  [/\b(?:son|daughter|child) of $/i, { relation: "parent_of", back: true, of: ["person"] }],
  [/\b(?:father|mother|parent) of $/i, { relation: "parent_of", of: ["person"] }],
  [/\b(?:brother|sister|sibling|twin) of $/i, { relation: "sibling_of", of: ["person"] }],
  [/\b(?:worships|prays to|follower of|priest of|priestess of|cleric of) (?:the )?$/i, { relation: "worships" }],
  [/\b(?:serves|in the service of|sworn to) (?:the )?$/i, { relation: "serves" }],
  [/\ballied with (?:the )?$|\bally of (?:the )?$/i, { relation: "allied_with" }],
  [/\bat war with (?:the )?$|\benem(?:y|ies) of (?:the )?$/i, { relation: "enemy_of" }],
  [/\b(?:student|apprentice|pupil) of $/i, { relation: "teacher_of", back: true, of: ["person"] }],
];
/** What stands right after a name, in Turkish. The first word can be its ending. */
const END = "^(?:['’]?\\p{Ll}{1,5})?\\s+";
const AFTER: [RegExp, Said][] = [
  [new RegExp(`${END}(?:yaşar|yaşıyor|yaşamakta|oturur|oturuyor|ikamet)`, "u"), { relation: "lives_in", of: ["person", "deity"] }],
  [new RegExp(`${END}(?:doğdu|doğmuş|doğan|doğumlu)`, "u"), { relation: "born_in", of: ["person"] }],
  [new RegExp(`${END}(?:bir )?(?:üyesi|üyesidir|üyesiydi)(?![\\p{L}])`, "u"), { relation: "member_of", of: ["person"] }],
  [new RegExp(`${END}(?:lideri|lideridir|başkanı|başkanıdır|komutanı|komutanıdır)(?![\\p{L}])`, "u"), { relation: "leads", of: ["person"] }],
  [new RegExp(`${END}(?:kralı|kralıdır|kraliçesi|kraliçesidir|hükümdarı|hükümdarıdır|imparatoru|valisi|valisidir|lordu|yöneticisi)(?![\\p{L}])`, "u"), { relation: "governs", of: ["person"] }],
  [new RegExp(`${END}(?:başkenti|başkentidir|sınırları içinde|(?:bir )?(?:şehri|şehridir|kasabası|kasabasıdır|köyü|köyüdür|eyaleti))(?![\\p{L}])`, "u"), { relation: "located_in", of: ["place", "nation", "land", "organization"] }],
  [new RegExp(`${END}(?:bulunur|bulunan|yer alır|yer alan)(?![\\p{L}])`, "u"), { relation: "located_in", of: ["place", "nation", "land", "organization"] }],
  [new RegExp(`${END}(?:evli|evlidir|evlendi)(?![\\p{L}])`, "u"), { relation: "married_to", of: ["person"] }],
  [new RegExp(`${END}(?:oğlu|oğludur|kızı|kızıdır|çocuğu)(?![\\p{L}])`, "u"), { relation: "parent_of", back: true, of: ["person"] }],
  [new RegExp(`${END}(?:babası|babasıdır|annesi|annesidir)(?![\\p{L}])`, "u"), { relation: "parent_of", of: ["person"] }],
  [new RegExp(`${END}(?:kardeşi|kardeşidir|abisi|ablası)(?![\\p{L}])`, "u"), { relation: "sibling_of", of: ["person"] }],
  [new RegExp(`${END}(?:tapar|tapıyor|inanır|rahibi|rahibesi)(?![\\p{L}])`, "u"), { relation: "worships" }],
  [new RegExp(`${END}(?:hizmet eder|hizmet ediyor|hizmetinde)(?![\\p{L}])`, "u"), { relation: "serves" }],
  [new RegExp(`${END}(?:müttefiki|müttefikidir|müttefik)(?![\\p{L}])`, "u"), { relation: "allied_with" }],
  [new RegExp(`${END}(?:düşmanı|düşmanıdır|düşman|savaşta)(?![\\p{L}])`, "u"), { relation: "enemy_of" }],
  [new RegExp(`${END}(?:öğrencisi|öğrencisidir|çırağı)(?![\\p{L}])`, "u"), { relation: "teacher_of", back: true, of: ["person"] }],
];

/** The link that a sentence about a record of this kind says with a name in it. */
export function saidBy(kind: RecordKind, before: string, after: string): Said | undefined {
  const rule = BEFORE.find(([look]) => look.test(before)) ?? AFTER.find(([look]) => look.test(after));
  return rule && (!rule[1].of || rule[1].of.includes(kind)) ? rule[1] : undefined;
}
