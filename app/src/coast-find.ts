// Finds land, sea and fresh water in the picture of a map, by color. What is drawn
// or written on it is left out. This takes a while, so it runs beside the window.
import { FREE, FRESH, LAND, LONGER_SIDE, SEA, WATER, YES, type Asked, type Kind } from "./coast";
import { areas, blurred, closed, distances, mask, opened, seenColors, wider, type Grid, type Mask } from "./grids";
import type { Writing } from "./backend";
import type { Place } from "./lines";
import { seaAround } from "./outline";
import { usual, waterBeside } from "./sea-color";
import { leastEffort, nearestPoint, pavedBy } from "./way-search";
import { filledIn, writtenOn } from "./writing";

/** Land is so even, in steps of lightness, where nothing is drawn on it. */
const EVEN = 9;
/** So far, in points, land with drawings on it can be from the color of its realm. */
const FARTHEST = 400;

/** The most usual color of some points, so that a stroke or a letter there does no harm. */
const usualColor = (colors: Grid[], points: number[]) =>
  colors.map((c) => {
    const all = Float32Array.from(points, (i) => c[i]).sort();
    return all[all.length >> 1];
  });

/** So much of a river can be covered by what is drawn over it. */
const WIDEST_GAP = 46;
/** Water that is not twice as wide as this somewhere is no sea. */
const SEA_WIDTH = 15;

/** Half as wide as the widest bridge. */
const BRIDGE = 36;

/** So far beside a line that was drawn roughly its river is looked for, and so far beside
 * the middle of that it reaches. */
const [ASIDE, WIDEST] = [26, 20];

/** Water is blue or bluish green. Gray, white and all warm colors are something else, and
 * grass is much more yellow, however pale the green of the water is. */
const isWater = (red: number, yellow: number) =>
  (red + yellow < 4 && (yellow < -4 || (red < -3 && yellow < 4))) || (red < -7 && yellow < -0.6 * red);

/** Lengths and sizes below are in points. The longer side of a map has 1600. */
export class Finder {
  private readonly light: Grid;
  private readonly red0: Grid;
  private readonly yellow0: Grid;
  /** Where something is written. The picture is as if nothing were. */
  private readonly written: Mask;

  constructor(
    data: Uint8ClampedArray,
    private readonly w: number,
    private readonly h: number,
    writing: Writing[] = [],
  ) {
    this.written = writtenOn(writing, w, h);
    // Between the letters the water is to be seen, and they never have its color.
    const [, red, yellow] = seenColors(data);
    const water = mask(w * h, (i) => isWater(red[i], yellow[i]));
    // A river goes on behind a name in one line, see `join`, and not all along it.
    const broad = opened(water, w, h, 8);
    filledIn(data, this.written, w, h, (i) => !!water[i], (i) => !!water[i] && !broad[i]);
    [this.light, this.red0, this.yellow0] = seenColors(data);
  }

