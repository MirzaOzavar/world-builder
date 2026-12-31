// The heights of a map: estimated from its picture, and the file that keeps them
// once the user has corrected them.

import type { Writing } from "./backend";
import { FRESH, SEA, type Kinds } from "./coast";
import Estimate from "./estimate?worker";
import { distances } from "./grids";
import { besideOf, level, slopeCoast } from "./levels";

/** Points along the longer side of a map. */
const LONGER_SIDE = 769;
/** Estimated from this many points of the picture for each of those. */
const FINER = 2;

/** What the estimate starts from. `places` are points, from 0 to 1, where
 * something other than a mountain is drawn. */
export type Points = {
  width: number;
  height: number;
  finer: number;
  data: Uint8ClampedArray;
  places: { x: number; y: number }[];
  writing: Writing[];
  /** What is land and water, if that is known. Otherwise it is estimated too. */
  kinds?: Kinds;
};

/** `heights` go from the top left in rows. The sea is at 0, high mountains reach
 * about 1. `strength` is how high they are shown, in percent. */
export type Relief = {
  width: number;
  height: number;
  strength: number;
  heights: Float32Array;
  /** The points that are in a lake. The sea is what lies below 0. */
  lakes: Uint8Array;
  /** What each cell of forest is, in rows. */
  forest: Uint8Array;
  /** Where the user changed the forest inside of cells, for each point of the heights. */
  trees: Uint8Array;
};

/** The cells of `forest`: nothing, a forest of the user or of the picture, one that was
 * planted automatically, a place that the user keeps without forest, and one where the
 * user planted only the points that are `GROWN`. */
export const [BARE, WOODS, PLANTED, SPARED, PARTLY] = [0, 1, 2, 3, 4];
export const isWood = (cell: number) => cell === WOODS || cell === PLANTED || cell === PARTLY;
/** The points of `trees`: as their cell is, without trees, and with trees in a cell that
 * is only partly forest. */
export const [AS_CELL, CLEARED, GROWN] = [0, 1, 2];

/** So many points of the heights, in both directions, are one cell of forest. */
export const CELL = 8;
export const cellsOf = ({ width, height }: { width: number; height: number }) => ({
  across: Math.ceil((width - 1) / CELL),
  down: Math.ceil((height - 1) / CELL),
});

/** The cell of a point. */
export function cellAt(size: { width: number; height: number }, x: number, y: number) {
  const { across, down } = cellsOf(size);
  return Math.min(Math.floor(y / CELL), down - 1) * across + Math.min(Math.floor(x / CELL), across - 1);
}
/** Whether there is forest at a point. */
export function woodAt(relief: Pick<Relief, "width" | "height" | "forest" | "trees">, i: number) {
  const { width, forest, trees } = relief;
  const cell = forest[cellAt(relief, i % width, Math.floor(i / width))];
  return cell === PARTLY ? trees[i] === GROWN : isWood(cell) && trees[i] !== CLEARED;
}

/** The smallest brush, as a part of the longer side: about two points of the heights. */
export const FINEST = 0.0025;

export const LOWEST = -0.2;
export const HIGHEST = 1.6;

/** Brings heights in line with what is land and water on the clean map. Heights that
 * are so already stay as they are, and new water gets a bed. `still` says which points of
 * the clean map are a lake, however narrow. Water near what is in `again`, points of
 * the heights, is looked at again. Estimated heights know nothing of rivers yet. */
export function follow(relief: Relief, { width: w, height: h, kinds }: Kinds, { estimated = false, still, again }: { estimated?: boolean; still?: Uint8Array; again?: Uint8Array } = {}): Relief {
  const { width, height, heights } = relief;
  const wanted = new Uint8Array(width * height);
  const [fresh, lying] = [new Uint8Array(width * height), new Uint8Array(width * height)];
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.round((y / (height - 1)) * (h - 1));
    for (let x = 0; x < width; x++, i++) {
      const column = Math.round((x / (width - 1)) * (w - 1));
      const at = row * w + column;
      wanted[i] = kinds[at];
      // The clean map has finer points, and a brook could lie between two of these.
      if (wanted[i] === SEA) continue;
      for (let v = row; v < Math.min(h, row + 2); v++) {
        for (let u = column; u < Math.min(w, column + 2); u++) {
          if (kinds[v * w + u] !== FRESH) continue;
          fresh[i] = 1;
          if (still?.[v * w + u]) lying[i] = 1;
        }
      }
    }
  }
  const lakes = estimated ? new Uint8Array(width * height) : relief.lakes;
  const isLand = (i: number) => wanted[i] !== SEA;
  const [inland, offshore] = [distances((i) => !isLand(i), width, height), distances(isLand, width, height)];
  const now = heights.slice();
  const flooded = new Uint8Array(width * height);
  for (let i = 0; i < now.length; i++) {
    if (!isLand(i)) {
      if (now[i] > 0) flooded[i] = 1;
      now[i] = Math.min(now[i], -0.1 * (1 - Math.exp(-offshore[i] / 12)));
    } else if (now[i] < 0.004) now[i] = 0.004 + 0.07 * (1 - Math.exp(-inland[i] / 5));
  }
  if (flooded.includes(1)) slopeCoast(now, isLand, flooded, width, height);
  level({ width, height, heights: now, fresh, sea: Uint8Array.from(wanted, (k) => Number(k === SEA)), known: besideOf(lakes, width, height), still: still && lying, again });
  return { ...relief, heights: now, lakes: Uint8Array.from(wanted, (k) => Number(k === FRESH)) };
}

