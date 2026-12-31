// Tells the color of water on a map.
import { mask, opened, type Grid, type Mask } from "./grids";

/** The middle of the values that some points have. */
export function usual(color: Grid, points: Mask): number {
  const all: number[] = [];
  // Every seventh point tells enough.
  for (let i = 0; i < color.length; i += 7) if (points[i]) all.push(color[i]);
  return Float32Array.from(all).sort()[all.length >> 1] ?? 0;
}

/** On a snowy or gray land shadows and roofs are bluish too. There only what is nearer to the
 * color of the sea than to that of the land is water. `isWater` tells it for other maps. */
export function waterBeside(red: Grid, yellow: Grid, w: number, h: number, isWater: (i: number) => boolean): (i: number) => boolean {
  const scale = Math.max(w, h) / 1600;
  const wet = mask(w * h, isWater);
  const [sea, land] = [opened(wet, w, h, 15 * scale), opened(mask(w * h, (i) => !wet[i]), w, h, 8 * scale)];
  const [r0, y0, r1, y1] = [usual(red, land), usual(yellow, land), usual(red, sea), usual(yellow, sea)];
  const [dr, dy] = [r1 - r0, y1 - y0];
  const apart = Math.hypot(dr, dy);
  if (Math.hypot(r0, y0) > 7 || apart < 8 || !sea.includes(1)) return isWater;
  return (i) => {
    const [r, y] = [red[i] - r0, yellow[i] - y0];
    return !!wet[i] && r * dr + y * dy > 0.55 * apart * apart && Math.abs(r * dy - y * dr) < 0.6 * apart * apart;
  };
}
