// Puts texts together by chance, out of `lists.ts`. What the signs in braces mean:
//
//   {trade}       an entry of the list of that name, which may have braces of its own
//   {a trade}     the same with "a" or "an" before it
//   {red|green}   one of these
//   {2d6*10}      dice
//   {name}        what the page is called, and {ruler} and the like somebody named on it.
//                 They stay until the text is shown, so that a name can still change.

import { Memory } from "./memory";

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

/** An entry that is nothing but another list stands for all that is in it. */
const OTHER_LIST = /^\{(\w+)\}$/;

/** Chooses without coming back to the same soon. */
export class Writer {
  constructor(
    private readonly lists: Lists,
    readonly chance: Chance = Math.random,
    readonly memory = new Memory(),
    /** The tone that is wanted, and how the entries of the others are told. */
    private readonly tone?: { wanted: string; of: (entry: string) => string | undefined },
  ) {}

  one<T>(all: readonly T[]): T {
    return all[Math.floor(this.chance() * all.length)];
  }
  /** One that was not chosen for a long time. */
  fresh<T extends string>(all: readonly T[]): T {
    const entry = this.one(this.memory.left(all));
    this.memory.use(entry);
    return entry;
  }

  /** An entry as it is written in the list. */
  from(list: string): string {
    const all = this.all(list);
    if (!all.length) throw new Error(`there is no list “${list}”`);
    const { tone } = this;
    if (!tone) return this.fresh(all);
    const fitting = all.filter((entry) => tone.of(entry) === tone.wanted);
    if (fitting.some((entry) => !this.memory.has(entry)) && this.chance() < 0.7) return this.fresh(fitting);
    return this.fresh(all.filter((entry) => !tone.of(entry) || tone.of(entry) === tone.wanted));
  }
  private all(list: string): string[] {
    const entries = this.lists[list] ?? [];
    return entries.flatMap((entry) => {
      const other = OTHER_LIST.exec(entry)?.[1];
      return other && other !== list && this.lists[other] ? this.all(other) : [entry];
    });
  }

  /** `known` knows words that only this page has, such as she or he. What it gives
   * back stays as it is. */
  write(text: string, known: Known = () => undefined): string {
    return text.replace(/(\b[Aa] )?\{([^{}]+)\}/g, (_, before: string | undefined, inside: string) => {
      const chosen = this.fill(inside, known);
      if (!before) return chosen;
      const whole = withArticle(chosen);
      return before[0] === "A" ? capital(whole) : whole;
    });
  }
  private fill(inside: string, known: Known): string {
    const own = known(inside);
    if (own !== undefined) return own;
    if (inside.includes("|")) return this.write(this.one(inside.split("|")), known);
    const rolled = dice(inside, this.chance);
    if (rolled) return rolled;
    const article = /^a (.+)$/.exec(inside);
    if (article) return withArticle(this.fill(article[1], known));
    return this.write(this.from(inside), known);
  }

  /** Whole sentences, each with a capital letter. */
  say(text: string, known?: Known): string {
    return this.write(text, known).replace(/(^(?:- )?|[.!?]\s+|\n- )(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
  }
}
