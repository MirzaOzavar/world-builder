// Names by people. All of them are made up of ready beginnings and ends, or stand in a
// list, so a few words give thousands of names.
import { FAMILIES, FIRST_NAMES } from "./names-more";
import { capital, type Writer } from "./write";

export type Sex = "woman" | "man";
const list = (text: string) => text.trim().split(/\s+/);

/** Whole names, or beginnings and ends of them. */
type Names = string[] | [string[], string[]];
type People = {
  woman: Names;
  man: Names;
  family: Names;
};

const PEOPLES: Record<string, People> = {
  Human: {
    woman: list("Adela Alis Brenna Carys Celia Corra Dessa Edith Elara Elspet Fenna Gisla Greta Hedda Ilsa Isolde Jorun Kessa Lena Liora Maren Mathilde Mirel Nessa Odile Petra Renata Rosalind Sabine Selma Tamsin Thea Ursel Vera Wilona Yseult Zora Anwen Bettina Catrin"),
    man: list("Aldric Anselm Barnaby Bertram Cedric Conrad Corin Darrow Edmund Emeric Falk Gareth Gerold Halvard Hugo Ivo Jasper Jorik Kaspar Lambert Leof Marek Merrick Niall Osric Otto Percival Quentin Ralf Roderick Rowan Silas Stellan Tobias Ulric Viktor Wendel Wystan Yorick Alaric"),
    family: [list("Ash Black Briar Bram Cald Crow Dun Elder Fair Fen Grey Hale Harrow Hart Haver Holl Iron Kest Lang Marsh Mill North Oak Penn Ravens Red Row Sal Stone Storm Thorn Wake Wat West Whit Win Wolf"), list("born brook by cott croft dale den field ford gate ham holt hurst land ley low mere more ridge shaw stead ton wall ward water well wick wood worth")],
  },
  Elf: {
    woman: [list("Ael Cael Eli Fae Ili Isa Lae Lia Mae Nae Rho Sae Syl Tae Thae Vae Yse"), list("dra lith lora mira nelle nia niel nya riel rissa sera thea vanna wen wyn")],
    man: [list("Ael Cal Dae Ela Eri Fae Gal Hae Ila Lae Mel Nae Quel Sae Tae Thal Vae"), list("dir dris lan lion lor mar mir nor rand rel rian ros thas thir von")],
    family: [list("Amber Bright Dawn Dew Ever Fern Frost Green Leaf Light Mist Moon Night Quick Rain River Shade Silver Star Summer Sun Swift White Willow Wind Winter"), list("bloom bough breeze brook dance fall flower gaze glade gleam leaf mere petal shade singer song spire strider thorn vale ward water weaver whisper wing")],
  },
  Dwarf: {
    woman: [list("Ber Bor Dag Dor Fri Gar Gud Hel Hil In Kar Mar Ran Sig Thor Tor Ul Var"), list("da dis dra ga gret hild la lin mara na ra run va")],
    man: [list("Bal Bor Bran Dor Dur Far Gar Gor Grim Har Kar Kol Mor Ran Stur Thor Tor Ul Var"), list("bar bek dan din drak gar gni grim kar lin nar rik rim ulf und")],
    family: [list("Anvil Battle Bronze Coal Copper Deep Ember Fire Gold Granite Hammer Iron Mountain Oath Ore Rock Rune Silver Steel Stone Storm Thunder"), list("back bane beard bender brand breaker brow delver fist forge foot grip guard hand heart helm mantle peak shaper shield vein ward")],
  },
  Halfling: {
    woman: list("Amity Bluebell Briony Clementine Clover Dilly Fennel Hazel Ivy Juniper Lottie Maisie Marigold Millie Nell Olive Peony Pim Posy Primrose Rosemary Sorrel Tilly Winnie"),
    man: list("Alfie Barnaby Benno Bram Chester Clem Dabney Dunstan Fergus Gil Hobb Jem Linus Moss Ned Oswin Percy Pip Robin Rufus Sam Teddy Toby Wilf"),
    family: [list("Apple Barley Bramble Butter Cherry Clover Copper Goose Good Green Hay Honey Hop Leaf Meadow Mill Nimble Pepper Plum Thistle Tea Tuck Under Warm"), list("barrel basket bough brook burrow cake down field fingers foot garden hearth hill kettle patch pie pot pocket root step toe well")],
  },
  Gnome: {
    woman: [list("Bim Bri Dal Din Fen Fiz Jin Kip Lil Mim Nim Pip Quin Rin Tam Tik Tril Wil Zin"), list("ble dle dra ka kin la lie mi na nika pa ra sy tta wick")],
    man: [list("Al Bod Brim Dab Dim Fib Fon Gim Glim Hob Jep Kel Nob Or Pod Rim Tob Wim Zig Zook"), list("bert ble brick by dle dock kin kle lo mo nock ric ro win zo")],
    family: [list("Bell Brass Clock Cog Copper Crank Dabble Fizzle Gear Glimmer Lantern Needle Quill Rattle Riddle Spark Spindle Spring Tinker Tumble Wobble"), list("bang barrel bolt button craft fidget fuse gadget glass lock nickel pipe pocket screw snap spanner stitch top whistle widget wick works")],
  },
  Orc: {
    woman: [list("Ag Bor Dra Gha Gra Kru Mag Mur Nar Og Rag Sha Ush Ver Zar Zog"), list("a da dza ga gha ka kha la ma na ra sha tha va za")],
    man: [list("Bar Bru Dra Dur Gar Gor Gra Hak Kar Kra Mok Mur Og Rog Thra Ur Var Zug"), list("bak dak dush gar gash goth kar kosh mog nak rak rok shak tar thug zug")],
    family: [list("Ash Black Blood Bone Broken Fang Fire Grim Iron Long Mud Night One Red Scar Skull Split Stone Storm Three War Wolf"), list("arrow axe back banner drum eye fang fist hand heart hide howl jaw maw mane spear scar stride tooth tusk tongue walker")],
  },
  Goblin: {
    woman: [list("Bix Fez Grig Jix Kik Miz Net Nix Pik Rat Snib Trix Vex Yaz Zib"), list("a ba cha i ka kle la na ri tle y za")],
    man: [list("Bli Dri Fiz Gor Gri Klix Lur Mok Nib Pog Rip Ska Sna Splu Squee Zar"), list("b bo g gle k kin nik p t x zig zo")],
    family: list("Bentnail Bitenose Cagebreaker Candlethief Crookear Dogscarer Fastfoot Fishhead Halfknife Hidebehind Keyeater Lasttooth Lidlifter Mudcheek Nineteeth Onionknife Potlicker Quickgrab Rattrap Rustnose Shinkicker Sixtoes Smokeface Spoonthief Wartthumb Wetboots"),
  },
  Tiefling: {
    woman: [list("Az Bel Cas Dem Ez Iz Kal Lev Lil Mal Mor Ner Or Sam Ser Var Xa Zar"), list("aia ara athe elis ena eth ina ira ista ith onna oria yra")],
    man: [list("Ab Ar Az Bal Cas Dam Ez Gal Kal Lev Mal Mor Ner Or Ras Sam Var Zar"), list("ael aios akon amon aros azel eon ias iel imon oth oxis us")],
    family: list("Ashveil Blackcandle Cindermark Despair Duskborn Embergrave Everlost Fateless Gallows Hollowvow Lastlight Nightbloom Nowhere Oathless Patience Redwake Silence Sorrowend Temperance Thornhalo Solace Unbowed Vowkeeper Wormwood"),
  },
  Dragonborn: {
    woman: [list("Aur Bra Cha Dra Fir Jor Kai Mir Neth Ori Ra Sy Tha Val Vy Zha"), list("ana ara dris essa ira kara lasha mara nysa ressa thys vana xia")],
    man: [list("Aur Bra Dor Dra Gar Jor Kaz Kri Mor Neth Ra Sha Tha Tor Vor Xar Zor"), list("ash ax dan dor gos kan kos mir rak rax rion rus than vax zar")],
    family: [list("Ar Bal Cind Drak Em Fyr Gar Ith Kar Mal Or Rath Sar Skal Tyr Var Vol"), list("andrax aroth axion endar eskar idros inthor omir onax orath ulax umnar yrion")],
  },
};

