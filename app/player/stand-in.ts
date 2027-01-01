// Stands in for `src/backend.ts` on the page for players: the code of Eä that draws maps
// finds its files in the copy of the player. There is nothing that it could write to.
import type { Writing } from "../src/backend";
import type { Copy } from "./copy";

let copy: Copy | undefined;
const urls = new Map<string, string>();

/** Makes the picture of a map ready, because its address is asked without waiting. */
export async function ready(from: Copy, image: string) {
  copy = from;
  urls.set(image, await from.url(image));
}

export const imageUrl = (name: string) => urls.get(name) ?? "";
export const smallImageUrl = imageUrl;
export const backend = {
  mapFile: (name: string) => copy!.bytes(name),
  mapWriting: async (): Promise<Writing[]> => [],
};
