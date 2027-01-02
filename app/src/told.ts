// Dates that the texts tell already, such as an age: they are found in the core, and
// written into the fields only after the user approved them.
import { backend, type Offer, type Overview } from "./backend";
import { whenText } from "./dates";
import { button, labelled, make } from "./dom";
import { lookOf, paint } from "./look";
import { leads } from "./preview";
import { texts } from "./texts";
import { offerUndo, say } from "./undo";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  change: (work: () => Promise<unknown>) => void;
  takeBack: () => void;
};

const t = texts.contradicting.told;
const SHOWN = 100;

/** What the user left out, on this computer. It comes back when the text says something else. */
const LEFT_OUT = "dates left out";
const key = ({ record, fact, passage }: Offer) => JSON.stringify([record.id, fact, passage]);
const leftOut = () => new Set<string>(JSON.parse(localStorage.getItem(LEFT_OUT) ?? "[]"));

/** In which year the ages are true, for each world and campaign where the user said so. */
const YEARS = "years of the ages";
const years = (): Record<string, number> => JSON.parse(localStorage.getItem(YEARS) ?? "{}");

/** Whether what was left out is shown too. */
let withLeftOut = false;
/** What was unticked, until the application closes: the page is drawn anew after each change. */
const unticked = new Set<string>();

export async function toldDates(options: Options): Promise<HTMLElement[]> {
  const place = backend.openPlace()!;
  const { offers: all, year, without_year, in_world } = await backend.told(years()[place] ?? null);
  const out = leftOut();
  const offers = all.filter((o) => !out.has(key(o)));
  const hidden = all.filter((o) => out.has(key(o)));
  const more = in_world ? [make("p", t.inWorld(in_world), "compared")] : [];
  if (!all.length && !without_year) return more;

  const area = make("section", "", "told");
  area.append(make("h2", t.title));
  if (offers.length) area.append(make("p", t.text));
  if (without_year) area.append(make("p", t.noYear(without_year)));
  if (without_year || all.some((o) => o.ages)) area.append(yearOf(place, year, options));

  const on = () => offers.filter((o) => !unticked.has(key(o)));
  const write = button("", () => {
    const approved = on().map((o) => ({ record: o.record.id, fact: o.fact, when: dated(o, year) }));
    options.change(async () => {
      const count = await backend.writeTold(approved);
      const then = await backend.stepsNow();
      // The line stays for a while, and the last change may be another one by then.
      const back = async () =>
        (await backend.stepsNow()) === then ? options.takeBack() : say(t.changedSince);
      offerUndo(t.written(count), () => void back(), t.takeBack);
    });
  }, "main");
  write.id = "write-told";
  const everything = tick(make("span", texts.tickAll), (ticked) => {
    for (const offer of offers) ticked ? unticked.delete(key(offer)) : unticked.add(key(offer));
    count();
  });
  const boxes = new Map<Offer, HTMLInputElement>();
  const count = () => {
    const chosen = on().length;
    for (const [offer, box] of boxes) box.checked = !unticked.has(key(offer));
    everything.box.checked = chosen === offers.length;
    everything.box.indeterminate = chosen > 0 && chosen < offers.length;
    write.textContent = t.write(chosen);
    write.disabled = !chosen;
  };

  const leave = (offer: Offer, leaves: boolean) =>
    options.change(async () => {
      const now = leftOut();
      if (leaves) now.add(key(offer));
      else now.delete(key(offer));
      localStorage.setItem(LEFT_OUT, JSON.stringify([...now]));
    });
  const row = (offer: Offer, left = false) => {
    const item = paint(make("li", "", left ? "right" : ""), lookOf(offer.record.id));
    const { record, fact, lives } = offer;
    if (!left) {
      const { box, label } = tick(make("span"), (ticked) => {
        ticked ? unticked.delete(key(offer)) : unticked.add(key(offer));
        count();
      });
      box.setAttribute("aria-label", record.name);
      boxes.set(offer, box);
      item.append(label);
    }
    const when = offer.when ? ` ${whenText({ ...offer.when, words: "" }, options.overview().calendar)}` : "";
    const says = make("span", "", "says");
    says.append(
      leads(record.id, button(record.name, () => options.openRecord(record.id), "named")),
      make("b", t.facts[fact][Number(lives)] + when),
      make("q", offer.passage),
    );
    if (offer.read_in) says.lastElementChild!.replaceWith(make("span", t.fromEvent(offer.read_in.name), "from"));
    item.append(says, button(left ? texts.contradicting.notRight : t.wrong, () => leave(offer, !left), "quiet"));
    return item;
  };

  const list = make("ul", "", "told-dates");
  // More are drawn when they are asked for. All of them count.
  let drawn = 0;
  const next = button("", () => {
    list.append(...offers.slice(drawn, (drawn += SHOWN)).map((o) => row(o)));
    next.hidden = drawn >= offers.length;
    next.textContent = t.more(offers.length - drawn);
    count();
  }, "more-results");
  next.click();
  if (offers.length) {
    const bar = make("div", "", "replace-bar");
    bar.append(everything.label, make("span", "", "counts"), write);
    area.append(bar, list, next);
  }
  if (hidden.length) {
    const turn = button(withLeftOut ? t.hideWrong : t.showWrong(hidden.length), () =>
      options.change(async () => {
        withLeftOut = !withLeftOut;
      }),
    );
    turn.id = "left-out";
    area.append(turn);
    if (withLeftOut) {
      const gone = make("ul", "", "told-dates");
      gone.append(...hidden.map((o) => row(o, true)));
      area.append(gone);
    }
  }
  area.append(...more);
  return [area];
}

/** The date as it is written, with what it was counted from, so that the page tells it later. */
function dated({ when, ages }: Offer, year: number | null) {
  return when && ages && year !== null ? { ...when, words: t.oldIn(ages, year) } : when;
}

function yearOf(place: string, year: number | null, options: Options): HTMLElement {
  const input = make("input");
  input.type = "number";
  input.step = "1";
  input.id = "year-of-ages";
  input.value = year?.toString() ?? "";
  input.onchange = () => {
    const all = years();
    if (input.value) all[place] = Math.round(Number(input.value));
    else delete all[place];
    localStorage.setItem(YEARS, JSON.stringify(all));
    options.change(async () => {});
  };
  const label = labelled(t.year, input);
  label.className = "year-of-ages";
  return label;
}

function tick(text: HTMLElement, turned: (on: boolean) => void) {
  const box = make("input");
  box.type = "checkbox";
  box.onchange = () => turned(box.checked);
  const label = make("label", "", "tick");
  label.append(box, text);
  return { box, label };
}
