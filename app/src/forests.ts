// Plants forests over a chosen part of the land. It looks at some thousand cells only,
// so the draft can follow a slider while it moves.
import { blurred, distances } from "./grids";
import { AS_CELL, BARE, CELL, cellAt, cellsOf, CLEARED, GROWN, isWood, PARTLY, PLANTED, SPARED, woodAt, WOODS, type Relief } from "./heights";
import type { Place } from "./lines";
import type { Sign } from "./look";
import type { Spot } from "./painted";

export type Patches = "large" | "medium" | "small";
/** How far a forest reaches, in cells. */
const REACH: Record<Patches, number> = { large: 5, medium: 2.6, small: 1.1 };

/** Around these nobody lets a forest grow. A village needs the distance that is chosen,
 * and a larger place more. */
const ROOM: Partial<Record<Sign, number>> = {
  city: 2, skyline: 2, palace: 1.6, settlement: 1.5, anchor: 1.3, castle: 1.3,
  village: 1, fort: 1, dome: 1, army: 1, farm: 1, market: 1, factory: 1, camp: 0.5, cabin: 0.5, inn: 0.5,
};
export const roomOf = (sign: Sign | undefined) => (sign && ROOM[sign]) ?? 0;
export const MOST_ROOM = Math.max(...Object.values(ROOM));

/** No tree grows above this height, and few do near it. */
const SUMMITS = 0.68;
const HIGH = 0.5;
/** How much likelier a forest is at the foot of mountains and at a river. The other
 * numbers of a cell are about as far from each other as 1. */
const [FOOTHILLS, RIVERS] = [0.8, 0.7];

export type Wanted = {
  relief: Relief;
  /** How much of the land should be forest, from 0 to 1, with what is there. */
  share: number;
  patches: Patches;
  /** Another number gives other forests. */
  seed: number;
  /** Where settlements are, and how much room each needs. */
  places: { at: Place; room: number }[];
  /** The distance around a village, as a part of the longer side. */
  distance: number;
  /** Whether trees can stand in a cell: not on a road, in a building or on a cliff. */
  grows: (cell: number) => boolean;
  /** Only these cells are looked at. The others stay as they are. */
  within?: (cell: number) => boolean;
};

export type Forests = {
  forest: Uint8Array;
  /** Shares of the land: all forest now, what was there and stays, and the most that is possible. */
  share: number;
  kept: number;
  most: number;
};

/** The middle of a cell, as a part of the map. */
export function middleOf({ width, height }: { width: number; height: number }, cell: number): Place {
  const { across } = cellsOf({ width, height });
  const part = (n: number, count: number) => Math.min(1, ((n + 0.5) * CELL) / (count - 1));
  return [part(cell % across, width), part(Math.floor(cell / across), height)];
}

/** Random numbers that change slowly from cell to cell, usually between -1 and 1. */
function waves(seed: number, reach: number, across: number, down: number) {
  let last = (seed * 7919 + 13) % 2147483647;
  const noise = Float32Array.from({ length: across * down }, () => (last = (last * 16807) % 2147483647) / 2147483647 - 0.5);
  const soft = blurred(noise, across, down, reach);
  let [sum, square] = [0, 0];
  for (const n of soft) [sum, square] = [sum + n, square + n * n];
  const mean = sum / soft.length;
  const usual = Math.sqrt(square / soft.length - mean ** 2) || 1;
  return soft.map((n) => (n - mean) / usual);
}

