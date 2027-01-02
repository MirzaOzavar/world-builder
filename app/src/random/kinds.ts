// What can be made by chance, and how its page is put together. The parts of a page fit
// each other, because they come from the same kind, ground and people.
import type { Content, Draft, Named } from "../backend";
import type { Sign } from "../look";
import { linkText } from "../record-links";
import { texts } from "../texts";
import { LISTS, toneOf, type Tone } from "./lists";
import type { Memory } from "./memory";
import { personName, READY_PEOPLES, settlementName, strangeName, type Sex } from "./names";
import type { FromWorld, Mentioned } from "./world";
import { capital, withArticle, Writer, type Known } from "./write";

/** `country` is a record of the world. */
type Options = { country?: string; people?: string; sex?: Sex; ground?: string };
/** What the user's own tables give to a page. Nothing leaves it to the lists of Eä. */
export type FromUser = {
  /** Peoples that have names of their own there. */
  peoples: string[];
  person: (people: string) => string | undefined;
  place: () => string | undefined;
  /** An entry instead of one from the list of this name. */
  entry: (list: string) => string | undefined;
};
const nothing: FromUser = { peoples: [], person: () => undefined, place: () => undefined, entry: () => undefined };
type Saved = { category: string; campaign: string };
type Role = {
  /** The word for them in the texts. */
  role: string;
  /** What they are called on the page: for a man and for a woman, if that differs. */
  titles: string[];
  /** The kind of character they are. */
  as: string;
  /** The links from them to the page. */
  links: string[];
};
type Sub = {
  id: string;
  name: string;
  sign: Sign;
  saved?: Partial<Saved>;
  role?: Role;
  grounds?: string[];
  people?: [least: number, most: number];
};
/** A text from a list, or from the one of this kind, such as `cityType` for `{sub}Type`. */
/** What a place keeps from others is `hidden`, and stands on its tab for secrets. */
type Plan = { title: string; hidden?: true; text: string | ((now: Now) => string); field?: string; number?: boolean };
type Kind = {
  id: string;
  name: string;
  sign: Sign;
  color: string;
  template?: string;
  saved: Saved;
  options: (keyof Options)[];
  /** Its page puts what players do not see on a tab for secrets, which is too much
   * here: nothing that was just made is open to them. */
  hasTabs?: true;
  /** The link to where it is. */
  where?: string;
  subs: Sub[];
  called: (now: Now) => string;
  parts: Plan[] | ((now: Now) => Plan[]);
};

export type Part = { title: string; hidden?: true; text: string; field?: string; number?: boolean };
export type Person = Role & { name: string; title: string; people: string; sex: Sex; save: boolean };
/** A page that is only on the screen. In its texts stand `{name}`, `{short}` and the roles. */
export type Made = { kind: string; sub: string; name: string; parts: Part[]; person?: Person; now: Now; plans: Plan[]; mentioned: Mentions };
/** The records that its texts name, by the word that stands for each. */
type Mentions = Record<string, Named>;

/** What one page is made with. */
type Now = {
  writer: Writer;
  sub: Sub;
  /** Chosen by the user, or by chance. */
  people: string | undefined;
  sex: Sex;
  ground: string;
  thing: string;
  /** Whether a record is called so already. */
  taken: (name: string) => boolean;
  user: FromUser;
  /** The world that is open, if its names are wanted. */
  world: FromWorld | undefined;
  country: string | undefined;
  mentioned: Mentions;
  /** Words of its own. */
  own: Record<string, string>;
};

export const GROUNDS = { coast: "On the coast", river: "On a river", lake: "On a lake", hills: "In the hills", plains: "On the plains", forest: "In the forest", mountains: "In the mountains", marsh: "In a marsh", desert: "In the desert" };
const everywhere = Object.keys(GROUNDS);

const bullets = (...texts: string[]) => texts.map((text) => `- ${text}`).join("\n");
const several = (list: string, count: number) => bullets(...Array.from({ length: count }, () => `{${list}}`));

const ruler = (as: string, ...titles: string[]): Role => ({ role: "ruler", titles, as, links: ["governs"] });
const leader = (as: string, ...titles: string[]): Role => ({ role: "leader", titles, as, links: ["leads"] });
const owner = (as: string, link: string, ...titles: string[]): Role => ({ role: "owner", titles, as, links: [link] });
const giver = (as: string, ...titles: string[]): Role => ({ role: "giver", titles, as, links: ["related_to"] });

const villain = { campaign: "characters_npcs/antagonists" };
const openPlace = { campaign: "campaign_locations/points_of_interest" };

const sub = (id: string, name: string, sign: Sign, more: Partial<Sub> = {}): Sub => ({ id, name, sign, ...more });