for (const [people, more] of Object.entries(FIRST_NAMES)) {
  for (const sex of ["woman", "man"] as const) {
    const names = PEOPLES[people][sex] as string[];
    names.push(...more[sex].filter((name) => !names.includes(name)));
  }
}
for (const [people, more] of Object.entries(FAMILIES)) {
  const [starts] = PEOPLES[people].family as [string[], string[]];
  starts.push(...more.filter((name) => !starts.includes(name)));
}

export const READY_PEOPLES = Object.keys(PEOPLES);
/** The one whose names fit best: those of elves for a wood elf or a half-elf. */
export const nearestPeople = (people: string) =>
  READY_PEOPLES.find((ready) => people.toLowerCase() === ready.toLowerCase()) ??
  READY_PEOPLES.find((ready) => people.toLowerCase().split(/[^\p{L}]+/u).includes(ready.toLowerCase())) ?? "Human";
/** The words that family names and places are put together from, for telling them apart. */
export const NAME_PARTS = {
  starts: () => [...Object.values(PEOPLES).flatMap(({ family }) => (isJoined(family) ? family[0] : [])), ...TOWN_STARTS],
  ends: () => [...Object.values(PEOPLES).flatMap(({ family }) => (isJoined(family) ? family[1] : [])), ...Object.values(ENDS).flat(), ...STRONG],
};

