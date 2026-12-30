// Help from an AI of the user's own, such as ChatGPT or Claude. The user copies a text
// to it and brings back its answer. It never writes the world: it only says which lines
// belong to which record, and the lines are taken from the file.
import { RECORD_KINDS, type RecordKind } from "./import-kinds";
import type { Found, FoundLink, FoundRecord } from "./import-draft";
import { tidy } from "./import-draft";
import { plainName, type Piece } from "./import-read";
import { texts } from "./texts";

export const RELATIONS = [
  "located in", "lives in", "born in", "member of", "part of", "leads", "governs", "owns", "serves", "worships", "created",
  "parent of", "teacher of", "sibling of", "married to", "friend of", "rival of", "allied with", "enemy of", "took part in",
  "happened in", "related to",
];

/** What the kinds are called for the AI. */
const KIND_NAMES: Record<RecordKind, string> = {
  person: "person", place: "place", nation: "country", organization: "organization", deity: "god", event: "event",
  species: "species", creature: "creature", item: "item", land: "land", magic: "magic", culture: "culture", other: "other",
};
const BY_NAME = new Map(RECORD_KINDS.map((kind) => [KIND_NAMES[kind], kind]));

/** Letters in one message. Longer ones are cut off by some of the free services. */
const LONGEST = 24_000;

/** The lines of the text in portions that fit into one message, by their places. */
export function portions(pieces: Piece[], longest = LONGEST): [from: number, to: number][] {
  const all: [number, number][] = [];
  let from = 0;
  let letters = 0;
  pieces.forEach((piece, i) => {
    const more = piece.text.length + 8;
    // A new portion begins at a heading, if there is one in the last third.
    if (i > from && (letters + more > longest || (piece.level === 1 && letters > longest * 0.67))) {
      all.push([from, i - 1]);
      [from, letters] = [i, 0];
    }
    letters += more;
  });
  if (pieces.length) all.push([from, pieces.length - 1]);
  return all;
}

export function promptFor(found: Found, [from, to]: [number, number], number: number, of: number): string {
  // Names that were found before keep a record in one piece over several messages.
  const known = number > 1 ? found.records.filter((r) => r.on).map((r) => r.name).slice(0, 150) : [];
  const lines = found.pieces.slice(from, to + 1).map(({ level, text }, i) => `${from + i + 1}| ${level ? `${"#".repeat(Math.min(level, 6))} ` : ""}${text}`);
  return `You are helping me sort my own worldbuilding notes into a program called "Eä the World Builder". Below are my notes, with a number before every line. The notes can be in any language.

Your task is to say which lines belong to which record. A record is one thing of the world: one person, one place, one country, one organization, one god, one event and so on.

RULES
- Do NOT rewrite, translate, shorten or continue my notes. Give only line numbers. The program takes the text itself from my file.
- Do NOT invent names, facts or links. Use only what the lines say.
- Write names exactly as they are written in the notes, in their basic form, without grammatical endings.
- Every line that says something should belong to a record. If a line fits nowhere, leave it out; the program will show it to me.
- A line can belong to two records if it is really about both.
- One record for one thing, even if it is mentioned in many places.
- Do not make a record of a heading that is only a chapter or a list.

ANSWER
Answer with one code block and nothing else. Every line in it has one of these four forms, with | between the parts:

RECORD | name | kind
ALSO | name | another name of the same record
TEXT | name | title of the section | line numbers, such as 12-15, 18
LINK | name | type | other name

kind is one of: ${RECORD_KINDS.map((k) => KIND_NAMES[k]).join(", ")}
type is one of: ${RELATIONS.join(", ")}
A LINK reads from left to right: "LINK | Ada Fenn | lives in | Saltmoor" means that Ada Fenn lives in Saltmoor, and "parent of" goes from the parent to the child.
Use the section title "${texts.importing.description}" for the main text of a record.

EXAMPLE
\`\`\`
RECORD | Ada Fenn | person
ALSO | Ada Fenn | The Lamplighter
TEXT | Ada Fenn | ${texts.importing.description} | 4-5
TEXT | Ada Fenn | Secrets | 9
RECORD | Saltmoor | place
TEXT | Saltmoor | ${texts.importing.description} | 1-3, 7
LINK | Ada Fenn | lives in | Saltmoor
\`\`\`
${known.length ? `\nRecords that exist already from earlier parts of these notes. Use the same names if they come again: ${known.join("; ")}\n` : ""}
MY NOTES${of > 1 ? ` (part ${number} of ${of})` : ""}
${lines.join("\n")}`;
}

export type Answer = {
  records: { name: string; kind: RecordKind }[];
  also: [string, string][];
  parts: { name: string; title: string; pieces: number[] }[];
  links: { from: string; relation: string; to: string }[];
  /** Lines that could not be read. */
  unread: string[];
};

