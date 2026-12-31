// Makes records and links out of the text of files. Nothing here writes: the user
// looks at what was found first, and changes it.
import type { Draft } from "./backend";
import { about, ALSO_CALLED, factOf, guess, hasField, isPart, listed, listedIn, LISTED_INSIDE, saidBy, statusOf, type RecordKind } from "./import-kinds";
import { plainName, type Piece } from "./import-read";
import { linkTo } from "./record-links";
import { texts } from "./texts";

export type FoundPart = { title: string; /** Places in the pieces. */ pieces: number[] };
export type FoundRecord = {
  id: string;
  name: string;
  kind: RecordKind;
  otherNames: string[];
  /** Names that it had in the text before the user corrected them. */
  before?: string[];
  parts: FoundPart[];
  /** Whether the text says what it is. */
  sure: boolean;
  /** Whether it will be added. */
  on: boolean;
  /** A record of the open world that has this name already. */
  same?: string;
  /** The place or organization on whose page it stood. */
  inside?: string;
};
export type FoundLink = { from: string; relation: string; to: string; sure: boolean };
export type Known = { id: string; name: string };
export type Found = {
  pieces: Piece[];
  records: FoundRecord[];
  /** Links that another AI named. The others follow from the records. */
  named: FoundLink[];
  /** What the user said about single links, by `linkKey`. */
  links: Map<string, boolean>;
  /** The records that the world has already. */
  known: Known[];
  /** The title of the whole text, if it has one. */
  title?: string;
};

export const linkKey = ({ from, relation, to }: FoundLink) => `${from} ${relation} ${to}`;

