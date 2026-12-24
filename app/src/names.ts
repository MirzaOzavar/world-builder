// The other names of a record: titles, former names, what strangers call it.
import { backend, type OtherName, type Page } from "./backend";
import { detailsText, NOTHING_SAID, periodInputs } from "./details";
import { $, ask, button, labelled, make } from "./dom";
import type { FieldsOptions } from "./fields";
import { eye } from "./marks";
import { texts } from "./texts";

export function namesLine(page: Page, options: FieldsOptions): HTMLElement {
  const line = make("div", "", "names links");
  if (page.names.length) line.append(make("small", texts.alsoCalled));
  for (const other of page.names) {
    const chip = make("span", "", "chip");
    const said = detailsText(other.details, options.overview().calendar);
    const remove = button("×", () => options.change(() => backend.deletePart(other.id)));
    remove.setAttribute("aria-label", texts.removeName(other.name));
    chip.append(
      button(other.name, () => askOtherName(page, other, options)),
      ...(said ? [make("small", said)] : []),
      eye(other.name, other.open, (open) => options.change(() => backend.setOpen(other.id, open))),
      remove,
    );
    line.append(chip);
  }
  const add = button(texts.addName, () => askOtherName(page, undefined, options));
  add.id = "add-name";
  line.append(add);
  return line;
}

function askOtherName(page: Page, now: OtherName | undefined, options: FieldsOptions) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const name = make("input");
  name.value = now?.name ?? "";
  const details = now?.details ?? NOTHING_SAID;
  const period = periodInputs(details, options.overview().calendar);
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.append(labelled(texts.otherName, name), ...period.elements, make("small", texts.remarkText), buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    const typed = name.value.trim();
    if (!typed) return;
    dialog.close();
    options.change(() => backend.saveName(page.id, now?.id ?? null, typed, { ...details, ...period.read() }));
  };
  ask(texts.otherNameTitle(page.name), "", [form]);
  name.focus();
}