/** Reads an answer, also when it does not keep to every rule. */
export function readAnswer(answer: string, pieces: Piece[]): Answer {
  const read: Answer = { records: [], also: [], parts: [], links: [], unread: [] };
  for (const raw of answer.replace(/\r/g, "").split("\n")) {
    const line = raw.replace(/^[\s>*•-]+/, "").replace(/^`+|`+$/g, "").trim();
    const word = /^\**(RECORD|ALSO|TEXT|LINK)\**\s*[|:]\s*(.+)$/i.exec(line);
    if (!word) continue;
    const parts = word[2].split("|").map((p) => p.replace(/\*\*/g, "").trim()).filter(Boolean);
    const [name, second, third] = parts;
    const kind = word[1].toUpperCase();
    if (kind === "RECORD" && name) read.records.push({ name, kind: BY_NAME.get(second?.toLowerCase()) ?? "other" });
    else if (kind === "ALSO" && second) read.also.push([name, second]);
    else if (kind === "TEXT" && second) {
      // Without a title it is the main text.
      const [title, lines] = third ? [second, third] : [texts.importing.description, second];
      const places = numbersIn(lines).map((n) => n - 1).filter((i) => i >= 0 && i < pieces.length);
      if (places.length) read.parts.push({ name, title, pieces: places });
      else read.unread.push(line);
    } else if (kind === "LINK" && third) {
      const relation = second.toLowerCase().replace(/_/g, " ");
      if (RELATIONS.includes(relation)) read.links.push({ from: name, relation: relation.replace(/ /g, "_"), to: third });
      else read.unread.push(line);
    } else read.unread.push(line);
  }
  return read;
}

/** 12-15, 18 as each of its numbers. */
function numbersIn(text: string): number[] {
  const all: number[] = [];
  for (const [, from, to] of text.matchAll(/(\d+)(?:\s*(?:-|–|—|\.\.|to)\s*(\d+))?/g)) {
    const [first, last] = [Number(from), Number(to ?? from)];
    for (let n = first; n <= last && all.length < 100_000; n++) all.push(n);
  }
  return all;
}

/** Puts what an answer says about some lines in the place of what was found in them.
 * Gives back whether there was anything in it. */
export function takeAnswer(found: Found, answer: Answer, [from, to]: [number, number]): boolean {
  if (!answer.records.length && !answer.parts.length) return false;
  const within = (i: number) => i >= from && i <= to;
  const emptied = new Set<FoundRecord>();
  for (const record of found.records) {
    if (!record.parts.length) continue;
    for (const part of record.parts) part.pieces = part.pieces.filter((i) => !within(i));
    record.parts = record.parts.filter((p) => p.pieces.length);
    if (!record.parts.length) emptied.add(record);
  }
  const byName = new Map<string, FoundRecord>();
  const kept: FoundRecord[] = [];
  for (const record of found.records) {
    if (emptied.has(record)) continue;
    kept.push(record);
    for (const name of [record.name, ...record.otherNames]) byName.set(plainName(name), record);
  }
  found.records = kept;
  const recordOf = (name: string, kind?: RecordKind): FoundRecord => {
    const there = byName.get(plainName(name));
    if (there) {
      if (kind && kind !== "other") there.kind = kind;
      return there;
    }
    const record: FoundRecord = { id: crypto.randomUUID(), name, kind: kind ?? "other", otherNames: [], parts: [], sure: !!kind, on: !!kind };
    byName.set(plainName(name), record);
    found.records.push(record);
    return record;
  };
  for (const { name, kind } of answer.records) {
    const record = recordOf(name, kind);
    record.sure = record.on = true;
  }
  for (const [name, other] of answer.also) {
    const record = recordOf(name);
    if (!record.otherNames.includes(other)) record.otherNames.push(other);
    if (!byName.has(plainName(other))) byName.set(plainName(other), record);
  }
  for (const { name, title, pieces } of answer.parts) {
    const { parts } = recordOf(name);
    // Headings are in the titles already.
    const own = pieces.filter((i) => within(i) && !found.pieces[i].level);
    const same = parts.find((p) => plainName(p.title) === plainName(title));
    if (same) same.pieces = [...new Set([...same.pieces, ...own])].sort((a, b) => a - b);
    else if (own.length) parts.push({ title, pieces: own });
  }
  const links = answer.links.flatMap(({ from, relation, to }): FoundLink[] => {
    const [a, b] = [byName.get(plainName(from)), byName.get(plainName(to))];
    return a && b && a !== b ? [{ from: a.id, relation, to: b.id, sure: true }] : [];
  });
  found.named.push(...links);
  tidy(found);
  return true;
}
