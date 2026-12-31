// Where something is written on the picture of a map, asked once for each picture.
import { backend, type Writing } from "./backend";

const known = new Map<string, Promise<Writing[]>>();

export function writingOn(image: string): Promise<Writing[]> {
  // Land and mountains can be found without it too, only not as well.
  const writing = known.get(image) ?? backend.mapWriting(image).catch(() => []);
  known.set(image, writing);
  return writing;
}