  find(): Uint8Array<ArrayBuffer> {
    const { w, h, light } = this;
    const count = w * h;
    const [red, yellow] = [blurred(this.red0, w, h, 1), blurred(this.yellow0, w, h, 1)];

    const wet = waterBeside(red, yellow, w, h, (i) => isWater(red[i], yellow[i]));
    const land = opened(mask(count, (i) => !wet(i)), w, h, 1.5);
    const isMostlyLand = () => land.reduce((sum, l) => sum + l, 0) > 0.97 * count;
    const outside = isMostlyLand() ? seaAround(light, yellow, this.written, w, h) : undefined;
    outside?.sea.forEach((s, i) => s && (land[i] = 0));
    // Without a sea there is nothing to be left out of it.
    const hasSea = !isMostlyLand();

    // Land is even, letters and ships are not. Broad titles are so even more.
    const [mean, square] = [blurred(light, w, h, 2.6), blurred(light.map((l) => l * l), w, h, 2.6)];
    const over = (area: Int32Array, value: (i: number) => number) => area.reduce((sum, i) => sum + value(i), 0) / area.length;
    const roughness = (area: Int32Array) => over(area, (i) => Math.sqrt(Math.max(0, square[i] - mean[i] ** 2)));
    if (hasSea) {
      // Names that reach over the coast.
      const inner = opened(land, w, h, 12);
      const warmth = usual(red, inner) + usual(yellow, inner);
      const broad = opened(land, w, h, 6.5);
      areas(mask(count, (i) => !!land[i] && !broad[i]), w, 1, (area) => {
        if (roughness(area) > 22) for (const i of area) land[i] = 0;
      });
      const grounds = this.grounds(opened(mask(count, (i) => !!land[i] && square[i] - mean[i] ** 2 < EVEN ** 2), w, h, 12));
      areas(land, w, 1, (area) => {
        const rough = roughness(area);
        const small = area.length < 2500;
        const isDrawn = area.length < 0.15 * count && (rough > 45 || (small && rough > 27) || over(area, (i) => red[i] + yellow[i]) < Math.min(4, warmth - 4));
        // Hulls, sea monsters and compasses have colors that no land has. But an island can
        // be the only one of rock or ice, which is pale and has no strokes on it.
        const color = area.length < 0.006 * count ? this.colorOf(area) : undefined;
        const away = color ? this.away(color, grounds) : 0;
        const isPale = !!color && color[0] > 60 && Math.hypot(color[1], color[2]) < 12;
        const isStrange = (away > 30 && !isPale) || (away > 21 && rough > 22);
        if (area.length < 90 || isDrawn || isStrange) for (const i of area) land[i] = 0;
      });
      this.withoutBridges(land, grounds, roughness);
    }

    // Dark roofs and strokes look like small lakes, but have not the color of water.
    areas(land, w, 0, (area) => {
      const cool = over(area, (i) => -red[i] - Math.max(0, yellow[i]));
      if (area.length < 25 || (area.length < 1500 && (cool < 5 || roughness(area) > 30))) for (const i of area) land[i] = 1;
    });

    // On parchment a river has not the color of water either.
    outside?.rivers.forEach((r, i) => r && (land[i] = 0));
    // A river in the color of the sea was found before. A name or a bridge can cut it.
    const broad = opened(mask(count, (i) => !land[i]), w, h, 12);
    const cut = mask(count, (i) => !land[i] && !broad[i]);
    // Only what is long is a river, and no bay or strait.
    areas(cut, w, 1, (area) => {
      const long = this.lengthOf(area);
      const beside = area.some((i) => this.written[i]);
      if (!beside && (long < 60 || area.length > 24 * long)) for (const i of area) cut[i] = 0;
    });
    const river = this.rivers(land, (i) => Math.sqrt(Math.max(0, square[i] - mean[i] ** 2)));
    // Behind a name the coast is a guess, and has corners where there are none.
    if (hasSea) {
      const [sea, soft] = [wider(opened(mask(count, (i) => !land[i]), w, h, SEA_WIDTH), w, h, 14), blurred(Float32Array.from(land), w, h, 7)];
      for (let i = 0; i < count; i++) if (this.written[i] && sea[i]) land[i] = Number(soft[i] > 0.5);
    }
    for (let i = 0; i < count; i++) {
      if (river[i]) land[i] = 0;
      else river[i] = cut[i];
    }
    this.join(land, river, (i) => !!this.written[i] || Math.sqrt(Math.max(0, square[i] - mean[i] ** 2)) > 11);
    return this.sorted(land);
  }

  /** The usual color of some points. */
  private colorOf(area: Int32Array): number[] {
    const { light, red0, yellow0 } = this;
    const [l, r, y] = usualColor([light, red0, yellow0], [...area]);
    return [l / 2.55, r, y];
  }

