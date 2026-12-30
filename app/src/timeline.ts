// The timeline, the date of a record on its page, and the calendar.
import { backend, type Calendar, type Overview, type Page, type Progress, type Timeline, type When } from "./backend";
import { dateInput, dayNumber, dayText, isWhole, modulo, NO_DATE, weekdayOf, whenText, type Day } from "./dates";
import { $, ask, bin, button, labelled, make, withIcon } from "./dom";
import type { FieldsOptions } from "./fields";
import { detailsMark, eye } from "./marks";
import { leads } from "./preview";
import { texts } from "./texts";
import { deleteWithUndo } from "./undo";

/** What can be said about when something happened. */
function whenInputs(when: When, calendar: Calendar) {
  const from = dateInput(texts.from, when.from, calendar);
  const to = dateInput(texts.to, when.to, calendar);
  const about = make("input");
  about.type = "checkbox";
  about.checked = when.certainty === "estimated";
  const words = make("input");
  words.value = when.words;
  words.placeholder = texts.whenWordsExample;
  const elements = [
    labelled(texts.from, from.element),
    labelled(texts.to, to.element),
    labelled(texts.estimated, about),
    labelled(texts.whenWords, words),
  ];
  const read = (): When => {
    const dates = { from: from.read(), to: to.read() };
    const known = dates.from || dates.to;
    const certainty = !known ? "unknown" : about.checked ? "estimated" : "exact";
    return { ...when, ...dates, certainty, words: words.value.trim() };
  };
  return { elements, read };
}

// ---- on the page of a record -----------------------------------------------------

export function eventLine(page: Page, options: FieldsOptions): HTMLElement {
  const area = make("div", "", "field event");
  area.dataset.field = "event";
  const title = make("h2", texts.onTimeline);
  const { event } = page;
  if (!event) {
    const create = () => options.change(() => backend.saveEvent(page.id, null, NO_DATE, "happened"));
    const add = withIcon(button("", create), "timeline", texts.addDate);
    add.id = "add-date";
    area.append(title, add);
    return area;
  }
  const inputs = whenInputs(event.when, options.overview().calendar);
  const state = make("select");
  const states = Object.entries(texts.progress) as [Progress, string][];
  state.append(...states.map(([value, text]) => new Option(text, value, false, value === event.progress)));
  const lines = make("div", "", "when");
  lines.append(...inputs.elements, labelled(texts.eventState, state));
  // Saved without opening the page anew, so that the next part can be typed.
  lines.onchange = () => {
    const [when, progress] = [inputs.read(), state.value as Progress];
    const saving = backend.saveEvent(page.id, event.id, when, progress);
    const saved = saving.then(() => {
      Object.assign(event, { when, progress });
      options.dated();
    });
    options.keep(saved);
  };
  const aside = make("div", "", "aside");
  aside.append(
    detailsMark(texts.onTimeline, event, options, "truth"),
    eye(texts.onTimeline, event.open, (open) => options.change(() => backend.setOpen(event.id, open))),
    button(texts.removeDate, () => options.change(() => backend.removeEvent(event.id))),
  );
  lines.append(aside);
  area.append(title, lines);
  return area;
}

// ---- the timeline ---------------------------------------------------------------------

/** Runs a change, then draws this page anew. */
type Change = (work: () => Promise<unknown>) => void;
type Row = Timeline["events"][number];

/** Events that only the user can order have the same key. */
const key = ({ when }: Row) => {
  const date = when.from ?? when.to;
  return date ? [date.year, date.month ?? 0, date.day ?? 0].join() : "";
};

export async function timelinePage(
  overview: Overview,
  open: (record: string) => void,
  change: Change,
): Promise<HTMLElement[]> {
  const { events, outside } = await backend.timeline();
  const buttons = make("div", "", "buttons");
  buttons.append(button(texts.newEvent, () => newEvent(overview, change), "main"));
  // The calendar belongs to the world.
  if (!overview.campaign) buttons.append(button(texts.calendar, () => editCalendar(backend.openPlace()!, overview, overview.today?.date, change)));
  const lost = outside.length ? [make("p", texts.outsideCalendar, "message")] : [];
  lost[0]?.append(...outside.map((r) => leads(r.id, button(r.name, () => open(r.id)))));
  const list = make("ol", "", "timeline");
  let heading: string | undefined;
  events.forEach((event, i) => {
    const year = (event.when.from ?? event.when.to)?.year;
    const group = year === undefined ? texts.withoutDate : texts.inYear(year);
    if (group !== heading) list.append(make("h2", group));
    heading = group;
    const item = make("li", "", event.progress);
    const name = leads(event.record, button(event.name, () => open(event.record), "name"));
    const said = [whenText(event.when, overview.calendar), event.progress !== "happened" && texts.progress[event.progress]];
    const what = make("div");
    what.append(name, make("small", said.filter(Boolean).join(", ")));
    item.append(what);
    const same = (other: Row | undefined) => !!other && key(other) === key(event);
    const [before, after] = [events[i - 1], events[i + 1]];
    if (same(before) || same(after)) {
      const move = (sign: string, label: string, possible: boolean, to: () => string | null) => {
        const element = button(sign, () => change(() => backend.moveEvent(event.id, to())));
        element.setAttribute("aria-label", `${label}: ${event.name}`);
        element.disabled = !possible;
        return element;
      };
      const first = events[i - 2];
      item.append(
        move("↑", texts.moveUp, same(before), () => (same(first) ? first.id : null)),
        move("↓", texts.moveDown, same(after), () => after.id),
      );
    }
    item.append(
      bin(texts.removeDateOf(event.name), () =>
        deleteWithUndo(event.id, texts.dateRemoved(event.name), () => backend.removeEvent(event.id), change),
      ),
    );
    list.append(item);
  });
  return [
    make("h1", texts.timeline),
    ...(events.length ? [] : [make("p", texts.noEvents)]),
    buttons,
    ...lost,
    list,
  ];
}

