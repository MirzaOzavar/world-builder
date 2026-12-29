// How finely 3D is drawn: as the user set it, or as well as this computer can.
import { setting } from "./settings";

/** The levels of a drawing in 3D, from the finest. The last one is for computers without
 * a graphics card, and only they get it when the user asks for the lowest. */
const LEVELS = { high: 0, medium: 1, low: 2 };
export const LAST_LEVEL = 3;

/** The level that the user fixed, if any. */
export function fixedLevel(withoutCard: boolean): number | undefined {
  const quality = setting("quality");
  if (quality === "auto") return undefined;
  return quality === "low" && withoutCard ? LAST_LEVEL : LEVELS[quality];
}
