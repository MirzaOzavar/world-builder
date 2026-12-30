// Finds the way of least effort over a grid of points, for roads and for measuring.
import { nearest, type Place } from "./lines";

/** For the square of the slope, so that a long and gentle way is better than a short
 * and steep one. */
const STEEP = 3;
/** So wide a map is, in the units of height. */
const LONG = 16;

/** Eight directions, and eight between them. The latter also touch two more points. */
const STEPS: [number, number][] = [];
for (let y = -2; y <= 2; y++) {
  for (let x = -2; x <= 2; x++) if ((x || y) && (Math.abs(x) + Math.abs(y) === 3 || Math.max(Math.abs(x), Math.abs(y)) === 1)) STEPS.push([x, y]);
}

// The searches look at millions of steps, so they make no lists on the way.
const DX = Int32Array.from(STEPS, ([x]) => x);
const DY = Int32Array.from(STEPS, ([, y]) => y);
const FAR = Float64Array.from(STEPS, ([x, y]) => Math.hypot(x, y));

/** Points in the order of their effort. */
class Queue {
  private readonly points: number[] = [];
  private readonly efforts: number[] = [];

  get length() {
    return this.points.length;
  }

  add(point: number, effort: number) {
    const { points, efforts } = this;
    let i = points.length;
    while (i) {
      const up = (i - 1) >> 1;
      if (efforts[up] <= effort) break;
      points[i] = points[up];
      efforts[i] = efforts[up];
      i = up;
    }
    points[i] = point;
    efforts[i] = effort;
  }

  take(): number {
    const { points, efforts } = this;
    const first = points[0];
    const point = points.pop()!;
    const effort = efforts.pop()!;
    const count = points.length;
    if (!count) return first;
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if (next >= count) break;
      if (next + 1 < count && efforts[next + 1] < efforts[next]) next++;
      if (efforts[next] >= effort) break;
      points[i] = points[next];
      efforts[i] = efforts[next];
      i = next;
    }
    points[i] = point;
    efforts[i] = effort;
    return first;
  }
}

export type Field = {
  width: number;
  height: number;
  heights: Float32Array;
  /** How much each point takes. Nobody passes where it is 0. */
  effort: Float32Array;
  paved: Uint8Array;
  /** How much of the effort on open, flat land is left on a road that is there already. */
  road: number;
  /** A road takes this part of what the land under it takes, not of open, flat land. */
  uneven?: boolean;
  /** How long a step to the right and one down are. */
  step: Place;
  /** Only along points that lie side by side like beads, such as those of a road. */
  thin?: boolean;
  /** The country of each point. Nobody passes from one to another. */
  within?: Uint8Array;
};

/** The points that roads lead over. */
export function pavedBy(roads: Place[][], w: number, h: number): Uint8Array {
  const paved = new Uint8Array(w * h);
  for (const road of roads) for (const i of under(road, w)) paved[i] = 1;
  return paved;
}

/** The points that a line leads over. One that it stays on comes several times. */
export function under(line: Place[], w: number): number[] {
  const points: number[] = [];
  for (let i = 1; i < line.length; i++) {
    const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
    const parts = Math.ceil(2 * Math.hypot(bx - ax, by - ay)) || 1;
    for (let n = 0; n <= parts; n++) points.push(Math.round(ay + ((by - ay) * n) / parts) * w + Math.round(ax + ((bx - ax) * n) / parts));
  }
  return points;
}

/** The nearest point that has what is looked for, or -1 if none is within reach. */
export function nearestPoint([x, y]: Place, reach: number, w: number, h: number, has: (i: number) => boolean) {
  let [found, best] = [-1, reach + 1];
  for (let py = Math.max(0, Math.floor(y - reach)); py <= Math.min(h - 1, y + reach); py++) {
    for (let px = Math.max(0, Math.floor(x - reach)); px <= Math.min(w - 1, x + reach); px++) {
      const away = Math.hypot(px - x, py - y);
      if (away < best && has(py * w + px)) [found, best] = [py * w + px, away];
    }
  }
  return found;
}

/** Like `Math.hypot`, but much faster. */
const away = (x: number, y: number) => Math.sqrt(x * x + y * y);

/** How long one step on the ground is in units of height. */
const unitOf = ({ width, height }: Field) => LONG / (Math.max(width, height) - 1);

