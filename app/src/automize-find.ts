// Finds a whole network of roads between many places, beside the window.
//
// One search over the land tells which places are neighbors. The shortest links that
// join all of them come first, so that nobody is left alone. Then any two places are
// looked at, the nearest first: where the way over the roads is much longer than the best
// one from stop to stop, the missing parts of that one are built. So far ends are joined
// well too, by the places between them. Each road sees the ones before it: several can
// share a way, and nothing is built where a road leads already.
import type { Asked, Told } from "./automize";
import { lengthOf, type Place } from "./lines";
import { Land } from "./way-land";
import { Along, nearestPoint, neighbors, under, type Link } from "./way-search";

/** Between any two places the way over the roads may be so many times as long as the best
 * one from stop to stop. */
const DETOURS = { normal: 2, many: 1.4 };
/** If it is longer, a road is built on each part of the best way that it makes so much
 * shorter. */
const SPARES = 1.15;
/** Places so close to each other are one, and so near a place is on a road, in points. */
const SAME = 2;
/** A road needs so many new points. */
const NEW = 2;
/** Land without a color belongs to the country beside it, as far as this. Rivers, names
 * and towns leave such gaps when a map is painted. */
const GAP = 8;

const tell = (told: Told) => postMessage(told);

/** Which places belong together. */
class Groups {
  private readonly above: number[];
  constructor(count: number) {
    this.above = Array.from({ length: count }, (_, i) => i);
  }
  of(i: number): number {
    while (this.above[i] !== i) i = this.above[i] = this.above[this.above[i]];
    return i;
  }
  join(a: number, b: number) {
    this.above[this.of(a)] = this.of(b);
  }
}

/** The country of each point of the land. */
function countries({ width, height, points }: NonNullable<Asked["colors"]>, land: Land): Uint8Array {
  const { width: w, height: h, field } = land;
  const now = new Uint8Array(w * h);
  let edge: number[] = [];
  for (let y = 0, i = 0; y < h; y++) {
    const row = Math.min(height - 1, Math.floor((y / (h - 1)) * height)) * width;
    for (let x = 0; x < w; x++, i++) {
      if (!field.effort[i]) continue;
      now[i] = points[row + Math.min(width - 1, Math.floor((x / (w - 1)) * width))];
      if (now[i]) edge.push(i);
    }
  }
  for (let n = 0; n < GAP; n++) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % w;
      for (const to of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (to < 0 || to >= now.length || now[to] || !field.effort[to]) continue;
        now[to] = now[i];
        next.push(to);
      }
    }
    edge = next;
  }
  return now;
}

/** Roads that touch are one piece. Each paved point gets the number of its piece. */
function pieces(paved: Uint8Array, w: number): Int32Array {
  const piece = new Int32Array(paved.length);
  let count = 0;
  for (let first = 0; first < paved.length; first++) {
    if (!paved[first] || piece[first]) continue;
    piece[first] = ++count;
    const open = [first];
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      const x = i % w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const next = i + dy * w + dx;
          if (x + dx < 0 || x + dx >= w || !paved[next] || piece[next]) continue;
          piece[next] = count;
          open.push(next);
        }
      }
    }
  }
  return piece;
}

/** The best ways between all places if each link had its road: how long they are, and for
 * each start the link by which a place is reached. */
function shortest(count: number, links: Link[]) {
  const at: number[][] = Array.from({ length: count }, () => []);
  links.forEach(({ a, b }, i) => {
    at[a].push(i);
    at[b].push(i);
  });
  const long = at.map(() => new Float64Array(count).fill(Infinity));
  const by = at.map(() => new Int32Array(count).fill(-1));
  for (let start = 0; start < count; start++) {
    long[start][start] = 0;
    const open = new Set([start]);
    while (open.size) {
      let from = -1;
      for (const i of open) if (from < 0 || long[start][i] < long[start][from]) from = i;
      open.delete(from);
      for (const i of at[from]) {
        const to = links[i].a === from ? links[i].b : links[i].a;
        const now = long[start][from] + links[i].long;
        if (now >= long[start][to]) continue;
        long[start][to] = now;
        by[start][to] = i;
        open.add(to);
      }
    }
  }
  return { long, by };
}

