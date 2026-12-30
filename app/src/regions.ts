// Parts of a map in 3D that look different from the rest of it: which look each point has,
// and the file that keeps it.
import { backend } from "./backend";
import type { Part } from "./coast-draw";
import { CELL, cellsOf, isWood, type Relief } from "./heights";
import { Painted, type Keeping, type Points, type Spot } from "./painted";
import { valuesOf } from "./settings";
import type { Styles } from "./styles";
import { texts } from "./texts";

/** The parts of a map that can look different from place to place. */
export const PAINTABLE = ["forest", "ground", "mountains", "water"] as const;
export type Paintable = (typeof PAINTABLE)[number];
/** What a place has of its own. What is not said looks like the rest of the map. */
export type Mix = Partial<Pick<Styles, Paintable>>;

/** In rows from the top left, for each point the place of its mix in `mixes`, counted
 * from 1. Points with 0 look like the rest of the map. */
export type Looks = { width: number; height: number; mixes: Mix[]; points: Points };

const MOST_MIXES = 255;

// ---- the file --------------------------------------------------------------------------

/** "WBL1", width, height and the length of the mixes, then these as JSON, and then the
 * points, compressed. Numbers are little-endian. */
const NAME = [0x57, 0x42, 0x4c, 0x31];
const HEAD = 12;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

export async function toFile({ width, height, mixes, points }: Looks): Promise<ArrayBuffer> {
  const said = new TextEncoder().encode(JSON.stringify(mixes));
  const packed = new Uint8Array(await through(points, new CompressionStream("deflate")));
  const file = new Uint8Array(HEAD + said.length + packed.length);
  file.set(NAME);
  const head = new DataView(file.buffer);
  head.setUint16(4, width, true);
  head.setUint16(6, height, true);
  head.setUint32(8, said.length, true);
  file.set(said, HEAD);
  file.set(packed, HEAD + said.length);
  return file.buffer;
}

export async function fromFile(file: ArrayBuffer): Promise<Looks> {
  const damaged = () => new Error("the painted looks of this map cannot be read");
  const bytes = new Uint8Array(file);
  if (bytes.length < HEAD || NAME.some((n, i) => bytes[i] !== n)) throw damaged();
  const head = new DataView(file);
  const [width, height, long] = [head.getUint16(4, true), head.getUint16(6, true), head.getUint32(8, true)];
  if (bytes.length < HEAD + long) throw damaged();
  const mixes = JSON.parse(new TextDecoder().decode(bytes.subarray(HEAD, HEAD + long))) as Mix[];
  const points = new Uint8Array(await through(bytes.slice(HEAD + long), new DecompressionStream("deflate")));
  if (!width || !height || !Array.isArray(mixes) || points.length !== width * height || points.some((p) => p > mixes.length)) throw damaged();
  return { width, height, mixes, points };
}

/** The same looks on a map with another number of points. */
function fitted({ width, height, mixes, points }: Looks, to: { width: number; height: number }): Looks {
  if (width === to.width && height === to.height) return { width, height, mixes, points };
  const now = new Uint8Array(to.width * to.height);
  for (let y = 0, i = 0; y < to.height; y++) {
    const row = Math.floor(((y + 0.5) / to.height) * height) * width;
    for (let x = 0; x < to.width; x++, i++) now[i] = points[row + Math.floor(((x + 0.5) / to.width) * width)];
  }
  return { ...to, mixes, points: now };
}

// ---- painting --------------------------------------------------------------------------

/** A brush of one look changes only that of its parts. `null` gives a part back to the
 * rest of the map. */
export type Paint = { [P in Paintable]?: Styles[P] | null };
/** The banks of a river belong to the land beside them, so many points far. */
const BANK = 6;

export class Regions extends Painted {
  /** Called with each part that was changed. */
  onDrawn = (_: Part) => {};

  private constructor(
    { width, height, points }: Looks,
    private readonly mixes: Mix[],
    saved: string | null,
    options: Keeping,
  ) {
    super(width, height, points, saved, options);
  }

  /** `size` is that of the heights, so that both have the same points. */
  static async open(file: string | null, size: { width: number; height: number }, options: Keeping): Promise<Regions> {
    const { width, height } = size;
    const looks = file ? fitted(await fromFile(await backend.mapFile(file)), { width, height }) : { width, height, mixes: [], points: new Uint8Array(width * height) };
    return new Regions(looks, looks.mixes, file, options);
  }

  protected draw(part: Part) {
    this.onDrawn(part);
  }

  protected async drawLarge(part: Part) {
    this.onDrawn(part);
  }

  /** Nothing is kept when nothing is painted any more. */
  protected async file() {
    if (this.isEmpty) return new ArrayBuffer(0);
    // Only the mixes that are still there.
    const used = [...new Set(this.points)].filter(Boolean).sort((a, b) => a - b);
    const place = new Uint8Array(256);
    used.forEach((n, i) => (place[n] = i + 1));
    return toFile({ width: this.width, height: this.height, mixes: used.map((n) => this.mixes[n - 1]), points: this.points.map((p) => place[p]) });
  }

