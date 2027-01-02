// Which day it is in the story: a box that is always seen on the map, and the month
// behind it, where another day is chosen. A world and each campaign have their own.
import { backend, type Hour, type Near, type Overview, type Passed, type Timeline, type Today, type When } from "./backend";
import { dateOf, dayNumber, dayText, isWhole, weekdayOf, type Day } from "./dates";
import { $, ask, button, make, withIcon } from "./dom";
import { icon, type Sign } from "./look";
import { texts } from "./texts";
import { editCalendar } from "./timeline";
import { setting } from "./settings";
import { offerUndo } from "./undo";

type Told = Pick<Overview, "calendar" | "week" | "today" | "near">;
type Window = {
  /** Nothing before a world is open. */
  overview: () => Overview | undefined;
  /** The world that is open, or that of the campaign. */
  world: () => string;
  open: (record: string) => void;
  /** Reads everything again. */
  refresh: () => Promise<void>;
  run: (work: Promise<unknown>) => void;
};

const HOURS: [Hour, Sign][] = [["morning", "sunrise"], ["day", "sun"], ["evening", "sunset"], ["night", "moon"]];
/** More of what is near does not fit under the date. */
const MOST_NEAR = 3;
/** So many planned events are named before the days pass. */
const MOST_COMING = 5;
/** About 2700 years like ours. */
const MOST_DAYS = 999_999;
/** A row of a month without weekdays. */
const NO_WEEK = 10;

/** Such as "Tuesday, 2 Bloom 259". */
export const dayInWords = (date: Day, { calendar, week }: Pick<Told, "calendar" | "week">) =>
  [weekdayOf(date, calendar, week), dayText(date, calendar)].filter(Boolean).join(", ");

/** The weekday above the date, so that both have room. */
function inTwoLines(date: Day, { calendar, week }: Told): HTMLElement[] {
  const weekday = weekdayOf(date, calendar, week);
  return [...(weekday ? [make("span", weekday)] : []), make("strong", dayText(date, calendar))];
}

/** What is on the timeline today and soon. */
function nearLines(near: Near[], open: (record: string) => void): HTMLElement[] {
  const lines = near.slice(0, MOST_NEAR).map(({ record, name, days }) => {
    const line = button("", () => open(record), days ? "near" : "near now");
    line.append(make("span", texts.inDays(days)), make("strong", name));
    line.title = `${texts.inDays(days)} ${name}`;
    return line;
  });
  const more = near.length - lines.length;
  return more > 0 ? [...lines, make("small", texts.moreNear(more))] : lines;
}

/** For the players: the same without anything to change. */
export function todayForPlayers(told: Told, open: (record: string) => void): HTMLElement | undefined {
  const { today } = told;
  if (!today) return;
  const box = make("div", "", "today");
  const head = make("div", "", "date-now");
  const hour = HOURS.find(([hour]) => hour === today.hour);
  if (hour) {
    const sign = make("span", "", "hour");
    sign.append(icon(hour[1]));
    sign.title = texts.hours[hour[0]];
    head.append(sign);
  }
  const day = make("div", "", "day-now");
  day.append(...inTwoLines(today.date, told));
  head.append(day);
  box.append(head, ...nearLines(told.near, open));
  return box;
}

export class TodayBox {
  constructor(
    private readonly box: HTMLElement,
    /** Shown where the box has no room. */
    private readonly small: HTMLElement,
    private readonly window: Window,
  ) {
    box.classList.add("today");
    small.onclick = () => this.choose();
  }

  /** In words, if a day is known. */
  get text(): string | undefined {
    const now = this.window.overview();
    return now?.today ? dayInWords(now.today.date, now) : undefined;
  }

  draw() {
    const now = this.window.overview();
    const { box, small } = this;
    box.hidden = !now;
    small.hidden = !now?.today;
    if (!now) return;
    const { today } = now;
    box.classList.toggle("unknown", !today);
    if (!today) {
      const ask = withIcon(button("", () => this.choose(), "ask-day"), "calendar", texts.setToday);
      ask.title = texts.setTodayHelp;
      return box.replaceChildren(ask);
    }
    withIcon(small, "calendar", dayText(today.date, now.calendar));
    small.title = `${this.text}. ${texts.openMonth}`;
    const step = (days: 1 | -1) => {
      const one = button("", () => this.pass(days), "step");
      one.append(icon(days > 0 ? "forward" : "back"));
      one.title = days > 0 ? texts.dayOn : texts.dayBack;
      one.setAttribute("aria-label", one.title);
      return one;
    };
    const day = button("", () => this.choose(), "day-now");
    day.append(...inTwoLines(today.date, now));
    day.title = texts.openMonth;
    const head = make("div", "", "date-now");
    head.append(step(-1), day, step(1));
    const hours = make("div", "", "hours");
    hours.setAttribute("role", "group");
    hours.setAttribute("aria-label", texts.timeOfDay);
    for (const [hour, sign] of HOURS) {
      const chosen = today.hour === hour;
      // Another click takes it away again.
      const one = button("", () => this.set({ ...today, hour: chosen ? null : hour }), "hour");
      one.append(icon(sign));
      one.dataset.hour = hour;
      one.title = texts.hours[hour];
      one.setAttribute("aria-label", one.title);
      one.setAttribute("aria-pressed", String(chosen));
      hours.append(one);
    }
    box.replaceChildren(head, hours, ...nearLines(now.near, this.window.open));
  }

