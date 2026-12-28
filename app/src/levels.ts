// The height of rivers and lakes: a river runs down to its mouth in a bed of its own, a
// lake is level, and the land beside both slopes down to them.
import { areas, distances, opened, wider, type Grid, type Mask } from "./grids";

/** Lengths are in points of the heights. Water that is wider than twice this is a lake. */
const WIDE = 4.5;
/** Water that is small and not much longer than wide is a pond, and level too. */
const POND = 0.3;
/** So deep below the land lies new water. */
const BED = 0.006;
/** The lowest that fresh water lies above the sea. */
const LOWEST = 0.004;
/** Hills in the way of a river are cut more than hollows are filled. */
const CUT = 0.75;
/** How steep a bank may be, for each point away from the water. Higher up it may be more. */
const BANK = 0.018;
const [NEAR, FAR] = [0.955, 1.369];

export type Water = {
  width: number;
  height: number;
  heights: Grid;
  /** Rivers and lakes. */
  fresh: Mask;
  sea: Mask;
  /** What of it was there before, and has its height already. */
  known: Mask;
  /** Where the land was changed, so that the water there is looked at again. */
  again?: Mask;
  /** What is a lake even if it is narrow. */
  still?: Mask;
};

/** Changes the heights wherever fresh water is that was not `known`, and the land around it. */
export function level(water: Water) {
  const { width: w, height: h, heights, fresh, sea, known, still, again } = water;
  const around = (i: number, each: (n: number) => void) => {
    const x = i % w;
    for (let row = i - w; row <= i + w; row += w) {
      if (row < 0 || row >= w * h) continue;
      if (x) each(row - 1);
      if (row !== i) each(row);
      if (x < w - 1) each(row + 1);
    }
  };

  /** From 1, in which piece of water a point is. */
  const piece = new Int32Array(w * h);
  const pieces: number[][] = [];
  for (let start = 0; start < fresh.length; start++) {
    if (!fresh[start] || piece[start]) continue;
    const points = [start];
    piece[start] = pieces.length + 1;
    let isNew = false;
    for (const i of points) {
      isNew ||= !known[i] || !!again?.[i];
      around(i, (n) => {
        if (!fresh[n] || piece[n]) return;
        piece[n] = piece[start];
        points.push(n);
      });
    }
    pieces.push(isNew ? points : []);
  }
  if (!pieces.some((points) => points.length)) return;

  // Its bays belong to a lake, where opening leaves them out.
  const middle = wider(opened(fresh, w, h, WIDE), w, h, 3);
  const wide = Uint8Array.from(fresh, (is, i) => is && middle[i]);
  if (still) for (let i = 0; i < wide.length; i++) if (still[i] && fresh[i]) wide[i] = 1;
  /** From 1, in which lake a point is. */
  const lake = new Int32Array(w * h);
  const lakes: Int32Array[] = [];
  areas(wide, w, 1, (area) => {
    if (!pieces[piece[area[0]] - 1].length) return;
    lakes.push(area.slice());
    for (const i of area) lake[i] = lakes.length;
  });

  const settled = new Uint8Array(w * h);
  for (const points of pieces) {
    if (points.length) settle(points);
  }
  slopeBanks();

  function settle(points: number[]) {
    const own = new Set<number>();
    for (const i of points) if (lake[i]) own.add(lake[i]);
    if (!own.size && isPond(points)) {
      lakes.push(Int32Array.from(points));
      own.add(lakes.length);
      for (const i of points) lake[i] = lakes.length;
    }
    for (const i of points) if (!known[i]) heights[i] -= BED;
    /** The height of each lake, before the rivers are looked at. */
    const levels = new Map([...own].map((n) => [n, levelOf(lakes[n - 1])]));

    // Away from the mouth step by step. A lake is one step, however large.
    const mouths = points.filter((i) => {
      let beside = false;
      around(i, (n) => (beside ||= !!sea[n]));
      return beside;
    });
    const starts = mouths.length ? mouths : lowestEnd(points, levels);
    const steps = stepsFrom(starts);

    // Points that hang together at the same step are one place of the water.
    type Place = { points: number[]; height: number; step: number; lake: boolean; below: Set<Place>; above: Set<Place> };
    const placeAt = new Map<number, Place>();
    const places: Place[] = [];
    for (const start of points) {
      if (placeAt.has(start)) continue;
      const place: Place = { points: [start], height: 0, step: steps.get(start)!, lake: false, below: new Set(), above: new Set() };
      placeAt.set(start, place);
      let highest = LOWEST;
      for (const i of place.points) {
        place.height += heights[i];
        if (lake[i]) {
          place.lake = true;
          highest = Math.max(highest, levels.get(lake[i])!);
        }
        around(i, (n) => {
          if (steps.get(n) !== place.step || placeAt.has(n)) return;
          placeAt.set(n, place);
          place.points.push(n);
        });
      }
      place.height = place.lake ? highest : Math.max(LOWEST, place.height / place.points.length);
      if (mouths.length && place.step === 0) place.height = LOWEST;
      places.push(place);
    }
    for (const place of places) {
      for (const i of place.points) {
        around(i, (n) => {
          const other = placeAt.get(n);
          if (other && other.step < place.step) {
            place.below.add(other);
            other.above.add(place);
          }
        });
      }
    }
    // Never higher than what flows into it, and never lower than where it flows.
    places.sort((a, b) => a.step - b.step);
    const cut = new Map<Place, number>();
    for (const place of places.toReversed()) cut.set(place, Math.min(place.height, ...[...place.above].map((p) => cut.get(p)!)));
    const filled = new Map<Place, number>();
    for (const place of places) filled.set(place, Math.max(place.height, ...[...place.below].map((p) => filled.get(p)!)));
    for (const place of places) place.height = CUT * cut.get(place)! + (1 - CUT) * filled.get(place)!;
    const mean = (all: Set<Place>, own: number) => (all.size ? [...all].reduce((sum, p) => sum + p.height, 0) / all.size : own);
    for (let n = 0; n < 6; n++) {
      const now = places.map((p) => (p.lake || p.step === 0 ? p.height : (2 * p.height + mean(p.below, p.height) + mean(p.above, p.height)) / 4));
      places.forEach((p, i) => (p.height = now[i]));
    }
    for (const { points, height } of places) {
      for (const i of points) {
        heights[i] = Math.max(LOWEST, height);
        settled[i] = 1;
      }
    }
  }

  function isPond(points: number[]) {
    let [x0, x1, y0, y1] = [w, 0, h, 0];
    for (const i of points) {
      const [x, y] = [i % w, Math.floor(i / w)];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    return points.length > POND * ((x1 - x0 + 1) ** 2 + (y1 - y0 + 1) ** 2);
  }

  /** That of the water there, or what the lower parts of the shore can hold. */
  function levelOf(area: Int32Array) {
    const water = [...area].filter((i) => known[i]);
    const shore = new Set<number>();
    if (!water.length) for (const i of area) around(i, (n) => !fresh[n] && !sea[n] && shore.add(n));
    const all = (water.length ? water : shore.size ? [...shore] : [...area]).map((i) => heights[i]).sort((a, b) => a - b);
    return Math.max(LOWEST, water.length ? all[all.length >> 1] : all[Math.floor(all.length * 0.2)] - BED);
  }

  /** How many steps each point of the water is away from these. */
  function stepsFrom(starts: number[]) {
    const steps = new Map<number, number>();
    const reached = new Set<number>();
    let now: number[] = [];
    const reach = (i: number, step: number, to: number[]) => {
      if (steps.has(i)) return;
      const all = lake[i] && !reached.has(lake[i]) ? lakes[lake[i] - 1] : [i];
      if (lake[i]) reached.add(lake[i]);
      for (const n of all) {
        if (steps.has(n)) continue;
        steps.set(n, step);
        to.push(n);
      }
    };
    for (const i of starts) reach(i, 0, now);
    for (let step = 1; now.length; step++) {
      const next: number[] = [];
      for (const i of now) around(i, (n) => fresh[n] && reach(n, step, next));
      now = next;
    }
    return steps;
  }

  /** Where water ends that does not reach the sea: at the lowest of its ends and lakes. */
  function lowestEnd(points: number[], levels: Map<number, number>) {
    const farthest = (from: number) => {
      let [far, most] = [from, -1];
      for (const [i, step] of stepsFrom([from])) if (step > most) [far, most] = [i, step];
      return far;
    };
    const one = farthest(points[0]);
    const heightOf = (i: number) => (lake[i] ? levels.get(lake[i])! : heights[i]);
    const ends = [one, farthest(one), ...[...levels.keys()].map((n) => lakes[n - 1][0])];
    return [ends.reduce((a, b) => (heightOf(b) < heightOf(a) ? b : a))];
  }

  /** Land beside the water is not lower than it, and not much higher. */
  function slopeBanks() {
    const from = nearestOf(settled, w, h);
    for (let i = 0; i < heights.length; i++) {
      if (!from.away[i] || fresh[i] || sea[i]) continue;
      const [water, d] = [heights[from.of[i]], from.away[i]];
      heights[i] = Math.min(Math.max(heights[i], water + 0.004 - 0.02 * Math.max(0, d - 2)), water + 0.004 + rise(d));
    }
  }
}

const rise = (d: number) => BANK * d * (1 + d / 10);

/** Lets the land come down to water that is new at the height of the sea. */
export function slopeCoast(heights: Grid, isLand: (i: number) => boolean, isNew: Mask, w: number, h: number) {
  const { away } = nearestOf(isNew, w, h);
  for (let i = 0; i < heights.length; i++) if (away[i] && isLand(i)) heights[i] = Math.min(heights[i], LOWEST + rise(away[i]));
}

/** For each point the nearest one of these, and how far away it is. 0 is also far from all. */
function nearestOf(these: Mask, w: number, h: number) {
  const of = new Int32Array(w * h);
  const away = new Float32Array(w * h).fill(1e6);
  for (let i = 0; i < of.length; i++) if (these[i]) away[(of[i] = i)] = 0;
  const from = (i: number, n: number, far: number) => {
    if (away[n] + far >= away[i]) return;
    away[i] = away[n] + far;
    of[i] = of[n];
  };
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (x) from(i, i - 1, NEAR);
      if (y) from(i, i - w, NEAR);
      if (y && x) from(i, i - w - 1, FAR);
      if (y && x < w - 1) from(i, i - w + 1, FAR);
    }
  }
  for (let y = h - 1, i = of.length - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--, i--) {
      if (x < w - 1) from(i, i + 1, NEAR);
      if (y < h - 1) from(i, i + w, NEAR);
      if (y < h - 1 && x < w - 1) from(i, i + w + 1, FAR);
      if (y < h - 1 && x) from(i, i + w - 1, FAR);
    }
  }
  for (let i = 0; i < away.length; i++) if (away[i] > 1e5) away[i] = 0;
  return { of, away };
}

/** Which points have something of `these` within one step. */
export const besideOf = (these: Mask, w: number, h: number): Mask => {
  const away = distances((i) => !!these[i], w, h);
  return Uint8Array.from(away, (d) => Number(d < 1.5));
};
