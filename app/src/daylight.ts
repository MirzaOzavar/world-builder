// The time of day in the calendar, which gives maps in 3D their light. It is only shown
// so: the look that a map has of its own, or that all maps have, stays what it is.
import type { Hour } from "./backend";
import { onSetting, setting } from "./settings";
import { stylesOf, type Styles } from "./styles";

const LIGHTS: Record<Hour, Styles["light"]> = { morning: "sunrise", day: "day", evening: "dusk", night: "night" };

let hour: Hour | null = null;
const listeners = new Set<() => void>();

/** The light that the calendar asks for, if it does and the user wants that. */
export const daylight = (): Styles["light"] | undefined => (hour && setting("hourLight") === "on" ? LIGHTS[hour] : undefined);

export function setHour(to: Hour | null) {
  if (to === hour) return;
  hour = to;
  for (const tell of [...listeners]) tell();
}

/** Calls `changed` whenever that light may be another, until what it returns is called. */
export function onDaylight(changed: () => void): () => void {
  listeners.add(changed);
  const forget = onSetting("hourLight", changed);
  return () => {
    listeners.delete(changed);
    forget();
  };
}

/** How a map is shown now. What it is kept with is told by `stylesOf`. */
export function stylesNow(own: Parameters<typeof stylesOf>[0]): Styles {
  const styles = stylesOf(own);
  return { ...styles, light: daylight() ?? styles.light };
}
