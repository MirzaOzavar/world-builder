// Where a road crosses water: on a bridge, or not.
import { FRESH, SEA, type Kinds } from "./coast";
import type { Place } from "./lines";

/** No bridge is longer, as a part of the longer side of the map. */
export const LONGEST_BRIDGE = 0.056;
/** So close together the points of a road are looked at, in points of the clean map. */
const STEP = 0.7;
/** A pin may stand so far out in the water, as a part of the longer side. */
const HARBOUR = 0.03;

/** What is under a road where it crosses water. */
export type Crossing = { bridges: Place[][]; over: Set<"sea" | "lake"> };

/** Follows a road over the clean map. Rivers and narrow lakes get a bridge. */
export function crossings(line: Place[], { width: w, height: h, kinds }: Kinds): Crossing {
  const points: Place[] = line.slice(0, 1);
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const parts = Math.ceil(Math.hypot((bx - ax) * w, (by - ay) * h) / STEP);
    for (let n = 1; n <= parts; n++) points.push([ax + ((bx - ax) * n) / parts, ay + ((by - ay) * n) / parts]);
  }
  const under = points.map(([u, v]) => kinds[Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w))]);
  const longer = Math.max(w, h);
  const found: Crossing = { bridges: [], over: new Set() };
  for (let i = 0; i < points.length; i++) {
    const kind = under[i];
    if (kind !== FRESH && kind !== SEA) continue;
    let last = i;
    while (last + 1 < points.length && under[last + 1] === kind) last++;
    const long = ((last - i + 1) * STEP) / longer;
    const atEnd = i === 0 || last === points.length - 1;
    if (kind === FRESH && !atEnd && long <= LONGEST_BRIDGE) {
      // From bank to bank.
      const [from, to] = [Math.max(0, i - 3), Math.min(points.length - 1, last + 3)];
      found.bridges.push(points.slice(from, to + 1));
    } else if (!atEnd || long > HARBOUR) found.over.add(kind === SEA ? "sea" : "lake");
    i = last;
  }
  return found;
}
