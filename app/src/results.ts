// What the search found, as a list from which one is chosen with the mouse or the
// keyboard, and the commands that fit. It only shows them; the window does the rest.
import type { Found, Overview } from "./backend";
import type { Command } from "./commands";
import { button, make } from "./dom";
import { byHeading, filterLine, type Filter, type Group } from "./filter";
import { plainText } from "./history";
import { together } from "./keys";
import { icon, lookOf, lookOfCategory, paint, type Look } from "./look";
import { texts } from "./texts";

/** Letters of a text that are shown around the words that were found. */
const EXCERPT = 180;
/** More are shown when they are asked for. */
const AT_FIRST = 25;

const LOOKS: Record<Exclude<Found["kind"], "record" | "category">, Look> = {
  combat: { color: "war", sign: "swords" },
  creature: { color: "life", sign: "leaf" },
  campaign: { color: "campaign", sign: "book" },
  note: { color: "nation", sign: "note" },
  random_table: { color: "economy", sign: "die" },
  step: { color: "session", sign: "list" },
};

function lookOfFound({ kind, id }: Found): Look {
  if (kind === "record") return lookOf(id);
  return kind === "category" ? lookOfCategory(id) : LOOKS[kind];
}

/** Finds the words where they stand as whole words. */
export function wordsIn(words: string[]): RegExp | undefined {
  if (!words.length) return undefined;
  const longest = [...words].sort((a, b) => b.length - a.length);
  const safe = longest.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${safe.join("|")})(?![\\p{L}\\p{N}])`, "gu");
}

/** A text with the words marked in it. */
function marked(text: string, words: string[], tag: "strong" | "span"): HTMLElement {
  const element = make(tag);
  const find = wordsIn(words);
  let end = 0;
  for (const { 0: word, index } of find ? text.matchAll(find) : []) {
    element.append(text.slice(end, index), make("mark", word));
    end = index + word.length;
  }
  element.append(text.slice(end));
  return element;
}

/** The part of a text in which the most of the words stand together. */
export function excerpt(text: string, words: string[]): string {
  const whole = plainText(text).replace(/\s+/g, " ").trim();
  if (whole.length <= EXCERPT) return whole;
  const find = wordsIn(words);
  const places = find ? [...whole.matchAll(find)] : [];
  let best = { from: 0, to: 0, count: 0 };
  for (const [i, place] of places.entries()) {
    const near = places.slice(i).filter((p) => p.index + p[0].length <= place.index + EXCERPT * 0.8);
    const count = new Set(near.map((p) => p[0])).size;
    const last = near.at(-1) ?? place;
    if (count > best.count) best = { from: place.index, to: last.index + last[0].length, count };
  }
  // The words stand in the middle, and no word is cut.
  let from = Math.max(0, best.from - Math.max(0, EXCERPT - (best.to - best.from)) / 2);
  from = Math.min(Math.round(from), whole.length - EXCERPT);
  let to = from + EXCERPT;
  if (from > 0) from = whole.indexOf(" ", from) + 1;
  if (to < whole.length) to = Math.max(whole.lastIndexOf(" ", to), best.to);
  return `${from > 0 ? "… " : ""}${whole.slice(from, to)}${to < whole.length ? " …" : ""}`;
}

/** Why something is here although the words are not in its name or text. */
const reason = ({ by, name }: Found["through"][number]) => (by === "linked" ? texts.linkedTo(name) : name);

function entry(found: Found, open: (found: Found) => void): HTMLElement {
  const { kind, name, title, text, words, through, missing, campaign } = found;
  const look = lookOfFound(found);
  const element = paint(button("", () => open(found)), look);
  const head = make("div", "", "found-name");
  // A note has no name.
  head.append(icon(look.sign), marked(name || texts.quickNote, name ? words : [], "strong"));
  const tags = [kind === "record" || !name ? "" : texts.foundKinds[kind], campaign ? texts.inCampaign(campaign.name) : ""];
  head.append(...tags.filter(Boolean).map((tag) => make("small", tag)));
  element.append(head);
  if (kind === "record") {
    element.dataset.record = found.id;
    element.dataset.found = found.id;
  }
  const shown = excerpt(text, words);
  if (shown || title) {
    const line = marked(shown, words, "span");
    if (title) line.prepend(make("b", shown ? `${title}: ` : title));
    element.append(line);
  }
  if (through.length) element.append(make("span", through.map(reason).join(" · "), "through"));
  if (missing.length) element.append(make("span", texts.without(missing), "missing"));
  return element;
}

/** How many commands are shown before more are asked for. */
const COMMANDS_AT_FIRST = 3;

function commandEntry(command: Command, run: (command: Command) => void): HTMLElement {
  const { id, name, where, help, sign, keys, off } = command;
  const element = button("", () => run(command));
  element.dataset.command = id;
  element.disabled = !!off;
  const head = make("div", "", "found-name");
  head.append(make("strong", name), make("small", where));
  if (keys) head.append(make("kbd", together(keys)));
  const about = make("div");
  about.append(head, make("span", off ?? help));
  element.append(icon(sign), about);
  if (!off) element.append(make("span", texts.commands.run, "run"));
  return element;
}

/** Commands stand in a box of their own that says what they are, because a click on one
 * does something, and does not open a page as everything else here. */
function commandBox(commands: Command[], run: (command: Command) => void, atFirst: number): HTMLElement {
  const box = make("section", "", "commands");
  const head = make("header");
  head.append(icon("bolt"), make("h2", texts.commands.title), make("small", texts.commands.about));
  const add = (some: Command[]) => box.append(...some.map((one) => commandEntry(one, run)));
  box.append(head);
  add(commands.slice(0, atFirst));
  const rest = commands.slice(atFirst);
  if (rest.length) {
    const more = button(texts.commands.more(rest.length), () => {
      more.remove();
      add(rest);
    }, "more-commands");
    box.append(more);
  }
  return box;
}

type Commands = { found: Command[]; run: (command: Command) => void; /** Whether nothing else was asked for. */ only: boolean };

/** Players have none. */
const NONE: Commands = { found: [], run: () => {}, only: false };

const keyOf = ({ kind, id }: Found) => `${kind} ${id}`;

/** What was found can be chosen by heading. What is no page here stands below them. */
export function foundGroup(found: Found[], overview: Overview): Group {
  const isPage = (f: Found) => f.kind === "record" && !f.campaign;
  const others = found.filter((f) => !isPage(f));
  const campaigns = [...new Map(others.flatMap((f) => (f.campaign ? [[f.campaign.id, f.campaign.name] as const] : [])))];
  const kinds = Object.entries(LOOKS) as [keyof typeof LOOKS, Look][];
  const t = texts.filter;
  const more = [
    ...[...kinds.map(([kind, look]) => [kind, look] as const), ["category", { color: "plain", sign: "folder" }] as const].map(([kind, look]) => ({
      id: `kind ${kind}`,
      name: texts.foundKinds[kind],
      look,
      items: others.filter((f) => f.kind === kind && !f.campaign).map(keyOf),
    })),
    ...campaigns.map(([id, name]) => ({ id: `campaign ${id}`, name: texts.inCampaign(name), look: LOOKS.campaign, items: others.filter((f) => f.campaign?.id === id).map(keyOf) })),
  ];
  const first = more.find((m) => m.items.length);
  const pages = found.filter(isPage);
  if (first && pages.length) Object.assign(first, { head: t.notPages });
  return byHeading(overview, pages.map((f) => [keyOf(f), f.id]), more);
}

/** The page of results. */
export function resultsPage(query: string, all: Found[], open: (found: Found) => void, commands: Commands = NONE, filter?: Filter): HTMLElement[] {
  const found = filter ? all.filter((f) => filter.passes(keyOf(f))) : all;
  const list = make("ul", "", "results");
  const add = (some: Found[]) => {
    for (const one of some) {
      const item = make("li");
      item.append(entry(one, open));
      list.append(item);
    }
  };
  add(found.slice(0, AT_FIRST));
  const { only } = commands;
  const page: HTMLElement[] = [make("h1", only ? texts.commands.title : texts.results(query))];
  if (commands.found.length) {
    const box = commandBox(commands.found, commands.run, only ? Infinity : COMMANDS_AT_FIRST);
    if (only) box.querySelector("button:enabled")?.classList.add("chosen");
    page.push(box);
  }
  if (only) return commands.found.length ? page : [...page, make("p", texts.commands.none)];
  if (commands.found.length) page.push(make("h2", texts.commands.inWorld, "in-world"));
  if (found[0]?.missing.length) page.push(make("p", texts.notAllWords, "hint"));
  if (filter && all.length) page.push(filterLine(filter));
  if (found.length) page.push(list);
  else if (all.length) page.push(make("p", texts.filter.nothing));
  else page.push(make("p", texts.nothingFound), make("p", texts.nothingFoundHelp, "hint"));
  const rest = found.slice(AT_FIRST);
  if (rest.length) {
    const more = button(texts.moreResults(rest.length), () => {
      more.remove();
      add(rest);
    }, "more-results");
    page.push(more);
  }
  return page;
}

/** Arrows choose a result while the user stays in the search field. Enter opens the
 * chosen one, or else the first thing of the world. It never runs a command that nobody
 * chose: where there is nothing else, the first Enter only chooses it. `isReady` tells
 * whether the results are those of what is typed now, and `ready` waits for them. */
export function chooseByKeys(input: HTMLInputElement, page: () => HTMLElement, isReady: () => boolean, ready: () => Promise<unknown>) {
  const commands = () => [...page().querySelectorAll<HTMLElement>(".commands [data-command]:enabled")];
  const results = () => [...page().querySelectorAll<HTMLElement>(".results button")];
  const chosen = () => page().querySelector<HTMLElement>(":is(.commands, .results) .chosen");
  const choose = (one: HTMLElement | undefined) => {
    if (!one) return;
    chosen()?.classList.remove("chosen");
    one.classList.add("chosen");
    one.scrollIntoView({ block: "nearest" });
  };
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || !input.value.trim()) return;
    if (event.key === "Enter") {
      event.preventDefault();
      // A key that is held down is one press.
      if (event.repeat) return;
      const now = isReady() ? chosen() : undefined;
      if (now) return now.click();
      void ready().then(() => {
        const [first] = results();
        if (first) first.click();
        else choose(commands()[0]);
      });
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    // Commands stand above, and the way begins below them.
    const [above, below] = [commands(), results()];
    const all = [...above, ...below];
    if (!all.length) return;
    event.preventDefault();
    const now = all.indexOf(chosen()!);
    const start = step > 0 ? (below[0] ?? above[0]) : (above.at(-1) ?? below[0]);
    choose(now < 0 ? start : all[Math.max(0, Math.min(all.length - 1, now + step))]);
  });
}
