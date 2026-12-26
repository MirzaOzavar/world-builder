// Which building stands at a pin in 3D. Apart from the models, so that the window
// starts without the code for 3D.
import type { Sign } from "./look";

export type Building =
  | "village" | "town" | "city" | "castle" | "tower" | "harbour" | "lighthouse" | "farm" | "camp" | "army" | "mine"
  | "temple" | "ruin" | "cave" | "bridge" | "stones" | "tree" | "ship" | "portal" | "grave"
  | "palace" | "fort" | "cabin" | "inn" | "market" | "mage" | "library" | "arena" | "smithy"
  | "gate" | "church" | "pagoda" | "shrine" | "pyramid" | "obelisk" | "statue" | "crystal" | "volcano"
  | "oasis" | "mushroom" | "bones" | "spring" | "wreck" | "airship" | "wagon" | "lair" | "treasure"
  | "banner" | "skyline" | "factory" | "rocket" | "dome" | "antenna";

/** What stands at a pin with this sign. At other pins nothing does. */
export const buildingOf = (sign: Sign | undefined) => sign && BUILDINGS[sign];
const BUILDINGS: Partial<Record<Sign, Building>> = {
  settlement: "town",
  anchor: "harbour",
  village: "village",
  city: "city",
  castle: "castle",
  tower: "tower",
  lighthouse: "lighthouse",
  farm: "farm",
  camp: "camp",
  army: "army",
  mine: "mine",
  temple: "temple",
  ruin: "ruin",
  cave: "cave",
  bridge: "bridge",
  stones: "stones",
  tree: "tree",
  ship: "ship",
  portal: "portal",
  grave: "grave",
  palace: "palace",
  fort: "fort",
  cabin: "cabin",
  inn: "inn",
  market: "market",
  mage: "mage",
  library: "library",
  arena: "arena",
  smithy: "smithy",
  gate: "gate",
  church: "church",
  pagoda: "pagoda",
  shrine: "shrine",
  pyramid: "pyramid",
  obelisk: "obelisk",
  statue: "statue",
  crystal: "crystal",
  volcano: "volcano",
  oasis: "oasis",
  mushroom: "mushroom",
  bones: "bones",
  spring: "spring",
  wreck: "wreck",
  airship: "airship",
  wagon: "wagon",
  lair: "lair",
  treasure: "treasure",
  banner: "banner",
  skyline: "skyline",
  factory: "factory",
  rocket: "rocket",
  dome: "dome",
  antenna: "antenna",
};
