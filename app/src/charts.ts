// What the family tree and the organization chart have in common: cards at their
// places, and the lines between them. Neither is saved; both come from the links.
import type { Tie } from "./backend";

export type Card = {
  /** A record can have several cards in the chart of organizations. */
  key: string;
  record: string;
  /** The middle of it. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** What is said below the name, whoever is chosen. */
  note: string;
  /** Joined to the card above it, as one box. */
  joined?: boolean;
};
export type Point = { x: number; y: number };
export type Stroke = {
  /** Several, if the line has branches. */
  paths: Point[][];
  kind: "line" | "couple";
  /** Only a rumor, or not true. */
  unsure: boolean;
  /** The records that it joins. */
  of: string[];
};
export type Chart = {
  cards: Card[];
  strokes: Stroke[];
  /** The records that matter for the chosen one, with what they are to it, and the
   * nearest of them, which the camera keeps in view. */
  around: (record: string) => { words: Map<string, string>; nearest: Set<string> };
};
/** A tie, and what is said about it in words. */
export type Said = { tie: Tie; sure: boolean; said: string };

export const listIn = <K, V>(map: Map<K, V[]>, key: K): V[] => {
  let list = map.get(key);
  if (!list) map.set(key, (list = []));
  return list;
};

/** Those of one of these ready types, each pair once per type. A link that is true
 * counts before a rumor of the same. */
export function tiesOf(all: Said[], keys: readonly string[], bothWays: readonly string[] = []): Map<string, Said[]> {
  const found = new Map<string, Map<string, Said>>(keys.map((key) => [key, new Map()]));
  for (const one of all) {
    const { key, from, to } = one.tie;
    const pairs = found.get(key ?? "");
    if (!pairs) continue;
    const pair = bothWays.includes(key!) && to < from ? `${to} ${from}` : `${from} ${to}`;
    const known = pairs.get(pair);
    if (!known || (one.sure && !known.sure)) pairs.set(pair, one);
  }
  return new Map([...found].map(([key, pairs]) => [key, [...pairs.values()]]));
}

/** Puts separate parts beside and below each other, the largest first. */
export function pack(parts: { cards: Card[]; strokes: Stroke[] }[], gap: number): Pick<Chart, "cards" | "strokes"> {
  const sized = parts.map((part) => {
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { x, y, width, height } of part.cards) {
      [left, right] = [Math.min(left, x - width / 2), Math.max(right, x + width / 2)];
      [top, bottom] = [Math.min(top, y - height / 2), Math.max(bottom, y + height / 2)];
    }
    return { ...part, left, top, width: right - left, height: bottom - top };
  });
  sized.sort((a, b) => b.height - a.height || b.width - a.width);
  const area = sized.reduce((sum, p) => sum + (p.width + gap) * (p.height + gap), 0);
  const most = Math.max(Math.sqrt(area * 1.5), ...sized.map((p) => p.width));
  let [x, y, row] = [0, 0, 0];
  for (const part of sized) {
    if (x > 0 && x + part.width > most) [x, y, row] = [0, y + row + gap, 0];
    const [dx, dy] = [x - part.left, y - part.top];
    for (const card of part.cards) [card.x, card.y] = [card.x + dx, card.y + dy];
    for (const { paths } of part.strokes) for (const path of paths) for (const p of path) [p.x, p.y] = [p.x + dx, p.y + dy];
    x += part.width + gap;
    row = Math.max(row, part.height);
  }
  return { cards: sized.flatMap((p) => p.cards), strokes: sized.flatMap((p) => p.strokes) };
}