export const KINDS: Kind[] = [
  {
    id: "character", name: "Character", sign: "person", color: "people", template: "character",
    saved: { category: "characters/character_directory", campaign: "characters_npcs/side_characters" },
    options: ["country", "people", "sex"], where: "lives_in",
    subs: [
      sub("commoner", "Commoner", "person"), sub("merchant", "Merchant", "coin"), sub("soldier", "Soldier", "swords"),
      sub("noble", "Noble", "crown"), sub("mage", "Mage", "mage"), sub("priest", "Priest", "temple"),
      sub("criminal", "Criminal", "key"), sub("adventurer", "Adventurer", "map"), sub("scholar", "Scholar", "library"),
      sub("healer", "Healer", "leaf"), sub("performer", "Performer", "cup"), sub("sailor", "Sailor", "anchor"),
      sub("hunter", "Hunter", "forest"), sub("outcast", "Outcast", "lair"), sub("villain", "Villain", "skull", { saved: villain }),
    ],
    called: (now) => nameOfPerson(now, now.people!, now.sex),
    parts: ({ writer }) => [
      { title: "Species", field: "species", text: (now) => now.people! },
      { title: "Status", field: "status", text: () => "Alive" },
      { title: "Title or occupation", field: "title_or_occupation", text: "{sub:Job}" },
      { title: "Appearance", field: "appearance", text: "{appearance}" },
      { title: "Personality", field: "personality", text: "{personality}" },
      { title: "Goals", field: "goals", text: "{sub:Goal}" },
      { title: "Background", text: "{background}" },
      { title: "At the table", text: "{voice}" },
      // Not all pages have the same headings.
      ...someOf(writer, CHARACTER_MORE, 2),
      { title: "Secret", text: "{secret}" },
      { title: "Ways into the story", text: several("hook", 2) },
    ],
  },
  {
    id: "settlement", name: "Settlement", sign: "village", color: "place", template: "settlement",
    saved: { category: "world_atlas/settlements_locations", campaign: "campaign_locations/settlements" }, hasTabs: true,
    options: ["country", "ground", "people"], where: "located_in",
    subs: [
      sub("city", "City", "skyline", { people: [12_000, 180_000], grounds: ["coast", "river", "lake", "hills", "plains", "desert"], role: ruler("noble", "Governor", "High Chancellor", "Lord Mayor|Lady Mayor", "Prince|Princess") }),
      sub("town", "Town", "settlement", { people: [1200, 9000], grounds: everywhere, role: ruler("noble", "Mayor", "Baron|Baroness", "Head of the council") }),
      sub("village", "Village", "village", { people: [60, 800], grounds: everywhere, role: ruler("commoner", "Village elder", "Reeve", "Speaker of the elders") }),
      sub("port", "Port", "anchor", { people: [1500, 25_000], grounds: ["coast", "river", "lake"], role: ruler("merchant", "Harbor master", "Admiral", "Mayor") }),
      sub("fortress", "Fortress", "castle", { people: [400, 5000], grounds: ["mountains", "hills", "river", "coast", "desert"], role: ruler("soldier", "Commander", "Castellan", "Marshal") }),
      sub("camp", "Camp", "camp", { people: [40, 400], grounds: ["mountains", "forest", "hills", "marsh", "desert"], role: ruler("adventurer", "Foreman|Forewoman", "Camp boss", "Head of the traders") }),
      sub("under", "Town below ground", "cave", { people: [200, 12_000], grounds: ["mountains", "hills", "desert", "forest"], role: ruler("noble", "Keeper of the lamps", "Warden of the deep", "First of the elders") }),
      sub("wandering", "Wandering town", "wagon", { people: [80, 1500], grounds: everywhere, role: ruler("adventurer", "Pathfinder", "Leader of the train", "Keeper of the route") }),
      sub("holy", "Holy place", "church", { people: [150, 8000], grounds: everywhere, role: ruler("priest", "Abbot|Abbess", "Guardian of the shrine", "Prior|Prioress") }),
      sub("ghost", "Half-abandoned town", "grave", { people: [12, 300], grounds: everywhere, role: ruler("outcast", "Last mayor", "Caretaker", "The one who stayed") }),
    ],
    called: (now) => now.user.place() ?? placeName(now, now.ground, now.sub.id === "fortress"),
    parts: [
      { title: "Type", field: "type", text: "{sub:Type}" },
      { title: "Population", field: "population", number: true, text: population },
      { title: "Trade and resources", field: "trade_and_resources", text: "{ground:Trade}" },
      { title: "Defenses", field: "defenses", text: "{sub:Defenses}" },
      { title: "Description", text: "{ground:Setting} {sub:Look}" },
      { title: "Rule and law", text: "{sub:Rule} {lawHere}" },
      { title: "People", text: "{mood}" },
      { title: "Places of note", text: ({ sub }) => several(({ city: "sightCity", village: "sightVillage", camp: "sightVillage", wandering: "sightVillage", ghost: "sightVillage" } as Record<string, string>)[sub.id] ?? "sightTown", sub.id === "city" ? 4 : 3) },
      { title: "Trouble", hidden: true, text: "{trouble}" },
      { title: "Rumors", text: several("rumor", 3) },
    ],
  },
  {
    id: "place", name: "Place", sign: "inn", color: "economy",
    saved: { category: "world_atlas/points_of_interest", campaign: "campaign_locations/buildings" }, hasTabs: true,
    options: ["country", "people"], where: "located_in",
    subs: [
      sub("inn", "Tavern", "inn", { role: owner("commoner", "owns", "Innkeeper") }),
      sub("shop", "Shop", "market", { role: owner("merchant", "owns", "Shopkeeper") }),
      sub("temple", "Temple", "temple", { role: owner("priest", "serves", "Head priest", "Keeper of the shrine") }),
      sub("castle", "Castle", "castle", { role: owner("noble", "owns", "Lord|Lady", "Count|Countess", "Baron|Baroness") }),
      sub("tower", "Mage's tower", "mage", { role: owner("mage", "owns", "Master of the tower|Mistress of the tower") }),
      sub("library", "Library", "library", { role: owner("scholar", "leads", "Librarian") }),
      sub("bathhouse", "Bathhouse", "spring", { role: owner("merchant", "owns", "Keeper of the baths") }),
      sub("theater", "Theater", "dome", { role: owner("performer", "leads", "Director") }),
      sub("arena", "Arena", "arena", { role: owner("criminal", "owns", "Master of the games|Mistress of the games") }),
      sub("graveyard", "Graveyard", "grave", { role: owner("outcast", "serves", "Gravedigger", "Keeper of the graves") }),
      sub("estate", "Farm or estate", "farm", { role: owner("commoner", "owns", "Farmer", "Head of the family") }),
      sub("ship", "Ship", "ship", { role: owner("sailor", "leads", "Captain") }),
      sub("ruin", "Ruin", "ruin", { saved: openPlace }),
      sub("dungeon", "Dungeon", "cave", { saved: openPlace }),
    ],
    called: fromList,
    parts: ({ sub }) => PLACE_PARTS[sub.id],
  },
  {
    id: "organization", name: "Organization", sign: "flag", color: "organization", template: "organization",
    saved: { category: "organizations_factions/independent_groups", campaign: "factions_reputation" },
    options: ["country", "people"], where: "located_in",
    subs: [
      sub("guild", "Guild", "coin", { saved: { category: "organizations_factions/guilds_trade_associations" }, role: leader("merchant", "Guild master") }),
      sub("thieves", "Thieves", "key", { saved: { category: "organizations_factions/criminal_organizations" }, role: leader("criminal", "Boss", "The one who decides") }),
      sub("faith", "Order", "temple", { saved: { category: "organizations_factions/religious_organizations" }, role: leader("priest", "Abbot|Abbess", "Grand master") }),
      sub("secret", "Secret society", "eye", { saved: { category: "organizations_factions/secret_societies" }, role: leader("villain", "First voice", "Keeper of the list") }),
      sub("company", "Company", "swords", { role: leader("soldier", "Captain", "Commander") }),
      sub("school", "School", "library", { saved: { category: "organizations_factions/scientific_academic_institutions" }, role: leader("mage", "Headmaster|Headmistress", "Archivist") }),
      sub("house", "Noble house", "crown", { saved: { category: "organizations_factions/political_organizations" }, role: leader("noble", "Patriarch|Matriarch", "Head of the house") }),
      sub("rebels", "Rebels", "banner", { saved: { category: "organizations_factions/political_organizations" }, role: leader("outcast", "Leader", "The voice of the rebels") }),
      sub("cult", "Cult", "moon", { saved: { category: "organizations_factions/religious_organizations" }, role: leader("villain", "Prophet|Prophetess", "The chosen one") }),
      sub("troupe", "Traveling troupe", "cup", { role: leader("performer", "Director", "Ringmaster") }),
    ],
    called: fromList,
    parts: [
      { title: "Type", field: "type", text: "{sub:Type}" },
      { title: "Purpose", field: "purpose", text: "{sub:Purpose}" },
      { title: "Symbol", field: "symbol", text: "{orgSymbol}" },
      { title: "Description", text: "{orgStory} {orgSize}" },
      { title: "How it works", text: several("orgWays", 2) },
      { title: "Trouble inside", text: "{orgTrouble}" },
      { title: "Rumor", text: "{rumor}" },
    ],
  },
  {
    id: "nation", name: "Nation", sign: "crown", color: "nation",
    saved: { category: "nations_politics/nations_sovereignties", campaign: "campaign_locations/nations" }, hasTabs: true,
    options: ["country", "people"], where: "located_in",
    subs: [
      sub("kingdom", "Kingdom", "crown", { role: ruler("noble", "King|Queen") }),
      sub("empire", "Empire", "palace", { role: ruler("noble", "Emperor|Empress") }),
      sub("republic", "Republic", "flag", { role: ruler("noble", "First Consul", "Chancellor") }),
      sub("league", "Free cities", "skyline", { role: ruler("merchant", "Speaker of the League") }),
      sub("clans", "Clans", "camp", { role: ruler("soldier", "High Chief", "First of the clans") }),
      sub("theocracy", "Holy land", "temple", { role: ruler("priest", "High Priest|High Priestess", "Voice of the god") }),
      sub("cityState", "City state", "city", { role: ruler("merchant", "Doge", "First Citizen", "Prince|Princess") }),
      sub("nomads", "Nomads", "wagon", { role: ruler("adventurer", "Khan|Khatun", "Leader of the herds") }),
      sub("magocracy", "Land of mages", "mage", { role: ruler("mage", "Archmage", "First of the circle") }),
      sub("islands", "Island realm", "ship", { role: ruler("sailor", "Sea King|Sea Queen", "Admiral of the isles") }),
      sub("vassal", "Vassal state", "flag", { role: ruler("noble", "Duke|Duchess", "Governor", "Margrave|Margravine") }),
    ],
    called: fromList,
    parts: [
      { title: "Description", text: "{nationLand}" },
      { title: "Rule", text: "{sub:Rule}" },
      { title: "People and customs", text: "{nationPeople}" },
      { title: "Riches", text: "{nationRiches}" },
      { title: "Army", text: "{nationArmy}." },
      { title: "Trouble", text: several("nationTrouble", 2) },
    ],
  },
  {
    id: "deity", name: "Deity", sign: "star", color: "faith", template: "deity",
    saved: { category: "beliefs_mythology/deities_divine_entities", campaign: "campaign_archive/detailed_lore" },
    options: [],
    subs: [
      sub("great", "Great god", "star"), sub("spirit", "Spirit", "leaf"), sub("dark", "Dark god", "moon"),
      sub("trickster", "Trickster", "die"), sub("saint", "Saint", "statue"), sub("forgotten", "Forgotten god", "obelisk"),
    ],
    called: (now) => (now.sub.id === "saint" ? `Saint ${anyPerson(now).split(" ")[0]}` : strangeName(now.writer, now.sub.id === "spirit")),
    parts: ({ sub }) => [
      { title: "Domains", field: "domains", text: { great: "{domain}", spirit: "{spiritDomain}", dark: "{darkDomain}", trickster: "{tricksterDomain}", saint: "{saintDomain}", forgotten: "{forgottenDomain}" }[sub.id]! },
      { title: "Symbol", field: "symbol", text: "{godSymbol}" },
      { title: "Teachings", field: "teachings", text: sub.id === "dark" ? "{darkTeaching} {darkTeaching}" : "{teaching} {teaching}" },
      { title: "Holy days", field: "holy_days", text: "{holyDay}" },
      { title: "Description", text: "{godLook}" },
      { title: "Myth", text: "{godStory}" },
      { title: "Followers", text: "{followers}" },
      { title: "What the god gives", text: "{gift}" },
    ],
  },
  {
    id: "item", name: "Item", sign: "treasure", color: "event",
    saved: { category: "world_systems_phenomena/special_materials_artifacts", campaign: "campaign_archive/artifacts" },
    options: [], where: "located_in",
    subs: [
      sub("weapon", "Weapon", "swords"), sub("armor", "Armor", "fort"), sub("jewel", "Jewel", "crystal"),
      sub("book", "Book", "book"), sub("paper", "Letter or map", "page"), sub("clothing", "Clothing", "banner"),
      sub("instrument", "Instrument", "antenna"), sub("relic", "Relic", "shrine"), sub("tool", "Curious thing", "hourglass"), sub("potion", "Potion", "cup"),
    ],
    called: (now) => titled(now.sub.id === "potion" ? "{potionName}" : "{itemName}", now),
    parts: [
      { title: "Description", text: ({ sub, thing }) => `${withArticle(thing)}${{ potion: "", paper: "", clothing: "", book: " bound in {material}", relic: " in a case of {material}", instrument: " with fittings of {material}" }[sub.id] ?? " made of {material}"}. {detail}` },
      { title: "What it does", text: "{sub:Power}" },
      { title: "History", text: "{history}" },
      { title: "The price", text: "{price}" },
    ],
  },
  {
    id: "quest", name: "Quest", sign: "quest", color: "war",
    saved: { category: "worldbuilder_s_archive/ideas_concepts", campaign: "quests_objectives/potential_quests" },
    options: ["country", "people"], where: "happened_in",
    subs: [
      sub("rescue", "Rescue", "people", { role: giver("commoner", "Gives the quest") }),
      sub("hunt", "Hunt", "lair", { role: giver("soldier", "Gives the quest") }),
      sub("mystery", "Mystery", "search", { role: giver("noble", "Gives the quest") }),
      sub("escort", "Escort", "wagon", { role: giver("merchant", "Gives the quest") }),
      sub("heist", "Heist", "key", { role: giver("criminal", "Gives the quest") }),
      sub("explore", "Exploration", "map", { role: giver("scholar", "Gives the quest") }),
      sub("defend", "Defense", "fort", { role: giver("commoner", "Gives the quest") }),
      sub("peace", "Making peace", "leaf", { role: giver("noble", "Gives the quest") }),
      sub("escape", "Escape", "gate", { role: giver("outcast", "Gives the quest") }),
      sub("contest", "Contest", "banner", { role: giver("performer", "Gives the quest") }),
      sub("curse", "Curse", "skull", { role: giver("healer", "Gives the quest") }),
    ],
    called: fromList,
    parts: [
      { title: "What is asked", text: "{sub:Ask}" },
      { title: "What stands in the way", text: several("obstacle", 2) },
      { title: "What nobody says", text: "{twist}" },
      { title: "Reward", text: "{reward}." },
      { title: "If nobody does it", text: "{ignored}" },
    ],
  },
  {
    id: "creature", name: "Creature", sign: "lair", color: "life",
    saved: { category: "life_ecology/legendary_extraordinary_creatures", campaign: "campaign_archive/detailed_lore" },
    options: ["country"], where: "located_in",
    subs: [
      sub("beastCreature", "Animal", "leaf"), sub("monster", "Monster", "lair"), sub("undead", "Undead", "grave"),
      sub("spirit", "Spirit", "moon"), sub("plant", "Plant", "tree"), sub("construct", "Construct", "statue"),
    ],
    called: fromList,
    parts: [
      { title: "What one sees", text: "{sub:Look}" },
      { title: "What it does", text: several("creatureWay", 2) },
      { title: "What people tell", text: "{creatureTale}" },
      { title: "Weakness", text: "{creatureWeak}" },
      { title: "What it is worth", text: "{creatureGives}" },
      { title: "Near it now", text: "{creatureNow}" },
    ],
  },
  {
    id: "culture", name: "People", sign: "people", color: "species",
    saved: { category: "species_peoples/ethnic_cultural_groups", campaign: "campaign_archive/detailed_lore" },
    options: ["country"], where: "located_in",
    subs: [
      sub("mountain", "Mountain people", "mountain"), sub("coastal", "Sea people", "anchor"), sub("steppe", "Riders", "wagon"),
      sub("woodland", "Forest people", "forest"), sub("urban", "People of the cities", "skyline"), sub("desert", "Desert people", "oasis"),
    ],
    called: (now) => titled("{cultureName}", now),
    parts: [
      { title: "Way of life", text: "{sub:Life}" },
      { title: "How one recognizes them", text: several("cultureTrait", 2) },
      { title: "Customs", text: "{cultureRite} {custom}" },
      { title: "Food", text: "{cultureFood}" },
      { title: "How others see them", text: "{cultureView}" },
      { title: "Trouble", text: "{cultureTrouble}" },
    ],
  },
  {
    id: "event", name: "Event in history", sign: "timeline", color: "event",
    saved: { category: "history_chronology/major_wars_catastrophes", campaign: "campaign_archive/detailed_lore" },
    options: ["country"], where: "happened_in",
    subs: [
      sub("war", "War", "swords"), sub("disaster", "Disaster", "volcano"), sub("discovery", "Discovery", "search"),
      sub("betrayal", "Betrayal", "key"), sub("rise", "Rise", "crown", { saved: { category: "history_chronology/rise_fall_of_nations" } }),
      sub("festival", "Festival", "sun", { saved: { category: "society_cultures/festivals_holidays" } }),
    ],
    called: fromList,
    parts: ({ sub }) => [
      { title: "What happened", text: "{sub:What}" },
      ...(sub.id === "festival"
        ? [{ title: "Custom", text: "{cultureRite}" }, { title: "This year", text: "{trouble}" }]
        : [{ title: "What came of it", text: several("eventAfter", 2) }, { title: "What is left", text: "{eventTrace}" }]),
      { title: "What does not fit", text: "{eventDoubt}" },
    ],
  },
  {
    id: "scene", name: "Scene", sign: "battle", color: "war",
    saved: { category: "worldbuilder_s_archive/ideas_concepts", campaign: "dm_workshop/encounters" },
    options: ["country"], where: "happened_in",
    subs: [
      sub("road", "On the road", "wagon"), sub("town", "In a town", "settlement"), sub("wild", "In the wilds", "forest"),
      sub("sea", "At sea", "ship"), sub("below", "Below ground", "cave"), sub("feast", "At a feast", "cup"),
    ],
    called: fromList,
    parts: [
      { title: "What one sees", text: "{sub:Scene}" },
      { title: "Who is there", text: "{sceneWho}." },
      { title: "What they want", text: "{sceneWant}" },
      { title: "What changes everything", text: "{sceneTurn}" },
      { title: "What comes of it", text: "{sceneEnd}" },
    ],
  },
];

