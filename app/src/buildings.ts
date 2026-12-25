// Which building stands at a pin in 3D. Apart from the models, so that the window
// starts without the code for 3D.
import type { Sign } from "./look";

export type Building =
  | "village" | "town" | "city" | "castle" | "tower" | "harbour" | "lighthouse" | "farm" | "camp" | "mine"
  | "temple" | "ruin" | "cave" | "bridge" | "stones" | "tree" | "ship" | "portal" | "grave";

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
};
