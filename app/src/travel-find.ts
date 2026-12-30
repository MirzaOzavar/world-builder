// Finds the ways between two places that are measured. Like the search for a road it
// runs beside the window.
import { CELL, cellsOf, isWood } from "./heights";
import type { Place } from "./lines";
import { GROUNDS, type Asked, type Found, type Ground, type Leg, type Measured } from "./travel";
import { joined, leastEffort, nearestPoint, pavedBy, straightened, type Field } from "./way-search";

/** How much more effort a step is than on open, flat land. */
const WATER = 7;
const FOREST = 0.4;
/** For each unit of height above the lowlands. */
const HIGH = 4;
const LOWLAND = 0.35;
/** On a road. A traveller goes a longer way for it than who builds the next one. */
const ROAD = 0.8;
/** From this height on it is a mountain. */
const MOUNTAIN = 0.5;
/** A harbour may be so far from the other element, as a part of the longer side, and
 * who begins on a road so far from it. */
const HARBOUR = 0.02;
const ON_ROAD = 0.006;
/** So near a point belongs to a road, in points. */
const NEAR = 1.5;

function find({ relief, from, to, roads, size }: Asked): Measured {
  const { width: w, height: h, heights, lakes, forest } = relief;
  const { across, down: rows } = cellsOf(relief);
  const count = w * h;
  const longer = Math.max(w, h);
  const isSea = (i: number) => heights[i] < 0 && !lakes[i];
  const isWooded = (i: number) =>
    isWood(forest[Math.min(Math.floor(i / w / CELL), rows - 1) * across + Math.min(Math.floor((i % w) / CELL), across - 1)]);
  const inPoints = ([u, v]: Place): Place => [u * (w - 1), v * (h - 1)];
  const [first, last] = [inPoints(from), inPoints(to)];
  const known = roads.map((road) => road.map(inPoints));
  const paved = pavedBy(known, w, h);
  const none = new Uint8Array(count);

  /** Miles from one point to the next. The land may be drawn wider or higher than it is. */
  const mile: Place = [size[0] / (w - 1), size[1] / (h - 1)];
  const middle = Math.sqrt(mile[0] * mile[1]);
  const step: Place = [mile[0] / middle, mile[1] / middle];

  const over = (points: Place[], ground: (i: number) => Ground): Found => {
    const miles = Object.fromEntries(GROUNDS.map((g) => [g, 0])) as Found["miles"];
    const legs: Leg[] = [];
    const inMap = (x: number, y: number): Place => [x / (w - 1), y / (h - 1)];
    for (let i = 1; i < points.length; i++) {
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
      const [dx, dy] = [bx - ax, by - ay];
      const parts = Math.ceil(2 * Math.hypot(dx, dy));
      let leg: Leg | undefined;
      for (let n = 0; n < parts; n++) {
        const at = (n + 0.5) / parts;
        const over = ground(Math.round(ay + dy * at) * w + Math.round(ax + dx * at));
        const long = Math.hypot(dx * mile[0], dy * mile[1]) / parts;
        miles[over] += long;
        if (leg?.ground !== over) legs.push((leg = { to: [0, 0], ground: over, miles: 0 }));
        leg.miles += long;
        leg.to = inMap(ax + (dx * (n + 1)) / parts, ay + (dy * (n + 1)) / parts);
      }
    }
    return { line: points.map(([x, y]) => inMap(x, y)), miles, legs };
  };

  /** The way between the points nearest to both places, together with the places. */
  const search = (field: Omit<Field, "width" | "height" | "step" | "road">, reach: number, on: Place[][], ground: (i: number) => Ground) => {
    const passes = (i: number) => !!field.effort[i];
    const [start, end] = [first, last].map((at) => nearestPoint(at, Math.max(1, reach * longer), w, h, passes));
    if (start < 0 || end < 0) return;
    const whole = { ...field, width: w, height: h, road: ROAD, step };
    const way = leastEffort(whole, start, end);
    if (!way) return;
    const line = joined(field.thin ? way : straightened(whole, way), on, NEAR);
    // A place stands on its point, or beside it.
    const beside = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
    if (beside(line[0], first)) line.shift();
    if (line.length && beside(line[line.length - 1], last)) line.pop();
    return over([first, ...line, last], ground);
  };

  const [effort, both, afloat] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) {
    if (isSea(i)) afloat[i] = 1;
    else effort[i] = 1 + HIGH * Math.max(0, heights[i] - LOWLAND) + (lakes[i] ? WATER : isWooded(i) ? FOREST : 0);
    // A road leads on also where the land was changed under it.
    both[i] = effort[i] || paved[i];
  }
  const wild = (i: number): Ground =>
    isSea(i) || lakes[i] ? "water" : heights[i] > MOUNTAIN ? "mountain" : isWooded(i) ? "forest" : "open";
  const level = new Float32Array(count);
  return {
    air: over([first, last], () => "open"),
    roads: roads.length
      ? search({ heights: level, effort: Float32Array.from(paved), paved, thin: true }, ON_ROAD, known, () => "road")
      : undefined,
    both: search({ heights, effort: both, paved }, HARBOUR, known, (i) => (paved[i] ? "road" : wild(i))),
    land: search({ heights, effort, paved: none }, HARBOUR, [], wild),
    sea: search({ heights: level, effort: afloat, paved: none }, HARBOUR, [], () => "water"),
  };
}

onmessage = ({ data }: MessageEvent<Asked>) => postMessage(find(data));
