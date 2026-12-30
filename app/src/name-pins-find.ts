// Which of the names that are written on a map are those of which records.
import type { Written } from "./backend";
import { calm } from "./import-draft";

export type Place = { id: string; names: string[] };
/** A pin that is not there yet. Without a record it would get a new one. */
export type Found = { record?: string; name: string; text: string; sure: boolean; x: number; y: number };

/** Only the letters, without their marks: maps often leave these out. */
export const letters = (name: string) =>
  name.replace(/[ıİ]/g, "i").toLowerCase().replace(/ø/g, "o").replace(/ł/g, "l").replace(/æ/g, "ae").replace(/ß/g, "ss").normalize("NFD").replace(/[^\p{L}\d]/gu, "");

/** How alike two names are, from 0 to 1: twice what they have in common in the same
 * order, of all their letters. */
export function likeness(a: string, b: string): number {
  if (a === b) return 1;
  let row = new Uint16Array(b.length + 1);
  for (const letter of a) {
    const next = new Uint16Array(b.length + 1);
    for (let i = 0; i < b.length; i++) next[i + 1] = letter === b[i] ? row[i] + 1 : Math.max(row[i + 1], next[i]);
    row = next;
  }
  return (2 * row[b.length]) / (a.length + b.length);
}

// Measured on trial maps: below this, other places are meant.
const ALIKE = 0.7;
const SURE = 0.95;
/** Names this short are too much like others. */
const SHORT = 4;
/** What a pin points at is above its name, in heights of the letters. */
const ABOVE = 1.4;
/** But not further, in millionths of the height of the map: large letters name whole lands. */
const FURTHEST = 50_000;

const pointOf = ({ x, y, height }: Pick<Written, "x" | "y" | "height">) => ({ x, y: Math.max(0, Math.round(y - Math.min(ABOVE * height, FURTHEST))) });

/** `aspect` is the width of the map divided by its height. `titles` are names of the map
 * and the world, which often stand in its corner. */
export function findPlaces(written: Written[], places: Place[], titles: string[], aspect: number): Found[] {
  type Reading = { text: string; plain: string; parts: Written[]; at: Pick<Written, "x" | "y" | "height"> };
  const single = written.map((w): Reading => ({ text: w.text, plain: letters(w.text), parts: [w], at: w })).filter((r) => r.plain.length > 1);
  // A name can stand in two lines, one below the other.
  const double = written.flatMap((a) =>
    written
      .filter((b) => b !== a && b.y > a.y && b.y - a.y < 1.1 * (a.height + b.height) / 1.5 && Math.abs(a.x - b.x) * aspect < Math.max(a.length, b.length) / 2)
      .map((b): Reading => ({ text: `${a.text} ${b.text}`, plain: letters(a.text + b.text), parts: [a, b], at: a })),
  );
  const known = places.map((p) => ({ ...p, plain: [...new Set(p.names.map(letters))].filter((n) => n.length > 1) }));
  const plainTitles = titles.map(letters);
  const fits = [...single, ...double].flatMap((reading) =>
    known.flatMap((place) => {
      const like = Math.max(0, ...place.plain.map((name) => (Math.min(name.length, reading.plain.length) <= SHORT && name !== reading.plain ? 0 : likeness(name, reading.plain))));
      return like >= ALIKE ? [{ reading, place, like }] : [];
    }),
  );
  // The best fit first; the larger letters if it stands there twice.
  fits.sort((a, b) => b.like - a.like || b.reading.parts.length - a.reading.parts.length || b.reading.at.height - a.reading.at.height);
  const [used, given] = [new Set<Written>(), new Set<string>()];
  const found: Found[] = [];
  for (const { reading, place, like } of fits) {
    if (given.has(place.id) || reading.parts.some((p) => used.has(p))) continue;
    given.add(place.id);
    for (const part of reading.parts) used.add(part);
    const sure = like >= SURE && !plainTitles.includes(reading.plain);
    found.push({ record: place.id, name: place.names[0], text: reading.text, sure, ...pointOf(reading.at) });
  }
  // A name that stands there twice belongs to the same record.
  const taken = found.map((f) => letters(f.text));
  const seen = new Set<string>();
  for (const w of written) {
    const plain = letters(w.text);
    if (used.has(w) || plain.length < 3 || w.sure < 0.8 || !/^\p{L}/u.test(w.text) || seen.has(plain)) continue;
    if (taken.includes(plain) || plainTitles.includes(plain) || known.some((k) => k.plain.includes(plain))) continue;
    seen.add(plain);
    found.push({ name: calm(w.text), text: w.text, sure: false, ...pointOf(w) });
  }
  return found;
}
