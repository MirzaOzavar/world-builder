// Finds the sea on maps on which it has the color of the land, as on old parchment. There
// only the line of the coast tells them apart.
import { areas, blurred, closed, mask, narrower, wider, type Grid, type Mask } from "./grids";

/** The sea is what reaches around the drawn land. Gives nothing if there is no such line.
 * A name can lie over the coast, so nothing passes where something is `written`. */
export function seaAround(light: Grid, written: Mask, w: number, h: number): Mask | undefined {
  const count = w * h;
  const scale = Math.max(w, h) / 1600;
  const around = blurred(light, w, h, 12 * scale);
  const soft = blurred(light, w, h, 0.8 * scale);
  const ink = closed(mask(count, (i) => !!written[i] || soft[i] < around[i] - 16), w, h, 3 * scale);
  const atEdge = (i: number) => i % w === 0 || i % w === w - 1 || i < w || i >= count - w;
  const sea = new Uint8Array(count);
  /** Takes what hangs together and lies along most of the edge of the picture, or of `beside`. */
  const take = (isEdge: (i: number) => boolean) => {
    let [edge, best, most] = [0, new Int32Array(0), 0];
    for (let i = 0; i < count; i++) edge += Number(isEdge(i));
    areas(mask(count, (i) => !ink[i] && !sea[i]), w, 1, (area) => {
      const along = area.reduce((sum, i) => sum + Number(isEdge(i)), 0);
      if (along > most) [best, most] = [area.slice(), along];
    });
    if (most < 0.6 * edge) return 0;
    for (const i of best) sea[i] = 1;
    return best.length;
  };
  let taken = take(atEdge);
  // The margin outside of a frame. A frame can have several lines.
  const isNarrow = () => !narrower(sea, w, h, 80 * scale).includes(1);
  for (let frames = 0; taken && isNarrow() && frames < 4; frames++) {
    const [out, rim] = [wider(sea, w, h, 5 * scale), wider(sea, w, h, 14 * scale)];
    const more = take((i) => !!rim[i] && !out[i]);
    if (!more) return;
    taken += more;
  }
  if (taken < 0.12 * count) return;
  const inside = mask(count, (i) => !sea[i] && !atEdge(i));
  // Names on the sea, and strokes, have hardly any ground of their own.
  areas(inside, w, 1, (area) => {
    if (area.reduce((sum, i) => sum + ink[i], 0) > 0.75 * area.length) for (const i of area) (inside[i] = 0), (sea[i] = 1);
  });
  // Most of what is drawn stands on the land, in one large piece.
  let largest = 0;
  areas(inside, w, 1, (area) => (largest = Math.max(largest, area.length)));
  if (largest < 0.1 * count) return;
  const [inks, dry] = [ink.reduce((sum, k, i) => sum + (sea[i] ? 0 : k), 0), inside.reduce((sum, l) => sum + l, 0)];
  return inks < 0.5 * dry ? wider(sea, w, h, 1.5 * scale) : undefined;
}
