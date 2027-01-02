// What came out of the lists before, so that it does not come again soon: not on the next
// page, and not after the window was closed either.

/** Short, since all that was used is kept. */
function sign(entry: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < entry.length; i++) hash = Math.imul(hash ^ entry.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}
const signs = new Map<string, string>();
function signOf(entry: string): string {
  let known = signs.get(entry);
  if (!known) signs.set(entry, (known = sign(entry)));
  return known;
}

export class Memory {
  /** The longest ago first. */
  private readonly used: Set<string>;

  constructor(
    kept = "",
    /** Keeps it for the next time. */
    private readonly save?: (all: string) => void,
  ) {
    this.used = new Set(kept.split(" ").filter(Boolean));
  }
  has = (entry: string) => this.used.has(signOf(entry));
  /** Now it is the one that was used last. */
  use(entry: string) {
    const its = signOf(entry);
    this.used.delete(its);
    this.used.add(its);
  }
  /** Those that were never used. After that the half that was used the longest ago. */
  left<T extends string>(all: readonly T[]): readonly T[] {
    const fresh = all.filter((entry) => !this.has(entry));
    if (fresh.length || all.length < 2) return fresh.length ? fresh : all;
    const wanted = new Map(all.map((entry) => [signOf(entry), entry]));
    const oldest: T[] = [];
    for (const its of this.used) {
      const entry = wanted.get(its);
      if (entry !== undefined && oldest.push(entry) >= wanted.size / 2) break;
    }
    return oldest;
  }
  keep = () => this.save?.([...this.used].join(" "));
}