  // ---- changing it -------------------------------------------------------------------------

  private pass(days: number) {
    this.change(backend.passDays(days, setting("tellDays") === "on"));
  }
  private set(to: Today | null) {
    this.change(backend.setToday(to, setting("tellDays") === "on"));
  }
  private change(work: Promise<Passed>) {
    const { run, refresh } = this.window;
    const all = async () => {
      const passed = await work;
      const { before, came } = passed;
      await refresh();
      // The hour is seen, and changed back with one click.
      const now = this.window.overview()?.today;
      if (before && now && JSON.stringify(before.date) === JSON.stringify(now.date)) return;
      const { text } = this;
      const says = [text ? texts.todayIs(text) : texts.todayRemoved, ...(came.length ? [texts.haveHappened(came.length)] : [])];
      offerUndo(says.join(" "), () => run(backend.dayBack(passed).then(refresh)));
    };
    run(all());
  }

  // ---- the month ---------------------------------------------------------------------------------

  /** Opens the month of today, or the one where the story seems to be. */
  choose() {
    const open = async () => {
      const [now, timeline] = [this.window.overview(), await backend.timeline()];
      if (now) this.month(now, timeline.events);
    };
    this.window.run(open());
  }

  private month(now: Overview, events: Timeline["events"]) {
    const { calendar, week, today } = now;
    const dialog = $<HTMLDialogElement>("ask");
    const fits = (d: Day | null): d is Whole => !!d && isWhole(d, calendar);
    const number = (d: Whole) => dayNumber(d, calendar);
    const latest = events.filter((e) => e.progress === "happened" && fits(e.when.from)).at(-1)?.when.from as Whole | undefined;
    let chosen: Whole | undefined = today && fits(today.date) ? today.date : undefined;
    let { year, month } = chosen ?? latest ?? { year: today?.date.year ?? 1, month: 1 };

    const name = make("select");
    name.setAttribute("aria-label", texts.month);
    name.append(...calendar.map((m, i) => new Option(m.name, String(i + 1))));
    const years = make("input");
    Object.assign(years, { type: "number", step: "1", required: true });
    years.setAttribute("aria-label", texts.year);
    const go = (by: 1 | -1) => () => {
      month += by;
      if (month < 1 || month > calendar.length) {
        year += by;
        month = by > 0 ? 1 : calendar.length;
      }
      draw();
    };
    const turn = (by: 1 | -1) => {
      const one = button("", go(by), "step");
      one.append(icon(by > 0 ? "forward" : "back"));
      one.title = by > 0 ? texts.nextMonth : texts.monthBefore;
      one.setAttribute("aria-label", one.title);
      return one;
    };
    name.onchange = () => {
      month = Number(name.value);
      draw();
    };
    years.onchange = () => {
      if (Number.isSafeInteger(years.valueAsNumber)) year = years.valueAsNumber;
      draw();
    };
    const head = make("div", "", "month-head");
    head.append(turn(-1), name, years, turn(1));

    /** Those on a day, as far as their dates tell the day. */
    const on = (day: Whole) =>
      events.filter(({ when }) => {
        const [from, to] = [when.from ?? when.to, when.to ?? when.from];
        return fits(from) && (fits(to) ? number(from) <= number(day) && number(day) <= number(to) : same(from, day));
      });
    const grid = make("div", "", "days");
    const below = make("div", "", "of-day");
    const take = button(texts.makeToday, () => use(), "main");
    const use = () => {
      if (!chosen) return;
      dialog.close();
      this.set({ date: chosen, hour: today?.hour ?? null });
    };

    const drawDays = () => {
      const across = week.days.length || NO_WEEK;
      grid.style.setProperty("--across", String(across));
      const first = week.days.length ? week.days.indexOf(weekdayOf({ year, month, day: 1 }, calendar, week)!) : 0;
      const names = week.days.map((day) => {
        const one = make("span", short(day), "weekday");
        one.title = day;
        return one;
      });
      const days = Array.from({ length: calendar[month - 1].days }, (_, i) => {
        const day: Whole = { year, month, day: i + 1 };
        const what = on(day);
        const one = button(String(i + 1), () => {
          chosen = day;
          drawDays();
          drawDay();
        });
        one.ondblclick = use;
        one.classList.toggle("has-events", !!what.length);
        one.title = [dayInWords(day, now), ...what.map((e) => e.name)].join("\n");
        if (today && same(today.date, day)) one.setAttribute("aria-current", "date");
        one.setAttribute("aria-pressed", String(!!chosen && same(chosen, day)));
        if (!i) one.style.gridColumnStart = String(first + 1);
        return one;
      });
      // A double-click needs both clicks on the same element.
      const old = [...grid.querySelectorAll("button")];
      if (grid.dataset.month === `${year} ${month}` && old.length === days.length) {
        days.forEach((day, i) => old[i].setAttribute("aria-pressed", day.getAttribute("aria-pressed")!));
        return;
      }
      grid.dataset.month = `${year} ${month}`;
      grid.replaceChildren(...names, ...days);
    };
    const drawDay = () => {
      take.disabled = !chosen || (!!today && same(today.date, chosen));
      if (!chosen) return below.replaceChildren(make("small", texts.chooseDay));
      const found = on(chosen);
      const list = found.map((e) => {
        const one = button(e.name, () => {
          dialog.close();
          this.window.open(e.record);
        }, "near");
        return one;
      });
      below.replaceChildren(make("strong", dayInWords(chosen, now)), ...(list.length ? list : [make("small", texts.nothingThatDay)]));
    };
    const draw = () => {
      name.value = String(month);
      years.value = String(year);
      drawDays();
      drawDay();
    };

    const actions = make("div", "", "actions");
    const names = button(texts.monthsAndWeekdays, () =>
      editCalendar(this.window.world(), now, chosen, (work) => this.window.run(work().then(this.window.refresh))),
    );
    const forget = button(texts.noToday, () => {
      dialog.close();
      this.set(null);
    });
    forget.hidden = !today;
    actions.append(names, forget, button(texts.cancel, () => dialog.close()), take);
    const area = make("div", "", "month");
    const advance = today && fits(today.date) ? [this.advance(today.date, now, events)] : [];
    area.append(head, grid, below, ...advance, actions);
    draw();
    ask(texts.whichDay, "", [area]);
    (grid.querySelector<HTMLElement>('[aria-pressed="true"]') ?? grid.querySelector("button"))?.focus();
  }

