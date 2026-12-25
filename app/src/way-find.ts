// Finds the way of a road: the least effort from one place to another. It looks at
// some hundred thousand points, so it runs beside the window.
import { distances } from "./grids";
import { CELL, cellsOf } from "./heights";
import { nearest, type Place } from "./lines";
import type { Asked } from "./way";

/** How much more effort a step is than on open, flat land. */
const WATER = 7;
const FOREST = 0.4;
/** Beside the sea a road could fall into it when it is smoothed. */
const SHORE = 1.5;
/** For each unit of height above the lowlands. */
const HIGH = 4;
const LOWLAND = 0.35;
/** For the square of the slope, so that a long and gentle way is better than a short
 * and steep one. */
const STEEP = 3;
/** On a road that is there already. */
const ROAD = 0.6;
/** Even on flat land nobody builds along a ruler. */
const WHIM = 0.9;
const WHIM_SIZE = 22;
/** So wide a map is, in the units of height. */
const LONG = 16;
/** A pin may stand in the sea so far from land, as a part of the longer side. */
const OFFSHORE = 0.03;
/** So far along the way it is smoothed, and so near it joins another road, in points. */
const SMOOTH = 3;
const JOINS = 1.5;

const chance = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
/** From 0 to 1, slowly changing from point to point, and always the same. */
function whim(x: number, y: number) {
  const [cx, cy] = [Math.floor(x / WHIM_SIZE), Math.floor(y / WHIM_SIZE)];
  const soft = (t: number) => t * t * (3 - 2 * t);
  const [a, b] = [soft(x / WHIM_SIZE - cx), soft(y / WHIM_SIZE - cy)];
  const row = (y: number) => chance(cx, y) * (1 - a) + chance(cx + 1, y) * a;
  return row(cy) * (1 - b) + row(cy + 1) * b;
}

/** Eight directions, and eight between them. The latter also touch two more points. */
const STEPS: [number, number][] = [];
for (let y = -2; y <= 2; y++) {
  for (let x = -2; x <= 2; x++) if ((x || y) && (Math.abs(x) + Math.abs(y) === 3 || Math.max(Math.abs(x), Math.abs(y)) === 1)) STEPS.push([x, y]);
}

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
      [points[i], efforts[i]] = [points[up], efforts[up]];
      i = up;
    }
    [points[i], efforts[i]] = [point, effort];
  }

  take(): number {
    const { points, efforts } = this;
    const first = points[0];
    const [point, effort] = [points.pop()!, efforts.pop()!];
    const count = points.length;
    if (!count) return first;
    let i = 0;
    for (;;) {
      let next = 2 * i + 1;
      if (next >= count) break;
      if (next + 1 < count && efforts[next + 1] < efforts[next]) next++;
      if (efforts[next] >= effort) break;
      [points[i], efforts[i]] = [points[next], efforts[next]];
      i = next;
    }
    [points[i], efforts[i]] = [point, effort];
    return first;
  }
}

