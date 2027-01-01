// What is new: the window that opens once after an update, and again from Help. The
// notes are in `patch-notes.ts`. Which version was seen last is remembered on each
// computer by itself, since each one updates by itself.
import { setting } from "./settings";

const SEEN = "version seen last";

/** Whether a version is newer than another. 0.100 is newer than 0.99. */
export function isNewer(version: string, than: string): boolean {
  const [a, b] = [version, than].map((v) => v.split(".").map(Number));
  const at = a.findIndex((part, i) => part !== b[i]);
  return at >= 0 && a[at] > b[at];
}

/** Opens the notes of all versions, with those open that are newer than the one that
 * was seen last. Without one, only the newest is open. */
export async function openNews(since?: string) {
  (await import("./news-window")).openNews(since);
}

/** For the start of the application. Somebody who has no world yet is new here: nothing
 * is new for them, and the tour shows them around. */
export async function newsAfterUpdate(version: string, hasWorlds: boolean) {
  const seen = localStorage.getItem(SEEN) ?? undefined;
  // An older version may be opened again in between, which makes nothing new.
  if (seen && !isNewer(version, seen)) return;
  localStorage.setItem(SEEN, version);
  if (!hasWorlds || setting("news") === "off") return;
  await nothingAsked();
  await openNews(seen);
}

/** What is asked at the start, such as which computer's text holds, comes first. */
async function nothingAsked() {
  for (let asks; (asks = document.querySelector("dialog[open]")); ) {
    await new Promise((closed) => asks!.addEventListener("close", closed, { once: true }));
  }
}
