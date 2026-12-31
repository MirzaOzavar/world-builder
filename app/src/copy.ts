// A new record that begins as another one is.
import { backend, type LinkRow, type Overview, type Page } from "./backend";
import { $, ask, button, labelled, make } from "./dom";
import { lookOf, paint } from "./look";
import { texts } from "./texts";

/** Asks for the name of the copy, and what comes along. */
export function askCopy(page: Page, overview: Overview, copy: (work: () => Promise<string>) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = make("input");
  name.value = texts.copyOf(page.name);
  const boxes = new Map<LinkRow, HTMLInputElement>();
  const sessions = new Set(overview.campaign?.sessions.map((s) => s.record));
  // Where it is and what it belongs to is often the same for one like it. What others
  // are to it is not, such as who was born there, or a wife.
  const own = new Set(overview.relations.filter((r) => r.name !== r.inverse).map((r) => r.name));
  const links = [...page.fields.flatMap((f) => f.links), ...page.links].filter((l) => !sessions.has(l.record));
  const rows = links.map((link) => {
    const box = tick(own.has(link.label));
    boxes.set(link, box);
    const row = line(box, link.name);
    row.prepend(box, make("small", link.label));
    return paint(row, lookOf(link.record));
  });
  const all = tick(false);
  const adapt = () => {
    const on = [...boxes.values()].filter((b) => b.checked).length;
    all.checked = on === boxes.size;
    all.indeterminate = on > 0 && !all.checked;
  };
  boxes.forEach((box) => (box.onchange = adapt));
  all.onchange = () => boxes.forEach((box) => (box.checked = all.checked));
  adapt();
  const taken = make("div", "", "links-to-copy");
  taken.append(...rows);
  const pictures = tick(false);
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.makeCopy, "main"), button(texts.cancel, () => dialog.close()));
  const form = make("form", "", "copying");
  form.append(
    labelled(texts.copyName, name),
    ...(links.length ? [line(all, texts.copyLinks), taken] : []),
    ...(page.pictures.length ? [line(pictures, texts.copyPictures(page.pictures.length))] : []),
    buttons,
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const wanted = name.value.trim();
    if (!wanted) return name.focus();
    dialog.close();
    const along = [...boxes].flatMap(([link, box]) => (box.checked ? [link.id] : []));
    copy(() => backend.copyRecord(page.id, wanted, along, pictures.checked));
  };
  ask(texts.copyTitle(page.name), texts.copyText, [form]);
  name.select();
}

function tick(checked: boolean): HTMLInputElement {
  const box = make("input");
  box.type = "checkbox";
  box.checked = checked;
  return box;
}

function line(box: HTMLInputElement, text: string): HTMLLabelElement {
  const label = make("label", "", "choice");
  label.append(box, make("span", text));
  return label;
}