function find({ relief, from, to, roads }: Asked): Place[] | undefined {
  const { width: w, height: h, heights, lakes, forest } = relief;
  const { across, down: rows } = cellsOf(relief);
  const count = w * h;
  const isSea = (i: number) => heights[i] < 0 && !lakes[i];
  const inland = distances(isSea, w, h);
  /** How long a step is in units of height. */
  const unit = LONG / (Math.max(w, h) - 1);

  const inPoints = ([u, v]: Place): Place => [u * (w - 1), v * (h - 1)];
  const known = roads.map((road) => road.map(inPoints));
  const paved = new Uint8Array(count);
  for (const road of known) {
    for (let i = 1; i < road.length; i++) {
      const [[ax, ay], [bx, by]] = [road[i - 1], road[i]];
      const parts = Math.ceil(2 * Math.hypot(bx - ax, by - ay)) || 1;
      for (let n = 0; n <= parts; n++) {
        paved[Math.round(ay + ((by - ay) * n) / parts) * w + Math.round(ax + ((bx - ax) * n) / parts)] = 1;
      }
    }
  }

  const effort = new Float32Array(count);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (isSea(i)) continue;
      const wooded = forest[Math.min(Math.floor(y / CELL), rows - 1) * across + Math.min(Math.floor(x / CELL), across - 1)];
      let more = WHIM * whim(x, y) + HIGH * Math.max(0, heights[i] - LOWLAND);
      if (lakes[i]) more += WATER;
      else if (wooded) more += FOREST;
      if (inland[i] < 3) more += SHORE;
      effort[i] = 1 + more;
    }
  }

  /** The nearest point on land, because a harbour can stand in the water. */
  const ashore = ([x, y]: Place) => {
    const reach = Math.ceil(OFFSHORE * Math.max(w, h));
    let [found, best] = [-1, reach + 1];
    for (let py = Math.max(0, Math.floor(y - reach)); py <= Math.min(h - 1, y + reach); py++) {
      for (let px = Math.max(0, Math.floor(x - reach)); px <= Math.min(w - 1, x + reach); px++) {
        const away = Math.hypot(px - x, py - y);
        if (away < best && !isSea(py * w + px)) [found, best] = [py * w + px, away];
      }
    }
    return found;
  };
  const [first, last] = [inPoints(from), inPoints(to)];
  const [start, end] = [ashore(first), ashore(last)];
  if (start < 0 || end < 0) return;

  // No way is shorter than the straight line, so what is nearer to the end comes first.
  const least = roads.length ? ROAD : 1;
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
    const [x, y] = [i % w, Math.floor(i / w)];
    for (const [dx, dy] of STEPS) {
      const [nx, ny] = [x + dx, y + dy];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const next = ny * w + nx;
      if (done[next] || !effort[next]) continue;
      const long = Math.hypot(dx, dy);
      let over = (effort[i] + effort[next]) / 2;
      if (dx && dy) {
        // What the step passes between the two points.
        const [half, down] = [Math.abs(dx) > 1 ? dx / 2 : dx, Math.abs(dy) > 1 ? dy / 2 : dy];
        const p = Math.abs(dy) > 1 ? i + down * w : i + half;
        const q = Math.abs(dx) > 1 || Math.abs(dy) > 1 ? i + down * w + half : i + down * w;
        if (!effort[p] || !effort[q]) continue;
        over = (effort[i] + effort[next] + effort[p] + effort[q]) / 4;
      }
      const slope = (heights[next] - heights[i]) / (long * unit);
      const along = paved[i] && paved[next] ? ROAD : 1;
      const now = spent[i] + long * along * (along < 1 ? 1 : over + STEEP * slope * slope);
      if (now >= spent[next]) continue;
      spent[next] = now;
      before[next] = i;
      queue.add(next, now + least * Math.hypot(nx - ex, ny - ey));
    }
  }
  if (start !== end && before[end] < 0) return;
  const way: Place[] = [];
  for (let i = end; i >= 0; i = before[i]) way.push([i % w, Math.floor(i / w)]);
  way.reverse();
  // The pins themselves, in place of the points nearest to them.
  const near = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
  if (near(way[0], first)) way.shift();
  if (way.length && near(way[way.length - 1], last)) way.pop();
  way.unshift(first);
  way.push(last);

  const isDry = ([x, y]: Place) => !!effort[Math.round(y) * w + Math.round(x)];
  const soft = way.map((point, i): Place => {
    // The ends stay where they are, and near them it bends less.
    for (let reach = Math.min(2 * SMOOTH, i, way.length - 1 - i); reach > 0; reach--) {
      let [x, y, all] = [0, 0, 0];
      for (let n = -reach; n <= reach; n++) {
        const weight = Math.exp((-n * n) / (2 * SMOOTH * SMOOTH));
        x += way[i + n][0] * weight;
        y += way[i + n][1] * weight;
        all += weight;
      }
      const smoothed: Place = [x / all, y / all];
      if (isDry(smoothed) || !isDry(point)) return smoothed;
    }
    return point;
  });
  // Where it goes on another road, both are one line.
  const joined = soft.map((point, i): Place => {
    if (!i || i === soft.length - 1) return point;
    for (const road of known) {
      const { at, away } = nearest(road, point);
      if (away < JOINS) return at;
    }
    return point;
  });
  return simple(joined).map(([x, y]) => [x / (w - 1), y / (h - 1)]);
}

/** Leaves out points that lie nearly on the line between others. */
function simple(way: Place[]): Place[] {
  const needed = new Uint8Array(way.length);
  needed[0] = needed[way.length - 1] = 1;
  const open: [number, number][] = [[0, way.length - 1]];
  for (let part = open.pop(); part; part = open.pop()) {
    const [a, b] = part;
    let [most, far] = [0.2, -1];
    for (let i = a + 1; i < b; i++) {
      const { away } = nearest([way[a], way[b]], way[i]);
      if (away > most) [most, far] = [away, i];
    }
    if (far < 0) continue;
    needed[far] = 1;
    open.push([a, far], [far, b]);
  }
  return way.filter((_, i) => needed[i]);
}

onmessage = ({ data }: MessageEvent<Asked>) => postMessage(find(data));
