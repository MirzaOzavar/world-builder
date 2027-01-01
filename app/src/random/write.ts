// Puts texts together by chance, out of `lists.ts`. What the signs in braces mean:
//
//   {trade}       an entry of the list of that name, which may have braces of its own
//   {a trade}     the same with "a" or "an" before it
//   {red|green}   one of these
//   {2d6*10}      dice
//   {name}        what the page is called, and {ruler} and the like somebody named on it.
//                 They stay until the text is shown, so that a name can still change.

export type Lists = Record<string, readonly string[]>;
export type Chance = () => number;
export type Known = (word: string) => string | undefined;

/** One entry on each line. */
export const lines = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export function dice(text: string, chance: Chance): string | undefined {
  const parts = /^(\d{1,3})d(\d{1,4})(?:\*(\d{1,6}))?(?:\+(\d{1,6}))?$/.exec(text);
  if (!parts) return undefined;
  const [count, sides, times = 1, more = 0] = parts.slice(1).map((n) => (n === undefined ? n : Number(n))) as number[];
  let sum = 0;
  for (let i = 0; i < count; i++) sum += 1 + Math.floor(chance() * sides);
  return String(sum * times + more);
}

export const withArticle = (text: string) => `${/^(?:[aeio]|u(?!ni|se|s[iu]|r[ie]))/i.test(text) ? "an" : "a"} ${text}`;
export const capital = (text: string) => text.replace(/^(\W*)(\p{Ll})/u, (_, before: string, letter: string) => before + letter.toUpperCase());

/** Chooses without coming back to the same soon. */
export class Writer {
  private readonly used = new Map<string, Set<string>>();

  constructor(
    private readonly lists: Lists,
    readonly chance: Chance = Math.random,
  ) {}

  one<T>(all: readonly T[]): T {
    return all[Math.floor(this.chance() * all.length)];
  }

  /** An entry as it is written in the list. */
  from(list: string): string {
    const all = this.lists[list];
    if (!all?.length) throw new Error(`there is no list “${list}”`);
    let used = this.used.get(list);
    if (!used) this.used.set(list, (used = new Set()));
    let left = all.filter((entry) => !used.has(entry));
    if (!left.length) {
      used.clear();
      left = [...all];
    }
    const entry = this.one(left);
    used.add(entry);
    return entry;
  }

  /** `known` knows words that only this page has, such as she or he. What it gives
   * back stays as it is. */
  write(text: string, known: Known = () => undefined): string {
    return text.replace(/\{([^{}]+)\}/g, (_, inside: string) => {
      const own = known(inside);
      if (own !== undefined) return own;
      if (inside.includes("|")) return this.write(this.one(inside.split("|")), known);
      const rolled = dice(inside, this.chance);
      if (rolled) return rolled;
      const article = /^a (.+)$/.exec(inside);
      const entry = this.write(this.from(article ? article[1] : inside), known);
      return article ? withArticle(entry) : entry;
    });
  }

  /** Whole sentences, each with a capital letter. */
  say(text: string, known?: Known): string {
    return this.write(text, known).replace(/(^(?:- )?|[.!?]\s+|\n- )(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
  }
}
