// Shows a map in 2D or in 3D. What 3D needs is loaded only when it is used.
import type { MapView } from "./backend";
import type { Coast } from "./coast-map";
import { WorldMap, type MapScreen, type Options } from "./map";
import type { ReliefMap } from "./relief";
import { setting } from "./settings";

/** `clean` is the drawing to be shown instead of the picture. */
type More = Options & { clean?: Coast } & Pick<ConstructorParameters<typeof ReliefMap>[2], "failed" | "onError" | "saveHeights" | "saveLooks">;

/** How maps are shown is remembered on this computer. It is no part of the world, and
 * at first every map is its picture. */
function chosen(name: string) {
  const all = () => new Set<string>(JSON.parse(localStorage.getItem(name) ?? "[]"));
  const has = (map: string) => all().has(map);
  const set = (map: string, to: boolean) => {
    const now = all();
    if (to) now.add(map);
    else now.delete(map);
    localStorage.setItem(name, JSON.stringify([...now]));
  };
  return [has, set] as const;
}
export const [isIn3d, setIn3d] = chosen("maps in 3D");
export const [isClean, setClean] = chosen("clean maps");

const POLITICAL = "political maps";
const politicalMaps = (): Record<string, string> => JSON.parse(localStorage.getItem(POLITICAL) ?? "{}");
/** Which political map is shown over a map, if any. */
export const politicalOf = (map: string): string | undefined => politicalMaps()[map];
export function setPolitical(map: string, political: string | undefined) {
  const { [map]: _, ...others } = politicalMaps();
  localStorage.setItem(POLITICAL, JSON.stringify(political ? { ...others, [map]: political } : others));
}

/** Whether nothing should fly or slide, as set in the system or in the options. */
export const calm = () => setting("animations") === "fewer" || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Whether water and trees may move. */
export const mayMove = () => !calm() && setting("moves") === "on";

export const asRelief = (map: MapScreen | undefined) => (map && "strength" in map ? (map as ReliefMap) : undefined);

/** Loads the code for 3D. After this, `showScreen` needs no waiting. */
let relief: typeof import("./relief") | undefined;
export const load3d = async () => void (relief ??= await import("./relief"));
/** See `relief.ts`. Without 3D there is nothing to keep. */
export const keepQuality = () => relief?.keepQuality() ?? (() => {});

export function showScreen(element: HTMLElement, view: MapView, in3d: boolean, options: More): MapScreen {
  if (!in3d) return new WorldMap(element, view, options);
  return new relief!.ReliefMap(element, view, options);
}