  /** How far a color is from all of these. */
  private away(color: number[], grounds: number[][]): number {
    return grounds.length ? Math.min(...grounds.map((ground) => Math.hypot(...ground.map((c, n) => c - color[n])))) : 0;
  }

  /** Bridges are drawn over the water from one land to another, and have the colors of neither.
   * A narrow piece of land that is no bridge has one of them. */
  private withoutBridges(land: Mask, grounds: number[][], roughness: (area: Int32Array) => number) {
    const { w, h } = this;
    const broad = opened(land, w, h, BRIDGE);
    const shores = new Int32Array(w * h);
    let count = 0;
    areas(broad, w, 1, (area) => {
      count++;
      for (const i of area) shores[i] = count;
    });
    if (count < 2) return;
    areas(mask(w * h, (i) => !!land[i] && !broad[i]), w, 1, (area) => {
      if (area.length < 150 || area.length > 9000) return;
      const joins = new Set<number>();
      // It can end a little before the coast.
      for (const i of area) {
        for (let v = -12; v <= 12; v += 3) for (let u = -12; u <= 12; u += 3) if (Math.hypot(u, v) <= 13 && shores[i + v * w + u]) joins.add(shores[i + v * w + u]);
      }
      if (joins.size > 1 && roughness(area) > 11 && this.away(this.colorOf(area), grounds) > 25) for (const i of area) land[i] = 0;
    });
  }

  /** The colors that broad land has on this map, each once. */
  private grounds(land: Mask): number[][] {
    const { light, red0, yellow0 } = this;
    const [size, found] = [6, new Map<string, number>()];
    for (let i = 0; i < land.length; i += 3) {
      if (!land[i]) continue;
      const step = [light[i] / 2.55, red0[i], yellow0[i]].map((c) => Math.round(c / size)).join();
      found.set(step, (found.get(step) ?? 0) + 1);
    }
    return [...found].filter(([, many]) => many * 3 > 0.002 * land.length).map(([step]) => step.split(",").map((n) => Number(n) * size));
  }

