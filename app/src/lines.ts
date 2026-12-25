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