export function plantForests({ relief, share, patches, seed, places, distance, grows, within = () => true }: Wanted): Forests {
  const { width, height, heights, lakes } = relief;
  const { across, down } = cellsOf(relief);
  const count = across * down;
  const [land, wet, mountain] = [new Uint8Array(count), new Uint8Array(count), new Uint8Array(count)];
  const high = new Float32Array(count);
  for (let cell = 0; cell < count; cell++) {
    const [x0, y0] = [(cell % across) * CELL, Math.floor(cell / across) * CELL];
    let [dry, fresh, points] = [0, 0, 0];
    for (let y = y0; y < Math.min(height, y0 + CELL); y++) {
      for (let x = x0, i = y * width + x0; x < Math.min(width, x0 + CELL); x++, i++) {
        points++;
        if (lakes[i]) fresh++;
        else if (heights[i] >= 0) dry++;
        high[cell] = Math.max(high[cell], heights[i]);
      }
    }
    land[cell] = Number(dry > points / 2);
    wet[cell] = Number(fresh > 0);
    mountain[cell] = Number(high[cell] > HIGH);
  }

  const forest = relief.forest.slice();
  const longer = Math.max(width, height) - 1;
  const isFree = (cell: number) => {
    const [u, v] = middleOf(relief, cell);
    return places.every(({ at, room }) => Math.hypot((u - at[0]) * (width - 1), (v - at[1]) * (height - 1)) >= room * distance * longer);
  };
  let [all, kept] = [0, 0];
  const open: number[] = [];
  for (let cell = 0; cell < count; cell++) {
    if (!land[cell] || !within(cell)) continue;
    all++;
    // What was planted before makes room for the new forests.
    if (forest[cell] === PLANTED) forest[cell] = BARE;
    if (forest[cell] === SPARED || wet[cell] || !grows(cell)) continue;
    if (isWood(forest[cell])) kept++;
    else if (high[cell] < SUMMITS && isFree(cell)) open.push(cell);
  }

  const [toWater, toMountain] = [wet, mountain].map((has) => distances((i) => !!has[i], across, down));
  const [wide, fine] = [waves(seed, REACH[patches], across, down), waves(seed + 1, 0.8, across, down)];
  const score = wide.map((n, cell) => {
    const foot = mountain[cell] ? -(high[cell] - HIGH) / (SUMMITS - HIGH) : Math.exp(-(((toMountain[cell] - 1.5) / 2) ** 2));
    return n + 0.25 * fine[cell] + FOOTHILLS * foot + RIVERS * Math.exp(-toWater[cell] / 1.5);
  });
  const planted = Math.max(0, Math.min(open.length, Math.round(share * all) - kept));
  for (const cell of open.sort((a, b) => score[b] - score[a]).slice(0, planted)) forest[cell] = PLANTED;
  const part = (cells: number) => (all ? cells / all : 0);
  return { forest, share: part(kept + planted), kept: part(kept), most: part(kept + open.length) };
}

/** Plants or clears forest from one place to the next, point by point. `radius` is in points. Tells whether
 * anything changed. */
export function brushForest(relief: Relief, from: Spot, to: Spot, radius: number, plant: boolean): boolean {
  const { width, height, heights, lakes, forest, trees } = relief;
  const [ax, ay, bx, by] = [from.u * (width - 1), from.v * (height - 1), to.u * (width - 1), to.v * (height - 1)];
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const isDry = (i: number) => heights[i] >= 0 && !lakes[i];
  const touched = new Set<number>();
  for (let y = Math.max(0, Math.ceil(Math.min(ay, by) - radius)); y <= Math.min(height - 1, Math.max(ay, by) + radius); y++) {
    for (let x = Math.max(0, Math.ceil(Math.min(ax, bx) - radius)); x <= Math.min(width - 1, Math.max(ax, bx) + radius); x++) {
      const i = y * width + x;
      const t = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
      if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) > radius || (plant && !isDry(i))) continue;
      const cell = cellAt(relief, x, y);
      // Also a forest that was planted automatically belongs to the user from now on.
      const kind = !plant ? forest[cell] : forest[cell] === WOODS || forest[cell] === PLANTED ? WOODS : PARTLY;
      const point = !plant ? CLEARED : kind === WOODS ? AS_CELL : GROWN;
      if (trees[i] === point && forest[cell] === kind) continue;
      [trees[i], forest[cell]] = [point, kind];
      touched.add(cell);
    }
  }
  const { across, down } = cellsOf(relief);
  for (const cell of touched) {
    const [column, row] = [cell % across, Math.floor(cell / across)];
    const points: number[] = [];
    // The last cells have the points at the edge too.
    for (let y = row * CELL; y < (row === down - 1 ? height : (row + 1) * CELL); y++) {
      for (let x = column * CELL; x < (column === across - 1 ? width : (column + 1) * CELL); x++) points.push(y * width + x);
    }
    const dry = points.filter(isDry);
    const land = dry.length ? dry : points;
    if (land.every((i) => trees[i] === CLEARED)) forest[cell] = SPARED;
    else if (forest[cell] === PARTLY && !points.some((i) => woodAt(relief, i))) forest[cell] = BARE;
    else if (forest[cell] === PARTLY && dry.every((i) => trees[i] === GROWN)) {
      forest[cell] = WOODS;
      for (const i of points) if (trees[i] === GROWN) trees[i] = AS_CELL;
    }
  }
  return touched.size > 0;
}

/** Takes back what one planting changed, but nothing that was changed after it. */
export const takenBack = (now: Uint8Array, before: Uint8Array, after: Uint8Array) =>
  now.map((cell, i) => (cell === after[i] ? before[i] : cell));
