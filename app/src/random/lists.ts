import { DEEDS } from "./lists-deeds";
import { DEEPER } from "./lists-deeper";
import { GROUPS } from "./lists-groups";
import { LIVES } from "./lists-lives";
import { MINDS } from "./lists-minds";
import { PEOPLE } from "./lists-people";
import { PLACES } from "./lists-places";
import { TALK } from "./lists-talk";
import { THINGS } from "./lists-things";
import { TONES_MORE } from "./lists-tones";
import { TOWNS } from "./lists-towns";
import { WILDS } from "./lists-wilds";

const PARTS = [PEOPLE, PLACES, THINGS, MINDS, LIVES, TOWNS, TALK, GROUPS, DEEDS, WILDS, DEEPER, TONES_MORE];
type All = typeof PEOPLE & typeof PLACES & typeof THINGS & typeof MINDS & typeof LIVES & typeof TOWNS & typeof TALK & typeof GROUPS & typeof DEEDS & typeof WILDS & typeof DEEPER & typeof TONES_MORE;

/** What a page can feel like. In the files an entry for one of these begins with its letter. */
export const TONES = { D: "Dark", L: "Light-hearted", M: "Mysterious", H: "Heroic" } as const;
export type Tone = keyof typeof TONES;
const tones = new Map<string, Tone>();
/** The tone of an entry. Most fit all of them. */
export const toneOf = (entry: string) => tones.get(entry);

/** Without the letter of its tone, which is kept. */
function read(line: string): string {
  const [, tone, entry] = /^([DLMH])\| (.+)$/.exec(line) ?? [];
  if (!tone) return line;
  tones.set(entry, tone as Tone);
  return entry;
}

/** Every list, with what the files together have for it. */
export const LISTS = {} as Record<keyof All, string[]>;
for (const part of PARTS) {
  for (const [name, entries] of Object.entries(part)) ((LISTS as Record<string, string[]>)[name] ??= []).push(...entries.map(read));
}