const CHARACTER_MORE: Plan[] = [
  { title: "Good at", text: "{talent}" },
  { title: "In the pockets", text: "{pocket}." },
  { title: "What people say", text: "{reputation}" },
  { title: "Somebody close", text: "{tie}" },
  { title: "A usual day", text: "{usualDay}" },
  { title: "Faith", text: "{faith}" },
];
function someOf(writer: Writer, plans: Plan[], count: number): Plan[] {
  const titles: string[] = [];
  while (titles.length < count) {
    const title = writer.fresh(plans.map((p) => p.title));
    if (!titles.includes(title)) titles.push(title);
  }
  return plans.filter((p) => titles.includes(p.title));
}

const PLACE_PARTS: Record<string, Plan[]> = {
  inn: [
    { title: "Description", text: "A tavern, kept by {owner}. {tavernLook}" },
    { title: "Food and drink", text: several2("tavernFood", 4) },
    { title: "Guests tonight", text: several2("tavernGuests", 3) },
    { title: "Rumor", text: "{rumor}" },
  ],
  shop: [
    { title: "Description", text: "A shop that belongs to {owner}. {shopLook}" },
    { title: "What is sold", text: "{shopSells}." },
    { title: "On the shelf", text: several2("shopWares", 4) },
    { title: "Rumor", text: "{rumor}" },
  ],
  temple: [
    { title: "Description", text: "A temple, led by {owner}. {templeLook}" },
    { title: "Custom", text: "{templeCustom}" },
    { title: "Trouble", hidden: true, text: "{trouble}" },
    { title: "Rumor", text: "{rumor}" },
  ],
  castle: [
    { title: "Description", text: "The seat of {owner}. {castleLook}" },
    { title: "Defenses", text: "{fortressDefenses}." },
    { title: "Secret", hidden: true, text: "{castleSecret}" },
    { title: "Rumor", text: "{rumor}" },
  ],
  tower: kept("tower", "The tower of {owner}."),
  library: kept("library", "A library, led by {owner}."),
  bathhouse: kept("bathhouse", "A bathhouse, kept by {owner}."),
  theater: kept("theater", "A theater, led by {owner}."),
  arena: kept("arena", "An arena that belongs to {owner}."),
  graveyard: kept("graveyard", "A graveyard, looked after by {owner}."),
  estate: kept("estate", "The land of {owner}."),
  ship: kept("ship", "A ship under the command of {owner}."),
  ruin: [
    { title: "Description", text: "A ruin, once built by {builder}. {ruinLook}" },
    { title: "Who lives here now", text: "{dweller}." },
    { title: "What can be found", hidden: true, text: "{treasure}." },
    { title: "Rumor", text: "{rumor}" },
  ],
  dungeon: [
    { title: "Description", text: "Rooms below the ground, built by {builder}. {ruinLook}" },
    { title: "Rooms", text: several2("level", 5) },
    { title: "Who lives here now", text: "{dweller}." },
    { title: "Traps", hidden: true, text: several("trap", 2) },
    { title: "What can be found", hidden: true, text: "{treasure}." },
  ],
};