  get isEmpty() {
    return !this.points.some(Boolean);
  }

  /** What a point has of its own in one part, if this version knows it. */
  private styles<P extends Paintable>(part: P): (Styles[P] | undefined)[] {
    const known = valuesOf(part) as readonly string[];
    return [undefined, ...this.mixes.map((mix) => (known.includes(mix[part]!) ? (mix[part] as Styles[P]) : undefined))];
  }

  /** The style of each point, as its place in `styles`. `rest` is that of the rest. */
  of<P extends Paintable>(part: P, rest: Styles[P]): { styles: Styles[P][]; at: (point: number) => number } {
    const own = this.styles(part).map((style) => style ?? rest);
    const used = new Set(this.points);
    const styles = [...new Set([rest, ...own.filter((_, n) => used.has(n))])];
    const place = own.map((style) => styles.indexOf(style));
    return { styles, at: (point) => place[this.points[point]] };
  }

  /** Tells which number a point has after it was painted. */
  private painter(paint: Paint) {
    const known = new Map<number, number>();
    return (before: number) => {
      let now = known.get(before);
      if (now === undefined) known.set(before, (now = this.numberOf(changed(this.mixes[before - 1], paint))));
      return now;
    };
  }

  /** The number of a mix, which is added if it is new. Nothing takes one away, because a
   * step that is undone may need it. */
  private numberOf(mix: Mix) {
    const key = keyOf(mix);
    if (key === keyOf({})) return 0;
    const known = this.mixes.findIndex((one) => keyOf(one) === key);
    if (known >= 0) return known + 1;
    if (this.mixes.length === MOST_MIXES) throw new Error(texts.tooManyLooks);
    return this.mixes.push(mix);
  }

  stroke(from: Spot, to: Spot, radius: number, paint: Paint) {
    const part = this.put(from, to, radius, this.painter(paint));
    if (part) this.draw(part);
  }

  /** Paints the area around a place: the land up to the water, a forest if only forests
   * are painted, or the lake or the sea there. It ends where the parts that are painted
   * already look different. Tells whether anything changed. */
  async fill(spot: Spot, paint: Paint, relief: Relief): Promise<boolean> {
    const at = this.pointAt(spot);
    if (at === undefined) return false;
    const parts = PAINTABLE.filter((part) => paint[part] !== undefined);
    const { width, points } = this;
    const kinds = kindsOf(relief);
    const isWater = kinds[at] !== LAND;
    if (isWater ? !parts.includes("water") : parts.every((part) => part === "water")) return false;
    const { across } = cellsOf(relief);
    const wood = (i: number) => isWood(relief.forest[Math.min(relief.forest.length - 1, Math.floor(i / width / CELL) * across + Math.min(across - 1, Math.floor((i % width) / CELL)))]);
    const only = parts.length === 1 && parts[0] === "forest" && wood(at);
    const look = [0, ...this.mixes.map((_, n) => n + 1)].map((n) => parts.map((part) => this.mixes[n - 1]?.[part] ?? "").join());
    const found = new Uint8Array(points.length);
    const open = [at];
    found[at] = 1;
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      const x = i % width;
      for (const next of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (next < 0 || next >= found.length || found[next] || kinds[next] !== kinds[at] || look[points[next]] !== look[points[at]] || (only && !wood(next))) continue;
        found[next] = 1;
        open.push(next);
      }
    }
    return this.cover(found, paint, relief);
  }

  /** Paints these points as one step, and the banks of the rivers beside them. */
  cover(chosen: Uint8Array, paint: Paint, relief: Relief): Promise<boolean> {
    const { width } = this;
    const kinds = kindsOf(relief);
    const all = chosen.slice();
    let edge: number[] = [];
    chosen.forEach((is, i) => is && kinds[i] === LAND && edge.push(i));
    for (let step = 0; step < BANK; step++) {
      const next: number[] = [];
      for (const i of edge) {
        const x = i % width;
        for (const n of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
          if (n < 0 || n >= all.length || all[n] || kinds[n] !== FRESH) continue;
          all[n] = 1;
          next.push(n);
        }
      }
      edge = next;
    }
    const now = this.painter(paint);
    return this.replace(this.points.map((p, i) => (all[i] ? now(p) : p)) as Points);
  }

  /** Lets all of the map look the same again. */
  clear() {
    return this.replace(new Uint8Array(this.points.length));
  }
}

function changed(before: Mix | undefined, paint: Paint): Mix {
  const mix: Record<string, string> = { ...before };
  for (const part of PAINTABLE) {
    const to = paint[part];
    if (to === null) delete mix[part];
    else if (to !== undefined) mix[part] = to;
  }
  return mix as Mix;
}

const keyOf = (mix: Mix) => PAINTABLE.map((part) => mix[part] ?? "").join();

const [SEA, LAND, FRESH] = [0, 1, 2];
const kindsOf = ({ heights, lakes }: Relief) => Uint8Array.from(heights, (h, i) => (lakes[i] ? FRESH : h < 0 ? SEA : LAND));
