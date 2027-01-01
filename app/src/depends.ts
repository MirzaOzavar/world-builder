// What is touched when a record is gone, such as when a person dies: the page that
// "What depends on this?" opens. It only shows, and changes nothing.
import { backend, type Depends, type Overview, type Touched } from "./backend";
import { dayText, whenText } from "./dates";
import { button, make } from "./dom";
import { icon, lookOf, paint, topic, type Look, type Sign } from "./look";
import { leads } from "./preview";
import { excerpt } from "./results";
import { texts } from "./texts";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  openStep: (session: string, step: string | null) => void;
  openCombat: (id: string) => void;
};

/** One line. What stands at its right end is a warning if `gone` is set. */
type Line = { name: string; look: Look; end?: string; gone?: boolean; below?: (string | Node)[]; record?: string; open: () => void };

const words = texts.depends;
/** More names than these are told when they are asked for. */
const NAMES = 24;
const MEMBERS = 6;
/** The first parts of a list, and a button for the rest. */
function some(elements: HTMLElement[], most: number, into: HTMLElement): HTMLElement {
  into.append(...elements.slice(0, most));
  const rest = elements.slice(most);
  if (rest.length) {
    const more = button(words.more(rest.length), () => more.replaceWith(...rest), "more");
    into.append(more);
  }
  return into;
}

function line({ name, look, end, gone, below, record, open }: Line): HTMLElement {
  const element = paint(button("", open), look);
  if (record) leads(record, element);
  element.append(icon(look.sign), make("strong", name));
  if (end) element.append(make("span", end, gone ? "end gone" : "end"));
  if (below?.length) {
    const text = make("span", "", "below");
    text.append(...below);
    element.append(text);
  }
  const item = make("li");
  item.append(element);
  return item;
}

function group(name: string, title: string, look: Look, count: number, content: HTMLElement, note = ""): HTMLElement[] {
  if (!count) return [];
  const section = paint(make("section"), look);
  section.dataset.group = name;
  const head = make("h2");
  head.append(icon(look.sign), make("span", title), make("small", String(count)));
  if (note) head.append(make("em", note));
  section.append(head, content);
  return [section];
}

/** Names in a text, one after the other. */
const listed = (people: Touched[]) => {
  const names = people.slice(0, MEMBERS).flatMap((p, i) => [...(i ? [", "] : []), make("b", p.name)]);
  return people.length > MEMBERS ? [...names, ` ${words.more(people.length - MEMBERS)}`] : names;
};

const quoted = (text: string, name: string) => {
  const part = excerpt(text, [name]);
  return part ? [`“${part}”`] : [];
};

export async function dependsPage(record: string, options: Options): Promise<HTMLElement[]> {
  const { records, templates, calendar } = options.overview();
  const row = records.find((r) => r.id === record);
  if (!row) return [make("p", texts.recordGone)];
  const found: Depends = await backend.dependsOn(record);
  const { name } = row;
  const list = (lines: Line[]) => {
    const element = make("ul");
    element.append(...lines.map(line));
    return element;
  };
  const of = ({ record, name }: Touched) => ({ name, record, look: lookOf(record), open: () => options.openRecord(record) });
  const tag = ({ record, name }: Touched, label = "") => {
    const element = paint(leads(record, button("", () => options.openRecord(record))), lookOf(record));
    element.append(icon(lookOf(record).sign), ...(label ? [make("small", label)] : []), make("b", name));
    return element;
  };
  const tags = (all: HTMLElement[]) => some(all, NAMES, make("div", "", "tags"));
  const look = (color: string, sign: Sign): Look => ({ color, sign });

  const plans = [
    ...found.plans.map((p): Line => ({
      name: p.name,
      look: look("session", "list"),
      end: words.notPlayed(p.number),
      below: [
        ...(p.under ? [`${words.under} `, make("b", p.under), ". "] : []),
        ...(p.alone ? [words.alone] : []),
      ],
      open: () => options.openStep(p.session, p.step),
    })),
    ...found.fights.map(([id, fight]): Line => ({
      name: fight,
      look: look("war", "swords"),
      end: words.notOver,
      below: [make("b", name), ` ${words.fights}`],
      open: () => options.openCombat(id),
    })),
  ];
  const next = found.plans[0]?.number;
  const isPlace = (lost: string) => ["headquarters", "place", "whole"].includes(lost);
  const without = (wanted: boolean) =>
    found.without.filter((w) => isPlace(w.lost) === wanted).map((w): Line => ({
      ...of(w),
      end: words.lost[w.lost],
      gone: true,
      below: w.members.length
        ? [`${w.lost === "headquarters" ? words.membersHere : words.otherMembers}: `, ...listed(w.members)]
        : w.lost === "ruler" ? [words.nobodyElse] : [],
    }));
  const [heads, places] = [without(false), without(true)];
  const owned = found.without.filter((w) => w.lost === "owner").length;
  const headsTitle = !owned ? words.leaderless : owned === heads.length ? words.ownerless : words.leaderOrOwner;
  const secrets = found.secrets.map((s): Line => ({
    ...of(s),
    name: s.title || s.name,
    end: s.here ? words.onlyHere : words.onPage(s.name),
    gone: s.here,
    below: quoted(s.text, name),
  }));
  const quests = found.quests.map((q): Line => ({ ...of(q), end: q.label || words.names(name), below: quoted(q.text, name) }));
  const coming = found.coming.map((c): Line => {
    const day = c.when.from ? dayText(c.when.from, calendar) : whenText(c.when, calendar);
    return { ...of(c), end: c.days === 0 ? words.today : c.days === null ? day : `${words.inDays(c.days)}, ${day}` };
  });
  const people = (name: "residents" | "members" | "worshippers") =>
    group(name, words[name], look("people", "people"), found[name].length, tags(found[name].map((p) => tag(p))));

  const groups = [
    ...group("plans", words.plans, look("session", "list"), plans.length, list(plans), next ? words.next(next) : ""),
    ...group("heads", headsTitle, look("attention", "crown"), heads.length, list(heads)),
    ...group("places", words.placeless, look("attention", "settlement"), places.length, list(places)),
    ...people("residents"),
    ...people("members"),
    ...people("worshippers"),
    ...group("secrets", words.secrets, look("faith", "key"), secrets.length, list(secrets)),
    ...group("quests", words.quests, look("nation", "flag"), quests.length, list(quests)),
    ...group("coming", words.coming, look("event", "clock"), coming.length, list(coming)),
    ...group("close", words.close, look("people", "people"), found.close.length, tags(found.close.map((t) => tag(t, t.label)))),
  ];
  if (found.others.length) {
    const others = make("details");
    others.dataset.group = "others";
    others.append(make("summary", words.others(found.others.length)), tags(found.others.map((t) => tag(t, t.label))));
    groups.push(others);
  }

  const template = templates.find((t) => t.id === row.template)?.key ?? "";
  const body = paint(make("div", "", "depends"), lookOf(record));
  const kicker = make("p", "", "kicker");
  kicker.append(icon("depends"), make("span", words.title));
  const title = make("h1");
  title.append(leads(record, button(name, () => options.openRecord(record))));
  title.style.color = topic(lookOf(record));
  body.append(kicker, title, make("p", groups.length ? words.about(words.kinds[template] ?? words.kinds.other) : words.nothing, "hint"), ...groups);
  return [body];
}
