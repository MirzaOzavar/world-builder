// The random tables of the user, and those that come with Eä. An entry can hold dice, a
// choice and the names of other tables in braces.
import type { Content, Draft, RandomTable } from "../backend";
import { texts } from "../texts";
import { bestPlace, type FromUser, type Place } from "./kinds";
import { LISTS } from "./lists";
import type { Memory } from "./memory";
import { personName, READY_PEOPLES, settlementName, strangeName } from "./names";
import { lowered } from "./same";
import type { FromWorld } from "./world";
import { capital, dice, lines, withArticle, Writer, type Chance } from "./write";

/** What the entries of a table are. `template` and the categories are of the records
 * that are made of them. */
export const GIVES = {
  people: { name: "Names of people", template: "character", category: "characters/character_directory", campaign: "characters_npcs/side_characters" },
  places: { name: "Names of places", template: "settlement", category: "world_atlas/settlements_locations", campaign: "campaign_locations/settlements" },
  taverns: { name: "Names of taverns", category: "world_atlas/points_of_interest", campaign: "campaign_locations/buildings" },
  rumors: { name: "Rumors", category: "worldbuilder_s_archive/ideas_concepts", campaign: "handouts_player_knowledge/rumors_heard" },
  loot: { name: "Loot", category: "world_systems_phenomena/special_materials_artifacts", campaign: "party_management/treasure_resources" },
  road: { name: "On the road", category: "worldbuilder_s_archive/ideas_concepts", campaign: "dm_workshop/encounters" },
  other: { name: "Anything else", category: "worldbuilder_s_archive/ideas_concepts", campaign: "dm_workshop/ideas_concepts" },
} satisfies Record<string, { name: string; template?: string; category: string; campaign: string }>;
export type Gives = keyof typeof GIVES;
/** Another version may know more. */
export const givesOf = ({ gives }: Pick<RandomTable, "gives">): Gives => (Object.hasOwn(GIVES, gives) ? (gives as Gives) : "other");

/** One that comes with Eä. Those without `list` make their entries themselves. */
export type Ready = { id: string; name: string; gives: Gives; list?: keyof typeof LISTS; roll: (writer: Writer, people: string, world?: FromWorld) => string };
const fromList = (list: keyof typeof LISTS) => (writer: Writer, _people = "", world?: FromWorld) => writer.say(`{${list}}`, (word) => forList(writer, word, world));
/** The words of the ready lists that are not lists themselves. */
function forList(writer: Writer, word: string, world?: FromWorld): string | undefined {
  const person = () => {
    const people = world?.anyPeople(writer, undefined, () => true) ?? (writer.chance() < 0.5 ? "Human" : writer.one(READY_PEOPLES));
    const sex = writer.one(["woman", "man"] as const);
    return world?.person(writer, people, sex) ?? personName(writer, people, sex);
  };
  const town = () => world?.place(writer) ?? settlementName(writer, "plains");
  if (word === "person") return person();
  if (word === "firstName") return person().split(" ")[0];
  if (word === "lastName") return person().split(" ").at(-1);
  if (word === "town") return town();
  if (word === "inn") return inTitle(writer.write("{innName}", (one) => forList(writer, one, world)));
  if (word === "Town" || word === "Society" || word === "God" || word === "Land" || word === "Known") {
    const found = world && writer.chance() < 0.65 ? world.mention(writer, word)?.name : undefined;
    return found ?? { Town: town, Society: () => withArticle(writer.write("{society}")), Known: () => writer.write("{official}"), God: () => strangeName(writer), Land: () => strangeName(writer) }[word]();
  }
  return undefined;
}
const inTitle = (name: string) => name.split(" ").map((w, i) => (i && /^(and|of|the|in)$/.test(w) ? w : capital(w))).join(" ");

export const READY: Ready[] = [
  { id: "ready people", name: GIVES.people.name, gives: "people", roll: (writer, people, world) => {
    const [whose, sex] = [people || writer.one(READY_PEOPLES), writer.one(["woman", "man"] as const)];
    return world?.person(writer, whose, sex) ?? personName(writer, whose, sex);
  } },
  { id: "ready places", name: GIVES.places.name, gives: "places", roll: (writer, _people, world) => world?.place(writer) ?? settlementName(writer, writer.one(["coast", "river", "lake", "hills", "plains", "forest", "mountains", "marsh", "desert"])) },
  { id: "ready taverns", name: GIVES.taverns.name, gives: "taverns", list: "innName", roll: (writer, _people, world) => inTitle(fromList("innName")(writer, "", world)) },
  { id: "ready rumors", name: GIVES.rumors.name, gives: "rumors", list: "rumor", roll: fromList("rumor") },
  { id: "ready loot", name: GIVES.loot.name, gives: "loot", list: "loot", roll: fromList("loot") },
  { id: "ready road", name: GIVES.road.name, gives: "road", list: "road", roll: fromList("road") },
];

