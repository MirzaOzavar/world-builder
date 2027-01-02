// Dates in the calendar of a world: in words, and for typing them in.
import type { Calendar, Week, When } from "./backend";
import { make } from "./dom";
import { texts } from "./texts";

export type Day = NonNullable<When["from"]>;

export const NO_DATE: When = { from: null, to: null, certainty: "unknown", order: 0, words: "", elsewhere: "" };

export function dayText({ year, month, day }: Day, calendar: Calendar): string {
  const name = month && (calendar[month - 1]?.name ?? String(month));
  return [day, name, year].filter((p) => p !== null && p !== undefined).join(" ");
}

/** A date as a person would write it, such as "about 12 Harvest 256". */
export function whenText({ from, to, certainty, words }: When, calendar: Calendar): string {
  const days = [from, to].filter((d) => d !== null).map((d) => dayText(d, calendar));
  const text = days.join(` ${texts.until} `);
  if (!text) return words;
  return (certainty === "estimated" ? `${texts.about} ` : "") + text + (words ? ` (${words})` : "");
}

/** Year, month and day, as far as they are known. */
export function dateInput(name: string, now: Day | null, calendar: Calendar) {
  const element = make("div", "", "date");
  const labelled = <T extends HTMLElement>(part: T, label: string) => {
    part.setAttribute("aria-label", `${name}: ${label}`);
    return part;
  };
  const number = (label: string, value: number | null | undefined) => {
    const input = make("input");
    input.type = "number";
    input.step = "1";
    input.placeholder = label;
    input.value = value?.toString() ?? "";
    return labelled(input, label);
  };
  const year = number(texts.year, now?.year);
  const month = labelled(make("select"), texts.month);
  month.append(
    new Option(texts.month, ""),
    ...calendar.map((m, i) => new Option(m.name, String(i + 1), false, now?.month === i + 1)),
  );
  const day = number(texts.day, now?.day);
  day.min = "1";
  const read = (): Day | null => {
    // A month is of a year, and a day of a month.
    month.disabled = !year.value;
    day.disabled = !year.value || !month.value;
    if (!year.value) return null;
    return {
      year: Number(year.value),
      month: month.value ? Number(month.value) : null,
      day: month.value && day.value ? Number(day.value) : null,
    };
  };
  read();
  element.append(year, month, day);
  return { element, read };
}

// ---- counting days ---------------------------------------------------------------------

/** Whether the calendar has this date, with its month and day. */
export function isWhole({ month, day }: Day, calendar: Calendar): boolean {
  return !!month && !!day && day <= (calendar[month - 1]?.days ?? 0);
}

/** Counts from the first day of the year 1, which is 0. The core counts the same way. */
export function dayNumber({ year, month, day }: Day, calendar: Calendar): number {
  const length = (months: Calendar) => months.reduce((sum, m) => sum + m.days, 0);
  return (year - 1) * length(calendar) + length(calendar.slice(0, (month ?? 1) - 1)) + (day ?? 1) - 1;
}

/** The date with this number. */
export function dateOf(number: number, calendar: Calendar) {
  const length = calendar.reduce((sum, m) => sum + m.days, 0);
  let left = modulo(number, length);
  let month = 0;
  while (left >= calendar[month].days) left -= calendar[month++].days;
  return { year: Math.floor(number / length) + 1, month: month + 1, day: left + 1 };
}

/** Of a whole number of any sign. */
export const modulo = (n: number, by: number) => ((n % by) + by) % by;

/** Nothing if there are no weekdays, or no such date. */
export function weekdayOf(date: Day, calendar: Calendar, { days, first }: Week): string | undefined {
  return days.length && isWhole(date, calendar) ? days[modulo(dayNumber(date, calendar) + first, days.length)] : undefined;
}
