// Asks for a network of roads between many places of a map.
import type { Road } from "./backend";
import Finding from "./automize-find?worker";
import { NONE, type Colors } from "./colors";
import { SEA, type Kinds } from "./coast";
import type { Relief } from "./heights";
import { type Place } from "./lines";
import { asPoints } from "./way";
import { nearestPoint } from "./way-search";

export type Much = "few" | "normal" | "many";

/** What the search is told. */
export type Asked = {
  relief: Relief;
  /** `country` is the number of its color, 0 without one. */
  places: { at: Place; country: number }[];
  /** Those that are there and stay. */
  roads: Place[][];
  much: Much;
  /** With these no road goes from one color to another. */
  colors?: Pick<Colors, "width" | "height" | "points">;
};

/** `groups` are the places that roads join now, the largest group first. A place that no
 * road can reach is one of its own. */
type Found<Way> = { found: { from: number; to: number; way: Way }[]; groups: number[][] };
/** What the search says, while it works and at the end. */
export type Told = { done: number; all: number } | Found<Place[]>;
export type Net = Found<Road["points"]>;

/** Gives back the network, and what ends the search. Then nothing comes any more. */
export function findNet(asked: Asked, progress: (done: number, all: number) => void): { net: Promise<Net>; stop: () => void } {
  const worker = new Finding();
  const net = new Promise<Net>((done, failed) => {
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      if ("done" in data) return progress(data.done, data.all);
      worker.terminate();
      done({ ...data, found: data.found.map((road) => ({ ...road, way: asPoints(road.way) })) });
    };
    worker.onerror = (e) => {
      worker.terminate();
      failed(new Error(e.message || "the roads could not be found"));
    };
  });
  worker.postMessage(asked);
  return { net, stop: () => worker.terminate() };
}

/** So far from a color a place still belongs to it, as a part of the longer side: a town on
 * land that the brush left out, and a harbour in the sea. */
const [BESIDE, OFFSHORE] = [0.01, 0.03];

/** The number of the color a place is on, or 0. */
export function countryAt({ width, height, points }: Colors, { width: w, height: h, kinds }: Kinds, [u, v]: Place): number {
  const pointOf = (w: number, h: number) => Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w));
  const reach = (kinds[pointOf(w, h)] === SEA ? OFFSHORE : BESIDE) * Math.max(width, height);
  const at = nearestPoint([u * width - 0.5, v * height - 0.5], reach, width, height, (i) => points[i] !== NONE);
  return at < 0 ? NONE : points[at];
}