function kept(list: string, whose: string): Plan[] {
  return [
    { title: "Description", text: `${whose} {${list}Look}` },
    { title: list === "ship" ? "On board" : "What happens here", text: several(`${list}Life`, 2) },
    { title: "Secret", hidden: true, text: "{placeSecret}" },
    { title: "Rumor", text: "{rumor}" },
  ];
}

/** The same for lists whose entries begin with a dash of their own. */
function several2(list: string, count: number) {
  return Array.from({ length: count }, () => `{${list}}`).join("\n");
}

/** Few are large. Nobody counts exactly, so it is round. */
function population({ writer, sub }: Now): string {
  const [least, most] = sub.people!;
  const many = least * (most / least) ** writer.chance();
  const round = 10 ** Math.max(0, Math.floor(Math.log10(many)) - 1);
  return String(Math.round(many / round) * round);
}

/** Each word of a name has a capital letter, apart from the small ones. */
function titled(text: string, now: Now): string {
  const small = /^(of|and|the|to|on|a|one|in|for|from|with|at|by)$/;
  const name = readable(now.writer.write(text, wordsOf(now)), { name: "", mentioned: now.mentioned });
  return capital(name.split(" ").map((w, i) => (i && small.test(w) ? w : capital(w))).join(" "));
}
function fromList(now: Now): string {
  return titled(`{${now.sub.id}Name}`, now);
}

