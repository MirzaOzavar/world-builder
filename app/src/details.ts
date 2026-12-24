// What is said about a text, link, name or date besides its content: whether it
// is true, who believes it, while it is valid, and a remark.
import type { Calendar, Details, Marks } from "./backend";
import { dateInput, dayText } from "./dates";
import { $, ask, button, labelled, make } from "./dom";
import { texts } from "./texts";

export const NOTHING_SAID: Details = { truth: "true", believed_by: "", from: null, to: null, note: "" };

/** Such as "Rumor, believed by the guild, from 256". Empty if nothing is said. */
export function detailsText({ truth, believed_by, from, to, note }: Details, calendar: Calendar): string {
  const parts = [
    texts.truthShort[truth],
    believed_by && texts.believed(believed_by),
    from && texts.since(dayText(from, calendar)),
    to && texts.till(dayText(to, calendar)),
    note,
  ];
  return parts.filter(Boolean).join(", ");
}

/** The line under a text, if there is something to say. */
export function detailsLine({ details }: Marks, { calendar }: { calendar: Calendar }): HTMLElement[] {
  const said = detailsText(details, calendar);
  return said ? [make("p", said, "details")] : [];
}

/** The dates and the remark, for a form. */
export function periodInputs(now: Details, calendar: Calendar) {
  const from = dateInput(texts.validFrom, now.from, calendar);
  const to = dateInput(texts.validTo, now.to, calendar);
  const note = make("input");
  note.value = now.note;
  const elements = [
    labelled(texts.validFrom, from.element),
    labelled(texts.validTo, to.element),
    labelled(texts.remark, note),
  ];
  // The month can be chosen once there is a year.
  for (const date of [from, to]) date.element.addEventListener("input", () => date.read());
  return { elements, read: () => ({ from: from.read(), to: to.read(), note: note.value.trim() }) };
}

export function askDetails(
  name: string,
  now: Details,
  calendar: Calendar,
  only: "truth" | "all",
  save: (details: Details) => void,
) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const truth = make("select");
  truth.id = "truth";
  const kinds = Object.entries(texts.truths) as [Details["truth"], string][];
  truth.append(...kinds.map(([value, text]) => new Option(text, value, false, value === now.truth)));
  const believed = make("input");
  believed.id = "believed-by";
  believed.value = now.believed_by;
  const period = periodInputs(now, calendar);
  form.append(labelled(texts.truth, truth));
  if (only === "all") form.append(labelled(texts.believedBy, believed));
  form.append(make("small", texts.truthText));
  if (only === "all") form.append(...period.elements, make("small", texts.remarkText));
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.append(buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    const more = only === "all" ? { believed_by: believed.value.trim(), ...period.read() } : {};
    save({ ...now, truth: truth.value as Details["truth"], ...more });
  };
  ask(texts.detailsTitle(name), "", [form]);
}
