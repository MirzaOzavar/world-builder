// Painting on a map with the pointer, in 2D and in 3D.
import { button, make } from "./dom";
import type { Spot } from "./painted";

/** What has to be known of a map to paint on it. */
export interface Surface {
  /** What the pointer is over. */
  readonly surface: HTMLElement;
  /** The place on the map under a point of the window. In 3D there may be none. */
  under(at: { clientX: number; clientY: number }): Spot | undefined;
  /** Shows how far a brush reaches, or nothing without a radius. That is a part of the
   * longer side of the map. */
  aim(at: { clientX: number; clientY: number }, radius?: number): void;
  /** The left button paints, and the right one moves the map. */
  hold(to: boolean): void;
}

export type Tool = {
  /** Without a radius it is no brush, and only clicks count. */
  radius: () => number | undefined;
  stroke: (from: Spot, to: Spot) => void;
  end: () => void;
  click: (at: Spot) => Promise<unknown>;
};

/** Gives back what ends it. */
export function paintOn(map: Surface, tool: Tool, run: (work: Promise<unknown>) => void): () => void {
  const { surface } = map;
  let last: Spot | undefined;
  let busy = false;
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest(".leaflet-control") || e.button !== 0) return;
    map.aim(e, tool.radius());
    const at = map.under(e);
    if (!at) return;
    if (tool.radius() === undefined) {
      if (busy) return;
      busy = true;
      surface.classList.add("busy");
      const end = () => {
        busy = false;
        surface.classList.remove("busy");
      };
      return run(tool.click(at).finally(end));
    }
    last = at;
    tool.stroke(at, at);
  };
  const move = (e: PointerEvent) => {
    map.aim(e, tool.radius());
    const at = last && map.under(e);
    if (!last || !at) return;
    tool.stroke(last, at);
    last = at;
  };
  const up = () => {
    if (!last) return;
    last = undefined;
    tool.end();
  };
  surface.addEventListener("pointerdown", down);
  // Also when the pointer has left the map.
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
  map.hold(true);

  return () => {
    up();
    map.hold(false);
    surface.removeEventListener("pointerdown", down);
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", up);
  };
}

/** Buttons of which one is pressed. */
export function choice<T>(options: [T, string][], now: T, choose: (to: T) => void) {
  const row = make("div", "", "brushes");
  row.append(
    ...options.map(([value, text]) => {
      const one = button(text, () => {
        for (const b of row.children) b.setAttribute("aria-pressed", String(b === one));
        choose(value);
      });
      one.setAttribute("aria-pressed", String(value === now));
      return one;
    }),
  );
  return row;
}

/** The radius that a brush begins with, as a part of the longer side of the map. */
export const USUAL_RADIUS = 0.015;

/** Sets the radius of a brush. Rivers and borders need a much finer one than seas. `least`
 * is the smallest one that still changes something. */
export function brushSize(radius: number, change: (radius: number) => void, least = 0.0004) {
  const size = make("input");
  size.type = "range";
  [size.min, size.max, size.value] = [String(Math.round(Math.sqrt(least) * 100)), "28", String(Math.sqrt(radius) * 100)];
  size.oninput = () => change((Number(size.value) / 100) ** 2);
  return size;
}
