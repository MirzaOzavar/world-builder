// Names written large over a map, along a curve: where each letter stands, and how it is
// drawn. The flat map and the one in 3D show the same.
import type { Lettering, Pin } from "./backend";
import { PARTS } from "./lines";

/** What can be chosen: the least, the most, and the step between. */
export const RANGES = { size: [40, 1200, 10], curve: [-100, 100, 5], turn: [-90, 90, 5], spacing: [0, 300, 10] } as const;
type Range = keyof typeof RANGES;

export type Kind = "land" | "water" | "mountains";
/** `ink` is the color of the letters and `edge` the one around them, which keeps them
 * readable on every ground. */
type Look = { style: string; weight: number; ink: string; edge: string };
const LOOKS: Record<Kind, Look> = {
  land: { style: "normal", weight: 650, ink: "#2b1c10", edge: "#fff4da" },
  water: { style: "italic", weight: 550, ink: "#e4f2ff", edge: "#12395c" },
  mountains: { style: "italic", weight: 700, ink: "#4f2f16", edge: "#f7ead0" },
};
/** Another version may have written another kind, or another number. */
export const kindOf = ({ kind }: Lettering): Kind => (kind in LOOKS ? (kind as Kind) : "land");
export const within = (name: Range, n: number) => Math.min(RANGES[name][1], Math.max(RANGES[name][0], n));

/** Around marked names. */
const MARKED = "#ffd35a";
/** The color that the user chose for the pin is that of its name too. */
export function lookFor(pin: Pin, lettering: Lettering, marked: boolean): Look {
  const look = LOOKS[kindOf(lettering)];
  const own = /^#[0-9a-f]{6}$/i.test(pin.color) ? { ink: pin.color, edge: LOOKS.land.edge } : {};
  return { ...look, ...own, ...(marked ? { edge: MARKED } : {}) };
}

/** Runs `draw` now, and again once the typeface is there if it is not yet. */
export function withFonts(draw: () => void) {
  draw();
  const missing = Object.values(LOOKS).map((look) => fontOf(look, 20)).filter((font) => !document.fonts.check(font, NAMES));
  if (missing.length) Promise.all(missing.map((font) => document.fonts.load(font, NAMES))).then(draw, console.warn);
}
/** The letters of some languages are in files of their own. */
const NAMES = "Ağaş";

/** Capital letters are so high, as a part of the size of the type. */
const CAPITAL = 0.7;
/** How thick the edge is on each side, as a part of the size of the type. */
export const EDGE = 0.055;
const family = () => getComputedStyle(document.documentElement).getPropertyValue("--writing").trim() || "serif";
export const fontOf = ({ style, weight }: Look, size: number) => `${style} ${weight} ${size}px ${family()}`;

/** A letter by its middle, turned by `angle` in radians. */
export type Letter = { text: string; x: number; y: number; angle: number };
/** A name around 0, in parts of the longer side of the map, with y downwards, before it is
 * turned. `type` is the size of the type, `across` how far its letters reach to each side of
 * the line that their middles are on, and `box` holds all of it: left, top, right, bottom. */
export type Laid = { letters: Letter[]; type: number; long: number; at: (part: number) => Omit<Letter, "text">; across: number; box: [number, number, number, number] };

let measuring: CanvasRenderingContext2D | undefined;
/** What the eye takes for one letter can be several signs. */
const lettersOf = (text: string) => [...new Intl.Segmenter().segment(text)].map((s) => s.segment);

/** How wide the letters of a name are, for a type of size 1. */
function widths(text: string, look: Look): number[] {
  measuring ??= document.createElement("canvas").getContext("2d")!;
  measuring.font = fontOf(look, 100);
  // Some pairs stand closer together than each letter alone would.
  let before = 0;
  let written = "";
  return lettersOf(text).map((letter) => {
    written += letter;
    const all = measuring!.measureText(written).width / 100;
    const own = all - before;
    before = all;
    return own;
  });
}

