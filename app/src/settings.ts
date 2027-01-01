// What the user sets in the options. All of it is remembered on this computer and is no
// part of a world: another computer may have a smaller screen or a slower graphics card.
//
// A new setting needs three things: its values here, its words in `texts.settings`,
// and its place in `options.ts`. Whoever goes by it asks `setting` each time, or
// listens with `onSetting`.

const yesNo = ["on", "off"] as const;

/** `usual` is what holds until the user chooses. "on" and "off" are shown as a switch. */
const SETTINGS = {
  quality: { values: ["auto", "high", "medium", "low"], usual: "auto" },
  shadows: { values: yesNo, usual: "on" },
  trees: { values: ["all", "fewer"], usual: "all" },
  treeDetail: { values: ["high", "near", "low"], usual: "near" },
  moves: { values: yesNo, usual: "on" },
  fps: { values: yesNo, usual: "off" },

  // The look of all maps in 3D that have none of their own: see styles.ts.
  forest: { values: ["realistic", "cartoon", "autumn", "snow", "dead", "old"], usual: "realistic" },
  ground: { values: ["realistic", "meadow", "cartoon", "desert", "snow", "ash", "old"], usual: "realistic" },
  mountains: { values: ["realistic", "cartoon", "snow", "red", "volcanic", "old"], usual: "realistic" },
  water: { values: ["realistic", "cartoon", "frozen", "old"], usual: "realistic" },
  roads: { values: ["realistic", "paved", "cartoon", "snow", "old"], usual: "realistic" },
  buildings: { values: ["realistic", "cartoon", "wooden", "snow", "old"], usual: "realistic" },
  // "dusk" is called sunset since there is a sunrise. Worlds and computers keep the old word.
  light: { values: ["sunrise", "day", "dusk", "night"], usual: "day" },
  sky: { values: yesNo, usual: "on" },
  hourLight: { values: yesNo, usual: "on" },

  distances: { values: ["both", "miles", "km"], usual: "both" },
  newMaps: { values: ["2d", "3d"], usual: "2d" },
  wheel: { values: ["slow", "normal", "fast"], usual: "normal" },

  size: { values: ["80", "90", "100", "110", "125", "150"], usual: "100" },
  reading: { values: ["small", "normal", "large"], usual: "normal" },
  toolNames: { values: ["room", "never"], usual: "room" },
  animations: { values: ["system", "fewer"], usual: "system" },

  previews: { values: yesNo, usual: "on" },
  undoStays: { values: ["12", "30", "always"], usual: "12" },
  start: { values: ["last", "worlds"], usual: "last" },
  news: { values: yesNo, usual: "on" },

  // What is written on the timeline by itself.
  tellTravels: { values: yesNo, usual: "on" },
  tellCombats: { values: yesNo, usual: "on" },
  tellDays: { values: yesNo, usual: "on" },
} as const;

export type Setting = keyof typeof SETTINGS;
export type Value<S extends Setting> = (typeof SETTINGS)[S]["values"][number];

export const SETTING_NAMES = Object.keys(SETTINGS) as Setting[];
export const valuesOf = <S extends Setting>(name: S): readonly Value<S>[] => SETTINGS[name].values;
export const usualOf = <S extends Setting>(name: S): Value<S> => SETTINGS[name].usual;
export const isSwitch = (name: Setting) => (SETTINGS[name].values as readonly string[]) === yesNo;

const keyOf = (name: Setting) => `setting ${name}`;
const listeners = new Map<Setting, Set<() => void>>();

/** Another version may have kept a value that this one does not know. */
export function setting<S extends Setting>(name: S): Value<S> {
  const kept = localStorage.getItem(keyOf(name)) as Value<S> | null;
  return kept !== null && valuesOf(name).includes(kept) ? kept : SETTINGS[name].usual;
}

export function setSetting<S extends Setting>(name: S, to: Value<S>) {
  if (to === setting(name)) return;
  if (to === SETTINGS[name].usual) localStorage.removeItem(keyOf(name));
  else localStorage.setItem(keyOf(name), to);
  for (const tell of [...(listeners.get(name) ?? [])]) tell();
}

export const isUsual = (name: Setting) => setting(name) === SETTINGS[name].usual;
export const reset = (name: Setting) => setSetting(name, SETTINGS[name].usual);

/** Calls `changed` after each change, until what it returns is called. */
export function onSetting(name: Setting, changed: () => void): () => void {
  const all = listeners.get(name) ?? new Set();
  listeners.set(name, all.add(changed));
  return () => void all.delete(changed);
}

/** Versions before 0.51 kept one of these, the only one they had, under another name.
 * Not done by itself, because workers read this file too and have no memory. */
export function bringOver() {
  const still = "still maps";
  if (localStorage.getItem(still) === null) return;
  setSetting("moves", "off");
  localStorage.removeItem(still);
}
