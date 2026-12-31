// The ground of a map: its heights with its land and water, as 3D shows it and as
// roads follow it.
import { backend, imageUrl, type MapView } from "./backend";
import type { Kinds } from "./coast";
import { estimate, follow, fromFile, type Relief } from "./heights";
import { PARTS } from "./lines";
import { signOf } from "./pins";
import { writingOn } from "./writing-of";

/** Estimates of this session, because each takes a second or so. */
const estimates = new Map<string, Relief>();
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

async function estimated(view: MapView, picture?: HTMLImageElement): Promise<Relief> {
  const known = estimates.get(view.image);
  if (known) return copy(known);
  const image = picture ?? (await load(view.image));
  const natural: unknown[] = ["mountain", "forest", "cave"];
  // A town drawn on the map looks like a small mountain to the estimate.
  const towns = view.pins.filter((p) => !natural.includes(signOf(p)));
  const places = towns.map((p) => ({ x: p.x / PARTS, y: p.y / PARTS }));
  const made = await estimate(image, { width: image.naturalWidth, height: image.naturalHeight }, places, await writingOn(view.image));
  estimates.set(view.image, copy(made));
  return made;
}

/** The heights of the user, or else an estimate. `kinds` say what is land and water. */
export async function groundOf(view: MapView, kinds?: Kinds, picture?: HTMLImageElement): Promise<Relief> {
  const heights = view.relief
    ? await fromFile(await backend.mapFile(view.relief), () => estimated(view, picture))
    : await estimated(view, picture);
  return kinds ? follow(heights, kinds, { estimated: !view.relief }) : heights;
}
