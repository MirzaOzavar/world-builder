// Finds land, sea and fresh water in the picture of a map, by color. What is drawn
// or written on it is left out. This takes a while, so it runs beside the window.
import { FREE, FRESH, LAND, LONGER_SIDE, SEA, WATER, YES, type Asked, type Kind } from "./coast";
import { areas, blurred, closed, distances, mask, opened, seenColors, wider, type Grid, type Mask } from "./grids";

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

/** Lengths and sizes below are in points. The longer side of a map has 1600. */
export class Finder {
  private readonly light: Grid;
  private readonly red0: Grid;
  private readonly yellow0: Grid;

  constructor(
    data: Uint8ClampedArray,
    private readonly w: number,
    private readonly h: number,
  ) {
    [this.light, this.red0, this.yellow0] = seenColors(data);
  }

  find(): Uint8Array<ArrayBuffer> {
    const { w, h, light } = this;
    const count = w * h;
    const [red, yellow] = [blurred(this.red0, w, h, 1), blurred(this.yellow0, w, h, 1)];

    // Water is blue or bluish green. Gray, white and all warm colors are something else.
    const isWater = (i: number) => red[i] + yellow[i] < 4 && (yellow[i] < -4 || (red[i] < -3 && yellow[i] < 4));
    const land = opened(mask(count, (i) => !isWater(i)), w, h, 1.5);
    // Without a sea there is nothing to be left out of it.
    const hasSea = land.reduce((sum, l) => sum + l, 0) < 0.97 * count;

    // Land is even, letters and ships are not. Broad titles are so even more.
    const [mean, square] = [blurred(light, w, h, 2.6), blurred(light.map((l) => l * l), w, h, 2.6)];
    const over = (area: Int32Array, value: (i: number) => number) => area.reduce((sum, i) => sum + value(i), 0) / area.length;
    const roughness = (area: Int32Array) => over(area, (i) => Math.sqrt(Math.max(0, square[i] - mean[i] ** 2)));
    if (hasSea) {
      // Names that reach over the coast.
      const broad = opened(land, w, h, 6.5);
      areas(mask(count, (i) => !!land[i] && !broad[i]), w, 1, (area) => {
        if (roughness(area) > 22) for (const i of area) land[i] = 0;
      });
      areas(land, w, 1, (area) => {
        const rough = roughness(area);
        const small = area.length < 2500;
        const isDrawn = area.length < 0.15 * count && (rough > 45 || (small && rough > 27) || over(area, (i) => red[i] + yellow[i]) < 4);
        if (area.length < 90 || isDrawn) for (const i of area) land[i] = 0;
      });
    }

    // Dark roofs and strokes look like small lakes, but have not the color of water.
    areas(land, w, 0, (area) => {
      const cool = over(area, (i) => -red[i] - Math.max(0, yellow[i]));
      if (area.length < 25 || (area.length < 400 && cool < 4)) for (const i of area) land[i] = 1;
    });

    const river = this.rivers(land);
    for (let i = 0; i < count; i++) if (river[i]) land[i] = 0;
    this.join(land, river, (i) => Math.sqrt(Math.max(0, square[i] - mean[i] ** 2)) > 11);
    return this.sorted(land);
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
  private rivers(land: Mask): Mask {
    const { w, h, red0, yellow0 } = this;
    const count = w * h;
    const [r, y] = [blurred(red0, w, h, 0.8), blurred(yellow0, w, h, 0.8)];
    const inside = Float32Array.from(land);
    const share = blurred(inside, w, h, 14);
    const around = (color: Grid) => blurred(color.map((c, i) => c * inside[i]), w, h, 14).map((sum, i) => sum / (share[i] + 1e-3));
    const [r1, y1] = [around(r), around(y)];
    const like = (part: number) => (i: number) =>
      !!land[i] && r[i] < -3.5 * part && r1[i] - r[i] > 3 * part && y1[i] - y[i] > 9 * part && y[i] < 16 / part;
    const cool = mask(count, like(0.55));
    areas(cool, w, 1, (area) => {
      if (!area.some(like(1))) for (const i of area) cool[i] = 0;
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
      if (long < 28 || farthest < 9 || area.length > long * 12) for (const i of area) river[i] = 0;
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
    for (const { from, to, away } of gaps.values()) {
      const [x, y] = [from % w, Math.floor(from / w)];
      const [dx, dy] = [(to % w) - x, Math.floor(to / w) - y];
      const steps = Math.ceil(away);
      const on = Array.from({ length: steps + 1 }, (_, n) => Math.round(y + (dy * n) / steps) * w + Math.round(x + (dx * n) / steps));
      // On plain land the river really ends.
      if (away > 5 && on.filter(isDrawn).length < 0.75 * on.length) continue;
      for (const i of on) {
        for (let v = -2; v <= 2; v++) {
          for (let u = -2; u <= 2; u++) {
            const [px, py] = [(i % w) + u, Math.floor(i / w) + v];
            if (Math.hypot(u, v) < 2.5 && px >= 0 && py >= 0 && px < w && py < h) land[py * w + px] = 0;
          }
        }
      }
    }
  }

  /** Large water is the sea. What is narrow or enclosed is fresh water. */
  private sorted(land: Mask): Uint8Array<ArrayBuffer> {
    const { w, h } = this;
    const count = w * h;
    const kinds = Uint8Array.from(land, (l) => (l ? LAND : FRESH));
    const open = opened(mask(count, (i) => !land[i]), w, h, 7);
    areas(open, w, 1, (area) => {
      const atEdge = area.some((i) => i % w === 0 || i % w === w - 1 || i < w || i >= count - w);
      if (!atEdge && area.length < 20000) for (const i of area) open[i] = 0;
    });
    const near = wider(open, w, h, 14);
    // A pond on a small island is near the sea too, but not a part of it.
    areas(land, w, 0, (area) => {
      if (area.some((i) => open[i])) for (const i of area) if (near[i]) kinds[i] = SEA;
    });
    areas(mask(count, (i) => kinds[i] === FRESH), w, 1, (area) => {
      const joins = area.some((i) => [i - 1, i + 1, i - w, i + w].some((n) => kinds[n] === SEA));
      // Bays and straits are wider than rivers.
      if (joins && (area.length < 500 || area.length > 11 * this.lengthOf(area))) for (const i of area) kinds[i] = SEA;
    });
    return kinds;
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
      finder = new Finder(data.picture, data.width, data.height);
      return;
    }
    const kinds =
      "find" in data ? finder!.find() : "land" in data ? finder!.realm(data.realmAt, data.land) : finder!.fill(data.at, data.to, data.kinds);
    postMessage(kinds, { transfer: [kinds.buffer] });
  };
}
