// Shows a map in 2D or in 3D. What 3D needs is loaded only when it is used.
import type { MapView } from "./backend";
import { WorldMap, type MapScreen, type Options } from "./map";
import type { ReliefMap } from "./relief";

type More = Options & Pick<ConstructorParameters<typeof ReliefMap>[2], "failed" | "onError" | "saveHeights">;

/** Which maps are shown in 3D is remembered on this computer. It is no part of the
 * world, and every map is flat at first. */
const SHOWN = "maps in 3D";
const chosen = () => new Set<string>(JSON.parse(localStorage.getItem(SHOWN) ?? "[]"));
export const isIn3d = (map: string) => chosen().has(map);
export function setIn3d(map: string, to: boolean) {
  const all = chosen();
  if (to) all.add(map);
  else all.delete(map);
  localStorage.setItem(SHOWN, JSON.stringify([...all]));
}

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Whether water and trees may move, as the user chose on this computer. */
const STILL = "still maps";
export const mayMove = () => !calm() && localStorage.getItem(STILL) === null;
export function letMove(to: boolean) {
  if (to) localStorage.removeItem(STILL);
  else localStorage.setItem(STILL, "yes");
}

export const asRelief = (map: MapScreen | undefined) => (map && "strength" in map ? (map as ReliefMap) : undefined);

/** Loads the code for 3D. After this, `showScreen` needs no waiting. */
let relief: typeof import("./relief") | undefined;
export const load3d = async () => void (relief ??= await import("./relief"));

export function showScreen(element: HTMLElement, view: MapView, in3d: boolean, options: More): MapScreen {
  if (!in3d) return new WorldMap(element, view, options);
  return new relief!.ReliefMap(element, view, options);
}