/** What the entries of a ready table may hold that a table of the user knows by another name. */
const AS_TABLE: Record<string, string> = { person: GIVES.people.name, town: GIVES.places.name, Town: GIVES.places.name };
/** Entries for a table of the user that begins like this one. Dice and choices stay. */
export function entriesOf({ list, gives, roll }: Ready, people: string): string {
  const writer = new Writer(LISTS);
  const entries = list && gives !== "taverns"
    ? LISTS[list].map((entry) => entry.replace(/\{([^{}]+)\}/g, (whole, inside: string) =>
        AS_TABLE[inside] ? `{${AS_TABLE[inside]}}` : inside.includes("|") || dice(inside, Math.random) ? whole : writer.write(whole, (word) => forList(writer, word))))
    : Array.from({ length: 40 }, () => roll(writer, people));
  return [...new Set(entries)].join("\n");
}

/** Tables that lead to each other in a circle have to end somewhere. */
const DEEPEST = 8;
/** How often a short table is passed over, so that no page has the same twice. */
const REST = 12;
const same = (a: string, b: string) => lowered(a) === lowered(b);

/** Takes entries out of the user's tables. What it does not know in braces stays as the
 * user wrote it. */
export class Own implements FromUser {
  private readonly used = new Map<string, Set<string>>();
  private readonly writer: Writer;
  private rested = 0;

  constructor(
    readonly tables: RandomTable[],
    /** The table with the names of places: none for those of Eä, nothing for both. */
    private readonly places = "",
    private readonly chance: Chance = Math.random,
    memory?: Memory,
    private readonly world?: FromWorld,
  ) {
    this.writer = new Writer(LISTS, chance, memory);
  }

  of = (gives: Gives) => this.tables.filter((t) => t.gives === gives && lines(t.entries).length);

  get peoples(): string[] {
    const all = this.of("people").map((t) => t.people.trim());
    return all.filter((p, i) => p && all.findIndex((other) => same(other, p)) === i).map((p) => READY_PEOPLES.find((r) => same(r, p)) ?? p);
  }
  person(people: string): string | undefined {
    const theirs = this.of("people").filter((t) => same(t.people, people));
    return READY_PEOPLES.includes(people) ? this.sometimes(theirs) : this.any(theirs);
  }
  place(): string | undefined {
    if (this.places === "none") return undefined;
    const chosen = this.tables.find((t) => t.id === this.places);
    return chosen ? this.any([chosen]) : this.sometimes(this.of("places"));
  }
  entry(list: string): string | undefined {
    return this.sometimes(this.of(list === "rumor" ? "rumors" : "taverns"));
  }

  private any = (tables: RandomTable[]) => (tables.length ? this.roll(this.writer.one(tables)) || undefined : undefined);
  /** As often as the lists of Eä. Once all entries were there they rest for a while. */
  private sometimes(tables: RandomTable[]): string | undefined {
    if (!tables.length || this.chance() < 0.5) return undefined;
    const fresh = tables.filter((t) => lines(t.entries).some((entry) => !this.used.get(t.id)?.has(entry)));
    if (!fresh.length && ++this.rested > REST) {
      this.rested = 0;
      for (const { id } of tables) this.used.delete(id);
    }
    return this.any(fresh);
  }

  /** An entry comes again only after all others were there. */
  roll(table: RandomTable, deep = 0): string {
    const all = [...new Set(lines(table.entries))];
    if (!all.length) return "";
    let used = this.used.get(table.id) ?? new Set<string>();
    let left = all.filter((entry) => !used.has(entry));
    if (!left.length) {
      const last = [...used].at(-1);
      used = new Set();
      left = all.filter((entry) => entry !== last || all.length === 1);
    }
    const entry = this.writer.one(left);
    this.used.set(table.id, used.add(entry));
    return this.fill(entry, deep);
  }

  private fill(entry: string, deep: number): string {
    return entry.replace(/\{([^{}]+)\}/g, (whole, inside: string) => {
      const table = this.tables.find((t) => same(t.name, inside));
      if (table) return deep < DEEPEST ? this.roll(table, deep + 1) : "…";
      const ready = READY.find((r) => same(r.name, inside));
      if (ready) return ready.roll(this.writer, "", this.world);
      if (inside.includes("|")) return this.writer.one(inside.split("|")).trim();
      return dice(inside.replace(/\s/g, ""), this.chance) ?? whole;
    });
  }
}

// ---- keeping what came ---------------------------------------------------------------

/** Letters that still are a name. */
const LONGEST = 60;

/** The record of one result. A long one gets a short name, and stands on its page whole. */
export function recordOf(text: string, gives: Gives, people: string, place: Place): Draft {
  const { category, campaign, ...kind } = GIVES[gives];
  const template = "template" in kind ? kind.template : undefined;
  const plain = text.replace(/\*\*/g, "");
  const first = /^.+?[.!?](?=\s)/.exec(plain)?.[0] ?? plain;
  let name = first.replace(/[.!]$/, "");
  if (name.length > LONGEST) name = `${name.slice(0, LONGEST).replace(/[\s,;:]+\S*$/, "")}…`;
  const field: [string, Content][] = template === "character" && people ? [["species", { type: "text", value: people }]] : [];
  return {
    records: [{
      id: crypto.randomUUID(), name, template: template ?? null, category: bestPlace({ category, campaign }, place) ?? null,
      other_names: [], fields: field, sections: name === text ? [] : [["Description", text]], tabs: template || name === text ? [] : [["Description", texts.tabs.main]],
    }],
    links: [],
  };
}
