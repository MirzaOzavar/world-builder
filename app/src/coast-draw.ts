// Draws a clean map: land, sea and fresh water, and nothing else.
import { FRESH, LAND, SEA, type Kinds } from "./coast";
import { blurred, distances, type Grid } from "./grids";

/** Pixels of the drawing for each point, in both directions. */
export const FINER = 2;
/** How far from the coast its effect on the colors reaches, in points. */
export const REACH = 46;
/** So much is drawn at once, before the window can do something else. */
export const TILE = 256;

type Color = readonly [number, number, number];
const GROUND: Color = [222, 206, 166];
const SHORE: Color = [196, 174, 128];
const LINE: Color = [66, 54, 40];
const DEEP: Color = [36, 78, 104];
const SHALLOW: Color = [112, 166, 180];
const WAVE: Color = [168, 206, 210];
const LAKE: Color = [98, 156, 178];

/** Points: left, top, right and bottom. */
export type Part = [number, number, number, number];

/** From 0 to 1, slowly at both ends. */
export const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Whether a place is drawn as land, from the blurred part of land around it. */
export const dryness = (land: number) => smooth(0.36, 0.64, land);

/** Draws a part of the map again, with what it changes around it. */
export function draw(c: CanvasRenderingContext2D, { width, height, kinds }: Kinds, [left, top, right, bottom]: Part) {
  const [x0, y0] = [Math.max(0, left - REACH), Math.max(0, top - REACH)];
  const [x1, y1] = [Math.min(width, right + REACH), Math.min(height, bottom + REACH)];
  if (x1 <= x0 || y1 <= y0) return;
  // Colors depend on the points around, also on those that are not drawn.
  const [u0, v0] = [Math.max(0, x0 - REACH), Math.max(0, y0 - REACH)];
  const [w, h] = [Math.min(width, x1 + REACH) - u0, Math.min(height, y1 + REACH) - v0];
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) near.set(kinds.subarray((v0 + y) * width + u0, (v0 + y) * width + u0 + w), y * w);
  const css = ([r, g, b]: Color) => `rgb(${r} ${g} ${b})`;
  if (near.every((k) => k === near[0]) && near[0] !== FRESH) {
    c.fillStyle = css(near[0] === SEA ? DEEP : GROUND);
    c.fillRect(x0 * FINER, y0 * FINER, (x1 - x0) * FINER, (y1 - y0) * FINER);
    return;
  }
  const only = (kind: number) => Float32Array.from(near, (k) => Number(k === kind));
  const land = blurred(only(LAND), w, h, 1);
  const [sea, fresh] = [blurred(only(SEA), w, h, 3), blurred(only(FRESH), w, h, 3)];
  const salt = sea.map((s, i) => s / (s + fresh[i] + 1e-4));
  const away = blurred(distances((i) => near[i] === LAND, w, h), w, h, 1.5);
  const inland = blurred(distances((i) => near[i] === SEA, w, h), w, h, 1.5);

  const [wide, high] = [(x1 - x0) * FINER, (y1 - y0) * FINER];
  const image = c.createImageData(wide, high);
  const pixels = image.data;
  for (let py = 0, o = 0; py < high; py++) {
    const y = Math.min(h - 1.001, Math.max(0, y0 - v0 + (py + 0.5) / FINER - 0.5));
    const row = Math.floor(y) * w;
    const b = y % 1;
    for (let px = 0; px < wide; px++, o += 4) {
      const x = Math.min(w - 1.001, Math.max(0, x0 - u0 + (px + 0.5) / FINER - 0.5));
      const i = row + Math.floor(x);
      const a = x % 1;
      const at = (g: Grid) => (g[i] * (1 - a) + g[i + 1] * a) * (1 - b) + (g[i + w] * (1 - a) + g[i + w + 1] * a) * b;
      const [l, s] = [at(land), at(salt)];
      const dry = dryness(l);
      // The line lies on the water side, thinner along rivers.
      const line = smooth(0.06, 0.4, l) * (1 - dry) * (0.55 + 0.35 * s);
      let [d, near1, near2] = [0, 0, 0];
      if (dry < 1) {
        d = at(away);
        near1 = 1 - smooth(0, REACH - 6, d);
        // Two lines like those that are drawn around coasts by hand.
        near2 = s * (0.5 * smooth(1.1, 0, Math.abs(d - 7)) + 0.28 * smooth(1.1, 0, Math.abs(d - 13)));
      }
      const shore = dry > 0 ? 0.8 * (1 - smooth(0, 11, at(inland))) : 0;
      for (let n = 0; n < 3; n++) {
        let water = DEEP[n] + (SHALLOW[n] - DEEP[n]) * near1 * near1 * 0.85;
        water += (WAVE[n] - water) * near2;
        water = LAKE[n] + (water - LAKE[n]) * s;
        const ground = GROUND[n] + (SHORE[n] - GROUND[n]) * shore;
        const color = water + (ground - water) * dry;
        pixels[o + n] = color + (LINE[n] - color) * line;
      }
      pixels[o + 3] = 255;
    }
  }
  c.putImageData(image, x0 * FINER, y0 * FINER);
}

/** Draws a large part or the whole map, with pauses in which the window stays usable. */
export async function drawAll(c: CanvasRenderingContext2D, kinds: Kinds, [x0, y0, x1, y1]: Part = [0, 0, kinds.width, kinds.height]) {
  for (let y = Math.max(0, y0 - REACH); y < Math.min(kinds.height, y1 + REACH); y += TILE) {
    for (let x = Math.max(0, x0 - REACH); x < Math.min(kinds.width, x1 + REACH); x += TILE) {
      // Without what it adds around a part.
      draw(c, kinds, [x + REACH, y + REACH, x + TILE - REACH, y + TILE - REACH]);
      await new Promise((done) => setTimeout(done));
    }
  }
}