  /** From one corner to the other. */
  private lengthOf(area: Int32Array) {
    const { w, h } = this;
    let [x0, x1, y0, y1] = [w, 0, h, 0];
    for (const i of area) {
      const [x, y] = [i % w, Math.floor(i / w)];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    return Math.hypot(x1 - x0, y1 - y0);
  }

  /** Narrow water takes on much of the color beside it, so it is compared with that. */
  private rivers(land: Mask, rough: (i: number) => number): Mask {
    const { w, h, light, red0, yellow0 } = this;
    const count = w * h;
    const l = blurred(light, w, h, 0.8);
    const [r, y] = [blurred(red0, w, h, 0.8), blurred(yellow0, w, h, 0.8)];
    const inside = Float32Array.from(land);
    const share = blurred(inside, w, h, 14);
    const around = (color: Grid) => blurred(color.map((c, i) => c * inside[i]), w, h, 14).map((sum, i) => sum / (share[i] + 1e-3));
    const [r1, y1, l1] = [around(r), around(y), around(l)];
    const like = (part: number) => (i: number) =>
      !!land[i] && r[i] < -3.5 * part && y[i] < 16 / part && l[i] > l1[i] - 24 && l[i] < l1[i] + 40 && rough(i) < 50 && (y1[i] - y[i]) / 9 + Math.max(0, r1[i] - r[i]) / 5 > 1.4 * part;
    const over = (area: Int32Array, value: (i: number) => number) => area.reduce((sum, i) => sum + value(i), 0) / area.length;
    const cool = mask(count, like(0.55));
    areas(cool, w, 1, (area) => {
      if (area.filter(like(1)).length < 0.3 * area.length || over(area, (i) => -r[i]) < 4.4 || over(area, rough) > 44) for (const i of area) cool[i] = 0;
    });
    const thick = opened(cool, w, h, 7);
    // Together with the water that was found before, because rivers end in it.
    const joined = closed(mask(count, (i) => (!!cool[i] && !thick[i]) || !land[i]), w, h, 4);
    const river = mask(count, (i) => !!joined[i] && !!land[i]);
    const offshore = distances((i) => !land[i], w, h);
    areas(river, w, 1, (area) => {
      const long = this.lengthOf(area);
      const farthest = area.reduce((far, i) => Math.max(far, offshore[i]), 0);
      // Land along a coast is often cooler too, but that leads nowhere.
      if (long < 28 || farthest < 9 || area.length > long * 20) for (const i of area) river[i] = 0;
    });
    // Shadows of the banks make them look narrower than they are.
    return wider(river, w, h, 1);
  }

  /** Rivers go on under what is drawn over them: towns, bridges and names. */
  private join(land: Mask, river: Mask, isDrawn: (i: number) => boolean) {
    const { w, h } = this;
    /** The sea and rivers. Water that hangs together has one number. */
    const parts = new Int32Array(w * h);
    let count = 0;
    areas(land, w, 0, (area) => {
      // A pond beside a river is none of it.
      if (area.length < 20000 && !area.some((i) => river[i])) return;
      count++;
      for (const i of area) parts[i] = count;
    });
    type Gap = { from: number; to: number; away: number };
    const gaps = new Map<number, Gap>();
    for (let from = 0; from < river.length; from++) {
      if (!river[from] || land[from]) continue;
      const [x, y] = [from % w, Math.floor(from / w)];
      // Only its edge can be the nearest to something else.
      if (x && y && x < w - 1 && y < h - 1 && !land[from - 1] && !land[from + 1] && !land[from - w] && !land[from + w]) continue;
      for (let v = Math.max(0, y - WIDEST_GAP); v <= Math.min(h - 1, y + WIDEST_GAP); v++) {
        for (let u = Math.max(0, x - WIDEST_GAP); u <= Math.min(w - 1, x + WIDEST_GAP); u++) {
          const to = v * w + u;
          if (!parts[to] || parts[to] === parts[from]) continue;
          const away = Math.sqrt((u - x) ** 2 + (v - y) ** 2);
          if (away > WIDEST_GAP) continue;
          const key = Math.min(parts[from], parts[to]) * (count + 1) + Math.max(parts[from], parts[to]);
          if (away < (gaps.get(key)?.away ?? Infinity)) gaps.set(key, { from, to, away });
        }
      }
    }
    const inWater = distances((i) => !!land[i], w, h);
    /** The middle of a river near a point at its edge, and half of its width there. */
    const middle = (at: number) => {
      const [x, y] = [at % w, Math.floor(at / w)];
      let best = at;
      for (let v = Math.max(0, y - 9); v <= Math.min(h - 1, y + 9); v++) {
        for (let u = Math.max(0, x - 9); u <= Math.min(w - 1, x + 9); u++) {
          const i = v * w + u;
          if (parts[i] === parts[at] && inWater[i] > inWater[best]) best = i;
        }
      }
      return inWater[best] < 12 ? { at: best, half: Math.max(2.5, inWater[best] - 0.5) } : { at, half: undefined };
    };
    for (const { from, to, away } of gaps.values()) {
      const [x, y] = [from % w, Math.floor(from / w)];
      const [dx, dy] = [(to % w) - x, Math.floor(to / w) - y];
      const steps = Math.ceil(away);
      const on = Array.from({ length: steps + 1 }, (_, n) => Math.round(y + (dy * n) / steps) * w + Math.round(x + (dx * n) / steps));
      // On plain land the river really ends.
      if (away > 5 && on.filter(isDrawn).length < 0.75 * on.length) continue;
      const [a, b] = [middle(from), middle(to)];
      const half = [a.half ?? b.half ?? 2.5, b.half ?? a.half ?? 2.5];
      const [ax, ay, bx, by] = [a.at % w, Math.floor(a.at / w), b.at % w, Math.floor(b.at / w)];
      const long = Math.ceil(Math.hypot(bx - ax, by - ay));
      for (let n = 0; n <= long; n++) {
        const part = n / (long || 1);
        const [cx, cy, wide] = [Math.round(ax + (bx - ax) * part), Math.round(ay + (by - ay) * part), half[0] + (half[1] - half[0]) * part];
        for (let v = Math.max(0, cy - 12); v <= Math.min(h - 1, cy + 12); v++) {
          for (let u = Math.max(0, cx - 12); u <= Math.min(w - 1, cx + 12); u++) if (Math.hypot(u - cx, v - cy) < wide) land[v * w + u] = 0;
        }
      }
    }
  }

  /** Large water is the sea. What is narrow or enclosed is fresh water. */
  private sorted(land: Mask): Uint8Array<ArrayBuffer> {
    const { w, h } = this;
    const count = w * h;
    const kinds = Uint8Array.from(land, (l) => (l ? LAND : FRESH));
    const open = opened(mask(count, (i) => !land[i]), w, h, SEA_WIDTH);
    areas(open, w, 1, (area) => {
      const atEdge = area.some((i) => i % w === 0 || i % w === w - 1 || i < w || i >= count - w);
      if (area.length < (atEdge ? 6000 : 20000)) for (const i of area) open[i] = 0;
    });
    const near = wider(open, w, h, 2 * SEA_WIDTH);
    // A pond on a small island is near the sea too, but not a part of it.
    areas(land, w, 0, (area) => {
      if (area.some((i) => open[i])) for (const i of area) if (near[i]) kinds[i] = SEA;
    });
    const beside = (i: number, each: (n: number) => void) => {
      for (const n of [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < count) each(n);
    };
    areas(mask(count, (i) => kinds[i] === FRESH), w, 1, (area) => {
      // Where it meets the sea: a river does so once, and a strait at both ends.
      const shore = new Set<number>();
      for (const i of area) beside(i, (n) => kinds[n] === SEA && shore.add(n));
      if (!shore.size) return;
      const long = this.lengthOf(area);
      const isRiver = mouths(shore) === 1 && long > 40 && area.length < long * long * 0.45;
      if (!isRiver) for (const i of area) kinds[i] = SEA;
    });
    return kinds;

    /** How many groups of points these are. */
    function mouths(points: Set<number>) {
      let groups = 0;
      const seen = new Set<number>();
      for (const start of points) {
        if (seen.has(start)) continue;
        groups++;
        const group = [start];
        seen.add(start);
        for (const i of group) {
          for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
            const n = i + v * w + u;
            if (points.has(n) && !seen.has(n)) seen.add(n), group.push(n);
          }
        }
      }
      return groups;
    }
  }

  /** The points that may be looked at and have the color that is usual near one of them. */
  private alike(at: number, may: (i: number) => boolean): Mask {
    const { w, h } = this;
    const colors = this.even();
    const [x, y] = [at % w, Math.floor(at / w)];
    const near: number[] = [];
    for (let v = Math.max(0, y - 6); v <= Math.min(h - 1, y + 6); v++) {
      for (let u = Math.max(0, x - 6); u <= Math.min(w - 1, x + 6); u++) if (may(v * w + u)) near.push(v * w + u);
    }
    const usual = usualColor(colors, near);
    const alike = mask(w * h, (i) => may(i) && Math.hypot(...colors.map((c, n) => c[i] - usual[n])) < 11);
    for (let v = -3; v <= 3; v++) {
      for (let u = -3; u <= 3; u++) if (x + u >= 0 && x + u < w && y + v >= 0 && y + v < h) alike[at + v * w + u] = Number(may(at + v * w + u));
    }
    return alike;
  }

  /** The colors without fine strokes. */
  private even(): Grid[] {
    return [this.light.map((l) => l / 2.55), this.red0, this.yellow0].map((c) => blurred(c, this.w, this.h, 2.5));
  }

  /** Finds the realm around a point on a political map: the land that has its color, with the
   * mountains, towns and names on it, and the islands of the same color. */
  realm(at: number, land: Uint8Array): Uint8Array<ArrayBuffer> {
    const { w, h, light } = this;
    const count = w * h;
    const alike = this.alike(at, (i) => land[i] === FREE);
    let part: Mask = new Uint8Array(count);
    areas(alike, w, 1, (area) => {
      if (area.includes(at)) for (const i of area) part[i] = 1;
    });
    part = closed(part, w, h, 5);

    // Broad even land of another color is another realm. What is drawn is not even.
    const [mean, square] = [blurred(light, w, h, 2.6), blurred(light.map((l) => l * l), w, h, 2.6)];
    const even = mask(count, (i) => land[i] !== WATER && square[i] - mean[i] ** 2 < EVEN ** 2);
    const other = opened(mask(count, (i) => !!even[i] && !alike[i] && !part[i]), w, h, 3);
    areas(other, w, 1, (area) => {
      if (area.length < 250) for (const i of area) other[i] = 0;
    });
    // The rest goes to the nearest of both, over land that has no color yet.
    const from = new Uint8Array(count);
    let edge: number[] = [];
    for (let i = 0; i < count; i++) {
      if (land[i] === WATER || (!part[i] && !other[i])) continue;
      from[i] = part[i] ? 1 : 2;
      edge.push(i);
    }
    for (let step = 0; step < FARTHEST && edge.length; step++) {
      const next: number[] = [];
      for (const i of edge) {
        const x = i % w;
        for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (n < 0 || n >= count || from[n] || land[n] !== FREE) continue;
          from[n] = from[i];
          next.push(n);
        }
      }
      edge = next;
    }

    const inside: number[] = [];
    for (let i = 0; i < count; i++) if (part[i] && alike[i]) inside.push(i);
    const colors = [light.map((l) => l / 2.55), this.red0, this.yellow0];
    const usual = usualColor(colors, inside);
    // Near a coast the color is mixed with that of the water.
    const offshore = distances((i) => land[i] === WATER, w, h);
    areas(mask(count, (i) => land[i] !== WATER), w, 1, (area) => {
      if (area.length > 0.03 * count || area.includes(at)) return;
      const inner = area.reduce((far, i) => Math.max(far, offshore[i]), 0) / 2;
      const middle = [...area].filter((i) => offshore[i] >= inner);
      const clear = middle.filter((i) => even[i]);
      const color = usualColor(colors, clear.length > 20 ? clear : middle);
      if (Math.hypot(...color.map((c, n) => c - usual[n])) < 18) for (const i of area) from[i] = 1;
    });
    return Uint8Array.from(land, (l, i) => (l === FREE && from[i] === 1 ? YES : l));
  }