export function lay(pin: Pin, lettering: Lettering): Laid {
  const look = lookFor(pin, lettering, false);
  const type = within("size", lettering.size) / 10_000 / CAPITAL;
  const space = (within("spacing", lettering.spacing) / 100) * type * CAPITAL;
  const texts = lettersOf(pin.label);
  const wide = widths(pin.label, look).map((w) => w * type);
  const long = Math.max(type / 2, wide.reduce((sum, w) => sum + w, 0) + space * Math.max(0, texts.length - 1));
  const bend = (within("curve", lettering.curve) / 100) * Math.PI;
  // Around its middle, half way between its highest and its lowest point.
  const radius = bend ? long / bend : Infinity;
  const sag = bend ? radius * (1 - Math.cos(bend / 2)) : 0;
  const at = (part: number) => {
    const along = (part - 0.5) * long;
    if (!bend) return { x: along, y: 0, angle: 0 };
    const angle = along / radius;
    return { x: radius * Math.sin(angle), y: radius * (1 - Math.cos(angle)) - sag / 2, angle };
  };
  let from = 0;
  const letters = texts.map((text, i) => {
    const middle = from + wide[i] / 2;
    from += wide[i] + space;
    return { text, ...at(middle / long) };
  });
  const across = type * 0.62;
  const box: Laid["box"] = [0, 0, 0, 0];
  for (let i = 0; i <= 24; i++) {
    const { x, y } = at(i / 24);
    box[0] = Math.min(box[0], x - across);
    box[1] = Math.min(box[1], y - across);
    box[2] = Math.max(box[2], x + across);
    box[3] = Math.max(box[3], y + across);
  }
  return { letters, type, long, at, across, box };
}

/** Where the middle of a name is, from 0 to 1 each way. */
export const middleOf = (pin: Pin, { dx, dy }: Lettering) => ({ u: (pin.x + dx) / PARTS, v: (pin.y + dy) / PARTS });

/** On land in 3D, which has trees and shadows, the edge has to be stronger. */
const STRONG = 0.09;

/** Draws the name for the map in 3D, where `scale` is how many points of the canvas the longer side has. */
export function write(c: CanvasRenderingContext2D, laid: Laid, look: Look, scale: number) {
  const size = laid.type * scale;
  Object.assign(c, { font: fontOf(look, size), textAlign: "center", textBaseline: "alphabetic", lineJoin: "round", lineWidth: 2 * STRONG * size, strokeStyle: look.edge, fillStyle: look.ink });
  // No edge lies over a letter beside it.
  for (const how of ["strokeText", "fillText"] as const) {
    for (const { text, x, y, angle } of laid.letters) {
      c.save();
      c.translate(x * scale, y * scale);
      c.rotate(angle);
      c[how](text, 0, BASE * size);
      c.restore();
    }
  }
}
/** How far below the middle of its letters a line of text stands. */
export const BASE = CAPITAL / 2;

/** How strongly a name is seen whose letters are so high on the screen. One that fills the
 * window would only be in the way of what is below it, and a tiny one cannot be read. */
export function strength(letters: number, window: number): number {
  if (letters < 3.5) return 0;
  const part = letters / window;
  return Math.min(1, Math.max(0.12, 1 - (part - 0.14) / 0.16));
}
/** Weaker names let clicks through to the map. */
export const HELD = 0.5;

/** What words of a name begin with that is water, or a mountain. Short ones are whole words. */
const WATER = /^((sea|lake|bay|gulf|sound|strait|river|ocean)s?$|deniz|okyanus|göl|körfez|nehir|nehr|ırma|boğaz)/u;
const MOUNTAINS = /^((mount|mountain|peak|hill)s?$|dağ|tepe)/u;
const has = (name: string, what: RegExp) => name.toLowerCase().split(/[^\p{L}]+/u).some((word) => what.test(word));

/** What a name looks like at first. `isWet` says whether its pin is on water, if that is
 * known, and `sign` what the pin shows. */
export function firstLettering(pin: Pin, { sign, alone, isWet }: { sign: string | undefined; alone: boolean; isWet: boolean }): Lettering {
  const kind: Kind = sign === "mountain" || sign === "volcano" || has(pin.label, MOUNTAINS) ? "mountains" : isWet || has(pin.label, WATER) ? "water" : "land";
  const now: Lettering = { size: 100, curve: kind === "water" ? -15 : 20, turn: 0, spacing: 60, kind, dx: 0, dy: 0, alone };
  // About a fifth of the map, whatever the name.
  const [least, most, step] = [80, 260, RANGES.size[2]];
  now.size = Math.round(Math.min(most, Math.max(least, (0.2 / lay(pin, now).long) * 100)) / step) * step;
  // Else it would lie over the pin.
  if (!alone) now.dy = Math.round((now.size / 10_000) * 2.2 * PARTS);
  return now;
}
