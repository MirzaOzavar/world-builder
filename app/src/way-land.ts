// The land as somebody sees it who builds roads: how much effort each point takes, and
// the ways over it. It looks at some hundred thousand points, so it is only used beside
// the window.
import { distances } from "./grids";
import { CELL, cellsOf, isWood, type Relief } from "./heights";
import { nearest, type Place } from "./lines";
import { joined, leastEffort, nearestPoint, under, type Field } from "./way-search";

/** How much more effort a step is than on open, flat land. */
const WATER = 7;
const FOREST = 0.4;
/** Beside the sea a road could fall into it when it is smoothed. */
const SHORE = 1.5;
/** For each unit of height above the lowlands. */
const HIGH = 4;
const LOWLAND = 0.35;
/** On a road that is there already. */
const ROAD = 0.6;
/** Even on flat land nobody builds along a ruler. */
const WHIM = 0.9;
const WHIM_SIZE = 22;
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

/** Places are points of the heights here, counted from the top left. */
export class Land {
  readonly width: number;
  readonly height: number;
  /** What all searches have in common. */
  readonly field: Field;
  /** The lines of the roads that are there. */
  private readonly roads: Place[][] = [];

  constructor({ width: w, height: h, heights, lakes, forest }: Relief) {
    [this.width, this.height] = [w, h];
    const { across, down: rows } = cellsOf(this);
    const isSea = (i: number) => heights[i] < 0 && !lakes[i];
    const inland = distances(isSea, w, h);
    const effort = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        if (isSea(i)) continue;
        const wooded = isWood(forest[Math.min(Math.floor(y / CELL), rows - 1) * across + Math.min(Math.floor(x / CELL), across - 1)]);
        let more = WHIM * whim(x, y) + HIGH * Math.max(0, heights[i] - LOWLAND);
        if (lakes[i]) more += WATER;
        else if (wooded) more += FOREST;
        if (inland[i] < 3) more += SHORE;
        effort[i] = 1 + more;
      }
    }
    this.field = { width: w, height: h, heights, effort, paved: new Uint8Array(w * h), road: ROAD, step: [1, 1] };
  }

  toPoints = ([u, v]: Place): Place => [u * (this.width - 1), v * (this.height - 1)];
  toParts = ([x, y]: Place): Place => [x / (this.width - 1), y / (this.height - 1)];

  /** From now on ways can use this road. Without `paved` it is no reason to go there. */
  lay(road: Place[], paved = true) {
    this.roads.push(road);
    if (!paved) return;
    for (const i of under(road, this.width)) this.field.paved[i] = 1;
  }

  /** The nearest point on land, because a harbour can stand in the water. */
  ashore(at: Place, may: (i: number) => boolean = () => true) {
    const { width: w, height: h, field } = this;
    return nearestPoint(at, Math.ceil(OFFSHORE * Math.max(w, h)), w, h, (i) => !!field.effort[i] && may(i));
  }

  /** The line of a road from `first` to `last`, whose points on land are `start` and `end`.
   * There may be none. With `within` it stays in one country. With `road` it likes the
   * roads that are there less: this part of the effort of the land is left on them. */
  way(first: Place, last: Place, start = this.ashore(first), end = this.ashore(last), within?: Uint8Array, road?: number): Place[] | undefined {
    if (start < 0 || end < 0) return;
    const { width: w, field, roads } = this;
    const way = leastEffort({ ...field, within, ...(road && { road, uneven: true }) }, start, end);
    if (!way) return;
    // The pins themselves, in place of the points nearest to them.
    const near = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
    if (near(way[0], first)) way.shift();
    if (way.length && near(way[way.length - 1], last)) way.pop();
    way.unshift(first);
    way.push(last);

    const isOpen = ([x, y]: Place) => {
      const i = Math.round(y) * w + Math.round(x);
      return !!field.effort[i] && (!within || within[i] === within[start]);
    };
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
        if (isOpen(smoothed) || !isOpen(point)) return smoothed;
      }
      return point;
    });
    // Where it goes on another road, both are one line.
    return simple([soft[0], ...joined(soft.slice(1, -1), roads, JOINS), ...soft.slice(-1)]);
  }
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
