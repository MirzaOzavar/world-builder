// Draws the colors of a political map, to be laid over the clean map. Only land gets
// color, whatever is painted.
import { LAND, type Kinds } from "./coast";
import { dryness, FINER, smooth, type Part } from "./coast-draw";
import { NONE, type Colors } from "./colors";
import { blurred, type Grid } from "./grids";

/** How far a point changes the drawing around it, in points. */
const REACH = 16;
const BORDER = [58, 44, 36];
/** How strong the colors are, and how much more so along a border. */
const [STRENGTH, ALONG] = [0.56, 0.26];

/** A piece of the drawing, and its place in pixels. */
export type Piece = { x: number; y: number; image: ImageData };

/** Draws a part of the map, with what it changes around it. */
export function tint({ width, height, kinds }: Kinds, { palette, points }: Colors, [left, top, right, bottom]: Part): Piece | undefined {
  const [x0, y0] = [Math.max(0, left - REACH), Math.max(0, top - REACH)];
  const [x1, y1] = [Math.min(width, right + REACH), Math.min(height, bottom + REACH)];
  if (x1 <= x0 || y1 <= y0) return;
  const image = new ImageData((x1 - x0) * FINER, (y1 - y0) * FINER);
  const piece = { x: x0 * FINER, y: y0 * FINER, image };
  // Colors depend on the points around, also on those that are not drawn.
  const [u0, v0] = [Math.max(0, x0 - REACH), Math.max(0, y0 - REACH)];
  const [w, h] = [Math.min(width, x1 + REACH) - u0, Math.min(height, y1 + REACH) - v0];
  const [ground, has, red, green, blue, edge] = Array.from({ length: 6 }, () => new Float32Array(w * h));
  /** On water it is nothing, and so no border either. */
  const water = -1;
  const own = new Int16Array(w * h);
  let some = false;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0, from = (v0 + y) * width + u0; x < w; x++, i++, from++) {
      if (kinds[from] !== LAND) {
        own[i] = water;
        continue;
      }
      ground[i] = 1;
      const point = (own[i] = points[from]);
      if (point === NONE) continue;
      some = true;
      has[i] = 1;
      [red[i], green[i], blue[i]] = palette[point - 1];
    }
  }
  if (!some) return piece;
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      for (const next of [x < w - 1 ? i + 1 : i, y < h - 1 ? i + w : i]) {
        if (own[i] !== own[next] && own[i] !== water && own[next] !== water) edge[i] = edge[next] = 1;
      }
    }
  }
  const soft = (g: Grid) => blurred(g, w, h, 1);
  const [land, painted, r, g, b, line] = [ground, has, red, green, blue, edge].map(soft);
  const near = blurred(edge, w, h, 5);

  const { data } = image;
  for (let py = 0, o = 0; py < image.height; py++) {
    const y = Math.min(h - 1.001, Math.max(0, y0 - v0 + (py + 0.5) / FINER - 0.5));
    const row = Math.floor(y) * w;
    const down = y % 1;
    for (let px = 0; px < image.width; px++, o += 4) {
      const x = Math.min(w - 1.001, Math.max(0, x0 - u0 + (px + 0.5) / FINER - 0.5));
      const i = row + Math.floor(x);
      const over = x % 1;
      const at = (g: Grid) => (g[i] * (1 - over) + g[i + 1] * over) * (1 - down) + (g[i + w] * (1 - over) + g[i + w + 1] * over) * down;
      const l = at(land);
      const dry = dryness(l);
      if (!dry) continue;
      const p = at(painted);
      // Beside water only the land counts, so that the color reaches the coast.
      const color = smooth(0.25, 0.75, p / l) * (STRENGTH + ALONG * smooth(0, 0.3, at(near)));
      const border = 0.72 * smooth(0.22, 0.5, at(line));
      const all = border + color * (1 - border);
      if (all < 0.004) continue;
      const mixed = (c: Grid, n: number) => (BORDER[n] * border + (p ? at(c) / p : 0) * color * (1 - border)) / all;
      [data[o], data[o + 1], data[o + 2]] = [mixed(r, 0), mixed(g, 1), mixed(b, 2)];
      data[o + 3] = 255 * all * dry;
    }
  }
  return piece;
}