/** What one of the `STEPS` from a point to the next takes, or Infinity where nobody passes. */
function stepping(field: Field) {
  const { width: w, heights, effort, paved, road, uneven, step, thin, within } = field;
  const unit = unitOf(field);
  const ways = Float64Array.from(STEPS, ([dx, dy]) => Math.hypot(dx * step[0], dy * step[1]));
  // What a step passes between its two points.
  const passed = STEPS.map(([dx, dy]) => {
    const [half, down] = [Math.abs(dx) > 1 ? dx / 2 : dx, Math.abs(dy) > 1 ? dy / 2 : dy];
    return [Math.abs(dy) > 1 ? down * w : half, Math.abs(dx) > 1 || Math.abs(dy) > 1 ? down * w + half : down * w];
  });
  const [one, other] = [0, 1].map((side) => Int32Array.from(passed, (p) => p[side]));
  return (i: number, n: number, next: number): number => {
    if (!effort[next] || (within && within[next] !== within[i])) return Infinity;
    const long = FAR[n];
    let over = (effort[i] + effort[next]) / 2;
    if (thin) {
      if (long > 1.5) return Infinity;
    } else if (DX[n] && DY[n]) {
      const p = i + one[n];
      const q = i + other[n];
      if (within && (within[p] !== within[i] || within[q] !== within[i])) return Infinity;
      if (effort[p] && effort[q]) over = (effort[i] + effort[next] + effort[p] + effort[q]) / 4;
      // A road leads on slantwise, also where it has water on both sides.
      else if (long > 1.5 || !paved[i] || !paved[next]) return Infinity;
    }
    const slope = (heights[next] - heights[i]) / (long * unit);
    const along = paved[i] && paved[next] ? road : 1;
    return ways[n] * along * (along < 1 && !uneven ? 1 : over + STEEP * slope * slope);
  };
}

/** The way of least effort from one point to another. There may be none. */
export function leastEffort(field: Field, start: number, end: number): Place[] | undefined {
  const { width: w, height: h, effort, paved, road, step } = field;
  const count = w * h;
  const taking = stepping(field);
  // No way is shorter than the straight line, so what is nearer to the end comes first.
  const least = paved.includes(1) ? road : 1;
  const [ex, ey] = [end % w, Math.floor(end / w)];
  const spent = new Float32Array(count).fill(Infinity);
  const before = new Int32Array(count).fill(-1);
  const done = new Uint8Array(count);
  const queue = new Queue();
  spent[start] = 0;
  queue.add(start, 0);
  while (queue.length) {
    const i = queue.take();
    if (i === end) break;
    if (done[i]) continue;
    done[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    for (let n = 0; n < DX.length; n++) {
      const nx = x + DX[n];
      const ny = y + DY[n];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (done[next] || !effort[next]) continue;
      const now = spent[i] + taking(i, n, next);
      if (now >= spent[next]) continue;
      spent[next] = now;
      before[next] = i;
      queue.add(next, now + least * away((nx - ex) * step[0], (ny - ey) * step[1]));
    }
  }
  if (start !== end && before[end] < 0) return;
  const way: Place[] = [];
  for (let i = end; i >= 0; i = before[i]) way.push([i % w, Math.floor(i / w)]);
  return way.reverse();
}

/** Two of several places that are neighbors, what the way between them takes, and how
 * long it is in points. */
export type Link = { a: number; b: number; effort: number; long: number };

/** Which of many places are neighbors: the land of each reaches as far as no other place
 * is nearer, by the effort of the way. All are found in one search, and the least net
 * that joins every place consists only of links between neighbors. */
export function neighbors(field: Field, starts: number[]): Link[] {
  const { width: w, height: h, effort } = field;
  const count = w * h;
  const taking = stepping(field);
  const spent = new Float32Array(count).fill(Infinity);
  const long = new Float32Array(count);
  const owner = new Int32Array(count).fill(-1);
  const done = new Uint8Array(count);
  const queue = new Queue();
  starts.forEach((i, place) => {
    spent[i] = 0;
    owner[i] = place;
    queue.add(i, 0);
  });
  while (queue.length) {
    const i = queue.take();
    if (done[i]) continue;
    done[i] = 1;
    const x = i % w;
    const y = (i - x) / w;
    for (let n = 0; n < DX.length; n++) {
      const nx = x + DX[n];
      const ny = y + DY[n];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (done[next] || !effort[next]) continue;
      const now = spent[i] + taking(i, n, next);
      if (now >= spent[next]) continue;
      spent[next] = now;
      long[next] = long[i] + FAR[n];
      owner[next] = owner[i];
      queue.add(next, now);
    }
  }
  const links = new Map<number, Link>();
  // The other half of the steps is the same way back.
  const ahead = STEPS.flatMap(([dx, dy], n) => (dy > 0 || (!dy && dx > 0) ? [n] : []));
  for (let i = 0; i < count; i++) {
    if (owner[i] < 0) continue;
    const [x, y] = [i % w, Math.floor(i / w)];
    for (const n of ahead) {
      const [nx, ny] = [x + STEPS[n][0], y + STEPS[n][1]];
      if (nx < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (owner[next] < 0 || owner[next] === owner[i]) continue;
      const [a, b] = owner[i] < owner[next] ? [owner[i], owner[next]] : [owner[next], owner[i]];
      const all = spent[i] + taking(i, n, next) + spent[next];
      const key = a * starts.length + b;
      if (all < (links.get(key)?.effort ?? Infinity)) links.set(key, { a, b, effort: all, long: long[i] + FAR[n] + long[next] });
    }
  }
  return [...links.values()].sort((one, other) => one.effort - other.effort);
}

/** Measures along roads, from one point on them to another. */
export class Along {
  private readonly spent: Float32Array;
  /** In which search a point was reached, so that nothing has to be cleared. */
  private readonly reached: Uint32Array;
  private search = 0;

  constructor(
    /** It may change between two searches. */
    private readonly paved: Uint8Array,
    private readonly w: number,
  ) {
    this.spent = new Float32Array(paved.length);
    this.reached = new Uint32Array(paved.length);
  }

  /** The length in points, or Infinity if it is more than `most`. */
  length(from: number, to: number, most = Infinity): number {
    return this.walk(from, to, most) ? this.spent[to] : Infinity;
  }

  /** The lengths to several points. */
  lengths(from: number, to: number[]): number[] {
    this.walk(from);
    return to.map((i) => (i >= 0 && this.reached[i] === this.search ? this.spent[i] : Infinity));
  }

  /** Goes on until it arrives, or to the end of all roads. */
  private walk(from: number, to = -1, most = Infinity): boolean {
    const { paved, w, spent, reached } = this;
    const search = ++this.search;
    const queue = new Queue();
    spent[from] = 0;
    reached[from] = search;
    queue.add(from, 0);
    while (queue.length) {
      const i = queue.take();
      const now = spent[i];
      if (now > most) break;
      if (i === to) return true;
      const x = i % w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = i + dy * w + dx;
          if (x + dx < 0 || x + dx >= w || !paved[next]) continue;
          const far = now + (dx && dy ? Math.SQRT2 : 1);
          if (reached[next] === search && spent[next] <= far) continue;
          spent[next] = far;
          reached[next] = search;
          queue.add(next, far);
        }
      }
    }
    return false;
  }
}

