// The heights of a map: estimated from its picture, and the file that keeps them
// once the user has corrected them.

import { FRESH, SEA, type Kinds } from "./coast";
import Estimate from "./estimate?worker";
import { distances } from "./grids";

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
  /** The cells with forest, in rows. */
  forest: Uint8Array;
};

/** So many points of the heights, in both directions, are one cell of forest. */
export const CELL = 8;
export const cellsOf = ({ width, height }: { width: number; height: number }) => ({
  across: Math.ceil((width - 1) / CELL),
  down: Math.ceil((height - 1) / CELL),
});

export const LOWEST = -0.2;
export const HIGHEST = 1.6;

/** Brings heights in line with what is land and water on the clean map. Heights that
 * are so already stay as they are. */
export function follow(relief: Relief, { width: w, height: h, kinds }: Kinds): Relief {
  const { width, height, heights, lakes } = relief;
  const wanted = new Uint8Array(width * height);
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.round((y / (height - 1)) * (h - 1)) * w;
    for (let x = 0; x < width; x++, i++) wanted[i] = kinds[row + Math.round((x / (width - 1)) * (w - 1))];
  }
  const [inland, offshore] = [distances((i) => wanted[i] === SEA, width, height), distances((i) => wanted[i] !== SEA, width, height)];
  const now = heights.slice();
  for (let i = 0; i < now.length; i++) {
    if (wanted[i] === SEA) now[i] = Math.min(now[i], -0.1 * (1 - Math.exp(-offshore[i] / 12)));
    else if (now[i] < 0.004) now[i] = 0.004 + 0.07 * (1 - Math.exp(-inland[i] / 5));
  }
  return { ...relief, heights: now, lakes: Uint8Array.from(lakes, (_, i) => Number(wanted[i] === FRESH)) };
}

// ---- the file ------------------------------------------------------------------------

/** "WBR2", width, height and strength, and then compressed: the heights as
 * differences from their neighbors, lakes and forest. Numbers are little-endian and
 * have 16 bits. "WBR1", from version 0.12, ends after the heights. */
const NAME = [0x57, 0x42, 0x52];
const NOW = "2".charCodeAt(0);
const HEAD = 10;
const STEPS = 4000;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

/** What a point is expected to have, from those before it. */
const expected = (n: Uint16Array, i: number, x: number, width: number) =>
  i < width ? (x ? n[i - 1] : 0) : x ? n[i - 1] + n[i - width] - n[i - width - 1] : n[i - width];

export async function toFile({ width, height, strength, heights, lakes, forest }: Relief): Promise<ArrayBuffer> {
  const steps = Uint16Array.from(heights, (h) => Math.round((Math.min(HIGHEST, Math.max(LOWEST, h)) - LOWEST) * STEPS));
  // High and low halves apart, because the high ones are nearly all the same.
  const bytes = new Uint8Array(steps.length * 3 + forest.length);
  bytes.set(lakes, steps.length * 2);
  bytes.set(forest, steps.length * 3);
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
  const [width, height, strength] = [4, 6, 8].map((at) => head.getUint16(at, true));
  const bytes = new Uint8Array(await through(new Uint8Array(file, HEAD), new DecompressionStream("deflate")));
  const count = width * height;
  const { across, down } = cellsOf({ width, height });
  const old = new Uint8Array(file)[NAME.length] < NOW;
  if (width < 2 || height < 2 || bytes.length !== (old ? count * 2 : count * 3 + across * down)) throw damaged();
  const steps = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const folded = bytes[i] | (bytes[i + count] << 8);
    steps[i] = expected(steps, i, i % width, width) + ((folded >>> 1) ^ -(folded & 1));
  }
  const heights = Float32Array.from(steps, (n) => n / STEPS + LOWEST);
  if (!old) return { width, height, strength, heights, lakes: bytes.slice(count * 2, count * 3), forest: bytes.slice(count * 3) };
  const made = await known();
  if (made.lakes.length !== count) throw damaged();
  return { width, height, strength, heights, lakes: made.lakes.slice(), forest: made.forest.slice() };
}

// ---- the estimate --------------------------------------------------------------------

export function estimate(
  picture: CanvasImageSource,
  size: { width: number; height: number },
  places: Points["places"],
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
    worker.postMessage({ width, height, finer: FINER, data, places } satisfies Points, [data.buffer]);
  }).finally(() => worker.terminate());
}