/** ORERON as Oreron, so that it is found in the text. */
export function calm(name: string): string {
  if (name.length < 4 || !/\p{Lu}{2}/u.test(name) || /\p{Ll}/u.test(name)) return name;
  const language = /[ığşİĞŞ]/.test(name) ? "tr" : "en";
  const small = name.toLocaleLowerCase(language);
  return small.replace(/(?<![\p{L}'’])\p{L}/gu, (letter) => letter.toLocaleUpperCase(language)).replace(/(?<= )(Of|The|And|In|Ve)(?= )/g, (w) => w.toLowerCase())
    .replace(/(?<![\p{L}])[IİVXivxiı]{2,5}(?![\p{L}])/gu, (n) => n.replace(/[iıİ]/g, "I").toUpperCase());
}

/** "Elaris — Elven Port Town" and "Ada | Keeper" have a name and what it is. */
const SPLIT = /^(?!(?:[IVXLivxl]+|\d+|\p{L}+ (?:[IVXL]+|\d+))\s)(.{2,45}?)\s+(?:[—–|]|-(?=\s))\s+(\S.*)$/u;

const newRecord = (name: string, kind: RecordKind, sure: boolean): FoundRecord => ({
  id: crypto.randomUUID(),
  name,
  kind,
  otherNames: [],
  parts: [],
  sure,
  on: isName(name),
});
/** A line that only looks like a heading is no name. */
const isName = (name: string) => name.length <= 70 && /^[^\p{Ll}]/u.test(name) && /\p{L}/u.test(name) && !/[.!?,;]$/.test(name) && !/\p{L}[.!?] /u.test(name.replace(/^\p{L}{1,3}\. /u, ""));

// ---- from headings to records ----------------------------------------------------------------

type Node = { piece: number; level: number; name: string; plain: string; below: Node[]; own: number[] };

function treeOf(pieces: Piece[]): Node {
  const root: Node = { piece: -1, level: 0, name: "", plain: "", below: [], own: [] };
  const open = [root];
  pieces.forEach((piece, i) => {
    if (!piece.level) return void open.at(-1)!.own.push(i);
    while (open.at(-1)!.level >= piece.level) open.pop();
    const name = piece.text.replace(/^\d+(?:\.\d+)*[.)]?\s+(?=\p{L})/u, "").replace(/[\s:.–—-]+$/, "").trim();
    const node: Node = { piece: i, level: piece.level, name: calm(name || piece.text), plain: plainName(name), below: [], own: [] };
    open.at(-1)!.below.push(node);
    open.push(node);
  });
  return root;
}

const lettersOf = (node: Node, pieces: Piece[]): number =>
  node.own.reduce((sum, i) => sum + pieces[i].text.length, 0) + node.below.reduce((sum, n) => sum + lettersOf(n, pieces), 0);

const labelIn = (text: string) => /^([\p{L}][\p{L}'’/ ]{1,30}?)\s*:\s*(\S.*)$/u.exec(text);

export function find(pieces: Piece[], known: Known[] = []): Found {
  const found: Found = { pieces, records: [], named: [], links: new Map(), known };
  let root = treeOf(pieces);
  // One heading over everything is the title of the text.
  const [only] = root.below;
  if (root.below.length === 1 && only.below.length > 1 && !listed(only.plain) && !root.own.length) {
    const areRecords = only.below.some((n) => listed(n.plain) || n.below.length) || !only.below.some((n) => isPart(n.plain));
    if (areRecords) {
      found.title = only.name;
      root = only;
    }
  }

  const add = (record: FoundRecord) => {
    found.records.push(record);
    return record;
  };
  const guessed = (node: Node): RecordKind | undefined => {
    const said = node.own.slice(0, 12).map((i) => pieces[i].text);
    const labels = said.map((t) => labelIn(t)?.[1]).filter((l) => l !== undefined);
    labels.push(...node.below.map((n) => n.name));
    const [, name, what] = SPLIT.exec(node.name) ?? [];
    return guess(name ? plainName(name) : node.plain, labels.map(plainName), `${what ? `is a ${what}. ` : ""}${said.join(" ")}`);
  };
  /** Everything of a heading that says something about the record above it. */
  const asPart = (node: Node, record: FoundRecord, above = "") => {
    const title = above ? `${above}: ${node.name}` : node.name;
    if (node.own.length || !node.below.length) record.parts.push({ title, pieces: node.own });
    for (const below of node.below) asPart(below, record, title);
  };
  const areParts = (nodes: Node[]) => nodes.filter((n) => isPart(n.plain)).length >= nodes.length * 0.3;

  const asRecord = (node: Node, kind: RecordKind | undefined, inside?: FoundRecord) => {
    const mine = guessed(node);
    // A list of places also holds countries, seas and castles.
    const refined = kind === "place" && (mine === "nation" || mine === "land") ? mine : kind;
    const [, name] = SPLIT.exec(node.name) ?? [];
    const record = add(newRecord(name ?? node.name, refined ?? mine ?? "other", !!kind || !!mine));
    if (inside) record.inside = inside.id;
    const own = name ? [node.piece, ...node.own] : node.own;
    if (own.length) record.parts.push({ title: texts.importing.description, pieces: own });
    for (const below of node.below) {
      const list = listed(below.plain);
      if (list && LISTED_INSIDE.has(list) && below.below.length && !areParts(below.below)) {
        if (below.own.length) record.parts.push({ title: below.name, pieces: below.own });
        for (const one of below.below) asRecord(one, list, record);
      } else if (below.below.filter((n) => isPart(n.plain)).length > 1 && !isPart(below.plain)) asRecord(below, undefined, record);
      else asPart(below, record);
    }
    // A heading with nothing under it only divides the text.
    if (!record.parts.length && !node.below.length) record.on = false;
    return record;
  };

  /** Walks through headings of one level. A list can also be a heading that stands
   * before its records, and not above them. */
  const walkAll = (nodes: Node[], kind: RecordKind | undefined, inside?: FoundRecord) => {
    let now = kind;
    const from = found.records.length;
    for (const node of nodes) {
      // "History" beside a name, where all headings look the same.
      const before = found.records.at(-1);
      if (!kind && !node.below.length && node.own.length && isPart(node.plain) && before?.parts.length && found.records.length > from) {
        asPart(node, before);
        continue;
      }
      if (!node.own.length && !node.below.length) {
        const list = listed(node.plain) ?? listedIn(node.plain);
        now = list ?? kind;
        if (list) continue;
      }
      walk(node, now, inside);
    }
  };
  const walk = (node: Node, kind: RecordKind | undefined, inside?: FoundRecord) => {
    const list = listed(node.plain) ?? (areParts(node.below) ? undefined : listedIn(node.plain));
    if (list && node.below.length) {
      if (node.own.length) asRecord({ ...node, below: [] }, undefined);
      // Under "Places" can stand "Cities", and under "History" only its parts.
      walkAll(node.below, list, inside);
      return;
    }
    if (!node.below.length || kind) {
      // "History" as a heading alone is a page about it.
      asRecord(node, kind ?? list, inside);
      return;
    }
    const [deeper, long] = [node.below.some((n) => n.below.length), lettersOf(node, pieces) / node.below.length > 250];
    if (areParts(node.below) || !(deeper || long)) {
      asRecord(node, undefined, inside);
      return;
    }
    // A chapter such as "The North", with a record for each heading below it.
    const above = node.own.length ? asRecord({ ...node, below: [] }, undefined, inside) : undefined;
    walkAll(node.below, undefined, above && ["place", "nation", "land"].includes(above.kind) ? above : inside);
  };
  if (root.own.length) {
    const start = newRecord(found.title ?? texts.importing.beginning, "other", false);
    start.parts.push({ title: texts.importing.description, pieces: root.own });
    found.records.push(start);
  }
  walkAll(root.below, undefined);
  tidy(found);
  return found;
}

/** Makes one record of those with the same name, and marks what the world has. */
export function tidy(found: Found) {
  const byName = new Map<string, FoundRecord>();
  const gone = new Map<string, string>();
  for (const record of [...found.records]) {
    const plain = plainName(record.name);
    const first = byName.get(plain);
    if (!first || (first.kind !== record.kind && first.kind !== "other" && record.kind !== "other")) {
      if (!first) byName.set(plain, record);
      continue;
    }
    if (first.kind === "other") first.kind = record.kind;
    first.sure ||= record.sure;
    first.on ||= record.on;
    first.inside ??= record.inside;
    first.parts.push(...record.parts);
    if (record.before) first.before = [...(first.before ?? []), ...record.before];
    first.otherNames.push(...record.otherNames.filter((n) => !first.otherNames.includes(n)));
    gone.set(record.id, first.id);
    found.records.splice(found.records.indexOf(record), 1);
  }
  const now = (id: string) => gone.get(id) ?? id;
  for (const record of found.records) if (record.inside) record.inside = now(record.inside);
  found.named = found.named.map((l) => ({ ...l, from: now(l.from), to: now(l.to) }));
  const there = new Map(found.known.map((k) => [plainName(k.name), k.id]));
  for (const record of found.records) {
    const same = there.get(plainName(record.name));
    if (same !== record.same) record.on = !same;
    record.same = same;
  }
}

/** Makes one record a part of another. */
export function putInto(found: Found, id: string, into: string) {
  const [gone, stays] = [id, into].map((i) => found.records.find((r) => r.id === i)!);
  const [first, ...rest] = gone.parts;
  if (first) stays.parts.push({ title: gone.name, pieces: first.pieces });
  for (const part of rest) stays.parts.push({ title: `${gone.name}: ${part.title}`, pieces: part.pieces });
  found.records.splice(found.records.indexOf(gone), 1);
  for (const record of found.records) if (record.inside === id) record.inside = into === record.id ? undefined : into;
  const now = (i: string) => (i === id ? into : i);
  found.named = found.named.map((l) => ({ ...l, from: now(l.from), to: now(l.to) })).filter((l) => l.from !== l.to);
}

/** Makes a record of each part of a record, but for its description. */
export function takeApart(found: Found, id: string) {
  const record = found.records.find((r) => r.id === id)!;
  const isOwn = (part: FoundPart) => part.title === texts.importing.description || isPart(plainName(part.title));
  const made = record.parts.filter((p) => !isOwn(p)).map((part) => {
    const text = part.pieces.slice(0, 4).map((i) => found.pieces[i].text).join(" ");
    const kind = guess(plainName(part.title), [], text);
    const one = newRecord(part.title, kind ?? (record.kind === "other" ? "other" : record.kind), true);
    one.parts.push({ title: texts.importing.description, pieces: part.pieces });
    return one;
  });
  record.parts = record.parts.filter(isOwn);
  found.records.splice(found.records.indexOf(record) + (record.parts.length ? 1 : 0), record.parts.length ? 0 : 1, ...made);
  tidy(found);
}

/** Whether a record has parts that could stand alone. */
export const canTakeApart = (record: FoundRecord) =>
  record.parts.some((p) => p.title !== texts.importing.description && !isPart(plainName(p.title)));

// ---- names in the text -----------------------------------------------------------------------

type Mention = { id: string; at: number; length: number; /** Not only a part of the name. */ whole: boolean };
const LETTER = /[\p{L}\p{N}]/u;

/** Finds the full names of records in a text, the longest first. */
export class Names {
  private readonly byStart = new Map<string, { name: string; id: string; whole: boolean }[]>();
  private readonly names = new Map<string, string>();
  /** Parts of names that belong to one record only, such as a first name. */
  private readonly byWord = new Map<string, string | undefined>();

  constructor(records: { id: string; name: string; otherNames?: string[]; before?: string[] }[]) {
    const put = (name: string, id: string, whole: boolean) => {
      const start = name.slice(0, 3);
      const list = this.byStart.get(start);
      if (list) list.push({ name, id, whole });
      else this.byStart.set(start, [{ name, id, whole }]);
    };
    for (const { id, name, otherNames, before } of records) {
      this.names.set(id, name.trim());
      for (const one of [name, ...(otherNames ?? []), ...(before ?? [])]) {
        if (one.length < 3 || !/\p{Lu}/u.test(one)) continue;
        put(one, id, true);
        if (/^The \p{Lu}..../u.test(one)) {
          put(`t${one.slice(1)}`, id, true);
          put(one.slice(4), id, false);
        }
        for (const word of plainName(one).split(" ")) {
          if (word.length < 3) continue;
          this.byWord.set(word, this.byWord.has(word) && this.byWord.get(word) !== id ? undefined : id);
        }
      }
    }
    for (const list of this.byStart.values()) list.sort((a, b) => b.name.length - a.name.length);
  }

  nameOf(id: string): string {
    return this.names.get(id) ?? "";
  }

  in(text: string): Mention[] {
    const found: Mention[] = [];
    for (let at = 0; at < text.length; at++) {
      if (at && LETTER.test(text[at - 1])) continue;
      const fits = this.byStart.get(text.slice(at, at + 3))?.find(({ name }) => {
        const next = text[at + name.length];
        return text.startsWith(name, at) && (next === undefined || !LETTER.test(next));
      });
      if (!fits) continue;
      found.push({ id: fits.id, at, length: fits.name.length, whole: fits.whole });
      at += fits.name.length - 1;
    }
    return found;
  }

  /** The records that a value such as "Ada, and the Lamplighters" means. */
  meant(value: string): string[] {
    const whole = [...new Set(this.in(value).map((m) => m.id))];
    if (whole.length) return whole;
    const parts = value.split(/,|;|\/|\band\b|\bve\b/).map((part) => part.replace(/\(.*?\)/g, ""));
    const ids = parts.map((part) => plainName(part).split(" ").map((w) => this.byWord.get(w)).find((id) => id));
    return [...new Set(ids.filter((id) => id !== undefined))];
  }
}

const added = (found: Found) => found.records.filter((r) => r.on);
/** The records that links can go to. */
const reachable = (found: Found) => {
  const own = added(found);
  const names = new Set(own.map((r) => plainName(r.name)));
  return [...own, ...found.known.filter((k) => !names.has(plainName(k.name)))];
};

/** What a record says in lines such as "Population: 1,200", with where each stands. */
function factsOf(found: Found, record: FoundRecord) {
  const said: { piece: number; label: string; value: string }[] = [];
  for (const part of record.parts) {
    for (const piece of part.pieces) {
      const label = labelIn(found.pieces[piece].text);
      if (label) said.push({ piece, label: plainName(label[1]), value: label[2].trim() });
    }
    // Parts such as "Goals" with one short line are facts as well.
    if (part.pieces.length === 1 && isPart(plainName(part.title))) {
      const { text } = found.pieces[part.pieces[0]];
      if (text.length < 120 && !labelIn(text)) said.push({ piece: -1, label: plainName(part.title), value: text });
    }
  }
  return said;
}

/** All links between what will be added, and to what the world has. */
export function linksOf(found: Found): FoundLink[] {
  const names = new Names(reachable(found));
  const here = new Set(reachable(found).map((r) => r.id));
  const links = new Map<string, FoundLink>();
  const mutual = new Set(["sibling_of", "married_to", "friend_of", "rival_of", "allied_with", "enemy_of", "related_to"]);
  const add = (link: FoundLink) => {
    if (link.from === link.to || !here.has(link.from) || !here.has(link.to)) return;
    if (mutual.has(link.relation) && links.has(linkKey({ ...link, from: link.to, to: link.from }))) return;
    const before = links.get(linkKey(link));
    if (before) before.sure ||= link.sure;
    else links.set(linkKey(link), link);
  };
  found.named.forEach(add);
  for (const record of added(found)) {
    if (record.inside && !["deity", "event", "other"].includes(record.kind)) {
      const above = found.records.find((r) => r.id === record.inside);
      const relation = above?.kind === "organization" ? (record.kind === "person" ? "member_of" : "part_of") : record.kind === "person" ? "lives_in" : "located_in";
      if (above) add({ from: record.id, relation, to: above.id, sure: false });
    }
    for (const { label, value } of factsOf(found, record)) {
      const fact = factOf(label);
      if (!fact || !("relation" in fact)) continue;
      for (const other of names.meant(value)) {
        const [from, to] = fact.back ? [other, record.id] : [record.id, other];
        add({ from, relation: fact.relation, to, sure: true });
      }
    }
    for (const part of record.parts) {
      for (const piece of part.pieces) {
        const { text } = found.pieces[piece];
        let begins = 0;
        for (const mention of names.in(text)) {
          const before = text.slice(0, mention.at);
          begins = Math.max(begins, before.lastIndexOf(". ") + 1);
          const said = mention.id !== record.id && saidBy(record.kind, before.slice(begins).slice(-40), text.slice(mention.at + mention.length).slice(0, 40));
          if (!said) continue;
          const [from, to] = said.back ? [mention.id, record.id] : [record.id, mention.id];
          add({ from, relation: said.relation, to, sure: false });
        }
      }
    }
  }
  return [...links.values()];
}

export const isLinkOn = (found: Found, link: FoundLink) => found.links.get(linkKey(link)) ?? link.sure;

/** The pieces that no record has that will be added, but for headings. */
export function leftOut(found: Found): number[] {
  const used = new Set(added(found).flatMap((r) => r.parts.flatMap((p) => p.pieces)));
  return found.pieces.flatMap((piece, i) => (piece.level || used.has(i) ? [] : [i]));
}

/** Everything that is not placed, as one record to be sorted later. */
export function keepLeftOut(found: Found) {
  const record = newRecord(texts.importing.unsorted, "other", true);
  record.parts.push({ title: texts.importing.description, pieces: leftOut(found) });
  found.records.push(record);
}

// ---- what is written -------------------------------------------------------------------------

/** The text of some pieces, with a link at the first place where another record is named. */
export function written(found: Found, pieces: number[], names?: Names, own?: string): string {
  const linked = new Set([own]);
  let text = "";
  let last: Piece | undefined;
  for (const i of pieces) {
    const piece = found.pieces[i];
    let markdown = piece.markdown;
    if (names) {
      const mentions = names.in(markdown).filter((m) => {
        // Not inside a link that is there already, or of an address.
        const before = markdown.slice(0, m.at);
        const inLink = before.lastIndexOf("[") > before.lastIndexOf("]") || /\]\([^)]*$/.test(before) || /https?:\S*$/.test(before);
        return m.whole && !inLink && !linked.has(m.id) && !!linked.add(m.id);
      });
      for (const { id, at, length } of mentions.reverse()) {
        markdown = `${markdown.slice(0, at)}[${markdown.slice(at, at + length)}](${linkTo({ id, name: names.nameOf(id) }, markdown.slice(at, at + length))})${markdown.slice(at + length)}`;
      }
    }
    if (piece.level) markdown = `**${markdown}**`;
    if (text) text += piece.item && last?.item ? "\n" : "\n\n";
    text += piece.item ? `- ${markdown}` : markdown;
    last = piece;
  }
  return text;
}

/** What the core adds. */
export function finish(found: Found, inCampaign: boolean): Draft {
  const names = new Names(reachable(found));
  const records = added(found).map((record) => {
    const { template, category, campaign } = about(record.kind);
    const fields = new Map<string, Draft["records"][number]["fields"][number][1]>();
    const taken = new Set<number>();
    const otherNames = new Set(record.otherNames);
    for (const { piece, label, value } of factsOf(found, record)) {
      if (ALSO_CALLED.test(label) && value.length < 120) {
        for (const name of value.split(/[,;]/)) if (name.trim()) otherNames.add(name.trim());
        if (piece >= 0) taken.add(piece);
        continue;
      }
      const fact = factOf(label);
      if (piece < 0 || !fact || !("field" in fact) || !hasField(template, fact.field) || fields.has(fact.field)) continue;
      const number = /^[\d.,\s]*\d$/.test(value) ? value.replace(/[.,\s](?=\d{3}(?!\d))/g, "") : undefined;
      if (fact.number && (number === undefined || !/^\d+$/.test(number))) continue;
      const status = fact.field === "status" ? statusOf(plainName(value)) : value;
      if (status === undefined) continue;
      fields.set(fact.field, fact.number ? { type: "number", value: number! } : { type: "text", value: status });
      taken.add(piece);
    }
    const sections = record.parts
      .map(({ title, pieces }): [string, string] => [title, written(found, pieces.filter((i) => !taken.has(i)), names, record.id)])
      .filter(([title, text]) => text || title !== texts.importing.description);
    return {
      id: record.id,
      name: record.name.trim(),
      template: template ?? null,
      category: (inCampaign ? campaign : category) ?? null,
      other_names: [...otherNames].filter((name) => name !== record.name),
      fields: [...fields],
      sections,
    };
  });
  const links = linksOf(found).filter((l) => isLinkOn(found, l)).map(({ from, relation, to }) => ({ from, relation, to }));
  return { records, links };
}