// ---- making a page ---------------------------------------------------------------------

export const kindOf = (id: string) => KINDS.find((k) => k.id === id)!;
export const subOf = (kind: string, id: string) => kindOf(kind).subs.find((s) => s.id === id)!;

/** As often as in the world. Most are human where nobody says otherwise. */
const anyPeople = ({ writer, user, world, country }: Pick<Now, "writer" | "user" | "world" | "country">) =>
  world?.anyPeople(writer, country, (people) => [...READY_PEOPLES, ...user.peoples, ...world.peoples].includes(people)) ??
  (writer.chance() < 0.5 ? "Human" : writer.one([...new Set([...READY_PEOPLES, ...user.peoples])]));
/** One of the user's tables, one as in the world, or one of Eä. A first name that
 * somebody has already is taken only if no other is found. */
function nameOfPerson({ writer, user, world, country, taken }: Now, people: string, sex: Sex): string {
  const own = user.person(people);
  if (own) return own;
  let name = "";
  for (let i = 0; i < 12; i++) {
    name = world?.person(writer, people, sex, country) ?? personName(writer, people, sex);
    if (!taken(name.split(" ")[0])) break;
  }
  return name;
}
const placeName = ({ writer, world, country }: Now, ground: string, strong = false) => world?.place(writer, country, strong) ?? settlementName(writer, ground, strong);

