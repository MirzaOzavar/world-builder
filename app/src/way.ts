// The way of a road over the ground of a map.
import type { Road } from "./backend";
import type { Relief } from "./heights";
import { asPoints, type Place } from "./lines";
import Finding from "./way-find?worker";

/** What the search is told. `roads` are there already. Only with `use` it goes out of its
 * way to go on them; otherwise it just shares their line where both lie side by side. */
export type Asked = { relief: Relief; from: Place; to: Place; roads: Place[][]; use: boolean };

/** Finds the way over land that is the least effort. There may be none. */
export function findWay(asked: Asked): Promise<Road["points"] | undefined> {
  const worker = new Finding();
  return new Promise<Place[] | undefined>((done, failed) => {
    worker.onmessage = ({ data }) => done(data);
    worker.onerror = (e) => failed(new Error(e.message || "the way could not be found"));
    worker.postMessage(asked);
  })
    .then((way) => way && asPoints(way))
    .finally(() => worker.terminate());
}