function find({ relief, places, roads, much, colors }: Asked): Told {
  const land = new Land(relief);
  const { width: w, height: h, field } = land;
  const { paved } = field;
  for (const road of roads) land.lay(road.map(land.toPoints));
  const within = colors && countries(colors, land);

  const at = places.map((p) => land.toPoints(p.at));
  const groups = new Groups(places.length);
  /** Those that a road can reach, without a second one at the same place. */
  const starts: { place: number; point: number }[] = [];
  const away = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  places.forEach(({ country }, place) => {
    const same = starts.find((s) => away(at[s.place], at[place]) < SAME && places[s.place].country === country);
    if (same) return groups.join(place, same.place);
    const point = land.ashore(at[place], (i) => !within || within[i] === country);
    // Two harbours can come ashore at the same point.
    const beside = starts.find((s) => s.point === point);
    if (beside) return groups.join(place, beside.place);
    if (point >= 0) starts.push({ place, point });
  });

  /** The point of a road at a place, or -1. */
  const onRoad = (place: number) => nearestPoint(at[place], SAME, w, h, (i) => !!paved[i]);
  const piece = pieces(paved, w);
  const joinedBy = new Map<number, number>();
  for (const { place } of starts) {
    const point = onRoad(place);
    if (point < 0) continue;
    const known = joinedBy.get(piece[point]);
    if (known === undefined) joinedBy.set(piece[point], place);
    else groups.join(place, known);
  }

  // As if there were no roads yet, because those can lead far around.
  const links = neighbors({ ...field, within, road: 1, uneven: true }, starts.map((s) => s.point));
  const found: { from: number; to: number; way: Place[] }[] = [];
  let done = 0;
  const step = () => tell({ done: ++done, all: links.length * (much === "few" ? 1 : 2) });
  /** Builds a road, unless its way is there already or hardly shorter than `now`. */
  const build = (link: Link, now = Infinity, road?: number) => {
    const [one, other] = [starts[link.a], starts[link.b]];
    const way = land.way(at[one.place], at[other.place], one.point, other.point, within, road);
    if (!way) return false;
    if (new Set(under(way, w).filter((i) => !paved[i])).size < NEW) return true;
    if (now < SPARES * lengthOf(way, 1)) return false;
    land.lay(way);
    found.push({ from: one.place, to: other.place, way: way.map(land.toParts) });
    return true;
  };

  for (const link of links) {
    const [one, other] = [starts[link.a].place, starts[link.b].place];
    if (groups.of(one) !== groups.of(other) && build(link)) groups.join(one, other);
    step();
  }

  if (much !== "few") {
    const detour = DETOURS[much];
    const along = new Along(paved, w);
    const count = starts.length;
    /** How long the way over the roads is from each start to each other. */
    const roadway = starts.map(() => new Float64Array(count).fill(Infinity));
    const measure = (a: number) => {
      const ends = starts.map(({ place }) => onRoad(place));
      if (ends[a] >= 0) along.lengths(ends[a], ends).forEach((long, b) => (roadway[a][b] = roadway[b][a] = long));
    };
    starts.forEach((_, a) => measure(a));
    const best = shortest(count, links);
    const pairs: { a: number; b: number; long: number }[] = [];
    for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) if (best.long[a][b] < Infinity) pairs.push({ a, b, long: best.long[a][b] });
    pairs.sort((one, other) => one.long - other.long);
    for (const [i, { a, b, long }] of pairs.entries()) {
      while (done - links.length < Math.floor((links.length * i) / pairs.length)) step();
      if (roadway[a][b] <= detour * long) continue;
      // What is missing on the best way from stop to stop.
      for (let to = b; to !== a; ) {
        const link = links[best.by[a][to]];
        const from = link.a === to ? link.b : link.a;
        if (roadway[from][to] > SPARES * link.long && build(link, roadway[from][to], 1 / detour)) {
          measure(from);
          measure(to);
          for (const via of [from, to]) {
            for (const row of roadway) for (let i = 0; i < count; i++) row[i] = Math.min(row[i], row[via] + roadway[via][i]);
          }
        }
        to = from;
      }
    }
  }

  const apart = new Map<number, number[]>();
  places.forEach((_, i) => apart.set(groups.of(i), [...(apart.get(groups.of(i)) ?? []), i]));
  return { found, groups: [...apart.values()].sort((a, b) => b.length - a.length) };
}

onmessage = ({ data }: MessageEvent<Asked>) => tell(find(data));