function newEvent(overview: Overview, change: Change) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = make("input");
  const inputs = whenInputs(NO_DATE, overview.calendar);
  const form = make("form");
  form.append(
    labelled(texts.eventName, name),
    ...inputs.elements,
    make("button", texts.add, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  // What depends on the year is opened when there is one.
  form.onchange = () => void inputs.read();
  form.oninput = () => void inputs.read();
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!name.value.trim()) return name.focus();
    dialog.close();
    change(() => backend.addEvent(name.value, inputs.read()));
  };
  ask(texts.newEvent, "", [form]);
  name.focus();
}

// ---- the calendar --------------------------------------------------------------------

/** `known` is a day whose weekday the user may know. */
export function editCalendar(world: string, { calendar, week }: Pick<Overview, "calendar" | "week">, known: Day | undefined, change: Change) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form", "", "calendar");
  const rows = make("ol");
  const row = (name: string, days: number) => {
    const item = make("li");
    const [month, length] = [make("input"), make("input")];
    month.value = name;
    month.required = true;
    month.setAttribute("aria-label", texts.monthName);
    length.type = "number";
    length.min = "1";
    length.max = "1000";
    length.required = true;
    length.value = String(days);
    length.setAttribute("aria-label", texts.daysIn);
    item.append(month, length, bin(texts.deleteThis(name || texts.monthName), () => item.remove()));
    return item;
  };
  rows.append(...calendar.map((m) => row(m.name, m.days)));
  // ---- the weekdays
  const at: Day = known && isWhole(known, calendar) ? known : { year: 1, month: 1, day: 1 };
  const days = make("ol", "", "weekdays");
  const falls = make("select");
  const dayNames = () => [...days.querySelectorAll("input")].map((input) => input.value.trim());
  /** Whoever renames or adds one still means the same place in the week. */
  const drawFalls = (now = Math.max(0, falls.selectedIndex)) => {
    const names = dayNames();
    falls.replaceChildren(...names.map((name, i) => new Option(name || "…", String(i), false, i === Math.min(now, names.length - 1))));
    question.hidden = !names.length;
  };
  const weekday = (name: string) => {
    const item = make("li");
    const input = make("input");
    input.value = name;
    input.required = true;
    input.setAttribute("aria-label", texts.weekdayName);
    input.oninput = () => drawFalls();
    const remove = bin(texts.deleteThis(name || texts.weekdayName), () => {
      item.remove();
      drawFalls();
    });
    item.append(input, remove);
    return item;
  };
  const question = labelled(texts.fallsOn(dayText(at, calendar)), falls);
  days.append(...week.days.map(weekday));
  drawFalls(Math.max(0, week.days.indexOf(weekdayOf(at, calendar, week) ?? "")));

  form.append(
    make("h3", texts.months),
    rows,
    button(texts.addMonth, () => {
      const item = row("", 30);
      rows.append(item);
      item.querySelector("input")!.focus();
    }),
    make("h3", texts.weekdays),
    days,
    button(texts.addWeekday, () => {
      const item = weekday("");
      days.append(item);
      drawFalls();
      item.querySelector("input")!.focus();
    }),
    question,
    make("button", texts.saveField, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const months = [...rows.querySelectorAll("li")].map((item) => {
      const [name, days] = item.querySelectorAll("input");
      return { name: name.value.trim(), days: Number(days.value) };
    });
    dialog.close();
    const names = dayNames();
    // In the new months the day may not exist, and then only its place in the year counts.
    const first = names.length ? modulo(falls.selectedIndex - dayNumber(at, months), names.length) : 0;
    change(() => backend.setCalendar(world, months, { days: names, first }));
  };
  ask(texts.calendar, texts.calendarText, [form]);
}
