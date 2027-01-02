// What the generator takes from the world that is open: names like those there, which
// peoples live where, and places, gods and people that its texts can mention.
import type { Folk, Named, Overview, Tie } from "../backend";
import { NAME_PARTS, type Sex } from "./names";
import { capital, type Writer } from "./write";

export type Mentioned = "Town" | "Society" | "God" | "Land" | "Known";

type Person = { given: string; family?: string; between?: string; species?: string; sex?: Sex; home: Set<string> };
/** Fewer names than these do not show how names are there. */
const ENOUGH = 10;
const DEPTH = 8;

const TITLES = /^(lord|lady|sir|dame|sister|brother|father|mother|king|queen|prince|princess|captain|old|saint|doctor|dr\.?|master|mistress|high|elder|emperor|empress)$/i;
const NO_PLACE_NAME = /^(castle|gate|city|village|town|fort|port|keep|tower|old|new|upper|lower|great|little|saint|the|of)$/i;

const letters = (word: string) => /^[\p{L}'’-]{2,}$/u.test(word);
const lower = (word: string) => word.toLowerCase();

/** "Thorin of Oak Ironbeard" has a first name, something between, and a last one.
 * Names of another kind, such as "The Stranger", tell nothing. */
function partsOf(name: string): Pick<Person, "given" | "between" | "family"> | undefined {
  if (/["“”()\d,:/]/.test(name)) return undefined;
  const words = name.split(/\s+/).filter((w) => !TITLES.test(w));
  const [given, ...rest] = words;
  if (!given || !letters(given) || /^(the|a|an|of)$/i.test(given) || given !== capital(given)) return undefined;
  const last = rest.at(-1);
  if (!last || !letters(last)) return { given };
  const between = rest.length > 2 && rest[0] === lower(rest[0]) ? rest.slice(0, -1).join(" ") : undefined;
  // "Edmund of Saltford" has no family.
  return rest.length === 2 && rest[0] === lower(rest[0]) ? { given } : { given, between, family: last };
}

/** New names like these. */
class Style {
  private readonly all: Set<string>;
  private readonly compounds: [string[], string[]];

  constructor(private readonly names: string[]) {
    this.all = new Set(names.map(lower));
    // "Ironbeard" and "Goldkeep" are made of words. Others have only letters in common.
    const ends = [...new Set(NAME_PARTS.ends())].filter((e) => e.length > 2).sort((a, b) => b.length - a.length);
    const starts = new Set(NAME_PARTS.starts().map(lower));
    const cut = names.flatMap((name): [string, string][] => {
      const end = ends.find((e) => lower(name).endsWith(e) && name.length - e.length > 2);
      const start = end && name.slice(0, -end.length);
      return start && starts.has(lower(start)) ? [[start, end]] : [];
    });
    this.compounds = [[...new Set(cut.map(([s]) => s))], [...new Set(cut.map(([, e]) => e))]];
  }

  get enough() {
    return this.all.size >= ENOUGH;
  }
  /** How often one of their names is made of two words. */
  private get share() {
    const [starts, ends] = this.compounds;
    return starts.length > 2 && ends.length > 2 ? starts.length / this.all.size : 0;
  }

  next(writer: Writer): string {
    const lengths = this.names.map((n) => n.length);
    const [least, most] = [Math.max(3, Math.min(...lengths)), Math.max(...lengths)];
    for (let i = 0; i < 80; i++) {
      const name = writer.chance() < this.share ? writer.fresh(this.compounds[0]) + writer.fresh(this.compounds[1]) : this.spliced(writer);
      if (name && name.length >= least && name.length <= most && !this.all.has(lower(name)) && sounds(name)) return name;
    }
    return writer.fresh(this.names);
  }

  /** The beginning of one name and the end of another, where both have the same letters. */
  private spliced(writer: Writer): string | undefined {
    const [one, other] = [writer.one(this.names), writer.one(this.names)];
    const cuts: string[] = [];
    for (let i = 2; i < one.length; i++) {
      for (let j = 2; j < other.length; j++) {
        if (lower(one.slice(i - 2, i)) === lower(other.slice(j - 2, j))) cuts.push(one.slice(0, i) + other.slice(j));
      }
    }
    if (!cuts.length) {
      for (let i = 2; i < one.length - 1; i++) {
        for (let j = 1; j < other.length - 1; j++) if (/[aeiouyäöüı]/i.test(one[i - 1]) && lower(one[i - 1]) === lower(other[j - 1])) cuts.push(one.slice(0, i) + other.slice(j));
      }
    }
    return cuts.length ? writer.one(cuts) : undefined;
  }
}
/** No letter three times, no syllable twice, and not too many without a vowel. */
const sounds = (name: string) => !/(.)\1\1|(..+)\2|[^aeiouyäöüıâîû'’-]{4}/i.test(name);

/** How people are called somewhere. */
class Names {
  private readonly given: { [sex in Sex | "any"]: Style };
  private readonly families: string[];
  private readonly family: Style;
  private readonly common: string[];
  private readonly between: string[];

  constructor(people: Person[]) {
    const of = (sex?: Sex) => new Style([...new Set(people.filter((p) => !sex || p.sex === sex).map((p) => p.given))]);
    this.given = { woman: of("woman"), man: of("man"), any: of() };
    this.families = people.flatMap((p) => p.family ?? []);
    this.family = new Style([...new Set(this.families)]);
    const count = (all: string[], one: string) => all.filter((other) => other === one).length;
    this.common = [...new Set(this.families)].filter((name) => count(this.families, name) > 2);
    const between = people.flatMap((p) => p.between ?? []);
    this.between = between.filter((words) => count(between, words) > 2);
  }
  get enough() {
    return this.given.any.enough && this.family.enough;
  }
  next(writer: Writer, sex: Sex): string {
    const given = (this.given[sex].enough ? this.given[sex] : this.given.any).next(writer);
    const family = this.common.length && writer.chance() < 0.3 ? writer.fresh(this.common) : this.family.next(writer);
    const between = writer.chance() < this.between.length / this.families.length ? [writer.one(this.between)] : [];
    return [given, ...between, family].join(" ");
  }
}

export class FromWorld {
  readonly countries: Named[];
  private readonly people: Person[] = [];
  private readonly named: { [what in Mentioned]: Named[] };
  /** All that somebody or something is in, and what that is in. */
  private readonly within = new Map<string, Set<string>>();
  private readonly made = new Map<string, unknown>();

  constructor({ records, templates, categories }: Overview, ties: Tie[], folk: Folk) {
    const key = new Map(templates.map((t) => [t.id, t.key]));
    const of = (template: string) => records.filter((r) => r.template && key.get(r.template) === template);
    const filed = (...keys: string[]) => new Set(categories.filter((c) => c.key && keys.includes(c.key)).flatMap((c) => c.records));

    const above = new Map<string, string[]>();
    for (const { from, to, key } of ties) {
      if (key === "located_in" || key === "lives_in" || key === "part_of") above.set(from, [...(above.get(from) ?? []), to]);
    }
    for (const { id } of records) {
      const found = new Set<string>();
      let next = [id];
      for (let i = 0; i < DEPTH && next.length; i++) {
        next = next.flatMap((one) => above.get(one) ?? []).filter((one) => one !== id && !found.has(one));
        next.forEach((one) => found.add(one));
      }
      this.within.set(id, found);
    }

    const species = new Map(folk.species);
    const [women, men, dead] = [folk.women, folk.men, folk.dead].map((all) => new Set(all));
    const characters = of("character");
    for (const { id, name } of characters) {
      const parts = partsOf(name);
      if (parts) this.people.push({ ...parts, species: species.get(id)?.trim() || undefined, sex: women.has(id) ? "woman" : men.has(id) ? "man" : undefined, home: this.within.get(id)! });
    }

    const nations = filed("nations_politics/nations_sovereignties", "campaign_locations/nations");
    const lands = records.filter((r) => nations.has(r.id));
    const powers = new Set(ties.filter((t) => t.key === "governs" || t.key === "leads").map((t) => t.from));
    const known = characters.filter((r) => powers.has(r.id) && !dead.has(r.id));
    const short = (all: Named[]) => all.filter((r) => r.name.length < 40 && !/[()[\]{}]/.test(r.name)).map(({ id, name }) => ({ id, name }));
    this.named = { Town: short(of("settlement")), Society: short(of("organization")), God: short(of("deity")), Land: short(lands), Known: short(known) };
    // One in which nobody lives says nothing about names or peoples.
    const inside = new Map<string, number>();
    for (const all of this.within.values()) for (const one of all) inside.set(one, (inside.get(one) ?? 0) + 1);
    this.countries = short(lands).filter((r) => (inside.get(r.id) ?? 0) >= ENOUGH).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Whether there is anything to take. */
  get some() {
    return this.countries.length > 0 || this.people.length >= ENOUGH || Object.values(this.named).some((all) => all.length > 2);
  }
  /** Peoples of whom there is more than one. */
  get peoples(): string[] {
    return [...this.count(this.people)].filter(([, many]) => many > 1).map(([name]) => name);
  }

  private once<T>(what: string, work: () => T): T {
    if (!this.made.has(what)) this.made.set(what, work());
    return this.made.get(what) as T;
  }
  private in(country?: string): Person[] {
    return country ? this.once(`in ${country}`, () => this.people.filter((p) => p.home.has(country))) : this.people;
  }
  private count(people: Person[]): Map<string, number> {
    const found = new Map<string, number>();
    for (const { species } of people) if (species) found.set(species, (found.get(species) ?? 0) + 1);
    return found;
  }

  /** A people by chance, as often as there. The small ones are a little more frequent. */
  anyPeople(writer: Writer, country: string | undefined, offered: (people: string) => boolean): string | undefined {
    for (const place of country ? [country, undefined] : [undefined]) {
      const all = [...this.count(this.in(place))].filter(([name]) => offered(name));
      if (all.reduce((sum, [, many]) => sum + many, 0) < (place ? 3 : ENOUGH)) continue;
      let at = writer.chance() * all.reduce((sum, [, many]) => sum + Math.sqrt(many), 0);
      return (all.find(([, many]) => (at -= Math.sqrt(many)) < 0) ?? all[0])[0];
    }
    return undefined;
  }

  /** A name as people there have it, if enough of them are known. */
  person(writer: Writer, people: string, sex: Sex, country?: string): string | undefined {
    const names = this.once(`names ${people} ${country}`, () => {
      const same = (p: Person) => p.species === people;
      const there = this.in(country);
      const [most] = [...this.count(there)].sort((a, b) => b[1] - a[1])[0] ?? [people];
      const groups = [there.filter(same), ...(country && most === people ? [there.filter((p) => !p.species || same(p))] : []), this.people.filter(same)];
      return groups.map((group) => new Names(group)).find((n) => n.enough);
    });
    // Without a country both kinds of names come.
    return names && (country || writer.chance() < 0.5) ? names.next(writer, sex) : undefined;
  }

  place(writer: Writer, country?: string, strong = false): string | undefined {
    const { style, castle } = this.once(`places ${country}`, () => {
      const there = this.named.Town.filter((r) => !country || this.within.get(r.id)!.has(country)).map((r) => r.name);
      const words = there.flatMap((name) => {
        const own = name.split(" ").filter((w) => !NO_PLACE_NAME.test(w));
        return own.length === 1 && letters(own[0]) ? own : [];
      });
      return { style: new Style([...new Set(words)]), castle: there.filter((name) => name.endsWith(" Castle")).length > 2 };
    });
    if (!style.enough || (!country && writer.chance() < 0.5)) return undefined;
    const name = style.next(writer);
    return strong && castle ? `${name} Castle` : name;
  }

  /** One of them, those of the country first. */
  mention(writer: Writer, what: Mentioned, country?: string): Named | undefined {
    const all = this.named[what];
    const near = country ? all.filter((r) => this.within.get(r.id)?.has(country)) : [];
    const from = near.length > 3 ? near : all;
    if (from.length < 3) return undefined;
    const id = writer.fresh(from.map((r) => r.id));
    return from.find((r) => r.id === id);
  }
}
