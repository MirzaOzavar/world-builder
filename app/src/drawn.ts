// Tells what is drawn on a map and is no mountain: trees, houses, castles and towers.
import type { Writing } from "./backend";
import { areas, blurred, closed, mask, opened, type Grid, type Mask } from "./grids";

type Seen = { light: Grid; red: Grid; yellow: Grid };

/** Gives the color of the land without what is drawn on it, from where it is even. */
function groundOf(even: Mask, w: number, h: number, scale: number): (color: Grid) => Grid {
  const [near, far] = [40, 160].map((reach) => reach * scale);
  const weights = Float32Array.from(even);
  const [much, some] = [blurred(weights, w, h, near), blurred(weights, w, h, far)];
  return (color) => {
    const colored = color.map((c, i) => c * weights[i]);
    const [close, wide] = [blurred(colored, w, h, near), blurred(colored, w, h, far)];
    // What is far away counts only where nothing even is near.
    return close.map((sum, i) => (sum + 0.05 * (wide[i] / (some[i] + 1e-6))) / (much[i] + 0.05));
  };
}

/** Trees are green and darker than the land around them. */
export function treesOn({ light, red, yellow }: Seen, land: Mask, even: Mask, w: number, h: number, scale: number): Mask {
  const ground = groundOf(even, w, h, scale);
  const [l, r, y] = [light, red, yellow].map((color) => blurred(color, w, h, 2 * scale));
  const [l0, r0] = [ground(light), ground(red)];
  // Firs can be of a green that is nearly gray, and are dark then.
  const isFir = (i: number) => r[i] < -8 && r[i] < r0[i] - 7 && y[i] > -4 && y[i] <= 5 && l[i] < l0[i] - 70;
  const isGreen = (i: number) => isFir(i) || (y[i] > 3 && y[i] < 45 && ((r[i] < r0[i] - 2.5 && r[i] < 4.5 && l[i] < l0[i] - 28) || (r[i] < -7 && l[i] < l0[i] - 20)));
  const share = blurred(Float32Array.from(mask(w * h, (i) => !!land[i] && isGreen(i))), w, h, 4 * scale);
  return mask(w * h, (i) => !!land[i] && share[i] > 0.3);
}

/** Letters of names are not larger than this part of the height of a map. What is larger
 * names a whole land, and nothing stands above it. */
const LARGEST = 0.055;

/** What stands right above a name bears it, unless it is larger than a town. */
export function aboveNames(writing: Writing[], w: number, h: number): { x: number; y: number; reach: number }[] {
  return writing
    .filter(({ along, height }) => height < LARGEST && Math.abs(along[0]) > 0.8)
    .map(({ x, y, height }) => ({ x: x * w, y: (y - 1.35 * height) * h, reach: 1.45 * height * h }));
}

/** The box around some points, and its longer side. */
export function sizeOf(area: Int32Array, w: number) {
  let [x0, x1, y0, y1] = [Infinity, 0, Infinity, 0];
  for (const i of area) {
    const [x, y] = [i % w, Math.floor(i / w)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  return { size: Math.max(x1 - x0, y1 - y0) + 1, x0, x1, y0, y1 };
}

/** So large, of the longer side, can a drawing of a town be. */
const TOWN = 0.115;

/** Walls and towers have edges that stand and lie, and the slopes of mountains have
 * slanting ones. `drawn` are the points on which anything is drawn. */
export function buildingsOn(light: Grid, drawn: Mask, writing: Writing[], w: number, h: number, scale: number): Mask {
  const soft = blurred(light, w, h, 1.2 * scale);
  const [much, square, upright] = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const [across, down] = [soft[i + 1] - soft[i - 1], soft[i + w] - soft[i - w]];
      const all = across * across + down * down;
      if (!drawn[i] || !all) continue;
      much[i] = Math.sqrt(all);
      // The cosines of four times and of twice the angle.
      upright[i] = (much[i] * (across * across - down * down)) / all;
      square[i] = (much[i] * ((across * across - down * down) ** 2 - (2 * across * down) ** 2)) / all ** 2;
    }
  }
  const buildings = new Uint8Array(w * h);
  const longer = Math.max(w, h);
  /** From -1 to 1: how slanting the edges are, and how much more of them stand than lie. */
  const straight = (area: Int32Array | number[]) => {
    let [slanting, standing, all] = [0, 0, 1e-6];
    for (const i of area) (slanting -= square[i]), (standing += upright[i]), (all += much[i]);
    return { slanting: slanting / all, standing: standing / all };
  };

  // What stands alone is judged as a whole.
  const alone = closed(drawn, w, h, 3 * scale);
  /** Points of drawings that slant more than they stand, as mountains do. */
  const ranges = new Uint8Array(w * h);
  areas(alone, w, 1, (area) => {
    const { slanting, standing } = straight(area);
    if (slanting > Math.max(0.05, standing)) for (const i of area) ranges[i] = 1;
    if (sizeOf(area, w).size < TOWN * longer && slanting < -0.02) for (const i of area) buildings[i] = 1;
  });

  // Among mountains and trees, by what is around each point.
  const [near, nearSquare, nearUpright] = [much, square, upright].map((g) => blurred(g, w, h, 18 * scale));
  const straighter = mask(w * h, (i) => !!drawn[i] && (nearSquare[i] + nearUpright[i] / 2) / (near[i] + 0.1) > 0.09 && nearUpright[i] > -0.05 * near[i]);
  areas(opened(closed(straighter, w, h, 4 * scale), w, h, 7 * scale), w, 1, (area) => {
    const { size } = sizeOf(area, w);
    // The steep side of a mountain stands too, but is smaller than a town.
    if (size < 62 * scale && area.some((i) => ranges[i])) return;
    if (size < TOWN * longer) for (const i of area) buildings[i] = 1;
  });

  for (const { x, y, reach } of aboveNames(writing, w, h)) {
    const around: number[] = [];
    for (let v = Math.max(0, Math.floor(y - reach)); v < Math.min(h, y + reach); v++) {
      for (let u = Math.max(0, Math.floor(x - reach)); u < Math.min(w, x + reach); u++) {
        if (Math.hypot(u - x, v - y) < reach && drawn[v * w + u]) around.push(v * w + u);
      }
    }
    // A range of mountains can have its name below it too.
    const { slanting, standing } = straight(around);
    if (standing - slanting > -0.1) for (const i of around) buildings[i] = 1;
  }
  return buildings;
}