// ---- the file ------------------------------------------------------------------------

/** "WBR4", width, height and strength, and then compressed: the heights as
 * differences from their neighbors, lakes, forest and trees. Numbers are little-endian and
 * have 16 bits. "WBR3", until version 0.62, ends after the forest. In "WBR2", until version
 * 0.49, a cell has forest or not. "WBR1", from version 0.12, ends after the heights. */
const NAME = [0x57, 0x42, 0x52];
const [FIRST, NOW] = ["1", "4"].map((n) => n.charCodeAt(0));
const HEAD = 10;
const STEPS = 4000;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

/** What a point is expected to have, from those before it. */
const expected = (n: Uint16Array, i: number, x: number, width: number) =>
  i < width ? (x ? n[i - 1] : 0) : x ? n[i - 1] + n[i - width] - n[i - width - 1] : n[i - width];

export async function toFile({ width, height, strength, heights, lakes, forest, trees }: Relief): Promise<ArrayBuffer> {
  const steps = Uint16Array.from(heights, (h) => Math.round((Math.min(HIGHEST, Math.max(LOWEST, h)) - LOWEST) * STEPS));
  // High and low halves apart, because the high ones are nearly all the same.
  const bytes = new Uint8Array(steps.length * 4 + forest.length);
  bytes.set(lakes, steps.length * 2);
  bytes.set(forest, steps.length * 3);
  bytes.set(trees, steps.length * 3 + forest.length);
  for (let i = 0; i < steps.length; i++) {
    const difference = (steps[i] - expected(steps, i, i % width, width)) << 16 >> 16;
    // Small numbers of both signs become small ones.
    const folded = (difference << 1) ^ (difference >> 15);
    bytes[i] = folded;
    bytes[i + steps.length] = folded >> 8;
  }
  const packed = await through(bytes, new CompressionStream("deflate"));
  const file = new Uint8Array(HEAD + packed.byteLength);
  file.set([...NAME, NOW]);
  const head = new DataView(file.buffer);
  [width, height, strength].forEach((n, i) => head.setUint16(4 + i * 2, n, true));
  file.set(new Uint8Array(packed), HEAD);
  return file.buffer;
}

/** Older files do not tell about lakes and forest. These then come from `known`. */
export async function fromFile(file: ArrayBuffer, known: () => Promise<Relief>): Promise<Relief> {
  const damaged = () => new Error("the heights of this map cannot be read");
  if (file.byteLength < HEAD || NAME.some((n, i) => new Uint8Array(file)[i] !== n)) throw damaged();
  const head = new DataView(file);
  const version = head.getUint8(NAME.length);
  if (version < FIRST || version > NOW) throw damaged();
  const [width, height, strength] = [4, 6, 8].map((at) => head.getUint16(at, true));
  const bytes = new Uint8Array(await through(new Uint8Array(file, HEAD), new DecompressionStream("deflate")));
  const count = width * height;
  const { across, down } = cellsOf({ width, height });
  const old = version === FIRST;
  const cells = count * 3 + across * down;
  if (width < 2 || height < 2 || bytes.length !== (old ? count * 2 : version < NOW ? cells : cells + count)) throw damaged();
  const steps = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const folded = bytes[i] | (bytes[i + count] << 8);
    steps[i] = expected(steps, i, i % width, width) + ((folded >>> 1) ^ -(folded & 1));
  }
  const heights = Float32Array.from(steps, (n) => n / STEPS + LOWEST);
  const trees = version < NOW ? new Uint8Array(count) : bytes.slice(cells);
  if (!old) return { width, height, strength, heights, lakes: bytes.slice(count * 2, count * 3), forest: bytes.slice(count * 3, cells), trees };
  const made = await known();
  if (made.lakes.length !== count) throw damaged();
  return { width, height, strength, heights, lakes: made.lakes.slice(), forest: made.forest.slice(), trees };
}

// ---- the estimate --------------------------------------------------------------------

export function estimate(
  picture: CanvasImageSource,
  size: { width: number; height: number },
  places: Points["places"],
  writing: Writing[],
  kinds?: Kinds,
): Promise<Relief> {
  const longer = Math.max(size.width, size.height);
  const points = (side: number) => Math.max(2, Math.round((side / longer) * (LONGER_SIDE - 1)) + 1);
  const [width, height] = [points(size.width), points(size.height)];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width * FINER, height * FINER];
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.imageSmoothingQuality = "high";
  c.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  const worker = new Estimate();
  return new Promise<Relief>((done, failed) => {
    worker.onmessage = ({ data }) => done(data);
    worker.onerror = (e) => failed(new Error(e.message || "the heights could not be estimated"));
    worker.postMessage({ width, height, finer: FINER, data, places, writing, kinds } satisfies Points, [data.buffer]);
  }).finally(() => worker.terminate());
}
