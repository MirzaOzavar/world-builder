// The colors that the user chose in the options, for tabs, buttons and categories. Like all
// settings they are remembered on this computer. What has none keeps its color from
// `theme.css`. Colors that tell something, such as those of allies and enemies, are not here.
//
// Each part that can have a color has a name, such as "tool-notes" or "category-characters".
// Its color is the variable of that name, so everything drawn with it changes by itself;
// a canvas has to be drawn again, and listens with `onColors`.
import { fromHex, toHex, type Color } from "./colors";

const KEY = "colors";
const SIDE = "side-";
/** The tabs above the list. Their sheets and some titles have their color too. */
export const SIDES = ["world", "campaign", "session"] as const;

/** The lightest of the surfaces that words in these colors stand on. */
const FIELD = fromHex("#16213a");
/** What words need to be read well, by the rules for web pages. */
export const READABLE = 4.5;

const brightness = (color: Color) => {
  const [r, g, b] = color.map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (one: Color, other: Color) => {
  const [dark, light] = [brightness(one), brightness(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

/** The same color, with as much white in it as makes words in it readable. */
export function readable(hex: string): string {
  const color = fromHex(hex);
  for (let white = 0; ; white += 0.02) {
    const mixed = color.map((n) => Math.round(n + (255 - n) * Math.min(1, white))) as unknown as Color;
    if (contrast(mixed, FIELD) >= READABLE) return toHex(mixed);
  }
}

const chosen = new Map<string, string>();
const listeners = new Set<() => void>();
export const onColors = (changed: () => void) => void listeners.add(changed);

export const chosenColor = (part: string) => chosen.get(part);
export const anyChosen = () => chosen.size > 0;

function apply(part: string) {
  const { style } = document.documentElement;
  const hex = chosen.get(part);
  const color = hex && readable(hex);
  const put = (name: string, value: string | undefined) => (value ? style.setProperty(name, value) : style.removeProperty(name));
  put(`--${part}`, color);
  if (!part.startsWith(SIDE)) return;
  const side = part.slice(SIDE.length);
  put(`--${side}`, color);
  put(`--${side}-sheet`, color && `color-mix(in srgb, ${color} 10%, var(--back))`);
  put(`--${side}-edge`, color && `color-mix(in srgb, ${color} 45%, var(--back))`);
}

function changed(parts: string[]) {
  parts.forEach(apply);
  if (chosen.size) localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(chosen)));
  else localStorage.removeItem(KEY);
  for (const tell of listeners) tell();
}

/** Without a color the part has its usual one again. */
export function setColor(part: string, hex: string | undefined) {
  if (hex === chosen.get(part)) return;
  if (hex) chosen.set(part, hex);
  else chosen.delete(part);
  changed([part]);
}

export function resetColors() {
  const parts = [...chosen.keys()];
  chosen.clear();
  changed(parts);
}

/** Reads what was chosen before. What is no color is left out. */
export function setUpColors() {
  let kept: unknown;
  try {
    kept = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return;
  }
  for (const [part, hex] of Object.entries(kept ?? {})) {
    if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) continue;
    chosen.set(part, hex);
    apply(part);
  }
}