/** Somebody or something of the world, which becomes a link, or something invented. */
function mention(now: Now, what: Mentioned): string {
  const { writer, world, country, mentioned } = now;
  const found = world && writer.chance() < 0.65 ? world.mention(writer, what, country) : undefined;
  if (found) {
    const word = Object.keys(mentioned).find((w) => mentioned[w].id === found.id) ?? `m${Object.keys(mentioned).length}`;
    mentioned[word] = found;
    return `{${word}}`;
  }
  switch (what) {
    case "Town": return placeName(now, writer.one(everywhere));
    case "Society": return withArticle(writer.write("{society}"));
    case "Known": return writer.write("{official}");
    default: return strangeName(writer);
  }
}

/** Two sides of somebody that can both be true. */
const OPPOSITES = [
  ["patient", "short of temper", "impatient", "restless"], ["generous", "greedy", "stingy"], ["honest to a fault", "sly", "careless with the truth", "vague"], ["frank", "sly", "careless with the truth", "vague"], ["sincere", "sly", "careless with the truth"],
  ["fearless with the truth", "careless with the truth", "cowardly", "vague"], ["calm", "short of temper", "nervous", "restless", "melodramatic"], ["brave", "cowardly"], ["daring", "cowardly", "nervous"], ["steady in a crisis", "nervous", "cowardly", "melodramatic"],
  ["careful", "reckless", "careless with secrets"], ["thorough", "lazy", "forgetful"], ["tireless", "lazy"], ["warm", "cold"], ["gentle", "ruthless", "cold", "short of temper"], ["forgiving", "unforgiving", "bitter", "resentful"], ["merciful", "ruthless", "unforgiving"],
  ["modest", "vain", "pompous", "arrogant", "hungry for praise", "proud"], ["tactful", "tactless"], ["cheerful", "gloomy", "sulky", "bitter", "cynical"], ["quick to laugh", "gloomy", "sulky"], ["hopeful", "cynical", "gloomy"], ["open to everything new", "distrustful of anything new"],
  ["polite", "tactless"], ["hospitable", "withdrawn", "distrustful of anything new"], ["hard to offend", "resentful"], ["dependable", "forgetful"], ["fair", "quick to judge"], ["stubborn in a good cause", "easily led", "obstinate"], ["attentive", "forgetful", "lost in daydreams"],
  ["practical", "lost in daydreams"], ["loyal", "easily led"], ["charming", "tactless"], ["a good listener", "meddlesome"], ["dignified", "melodramatic"],
];
function traits(writer: Writer): string {
  const good = writer.from("good");
  let bad = writer.from("bad");
  for (let i = 0; i < 20 && OPPOSITES.some(([one, ...others]) => one === good && others.includes(bad)); i++) bad = writer.from("bad");
  return `${good} and ${bad}`;
}
const anySex = (writer: Writer): Sex => writer.one(["woman", "man"]);
const anyPerson = (now: Now) => nameOfPerson(now, now.people ?? anyPeople(now), anySex(now.writer));

