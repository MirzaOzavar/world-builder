// The looks of a map in 3D: each part of it has several, and ready ones set all parts at
// once. Which there are is said in `settings.ts`, because all maps on a computer share
// what is chosen there. A map can also have a look of its own, which is kept in the world.
import { setSetting, setting, usualOf, valuesOf, type Setting, type Value } from "./settings";

/** In the order in which they are offered. */
export const PARTS = ["forest", "ground", "mountains", "water", "roads", "buildings", "light"] as const satisfies Setting[];
export type Part = (typeof PARTS)[number];
export type Style<P extends Part> = Value<P>;
export type Styles = { [P in Part]: Style<P> };

/** The light is no part of these, and stays as it is. */
type Set = Omit<Styles, "light">;
const USUAL: Set = { forest: "realistic", ground: "realistic", mountains: "realistic", water: "realistic", roads: "realistic", buildings: "realistic" };
export const SETS = {
  realistic: USUAL,
  meadow: { ...USUAL, ground: "meadow" },
  cartoon: { forest: "cartoon", ground: "cartoon", mountains: "cartoon", water: "cartoon", roads: "cartoon", buildings: "cartoon" },
  autumn: { ...USUAL, forest: "autumn", ground: "meadow", roads: "paved" },
  winter: { forest: "snow", ground: "snow", mountains: "snow", water: "frozen", roads: "snow", buildings: "snow" },
  desert: { ...USUAL, ground: "desert", mountains: "red" },
  dark: { ...USUAL, forest: "dead", ground: "ash", mountains: "volcanic" },
  old: { forest: "old", ground: "old", mountains: "old", water: "old", roads: "old", buildings: "old" },
} satisfies Record<string, Set>;
export type SetName = keyof typeof SETS;
export const SET_NAMES = Object.keys(SETS) as SetName[];

/** How a map looks: `own` is its own look, if it has one. Another version may know other
 * styles than this one, and those look as usual here. */
export function stylesOf(own: Record<string, string> | null | undefined): Styles {
  const style = <P extends Part>(part: P) => {
    if (!own) return setting(part);
    const known = valuesOf(part).find((value) => value === own[part]);
    return known ?? usualOf(part);
  };
  return Object.fromEntries(PARTS.map((part) => [part, style(part)])) as Styles;
}

/** The look of a single thing, if it has one that this version knows. */
export const styleOf = <P extends Part>(part: P, own: string | null | undefined): Style<P> | undefined => valuesOf(part).find((value) => value === own);

/** The ready look that a map has, if it is one of them. */
export const setIn = (styles: Styles): SetName | undefined =>
  SET_NAMES.find((name) => Object.entries(SETS[name]).every(([part, style]) => styles[part as Part] === style));

/** The ready look that a look of one part goes with. The ground of these is the same. */
const FITS: Record<string, SetName> = { snow: "winter", frozen: "winter", dead: "dark", ash: "dark", volcanic: "dark", red: "desert" };
export const setWith = (style: string): SetName => FITS[style] ?? (style as SetName);

/** Changes the look of all maps on this computer that have none of their own. */
export function wearEverywhere(change: Partial<Styles>) {
  for (const part of PARTS) if (change[part]) setSetting(part, change[part]);
}
