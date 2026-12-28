// Finds the way of one road, beside the window.
import type { Asked } from "./way";
import { Land } from "./way-land";

onmessage = ({ data: { relief, from, to, roads } }: MessageEvent<Asked>) => {
  const land = new Land(relief);
  for (const road of roads) land.lay(road.map(land.toPoints));
  postMessage(land.way(land.toPoints(from), land.toPoints(to))?.map(land.toParts));
};
