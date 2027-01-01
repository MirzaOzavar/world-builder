// Whether the players know a secret.
import type { Secret } from "./backend";
import { isSeen } from "./who";

/** What they can read in the player view is known to them, whenever they learned it. */
export const isKnown = (secret: Pick<Secret, "open" | "players" | "learned_in">) => isSeen(secret) || secret.learned_in !== null;
