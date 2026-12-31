// Finds the sea on maps on which it has the color of the land, as on old parchment. There
// only the line of the coast tells them apart.
import { areas, blurred, closed, distances, mask, narrower, wider, type Grid, type Mask } from "./grids";
import { sizeOf } from "./drawn";
import { usual } from "./sea-color";

/** The sea is what reaches around the drawn land. Gives nothing if there is no such line.
 * A name can lie over the coast, so nothing passes where something is `written`. */
export function seaAround(light: Grid, yellow: Grid, written: Mask, w: number, h: number): { sea: Mask; rivers: Mask } | undefined {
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
  // The margin outside of a frame. A frame can have several lines, with little between them.
  const isNarrow = () => !narrower(sea, w, h, 80 * scale).includes(1);
  for (let frames = 0; taken && isNarrow() && frames < 4; frames++) {
    const away = distances((i) => !!sea[i], w, h);
    let more = 0;
    for (const reach of [14, 25, 40]) more ||= take((i) => away[i] > (reach - 9) * scale && away[i] <= reach * scale);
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
  if (inks >= 0.5 * dry) return;
  // Behind a name the coast goes on between its ends.
  const [offshore, inland] = [distances((i) => !!sea[i], w, h), distances((i) => !!inside[i] && !written[i], w, h)];
  const behind = mask(count, (i) => !!written[i] && !sea[i] && offshore[i] < inland[i]);
  for (let i = 0; i < count; i++) if (behind[i]) sea[i] = 1;

  // A river lies between two lines, leads far, and is a little cooler than the land.
  const rivers = new Uint8Array(count);
  const plain = mask(count, (i) => !!inside[i] && !ink[i]);
  const ground = usual(yellow, plain);
  areas(plain, w, 1, (area) => {
    const long = sizeOf(area, w).size;
    if (long < 110 * scale || area.length > 40 * scale * long || area.length < 4 * scale * long) return;
    if (area.reduce((sum, i) => sum + yellow[i], 0) / area.length < ground - 2.5) for (const i of area) rivers[i] = 1;
  });
  return { sea: wider(sea, w, h, 1.5 * scale), rivers: wider(rivers, w, h, 2 * scale) };
}
