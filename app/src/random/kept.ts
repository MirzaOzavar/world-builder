// What was made in a world before. Each computer keeps what came out of its own lists. What
// was saved as a record is read from the world itself, so the other computer knows it too.
import { backend, type Folk } from "../backend";
import { LISTS } from "./lists";
import { Memory } from "./memory";

/** The longest piece of each entry that is the same whenever it comes. */
const PIECES = [...new Set(Object.values(LISTS).flat())].map((entry) => ({
  entry,
  piece: entry.split(/\{[^{}]*\}/).reduce((longest, piece) => (piece.length > longest.length ? piece : longest), ""),
}));

export async function kept(world: string): Promise<{ memory: Memory; folk: Folk }> {
  const key = `random-used ${world}`;
  const folk = await backend.randomWorld(PIECES.map(({ piece }) => piece));
  const memory = new Memory(localStorage.getItem(key) ?? "", (all) => localStorage.setItem(key, all));
  PIECES.forEach(({ entry }, i) => folk.known[i] && !memory.has(entry) && memory.use(entry));
  return { memory, folk };
}
