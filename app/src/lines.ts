// The lines of roads on a map.
import type { Pin, Road } from "./backend";

/** A place on the map, from 0 to 1 each way. */
export type Place = [u: number, v: number];

/** The places of pins and roads are kept as parts of the image, 0 to 1000000, so that
 * they stay when a larger or smaller drawing replaces it. */
export const PARTS = 1_000_000;

export const placeOf = ({ x, y }: Pin): Place => [x / PARTS, y / PARTS];

/** The points of a road. It always begins and ends at its pins, also when another
 * computer moved one of them. */
export function pathOf(road: Road, pins: Pin[]): Place[] {
  const at = (id: string) => pins.filter((p) => p.id === id).map(placeOf);
  return [...at(road.from), ...road.points.slice(1, -1).map(([x, y]): Place => [x / PARTS, y / PARTS]), ...at(road.to)];
}

/** The point of a line that is nearest to a place, and how far away it is. */
export function nearest(line: Place[], [x, y]: Place): { at: Place; away: number } {
  let best = { at: line[0], away: Infinity };
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const part = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const at: Place = [ax + dx * part, ay + dy * part];
    const away = Math.hypot(at[0] - x, at[1] - y);
    if (away < best.away) best = { at, away };
  }
  return best;
}

// Below, `aspect` is the width of the map as a part of its height, and lengths are
// measured in widths of the map.

export const distance = ([ax, ay]: Place, [bx, by]: Place, aspect: number) => Math.hypot(bx - ax, (by - ay) / aspect);

export const lengthOf = (line: Place[], aspect: number) =>
  line.reduce((sum, at, i) => sum + (i ? distance(line[i - 1], at, aspect) : 0), 0);

/** How far a bow goes to the side, as a part of its length. */
const BOW = 0.13;
/** A bow between two places. The way back is another one, beside it. */
export function arc(from: Place, to: Place, aspect: number): Place[] {
  const [dx, dy] = [to[0] - from[0], (to[1] - from[1]) / aspect];
  const parts = 24;
  return Array.from({ length: parts + 1 }, (_, i): Place => {
    const part = i / parts;
    const aside = 4 * BOW * part * (1 - part);
    return [from[0] + dx * part + dy * aside, from[1] + (dy * part - dx * aside) * aspect];
  });
}

/** The first part of a line, from 0 to 1. */
export function beginning(line: Place[], part: number, aspect: number): Place[] {
  let left = lengthOf(line, aspect) * part;
  const cut = line.slice(0, 1);
  for (let i = 1; i < line.length && left > 0; i++) {
    const [from, to] = [line[i - 1], line[i]];
    const long = distance(from, to, aspect);
    const share = long > left ? left / long : 1;
    cut.push([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]);
    left -= long;
  }
  return cut;
}
