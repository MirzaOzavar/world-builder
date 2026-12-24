// The heights of a map: estimated from its picture, and the file that keeps them
// once the user has corrected them.

import Estimate from "./estimate?worker";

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
export type Relief = { width: number; height: number; strength: number; heights: Float32Array };

export const LOWEST = -0.2;
export const HIGHEST = 1.6;

// ---- the file ------------------------------------------------------------------------

/** "WBR1", width, height and strength, and then the heights as differences from
 * their neighbors, compressed. Numbers are little-endian and have 16 bits. */
const NAME = [0x57, 0x42, 0x52, 0x31];
const HEAD = 10;
const STEPS = 4000;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

/** What a point is expected to have, from those before it. */
const expected = (n: Uint16Array, i: number, x: number, width: number) =>
  i < width ? (x ? n[i - 1] : 0) : x ? n[i - 1] + n[i - width] - n[i - width - 1] : n[i - width];

export async function toFile({ width, height, strength, heights }: Relief): Promise<ArrayBuffer> {
  const steps = Uint16Array.from(heights, (h) => Math.round((Math.min(HIGHEST, Math.max(LOWEST, h)) - LOWEST) * STEPS));
  // High and low halves apart, because the high ones are nearly all the same.
  const bytes = new Uint8Array(steps.length * 2);
  for (let i = 0; i < steps.length; i++) {
    const difference = (steps[i] - expected(steps, i, i % width, width)) << 16 >> 16;
    // Small numbers of both signs become small ones.
    const folded = (difference << 1) ^ (difference >> 15);
    bytes[i] = folded;
    bytes[i + steps.length] = folded >> 8;
  }
  const packed = await through(bytes, new CompressionStream("deflate"));
  const file = new Uint8Array(HEAD + packed.byteLength);
  file.set(NAME);
  const head = new DataView(file.buffer);
  [width, height, strength].forEach((n, i) => head.setUint16(4 + i * 2, n, true));
  file.set(new Uint8Array(packed), HEAD);
  return file.buffer;
}

export async function fromFile(file: ArrayBuffer): Promise<Relief> {
  const damaged = () => new Error("the heights of this map cannot be read");
  if (file.byteLength < HEAD || NAME.some((n, i) => new Uint8Array(file)[i] !== n)) throw damaged();
  const head = new DataView(file);
  const [width, height, strength] = [4, 6, 8].map((at) => head.getUint16(at, true));
  const bytes = new Uint8Array(await through(new Uint8Array(file, HEAD), new DecompressionStream("deflate")));
  const count = width * height;
  if (width < 2 || height < 2 || bytes.length !== count * 2) throw damaged();
  const steps = new Uint16Array(count);
  for (let i = 0; i < count; i++) {
    const folded = bytes[i] | (bytes[i + count] << 8);
    steps[i] = expected(steps, i, i % width, width) + ((folded >>> 1) ^ -(folded & 1));
  }
  return { width, height, strength, heights: Float32Array.from(steps, (n) => n / STEPS + LOWEST) };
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
