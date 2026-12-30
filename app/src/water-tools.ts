// The tools that make water on a clean map, the same in 2D and in 3D.
import type { MapView } from "./backend";
import { FRESH, LAND, SEA, type Kind, type Kinds } from "./coast";
import type { Coast } from "./coast-map";
import { labelled, make } from "./dom";
import { pathOf, PARTS } from "./lines";
import type { Points } from "./painted";
import { brushSize, USUAL_RADIUS, type Tool } from "./strokes";
import { texts } from "./texts";

export type WaterTool = keyof typeof texts.waterTools;
export const WATER_TOOLS = Object.keys(texts.waterTools) as WaterTool[];
export const KINDS: Record<WaterTool, Kind> = { land: LAND, sea: SEA, lake: FRESH, river: FRESH };

/** A brush and the middle of a river reach so far, as parts of the longer side of the map. */
export type Reach = { brush: number; river: number };
export const usualReach = (): Reach => ({ brush: USUAL_RADIUS, river: 0.0025 });
const reachOf = (tool: WaterTool, reach: Reach) => (tool === "river" ? reach.river : reach.brush);

/** `done` comes after each stroke, with what was there before it. */
export function waterTool(coast: Coast, tool: () => WaterTool, reach: Reach, done: (before: Points) => void): Omit<Tool, "click"> {
  return {
    radius: () => reachOf(tool(), reach),
    stroke: (from, to) => (tool() === "river" ? coast.flow(from, to, reach.river) : coast.stroke(from, to, reach.brush, KINDS[tool()])),
    end: () => {
      const before = tool() === "river" ? coast.endFlow(reach.river) : coast.endStroke();
      if (before) done(before);
    },
  };
}

/** The sliders for a brush and for a river. `show` leaves the one that is needed. */
export function reachSliders(reach: Reach) {
  const brush = labelled(texts.brushSize, brushSize(reach.brush, (to) => (reach.brush = to)));
  const width = make("input");
  width.type = "range";
  // In parts of 10000 from bank to bank.
  [width.min, width.max, width.value] = ["12", "110", String(reach.river * 20_000)];
  width.oninput = () => (reach.river = Number(width.value) / 20_000);
  const river = labelled(texts.riverWidth, width);
  const show = (tool: WaterTool | undefined) => {
    brush.hidden = tool === undefined || tool === "river";
    river.hidden = tool !== "river";
  };
  return { sliders: [brush, river], show };
}

/** Says which pins and roads are in the water now, and were not before. A river takes no
 * road away, because that goes over a bridge. */
export function inTheWater({ pins, roads }: Pick<MapView, "pins" | "roads">, before: Points, { width, height, kinds }: Kinds, tool: WaterTool): string {
  if (tool === "land") return "";
  const isNew = (u: number, v: number) => {
    const at = Math.min(height - 1, Math.floor(v * height)) * width + Math.min(width - 1, Math.floor(u * width));
    return before[at] === LAND && kinds[at] !== LAND;
  };
  const wetPins = pins.filter((p) => isNew(p.x / PARTS, p.y / PARTS)).map((p) => p.label);
  const wetRoads = tool === "river" ? [] : roads.filter((road) => {
    const line = pathOf(road, pins);
    return line.some(([u, v], i) => {
      if (!i) return false;
      const [a, b] = line[i - 1];
      const parts = Math.ceil(Math.hypot((u - a) * width, (v - b) * height) / 2) || 1;
      return Array.from({ length: parts + 1 }, (_, n) => n / parts).some((t) => isNew(a + (u - a) * t, b + (v - b) * t));
    });
  }).map((r) => r.label);
  return [wetPins.length && texts.pinsInWater(wetPins), wetRoads.length && texts.roadsInWater(wetRoads)].filter(Boolean).join(" ");
}
