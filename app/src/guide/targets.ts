// What the guide can point at in the window. A button that moves keeps its name here
// and gets another selector. The self-test looks for each of them.

/** Why something is not to be seen now, as in `texts.helping.needs`. */
type Needs = "world" | "page" | "map" | "campaign" | "inWorld" | "clean" | "differences";

export const TARGETS = {
  world: ["#world", "world"],
  steps: ["#steps", "world"],
  search: ["#search", "world"],
  tools: ["#tools", "world"],
  notes: ["#notes", "world"],
  timeline: ["#timeline", "world"],
  network: ["#network", "world"],
  templates: ["#templates", "inWorld"],
  similar: ["#similar", "inWorld"],
  gaps: ["#gaps", "world"],
  trash: ["#trash", "world"],
  sessions: ["#sessions", "campaign"],
  knowledge: ["#knowledge", "campaign"],
  combats: ["#combats", "campaign"],
  "for-the-world": ["#for-the-world", "differences"],
  status: ["#status", "world"],
  drive: ["#drive", "world"],
  "player-view": ["#player-view", "world"],
  options: ["#open-options", "world"],
  help: ["#help", "world"],
  "top-right": ["#drive, #player-view, #open-options, #help", "world"],
  "new-record": ["#new-record", "world"],
  list: ["#sheet", "world"],
  campaigns: ["#campaign-side", "world"],
  session: ["#session-side", "world"],
  page: ["#panel", "page"],
  "add-link": ["#add-link", "page"],
  map: ["#map", "map"],
  "add-map": ["#add-map, #maps", "world"],
  maps: ["#maps", "map"],
  "map-3d": ["#map-3d", "map"],
  layers: ["#layers", "map"],
  "edit-map": ["#edit-map", "map"],
  shape: ["#shape", "clean"],
  "pin-icons": ["#pin-icons", "map"],
  "name-pins": ["#name-pins", "map"],
  environment: ["#environment", "map"],
  "add-road": ["#add-road", "map"],
  automize: ["#automize", "map"],
  measure: ["#measure", "map"],
  "paint-map": ["#paint-map", "clean"],
  today: ["#today, #small-today", "map"],
  journey: ["#journey", "campaign"],
  party: ["#party", "campaign"],
} satisfies Record<string, [string, Needs]>;

export type Target = keyof typeof TARGETS;
