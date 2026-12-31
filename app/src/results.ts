// What the search found, as a list from which one is chosen with the mouse or the
// keyboard. It only shows the list; opening something is done by the window.
import { type Found } from "./backend";
import { carries } from "./carry";
import { button, make } from "./dom";
import { plainText } from "./history";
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
    carries(element, () => ({ records: [{ id: found.id, name }] }));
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

/** The page of results. `screens` are parts of the application that are called so. */
export function resultsPage(
  query: string,
  found: Found[],
  open: (found: Found) => void,
  screens: HTMLElement[] = [],
): HTMLElement[] {
  const list = make("ul", "", "results");
  const add = (some: Found[]) => {
    for (const one of some) {
      const item = make("li");
      item.append(entry(one, open));
      list.append(item);
    }
  };
  add(found.slice(0, AT_FIRST));
  const page: HTMLElement[] = [make("h1", texts.results(query))];
  if (screens.length) {
    const row = make("div", "", "screens");
    row.append(...screens);
    page.push(row);
  }
  if (found[0]?.missing.length) page.push(make("p", texts.notAllWords, "hint"));
  if (found.length) page.push(list);
  else if (!screens.length) page.push(make("p", texts.nothingFound), make("p", texts.nothingFoundHelp, "hint"));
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

/** Arrows choose a result while the user stays in the search field, and Enter opens
 * the chosen one, or the first. `ready` waits until the results are those of what
 * is typed now. */
export function chooseByKeys(input: HTMLInputElement, page: () => HTMLElement, ready: () => Promise<unknown>) {
  const entries = () => [...page().querySelectorAll<HTMLElement>(".screens button, .results button")];
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || !input.value.trim()) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === "Enter") {
      event.preventDefault();
      void ready().then(() => {
        const all = entries();
        const first = page().querySelector<HTMLElement>(".results button") ?? all[0];
        (all.find((e) => e.classList.contains("chosen")) ?? first)?.click();
      });
    } else if (step) {
      const all = entries();
      if (!all.length) return;
      event.preventDefault();
      const now = all.findIndex((e) => e.classList.contains("chosen"));
      const next = Math.max(0, Math.min(all.length - 1, now + step));
      all[now]?.classList.remove("chosen");
      all[next].classList.add("chosen");
      all[next].scrollIntoView({ block: "nearest" });
    }
  });
}
