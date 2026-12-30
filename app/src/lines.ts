// The lines of roads on a map.
import type { Pin, Road } from "./backend";

/** A place on the map, from 0 to 1 each way. */
export type Place = [u: number, v: number];

/** The places of pins and roads are kept as parts of the image, 0 to 1000000, so that
 * they stay when a larger or smaller drawing replaces it. */
export const PARTS = 1_000_000;

export const placeOf = ({ x, y }: { x: number; y: number }): Place => [x / PARTS, y / PARTS];

export const asPlaces = (points: Road["points"]) => points.map(([x, y]): Place => [x / PARTS, y / PARTS]);
export const asPoints = (line: Place[]) => line.map((at) => at.map((n) => Math.round(Math.min(1, Math.max(0, n)) * PARTS)) as Road["points"][number]);

/** The points of a road. It always begins and ends at its pins, also when another
 * computer moved one of them. */
export function pathOf(road: Road, pins: Pin[]): Place[] {
  const at = (id: string) => pins.filter((p) => p.id === id).map(placeOf);
  if (road.joints) return curve([...at(road.from), ...asPlaces(road.joints), ...at(road.to)]);
  return [...at(road.from), ...asPlaces(road.points.slice(1, -1)), ...at(road.to)];
}

/** So many pieces a curve has between two of its joints. */
export const PIECES = 12;

/** A line that goes smoothly through all of these places. With two it is straight. */
export function curve(joints: Place[]): Place[] {
  if (joints.length < 3) return joints;
  const line: Place[] = [joints[0]];
  // Steps by the root of the distance keep it from making loops.
  const step = ([ax, ay]: Place, [bx, by]: Place) => Math.max(1e-4, Math.sqrt(Math.hypot(bx - ax, by - ay)));
  for (let i = 1; i < joints.length; i++) {
    const [b, c] = [joints[i - 1], joints[i]];
    // Beyond both ends it goes on as it came.
    const a = joints[i - 2] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]];
    const d = joints[i + 1] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
    const t1 = step(a, b);
    const t2 = t1 + step(b, c);
    const t3 = t2 + step(c, d);
    for (let n = 1; n <= PIECES; n++) {
      const t = t1 + ((t2 - t1) * n) / PIECES;
      const mix = (p: Place, q: Place, from: number, to: number): Place => {
        const part = (t - from) / (to - from);
        return [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part];
      };
      const [ab, bc, cd] = [mix(a, b, 0, t1), mix(b, c, t1, t2), mix(c, d, t2, t3)];
      line.push(n === PIECES ? c : mix(mix(ab, bc, 0, t2), mix(bc, cd, t1, t3), t1, t2));
    }
  }
  return line;
}

/** So near the joints of a road that was found bring a curve to it, and so many it gets. */
const [CLOSE, MOST] = [0.005, 60];

/** The joints that keep the shape of a line when they are made a curve, without its ends. */
export function jointsOf(line: Place[]): Place[] {
  // A curve can also leave a line between two of its points.
  const fine: Place[] = line.slice(0, 1);
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const parts = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.01) || 1;
    for (let n = 1; n <= parts; n++) fine.push([ax + ((bx - ax) * n) / parts, ay + ((by - ay) * n) / parts]);
  }
  const taken = [0, fine.length - 1];
  while (taken.length < MOST + 2) {
    const now = curve(taken.map((i) => fine[i]));
    let [most, far] = [CLOSE, -1];
    fine.forEach((at, i) => {
      const { away } = nearest(now, at);
      if (away > most && !taken.includes(i)) [most, far] = [away, i];
    });
    if (far < 0) break;
    taken.push(far);
    taken.sort((a, b) => a - b);
  }
  return taken.slice(1, -1).map((i) => fine[i]);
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
