// Dates and links that cannot all be true. What is compared is decided in the core; this
// page says it in words, and remembers what the user called right.
import { backend, type Contradiction, type Overview, type WordList } from "./backend";
import { dayText } from "./dates";
import { button, make } from "./dom";
import { lookOf, paint } from "./look";
import { leads } from "./preview";
import { texts } from "./texts";
import { toldDates } from "./told";
import { foundElsewhere } from "./word-finds";

type Options = {
  openList: (list: WordList) => void;
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** Does it, then draws this page anew. */
  change: (work: () => Promise<unknown>) => void;
  /** Takes back the last change. */
  takeBack: () => void;
};

const t = texts.contradicting;

/** What the user called right, on this computer. With its dates, so that it comes back
 * when one of them is changed and it still does not fit. */
const RIGHT = "contradictions that are right";
const key = ({ clash, about, others, dates, years }: Contradiction) =>
  JSON.stringify([clash, about.id, others.map((o) => o.id), dates, years]);
const right = () => new Set<string>(JSON.parse(localStorage.getItem(RIGHT) ?? "[]"));
const keep = (keys: Set<string>) => localStorage.setItem(RIGHT, JSON.stringify([...keys]));

/** More records than this nobody reads at once. */
const SHOWN = 100;

/** Whether those that are right are shown too. */
let withRight = false;

export async function contradictionsPage(options: Options): Promise<HTMLElement[]> {
  const [compared, told, words] = await Promise.all([backend.contradictions(), toldDates(options), foundElsewhere(options.openList)]);
  const known = right();
  const open = compared.found.filter((c) => !known.has(key(c)));
  const settled = compared.found.length - open.length;
  const shown = withRight ? compared.found : open;

  const groups = new Map<string, Contradiction[]>();
  for (const one of shown) groups.set(one.about.id, [...(groups.get(one.about.id) ?? []), one]);
  const list = make("ul", "", "clashes");
  list.append(...[...groups.values()].slice(0, SHOWN).map((group) => card(group, known, options)));

  const { beginnings, ends, events, ages } = compared;
  const content: HTMLElement[] = [
    make("h1", texts.contradictions),
    make("p", open.length ? t.text : t.none),
  ];
  if (!open.length) {
    const examples = make("ul");
    examples.append(...t.examples.map((one) => make("li", one)));
    const why = make("div", "", "why");
    why.append(make("p", t.what), examples);
    content.push(why);
  }
  content.push(make("p", t.compared(beginnings, ends, events, ages), "compared"));
  if (compared.without_fields.length) {
    const offer = make("div", "", "offer");
    offer.id = "date-fields";
    offer.append(
      make("p", t.noFields(compared.without_fields.join(", "))),
      button(t.addFields, () => options.change(() => backend.addDateFields()), "main"),
    );
    content.push(offer);
  }
  content.push(list);
  if (groups.size > SHOWN) content.push(make("p", t.more(groups.size - SHOWN)));
  if (settled) {
    const turn = button(withRight ? t.hideRight : t.showRight(settled), () =>
      options.change(async () => {
        withRight = !withRight;
      }),
    );
    turn.id = "right-ones";
    content.push(turn);
  }
  content.push(...words, ...told);
  return content;
}

/** All that is wrong about one record. */
function card(group: Contradiction[], known: Set<string>, options: Options): HTMLElement {
  const { about } = group[0];
  const item = paint(make("li"), lookOf(about.id));
  const lines = make("ul");
  for (const one of group) {
    const line = make("li");
    const isRight = known.has(key(one));
    const mark = button(isRight ? t.notRight : t.isRight, () =>
      options.change(async () => {
        const all = right();
        if (!all.delete(key(one))) all.add(key(one));
        keep(all);
      }),
    );
    line.classList.toggle("right", isRight);
    line.append(sentence(one, options), mark);
    lines.append(line);
  }
  item.append(leads(about.id, button(about.name, () => options.openRecord(about.id), "about-record")), lines);
  return item;
}

/** The words around the names, which open their records. */
function sentence(one: Contradiction, { overview, openRecord }: Options): HTMLElement {
  const calendar = overview().calendar;
  const dates = one.dates.map(({ from, to, about }) => {
    const days = [from && dayText(from, calendar), to && `${texts.until} ${dayText(to, calendar)}`];
    return (about ? `${texts.about} ` : "") + days.filter(Boolean).join(" ");
  });
  const names = one.others.map((_, i) => `\u0001${i}\u0001`);
  const words = t.say[one.clash]({ names, dates, years: one.years, link: one.link, lives: one.lives });
  const line = make("p");
  // Every second part is the number of a name.
  words.split("\u0001").forEach((part, i) => {
    const record = i % 2 ? one.others[Number(part)] : undefined;
    line.append(record ? leads(record.id, button(record.name, () => openRecord(record.id), "named")) : part);
  });
  return line;
}