/** The words that mean something on this page only. `{sub:Type}` is the list of its kind. */
function wordsOf(now: Now): Known {
  const { writer, sub, sex, ground, own, user } = now;
  return (word) => {
    const [of, list] = word.split(":");
    if (list) return writer.write(`{${of === "ground" ? ground : sub.id}${list}}`, wordsOf(now));
    if (Object.hasOwn(own, word)) return own[word];
    const she = sex === "woman";
    switch (word) {
      case "they": return she ? "she" : "he";
      case "They": return she ? "She" : "He";
      case "them": return she ? "her" : "him";
      case "their": return she ? "her" : "his";
      case "Their": return she ? "Her" : "His";
      case "person": return anyPerson(now);
      case "firstName": return anyPerson(now).split(" ")[0];
      case "lastName": return anyPerson(now).split(" ").at(-1)!;
      case "themself": return she ? "herself" : "himself";
      case "traits": return traits(writer);
      case "Town": case "Society": case "God": case "Land": case "Known": return mention(now, word);
      case "town": return placeName(now, writer.one(everywhere));
      case "strongTown": return placeName(now, ground, true);
      case "rumor":
      case "innName": return user.entry(word);
      case "inn": return titled("{innName}", now);
      case "land": return strangeName(writer);
      case "god":
      case "otherGod": return strangeName(writer);
      case "thing": return now.thing || undefined;
      default: return undefined;
    }
  };
}

function textOf({ text }: Plan, now: Now): string {
  const written = typeof text === "string" ? text : text(now);
  return now.writer.say(written, wordsOf(now)).replace(/\.\.(?=\s|$)/g, ".");
}

/** A name that no record has. After many that are taken the last one has to do. */
function newName(kind: Kind, now: Now): string {
  let name = kind.called(now);
  for (let i = 0; i < 50 && now.taken(name); i++) name = kind.called(now);
  return name;
}

function newPerson(now: Now): Person | undefined {
  const { writer, sub, people, taken } = now;
  if (!sub.role) return undefined;
  const sex = anySex(writer);
  const theirs = people ?? anyPeople(now);
  const [man, woman = man] = writer.one(sub.role.titles).split("|");
  let name = nameOfPerson(now, theirs, sex);
  for (let i = 0; i < 50 && taken(name); i++) name = nameOfPerson(now, theirs, sex);
  return { ...sub.role, name, title: sex === "woman" ? woman : man, people: theirs, sex, save: false };
}

type Wanted = Options & { tone?: Tone; memory?: Memory; world?: FromWorld; taken?: (name: string) => boolean; chance?: () => number; user?: FromUser };

export function make(kindId: string, subId: string, wanted: Wanted = {}): Made {
  const kind = kindOf(kindId);
  const chosen = subOf(kindId, subId);
  const writer = new Writer(LISTS, wanted.chance, wanted.memory, wanted.tone && { wanted: wanted.tone, of: toneOf });
  const user = wanted.user ?? nothing;
  const { world, country } = wanted;
  const now: Now = {
    writer,
    sub: chosen,
    // A character has to be somebody. Where many live there can be all kinds of people.
    people: wanted.people ?? (kindId === "character" ? anyPeople({ writer, user, world, country }) : undefined),
    sex: wanted.sex ?? anySex(writer),
    ground: wanted.ground ?? writer.one(chosen.grounds ?? everywhere),
    thing: kindId === "item" ? writer.from(`${subId}Thing`) : "",
    taken: wanted.taken ?? (() => false),
    user,
    world,
    country,
    mentioned: {},
    own: { name: "{name}", short: "{short}" },
  };
  if (chosen.role) now.own[chosen.role.role] = `{${chosen.role.role}}`;
  if (kindId === "event") {
    // All of its texts are about the same.
    const hero = anyPerson(now);
    now.own = { ...now.own, hero, firstName: hero.split(" ")[0], lastName: hero.split(" ").at(-1)!, town: placeName(now, now.ground), land: strangeName(writer) };
  }
  const name = newName(kind, now);
  const person = newPerson(now);
  const plans = typeof kind.parts === "function" ? kind.parts(now) : kind.parts;
  const parts = plans.map((plan): Part => ({ title: plan.title, hidden: plan.hidden, field: plan.field, number: plan.number, text: textOf(plan, now) }));
  return { kind: kindId, sub: subId, name, parts, person, now, plans, mentioned: now.mentioned };
}

/** Makes one part anew, and leaves everything else as it is. */
export function makePart(made: Made, title: string) {
  const plan = made.plans.find((p) => p.title === title)!;
  const part = made.parts.find((p) => p.title === title)!;
  const before = part.text;
  for (let i = 0; i < 20 && part.text === before; i++) part.text = textOf(plan, made.now);
}
/** Takes over what the user typed. Names on the page that were there before stay tied to
 * it, so that they still follow a new name and become links. */
