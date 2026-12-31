// Draws the texts of the guide, and searches them. The signs that they are written
// with are explained in `text.ts`.
import { button, make } from "../dom";
import { isMac } from "../steps";
import { texts } from "../texts";
import type { Target } from "./targets";
import { GUIDE, type Topic } from "./text";

export const TOPICS = GUIDE.flatMap((g) => g.topics);
export const topicOf = (id: string) => TOPICS.find((t) => t.id === id);

const pictures = import.meta.glob<string>("./pictures/*.webp", { eager: true, query: "?url", import: "default" });
export const pictureUrl = (name: string): string | undefined => pictures[`./pictures/${name}.webp`];

export type Leads = {
  /** `topic#Heading`, or only the topic. */
  open: (where: string) => void;
  show: (target: Target) => void;
  enlarge: (url: string, caption: string) => void;
};

/** As they are written on the keys of this system. */
const MAC: Record<string, string> = { Ctrl: "⌘", Shift: "⇧", Alt: "⌥" };
const onMac: Record<string, string> = { "Alt+←": "⌘+[" };

function keys(of: string): HTMLElement {
  const together = make("span", "", "keys");
  const written = (isMac && onMac[of]) || of;
  // A plus or minus can be a key itself.
  const parts = written.split(/(?<=[^+])\+(?=.)/);
  together.append(...parts.map((key) => make("kbd", isMac ? (MAC[key] ?? key) : key)));
  return together;
}

const INLINE = /\*\*(.+?)\*\*|`(.+?)`|\[(.+?)\]\((.+?)\)/g;

function inline(text: string, to: Leads): (Node | string)[] {
  const parts: (Node | string)[] = [];
  let end = 0;
  for (const found of text.matchAll(INLINE)) {
    const [all, name, key, words, where] = found;
    parts.push(text.slice(end, found.index));
    end = found.index + all.length;
    if (name) parts.push(make("b", name));
    else if (key) parts.push(keys(key));
    else if (words === "show") {
      const shows = button(texts.helping.showMe, () => to.show(where as Target), "show-me");
      shows.dataset.target = where;
      parts.push(shows);
    } else {
      const leads = button(words, () => to.open(where), "leads");
      leads.dataset.to = where;
      parts.push(leads);
    }
  }
  parts.push(text.slice(end));
  return parts;
}

const line = <K extends keyof HTMLElementTagNameMap>(tag: K, text: string, to: Leads, className = "") => {
  const element = make(tag, "", className);
  element.append(...inline(text, to));
  return element;
};

/** Everything below the title of a topic. */
export function draw(topic: Topic, to: Leads): HTMLElement[] {
  const parts: HTMLElement[] = [];
  for (const text of topic.text.trim().split("\n")) {
    const [, sign, rest] = /^(## |! |> |- |\d+\. )?(.*)$/.exec(text)!;
    if (!rest) continue;
    if (!sign) parts.push(line("p", rest, to));
    else if (sign === "## ") {
      const heading = make("h3", rest);
      heading.tabIndex = -1;
      parts.push(heading);
    } else if (sign === "> ") parts.push(line("p", rest, to, "hint"));
    else if (sign === "! ") {
      const [name, caption] = rest.split(" | ");
      const url = pictureUrl(name) ?? "";
      const image = make("img");
      image.src = url;
      image.alt = caption;
      const figure = make("figure");
      const opens = button("", () => to.enlarge(url, caption));
      opens.append(image);
      figure.append(opens, make("figcaption", caption));
      parts.push(figure);
    } else {
      const tag = sign === "- " ? "ul" : "ol";
      let list = parts.at(-1);
      if (list?.localName !== tag) parts.push((list = make(tag)));
      list.append(line("li", rest, to));
    }
  }
  return parts;
}

// ---- searching --------------------------------------------------------------------------

/** Without what only the drawing needs. */
const plainly = (text: string) =>
  text
    .replace(/\[show\]\(.+?\)/g, "")
    .replace(/^(## |! \S+ \| |> |- |\d+\. )/gm, "")
    .replace(/\*\*|`/g, "")
    .replace(/\[(.+?)\]\(.+?\)/g, "$1");
const letters = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ı", "i");

/** A part of a topic, from one heading to the next. */
export type Hit = { topic: Topic; heading: string; text: string };

const parts: (Hit & { title: string; words: string; body: string })[] = TOPICS.flatMap((topic) =>
  `\n${topic.text}`.split("\n## ").flatMap((part, i) => {
    const [first, ...rest] = part.trim().split("\n");
    const [heading, body] = i ? [first, rest.join("\n")] : ["", part];
    const text = plainly(body).replace(/\s+/g, " ").trim();
    if (!text && !heading) return [];
    return [{ topic, heading, text, title: letters(topic.title), words: letters(topic.words), body: letters(text) }];
  }),
);

/** Words that every question has. */
const EMPTY = new Set("a an and are at can cannot do does how i in is it my of on or the to what where why with".split(" "));
/** "linking" and "links" are looked for as "link". */
const stem = (word: string) => (word.length > 4 ? word.replace(/(ing|ed|es|s)$/, "") : word);
const starts = (text: string, word: string) => ` ${text.replace(/[^\p{L}\p{N}]+/gu, " ")}`.includes(` ${word}`);

/** The parts that have the most of the words, the best ones first. */
export function search(query: string): Hit[] {
  const all = letters(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const meant = all.filter((w) => !EMPTY.has(w));
  const wanted = [...new Set((meant.length ? meant : all).map(stem))];
  if (!wanted.length) return [];
  const rated = parts.map((part) => {
    const heading = letters(part.heading);
    let points = 0;
    let found = 0;
    for (const word of wanted) {
      const now =
        (starts(heading, word) ? 8 : 0) +
        (starts(part.title, word) ? 5 : 0) +
        (starts(part.body, word) ? 3 : 0) +
        (starts(part.words, word) ? 2 : 0);
      if (now) found++;
      points += now;
    }
    return { part, found, points };
  });
  const most = Math.max(...rated.map((r) => r.found));
  if (!most) return [];
  return rated
    .filter((r) => r.found === most)
    .sort((a, z) => z.points - a.points)
    .slice(0, 12)
    .map((r) => r.part);
}
