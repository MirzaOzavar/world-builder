// The colors of a political map: which one each point has, and the file that keeps it.

export type Color = readonly [number, number, number];

/** In rows from the top left, for each point the place of its color in `palette`,
 * counted from 1. Points with 0 have none. */
export type Colors = { width: number; height: number; palette: Color[]; points: Uint8Array<ArrayBuffer> };

export const NONE = 0;
export const MOST_COLORS = 255;

export const toHex = (color: Color) => `#${color.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
export const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Color;

/** "WBP1", width, height and the number of colors, then these with three bytes each,
 * and then the points, compressed. Numbers are little-endian. */
const NAME = [0x57, 0x42, 0x50, 0x31];
const HEAD = 9;

const through = (bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream) =>
  new Response(new Blob([bytes]).stream().pipeThrough(by)).arrayBuffer();

export async function toFile({ width, height, palette, points }: Colors): Promise<ArrayBuffer> {
  const packed = await through(points, new CompressionStream("deflate"));
  const begin = HEAD + palette.length * 3;
  const file = new Uint8Array(begin + packed.byteLength);
  file.set(NAME);
  const head = new DataView(file.buffer);
  head.setUint16(4, width, true);
  head.setUint16(6, height, true);
  head.setUint8(8, palette.length);
  file.set(palette.flat(), HEAD);
  file.set(new Uint8Array(packed), begin);
  return file.buffer;
}

export async function fromFile(file: ArrayBuffer): Promise<Colors> {
  const damaged = () => new Error("the political map cannot be read");
  const bytes = new Uint8Array(file);
  if (bytes.length < HEAD || NAME.some((n, i) => bytes[i] !== n)) throw damaged();
  const head = new DataView(file);
  const [width, height, count] = [head.getUint16(4, true), head.getUint16(6, true), head.getUint8(8)];
  const begin = HEAD + count * 3;
  if (bytes.length < begin) throw damaged();
  const palette = Array.from({ length: count }, (_, i) => [...bytes.subarray(HEAD + i * 3, HEAD + i * 3 + 3)] as unknown as Color);
  const points = new Uint8Array(await through(bytes.slice(begin), new DecompressionStream("deflate")));
  if (!width || !height || points.length !== width * height || points.some((p) => p > count)) throw damaged();
  return { width, height, palette, points };
}