export function typePart(made: Made, part: Part, typed: string) {
  if (part.number) {
    const digits = typed.replace(/\D/g, "").slice(0, 15);
    if (digits || !typed.trim()) part.text = digits && String(Number(digits));
    return;
  }
  const { name, person, mentioned } = made;
  const words: [string, string][] = [["name", name], ["short", shortName(name)], ...(person ? [[person.role, person.name] as [string, string]] : []), ...Object.entries(mentioned).map(([word, r]): [string, string] => [word, r.name])];
  let text = typed.trim();
  for (const [word, of] of words.filter(([word]) => part.text.includes(`{${word}}`)).sort((a, b) => b[1].length - a[1].length)) {
    const signs = of.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`(^|[^\\p{L}\\p{N}{])${signs}(?![\\p{L}\\p{N}}])`, "gu"), `$1{${word}}`);
  }
  part.text = text;
}
export const makeName = (made: Made) => void (made.name = newName(kindOf(made.kind), made.now));
export function makePerson(made: Made) {
  const { save } = made.person!;
  made.person = { ...newPerson(made.now)!, save };
}
/** Whether a part can be another. */
export const canChange = (part: Part) => part.field !== "status" && part.field !== "species";

// ---- saving it -------------------------------------------------------------------------

/** What stands in a text for people to read. */
export const readable = (text: string, { name, person, mentioned }: Pick<Made, "name" | "person" | "mentioned">) =>
  text.replace(/\{(\w+)\}/g, (whole, word: string) =>
    word === "name" ? name : word === "short" ? shortName(name) : word === person?.role ? person.name : mentioned[word]?.name ?? whole);

/** The first of two names, or of one like "Odo of Oak Hill". Any other stays whole. */
const shortName = (name: string) => (/^\S+ (\S+|\p{Ll}+ .+)$/u.test(name) ? name.split(" ")[0] : name);

/** So that a name somebody typed is not taken for signs of Markdown. */
const plain = (name: string) => name.replace(/[\\[\]*_`<>]/g, "\\$&");

export type Place = {
  inCampaign: boolean;
  /** Whether a category, by its key, is still there. */
  has: (category: string) => boolean;
  where?: string;
};
/** Where it goes: the category that fits best, or else the one above it. */
export function categoryOf({ kind, sub }: Pick<Made, "kind" | "sub">, { inCampaign, has }: Place): string | undefined {
  const saved = { ...kindOf(kind).saved, ...subOf(kind, sub).saved };
  return bestPlace(saved, { inCampaign, has });
}
export function bestPlace(saved: Saved, { inCampaign, has }: Place): string | undefined {
  const key = inCampaign ? saved.campaign : saved.category;
  return [key, key.split("/")[0]].find(has);
}

/** The page as a record, and with it the person who is to be saved too. The first record
 * is the page. */
export function asDraft(made: Made, place: Place): Draft {
  const { kind, person } = made;
  const id = crypto.randomUUID();
  const other = person?.save ? { ...person, id: crypto.randomUUID() } : undefined;
  const written = (text: string) =>
    text.replace(/\{(\w+)\}/g, (whole, word: string) => {
      if (word === "name") return plain(made.name);
      if (word === "short") return plain(shortName(made.name));
      const record = made.mentioned[word];
      if (record) return linkText(record, record.name);
      if (!person || word !== person.role) return whole;
      return other ? linkText(other, other.name) : plain(person.name);
    });
  const content = ({ text, number }: Part): Content => ({ type: number ? "number" : "text", value: written(text) });
  // Without a record of their own they are named here.
  const named: [string, string][] = person && !other ? [[person.role === "giver" ? "Who asks" : capital(person.role), `${plain(person.name)}, ${person.title}`]] : [];
  if (person?.role === "giver" && !other) named[0][1] = plain(person.name);
  const draft: Draft = {
    records: [
      {
        id,
        name: made.name,
        template: kindOf(kind).template ?? null,
        category: categoryOf(made, place) ?? null,
        other_names: [],
        fields: made.parts.filter((p) => p.field && p.text).map((p) => [p.field!, content(p)]),
        sections: [...named, ...made.parts.filter((p) => !p.field && p.text).map((p): [string, string] => [p.title, written(p.text)])],
        tabs: kindOf(kind).hasTabs ? [...named.map(([title]) => title), ...made.parts.filter((p) => !p.field && !p.hidden && p.text).map((p) => p.title)].map((title) => [title, texts.tabs.main]) : [],
      },
    ],
    links: place.where && kindOf(kind).where ? [{ from: id, relation: kindOf(kind).where!, to: place.where }] : [],
  };
  if (other) {
    const page = make("character", other.as, { people: other.people, sex: other.sex, country: made.now.country, chance: made.now.writer.chance, memory: made.now.writer.memory, world: made.now.world, taken: made.now.taken, user: made.now.user });
    page.name = other.name;
    const job = page.parts.find((p) => p.field === "title_or_occupation")!;
    if (other.role !== "giver") job.text = other.title;
    const [record] = asDraft(page, { ...place, where: undefined }).records;
    draft.records.push({ ...record, id: other.id });
    // Who rules a town lives in it.
    const links = kind === "settlement" ? [...other.links, "lives_in"] : other.links;
    draft.links.push(...links.map((relation) => ({ from: other.id, relation, to: id })));
  }
  return draft;
}
