// Finds the way of one road, beside the window.
import type { Asked } from "./way";
import { Land } from "./way-land";

/** This part of the effort of the land is left on a road that is there. */
const ROAD = 0.7;

onmessage = ({ data: { relief, from, to, roads, use } }: MessageEvent<Asked>) => {
  const land = new Land(relief);
  for (const road of roads) land.lay(road.map(land.toPoints), use);
  postMessage(land.way(land.toPoints(from), land.toPoints(to), undefined, undefined, undefined, use ? ROAD : undefined)?.map(land.toParts));
};