  /** Lets a number of days pass at once, and says before where that leads. */
  private advance(from: Whole, now: Overview, events: Timeline["events"]): HTMLElement {
    const { calendar, week } = now;
    const today = dayNumber(from, calendar);
    const form = make("form", "", "advance");
    const days = make("input");
    Object.assign(days, { type: "number", min: "1", max: String(MOST_DAYS), step: "1", required: true });
    days.value = String(week.days.length || NO_WEEK);
    days.setAttribute("aria-label", texts.advanceBy);
    const go = make("button", texts.goOn, "main");
    const reached = make("strong");
    const row = make("div", "", "by");
    row.append(make("span", texts.advance), days, make("span", texts.advanceDays), reached, go);
    const coming = make("small");
    for (const told of [reached, coming]) told.setAttribute("aria-live", "polite");

    const draw = () => {
      go.disabled = !days.validity.valid;
      const to = today + (go.disabled ? 0 : days.valueAsNumber);
      reached.textContent = go.disabled ? "" : texts.advanceTo(dayInWords(dateOf(to, calendar), now));
      // The same ones that the core lets happen.
      const due = events.filter(({ progress, when }) => {
        const day = when.from ?? when.to;
        if (go.disabled || progress !== "planned" || !day || !isWhole(day, calendar)) return false;
        const on = dayNumber(day, calendar);
        return today <= on && on <= to;
      });
      const names = due.slice(0, MOST_COMING).map((e) => e.name);
      const text = setting("tellDays") === "on" ? texts.willHappen : texts.onTheWay;
      coming.textContent = due.length ? text(names, due.length - names.length) : "";
    };
    days.oninput = draw;
    form.onsubmit = (event) => {
      event.preventDefault();
      $<HTMLDialogElement>("ask").close();
      this.pass(days.valueAsNumber);
    };
    form.append(row, coming);
    draw();
    return form;
  }
}

type Whole = { year: number; month: number; day: number };
const same = (a: NonNullable<When["from"]>, b: Whole) => a.year === b.year && a.month === b.month && a.day === b.day;
/** Enough of a name to stand over a column. */
const short = (name: string) => [...name].slice(0, 3).join("");