  /** Finds the river in the picture that a rough line was drawn along, or nothing if there
   * is none. The line goes over places in points. */
  along(line: Place[]): Uint8Array<ArrayBuffer> {
    const { w, h, light, red0, yellow0 } = this;
    const count = w * h;
    const drawn = pavedBy([line.map(([x, y]) => [Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))])], w, h);
    const away = distances((i) => !!drawn[i], w, h);
    const [l, r, y] = [light, red0, yellow0].map((c) => blurred(c, w, h, 0.8));
    const [l1, r1, y1] = [light, red0, yellow0].map((c) => blurred(c, w, h, 14));
    /** How much a point looks like water, from 0 to 1. */
    const wet = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      if (away[i] > ASIDE) continue;
      const cooler = Math.max(0, (y1[i] - y[i]) / 9) + Math.max(0, (r1[i] - r[i]) / 5);
      // Brown and gray are no water, and letters are much lighter than what is around them.
      const may = r[i] < -2 && l[i] < l1[i] + 60;
      wet[i] = isWater(r[i], y[i]) && may ? 1 : may ? Math.min(1, cooler / 1.8) : 0;
    }
    const effort = Float32Array.from(away, (d, i) => (d > ASIDE ? 0 : 1 + 9 * (1 - wet[i]) ** 2 + (d / ASIDE) ** 2));
    const nearest = ([x, y]: Place) => {
      const [is, any] = [nearestPoint([x, y], ASIDE * 0.7, w, h, (i) => wet[i] > 0.6), nearestPoint([x, y], ASIDE, w, h, (i) => !!effort[i])];
      return is < 0 ? any : is;
    };
    const [start, end] = [nearest(line[0]), nearest(line[line.length - 1])];
    const none = new Uint8Array(0);
    if (start < 0 || end < 0 || start === end) return none;
    const way = leastEffort({ width: w, height: h, heights: new Float32Array(count), effort, paved: new Uint8Array(count), road: 1, step: [1, 1] }, start, end);
    if (!way) return none;
    const bed = pavedBy([way], w, h);
    const [all, good] = [bed.reduce((sum, b) => sum + b, 0), bed.reduce((sum, b, i) => sum + (b ? wet[i] : 0), 0)];
    if (good < 0.45 * all) return none;
    // As wide as it is there, and never without any width.
    const beside = distances((i) => !!bed[i], w, h);
    const river = mask(count, (i) => beside[i] < 1.5 || (beside[i] < WIDEST && wet[i] > 0.55));
    areas(river, w, 1, (area) => {
      if (!area.some((i) => bed[i])) for (const i of area) river[i] = 0;
    });
    return Uint8Array.from(closed(river, w, h, 2));
  }

  /** Changes the area around a point, as far as its color and its kind reach. */
  fill(at: number, to: Kind, kinds: Uint8Array): Uint8Array<ArrayBuffer> {
    const { w, h } = this;
    const count = w * h;
    const from = kinds[at];
    const alike = this.alike(at, (i) => kinds[i] === from);
    let part: Mask = new Uint8Array(count);
    areas(alike, w, 1, (area) => {
      if (area.includes(at)) for (const i of area) part[i] = 1;
    });
    part = closed(part, w, h, 5);
    const result = Uint8Array.from(kinds, (k, i) => (part[i] && k === from ? to : k));
    // The rim between two colors is like neither, and would stay as a thin line.
    const beside = wider(part, w, h, 1.5);
    const rest = mask(count, (i) => result[i] === from);
    const solid = opened(rest, w, h, 7);
    const reach = wider(part, w, h, 16);
    areas(mask(count, (i) => !!rest[i] && !solid[i] && !!reach[i]), w, 1, (area) => {
      if (area.some((i) => beside[i])) for (const i of area) result[i] = to;
    });
    areas(mask(count, (i) => result[i] === from), w, 1, (area) => {
      if (area.length < 1500 && area.some((i) => beside[i])) for (const i of area) result[i] = to;
    });
    // The end of a river that led into the filled sea.
    areas(mask(count, (i) => result[i] === SEA), w, 1, (area) => {
      const joins = () => area.some((i) => [i - 1, i + 1, i - w, i + w].some((n) => result[n] === FRESH));
      if (area.length < 500 && joins()) for (const i of area) result[i] = FRESH;
    });
    return result;
  }
}

if (typeof onmessage !== "undefined") {
  let finder: Finder | undefined;
  onmessage = ({ data }: MessageEvent<Asked>) => {
    if ("picture" in data) {
      if (Math.max(data.width, data.height) !== LONGER_SIDE) throw new Error("the picture has another size");
      finder = new Finder(data.picture, data.width, data.height, data.writing);
      return;
    }
    const kinds =
      "find" in data ? finder!.find() : "along" in data ? finder!.along(data.along) : "land" in data ? finder!.realm(data.realmAt, data.land) : finder!.fill(data.at, data.to, data.kinds);
    postMessage(kinds, { transfer: [kinds.buffer] });
  };
}
