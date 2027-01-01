// Whether the players know a secret.
import type { Secret } from "./backend";

/** What they can read in the player view is known to them, whenever they learned it. */
export const isKnown = (secret: Pick<Secret, "open" | "learned_in">) => secret.open || secret.learned_in !== null;
