// The ground of a map: its heights with its land and water, as 3D shows it and as
// roads follow it.
import { backend, imageUrl, type MapView } from "./backend";
import type { Kinds } from "./coast";
import { kindsOf } from "./coast-map";
import { estimate, follow, fromFile, type Relief } from "./heights";
import { PARTS } from "./lines";
import { signOf } from "./pins";
import { writingOn } from "./writing-of";

/** Estimates of this session, because each takes a few seconds, and the land and water that they
 * were made with. */
const estimates = new Map<string, { relief: Relief; kinds?: Uint8Array }>();
const same = (a?: Uint8Array, b?: Uint8Array) => a === b || (!!a && !!b && a.length === b.length && a.every((kind, i) => kind === b[i]));
export const copy = (relief: Relief): Relief => ({
  ...relief,
  heights: relief.heights.slice(),
  lakes: relief.lakes.slice(),
  forest: relief.forest.slice(),
  trees: relief.trees.slice(),
});

export const load = (image: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const picture = new Image();
    // Otherwise its points may not be read.
    picture.crossOrigin = "anonymous";
    picture.onload = () => resolve(picture);
    picture.onerror = () => reject(new Error("the map image could not be shown"));
    picture.src = imageUrl(image);
  });

async function estimated(view: MapView, picture?: HTMLImageElement, kinds?: Kinds, again = false): Promise<Relief> {
  const known = estimates.get(view.image);
  // After a stroke on the clean map the last one is still good, because heights follow the coast.
  if (known && (!again || same(known.kinds, kinds?.kinds))) return copy(known.relief);
  // The user may go on painting meanwhile.
  const before = kinds?.kinds.slice();
  const image = picture ?? (await load(view.image));
  const natural: unknown[] = ["mountain", "forest", "cave"];
  // A town drawn on the map looks like a small mountain to the estimate.
  const towns = view.pins.filter((p) => !natural.includes(signOf(p)));
  const places = towns.map((p) => ({ x: p.x / PARTS, y: p.y / PARTS }));
  const made = await estimate(image, { width: image.naturalWidth, height: image.naturalHeight }, places, await writingOn(view.image), kinds);
  estimates.set(view.image, { relief: copy(made), kinds: before });
  return made;
}

/** The heights of the user, or else an estimate, made `again` if land and water changed since.
 * `kinds` say what is land and water. */
export async function groundOf(view: MapView, kinds?: Kinds, picture?: HTMLImageElement, again = false): Promise<Relief> {
  // The picture has the same land and water as the clean map, also while that is not shown.
  const known = async () => kinds ?? (await kindsOf(view).catch(() => undefined));
  if (view.relief) {
    const heights = await fromFile(await backend.mapFile(view.relief), async () => estimated(view, picture, await known()));
    return kinds ? follow(heights, kinds) : heights;
  }
  const found = await known();
  const heights = await estimated(view, picture, found, again);
  return found ? follow(heights, found, { estimated: true }) : heights;
}