/** What the straight way between two places takes. */
function straight(field: Field, [ax, ay]: Place, [bx, by]: Place) {
  const { width: w, heights, effort, paved, road, step } = field;
  const long = Math.hypot(bx - ax, by - ay);
  const parts = Math.ceil(2 * long);
  if (!parts) return 0;
  const unit = unitOf(field);
  const way = Math.hypot((bx - ax) * step[0], (by - ay) * step[1]) / parts;
  const points = Array.from({ length: parts + 1 }, (_, n) => Math.round(ay + ((by - ay) * n) / parts) * w + Math.round(ax + ((bx - ax) * n) / parts));
  let sum = 0;
  for (let n = 1; n <= parts; n++) {
    const [a, b] = [points[n - 1], points[n]];
    if (!effort[a] || !effort[b]) return Infinity;
    if (paved[a] && paved[b]) {
      sum += way * road;
      continue;
    }
    // Over a whole step, because half of one often stays on the same point.
    const from = points[Math.max(0, n - 2)];
    const slope = (heights[b] - heights[from]) / ((long / parts) * Math.min(n, 2) * unit);
    sum += way * ((effort[a] + effort[b]) / 2 + STEEP * slope * slope);
  }
  return sum;
}

/** Goes straight wherever this is no more effort. A way from point to point has only
 * sixteen directions, which makes it longer than it is. */
export function straightened(field: Field, way: Place[]): Place[] {
  const sums = [0];
  for (let i = 1; i < way.length; i++) sums.push(sums[i - 1] + straight(field, way[i - 1], way[i]));
  const needed = new Uint8Array(way.length);
  needed[0] = needed[way.length - 1] = 1;
  const open: [number, number][] = [[0, way.length - 1]];
  for (let part = open.pop(); part; part = open.pop()) {
    const [a, b] = part;
    if (b - a < 2 || straight(field, way[a], way[b]) <= (sums[b] - sums[a]) * 1.002) continue;
    let [most, far] = [-1, a + 1];
    for (let i = a + 1; i < b; i++) {
      const { away } = nearest([way[a], way[b]], way[i]);
      if (away > most) [most, far] = [away, i];
    }
    needed[far] = 1;
    open.push([a, far], [far, b]);
  }
  return way.filter((_, i) => needed[i]);
}

/** Puts what lies on a road onto its line. */
export const joined = (way: Place[], roads: Place[][], within: number) =>
  way.map((point): Place => {
    for (const road of roads) {
      const { at, away } = nearest(road, point);
      if (away < within) return at;
    }
    return point;
  });