const isJoined = (names: Names): names is [string[], string[]] => Array.isArray(names[0]);
const nameOf = (writer: Writer, names: Names) => (isJoined(names) ? joined(writer, ...names) : writer.fresh(names));

/** The first and the second name. */
export function personName(writer: Writer, people: string, sex: Sex): string {
  const known = PEOPLES[nearestPeople(people)];
  return `${nameOf(writer, known[sex])} ${nameOf(writer, known.family)}`;
}

/** "Ash" and "hurst". No letter stands three times in a row, and no part twice. */
function joined(writer: Writer, starts: string[], ends: string[]): string {
  for (;;) {
    const [start, end] = [writer.fresh(starts), writer.fresh(ends)];
    const name = start + end;
    if (start.toLowerCase() !== end && !/(.)\1\1/i.test(name)) return name;
  }
}

const TOWN_STARTS = list("Alder Amber Ash Barrow Beck Bell Birch Black Blythe Bram Bright Broad Cald Carn Cinder Clear Cold Copper Crow Dark Deep Dun East Eld Elm Ever Fair Falcon Fen Fern Frost Gild Glen Gold Grey Hallow Hart Hawk Haze Heron High Holl Iron Kestrel Kings Lang Lark Linden Long Marl Mist Moss Nether North Oak Old Otter Pine Queens Raven Red Reed Rook Rose Rush Salt Sedge Silver Snow South Stag Stone Storm Summer Swan Tarn Thorn Umber Vale Violet Wander West Whit Wild Willow Winter Wolf Wren Yarrow");
const ENDS: Record<string, string[]> = {
  coast: list("haven port mouth cliff quay wick strand bay ness"),
  river: list("ford bridge brook water mill wade bank crossing"),
  hills: list("hill down dale ridge barrow crest low combe"),
  plains: list("field stead ton ham ley acre worth wick"),
  forest: list("wood holt grove hurst shaw bough thicket glade"),
  mountains: list("peak fell crag scar tor pass watch hold"),
  marsh: list("fen mere marsh moor reach sedge ditch"),
  lake: list("mere water lake shore tarn pool"),
  desert: list("well dune rest sands gate spring"),
};
const STRONG = list("keep hold watch guard gate wall tower burg");

export function settlementName(writer: Writer, ground: string, strong = false): string {
  const ends = strong ? STRONG : (ENDS[ground] ?? ENDS.plains);
  const plain = joined(writer, TOWN_STARTS, ends);
  const roll = writer.chance();
  if (roll < 0.08) return `${strong ? "Fort" : ground === "coast" ? "Port" : "Saint"} ${nameOf(writer, PEOPLES.Human[writer.one(["woman", "man"] as const)])}`;
  if (roll < 0.14) return `${writer.one(list("Upper Lower Old New Little Great"))} ${plain}`;
  return plain;
}

const SOFT = list("a ae e ei i ia o u au ea");
const LAND_STARTS = list("Al Ar Bel Cal Cor Dal Dor El Er Fal Gal Hal Kar Lor Mar Mor Nar Or Per Quor Ral Sar Sel Tal Tor Ul Val Var Ves Yl Zan");
const LAND_MIDDLES = list("d dr l ld m mb n nd r rn s st th v vr z");
const LAND_ENDS = list("a an ar ea en eth ia ion is or os oth und ura wen yr");
/** A name that means nothing, for lands and gods. */
export function strangeName(writer: Writer, short = false): string {
  for (;;) {
    const middle = short && writer.chance() < 0.5 ? "" : writer.one(SOFT) + writer.one(LAND_MIDDLES);
    const name = capital(writer.fresh(LAND_STARTS) + middle + writer.fresh(LAND_ENDS));
    if (!/[aeiou]{3}|(.)\1\1|[^aeiouy]{4}/i.test(name) && name.length > 3) return name;
  }
}
