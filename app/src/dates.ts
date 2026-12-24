// Dates in the calendar of a world: in words, and for typing them in.
import type { Calendar, When } from "./backend";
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
