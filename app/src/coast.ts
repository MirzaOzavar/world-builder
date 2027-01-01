// What is land and water on a map, and the file that keeps it.

import type { Writing } from "./backend";
import type { Place } from "./lines";

export const LAND = 0;
export const SEA = 1;
/** Lakes and rivers. */
export const FRESH = 2;
export type Kind = typeof LAND | typeof SEA | typeof FRESH;

/** In rows from the top left, one of the kinds for each point. */
export type Kinds = { width: number; height: number; kinds: Uint8Array<ArrayBuffer> };

/** Whether there is a sea, a lake or a river at a place. */
export function isWater({ width, height, kinds }: Kinds, [u, v]: Place): boolean {
  const at = (part: number, count: number) => Math.min(count - 1, Math.max(0, Math.round(part * (count - 1))));
  return kinds[at(v, height) * width + at(u, width)] !== LAND;
}

/** Points along the longer side of a map. Finding the coast has lengths in it that
 * fit to this many. */
export const LONGER_SIDE = 1600;

/** What the worker is told: first a picture, and then where something is to change. */
export type Asked =
  | { picture: Uint8ClampedArray; width: number; height: number; writing: Writing[] }
  | { find: true }
  | { along: Place[] }
  | { at: number; to: Kind; kinds: Uint8Array }
  | { realmAt: number; land: Uint8Array };

/** What the search for a realm is told about each point, and answers with `YES`. */
export const [WATER, FREE, TAKEN, YES] = [0, 1, 2, 3];

/** "WBC1", width and height, and then the kinds, compressed. */
const NAME = [0x57, 0x42, 0x43, 0x31];
const HEAD = 8;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

export async function toFile({ width, height, kinds }: Kinds): Promise<ArrayBuffer> {
  const packed = await through(kinds, new CompressionStream("deflate"));
  const file = new Uint8Array(HEAD + packed.byteLength);
  file.set(NAME);
  const head = new DataView(file.buffer);
  head.setUint16(4, width, true);
  head.setUint16(6, height, true);
  file.set(new Uint8Array(packed), HEAD);
  return file.buffer;
}

export async function fromFile(file: ArrayBuffer): Promise<Kinds> {
  const damaged = () => new Error("the clean map cannot be read");
  if (file.byteLength < HEAD || NAME.some((n, i) => new Uint8Array(file)[i] !== n)) throw damaged();
  const head = new DataView(file);
  const [width, height] = [head.getUint16(4, true), head.getUint16(6, true)];
  const kinds = new Uint8Array(await through(new Uint8Array(file, HEAD), new DecompressionStream("deflate")));
  if (!width || !height || kinds.length !== width * height || kinds.some((k) => k > FRESH)) throw damaged();
  return { width, height, kinds };
}
