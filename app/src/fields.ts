// What stands between the name of a record and its text: its categories, its
// template, the fields of the template, and links that no field shows.
import { backend, type Content, type Field, type LinkRow, type Named, type Overview, type Page, type WordList } from "./backend";
import { dateInput, NO_DATE, whenText } from "./dates";
import { detailsLine, detailsText } from "./details";
import { $, ask, button, make, withIcon } from "./dom";
import { SectionEditor, type EditorOptions } from "./editor";
import { lookOf, lookOfCategory, paint } from "./look";
import { detailsMark, eyeOf, marks } from "./marks";
import { relationChoices } from "./templates";
import { languagesField, speciesField, takeReady } from "./word-lists";
import { otherLinksOf } from "./tabs";
import { leads } from "./preview";
import { texts } from "./texts";
import { asOne } from "./undo";

export type FieldsOptions = EditorOptions & {
  overview: () => Overview;
  /** Shows that something is being saved. The page does not close before it is. */
  keep: (saving: Promise<unknown>) => void;
  /** Runs a change to what the page consists of, then opens it anew. */
  change: (work: () => Promise<unknown>) => void;
  /** The date of the page was changed, which others show too. */
  dated: () => void;
  /** The status of a character was set to dead. */
  died: () => void;
  /** What the lists and filters around the page show of it was changed. */
  sorted: () => void;
  /** Opens the list of species or languages. */
  openList: (list: WordList) => void;
  /** The tab with this section opens with the page next time. */
  follow: (section: string) => void;
};

/** One of the statuses in the ready template of characters. */
const DEAD = "Dead";

export function categoriesAndTemplate(page: Page, options: FieldsOptions): HTMLElement {
  const { categories, templates } = options.overview();
  const line = make("div", "", "about");

  const template = make("select");
  template.id = "template";
  template.setAttribute("aria-label", texts.template);
  template.append(
    new Option(texts.noTemplate, "", false, !page.template),
    ...templates.map((t) => new Option(t.name, t.id, false, t.id === page.template)),
  );
  template.onchange = () => options.change(() => backend.setTemplate(page.id, template.value || null));

  // A campaign puts what belongs to the world in its own categories only.
  const allowed = (id: string) => page.in_world_categories || categories.some((c) => c.id === id && c.own);
  const chips = page.categories.map((id) => {
    const category = categories.find((c) => c.id === id);
    const above = categories.find((c) => c.id === category?.parent);
    const name = [above?.name, category?.name].filter(Boolean).join(" › ");
    const element = chip(make("span", name), texts.takeOut(name), () =>
      options.change(() => backend.setCategory(page.id, id, false)),
    );
    paint(element, lookOfCategory(id));
    if (!allowed(id)) element.lastElementChild!.remove();
    return element;
  });

  const add = make("select");
  add.id = "add-category";
  add.setAttribute("aria-label", texts.addToCategory);
  add.append(
    new Option(texts.addToCategory, "", true, true),
    ...categories
      .filter((c) => !page.categories.includes(c.id) && allowed(c.id))
      .map((c) => new Option("\u2003".repeat(c.depth) + c.name, c.id)),
  );
  add.onchange = () => options.change(() => backend.setCategory(page.id, add.value, true));
  line.append(template, ...chips, add);
  return line;
}

/** The fields of the template, with the editors of those that hold text. */
export function fields(page: Page, options: FieldsOptions): { elements: HTMLElement[]; editors: SectionEditor[] } {
  const editors: SectionEditor[] = [];
  const rows = page.fields.map((field) => {
    const row = make("div", "", "field");
    row.dataset.field = field.id;
    row.append(make("h2", field.name), ...holds(page, field, options, editors));
    return row;
  });
  return { elements: rows, editors };
}

function holds(page: Page, field: Field, options: FieldsOptions, editors: SectionEditor[]): HTMLElement[] {
  if (field.expects.type === "records") {
    const linked = [page.id, ...field.links.map((l) => l.record)];
    const link = (to: string) => backend.linkInField(page.id, field.id, to);
    return [linkList(field.links, options), recordPicker(field.name, linked, link, options)];
  }
  if (field.id === options.overview().languages?.field) return languagesField(page, field, options);
  // Two computers can each have given it a first value. Then both are shown.
  const values: Partial<Field["values"][number]>[] = field.values.length ? field.values : [{}];
  return values.map((value) => {
    /** Keeps `field` as the page has it, so that own changes are not taken for
     * those of the other computer. */
    const kept = value as Field["values"][number];
    kept.id ??= null as unknown as string;
    // One at a time, so that the first has given the value its identity.
    let last: Promise<unknown> = Promise.resolve();
    const save = (content: Content) => {
      const next = last.then(() => store(content));
      last = next.catch(() => undefined);
      return next;
    };
    const store = async (content: Content) => {
      kept.id = await backend.saveValue(page.id, field.id, kept.id, content);
      kept.content = content;
      if (!field.values.includes(kept as (typeof field.values)[number])) {
        field.values.push(kept as (typeof field.values)[number]);
      }
      return kept.id;
    };
    const content = kept.content as Content | undefined;
    // What is empty cannot be hidden, but it can be marked as not decided.
    const identity = async () => kept.id ?? (await save({ type: "text", value: "" }));
    const withMarks = (element: HTMLElement) => {
      const line = make("div", "", "value");
      line.append(element, marks(field.name, kept.id ? kept : undefined, identity, options));
      if (kept.id) line.append(...detailsLine(kept, options.overview()));
      return line;
    };
    if (field.id === options.overview().species?.field && (!content || content.type === "text")) {
      const select = speciesField(content?.type === "text" ? content.value : "", options.overview(), {
        save: (name) => options.keep(save({ type: "text", value: name }).then(options.sorted)),
        add: (name) => options.change(() => asOne(async () => {
          await backend.changeWordList("species", [name]);
          await save({ type: "text", value: name });
        })),
        take: () => options.change(() => takeReady("species")),
        openList: () => options.openList("species"),
      });
      return withMarks(labelled(select, field.name));
    }
    if (field.expects.type === "text" && (!content || content.type === "text")) {
      const text = content?.type === "text" ? content.value : "";
      const editor = new SectionEditor({ id: kept.id, title: field.name, text }, options, {
        plain: true,
        save: (text) => save({ type: "text", value: text }),
      });
      editors.push(editor);
      return withMarks(editor.element);
    }
    const input = control(field, content, (content) => options.keep(save(content)), options);
    return withMarks(input);
  });
}

function control(
  field: Field,
  content: Content | undefined,
  save: (content: Content) => void,
  options: FieldsOptions,
): HTMLElement {
  const { expects } = field;
  if (expects.type === "choice") {
    const now = content ? asText(content, options.overview()) : "";
    const select = make("select");
    const known = expects.options.includes(now) || !now ? expects.options : [now, ...expects.options];
    select.append(...["", ...known].map((o) => new Option(o || texts.notChosen, o, false, o === now)));
    select.onchange = () => {
      save({ type: "text", value: select.value });
      if (select.value === DEAD) options.died();
    };
    return labelled(select, field.name);
  }
  if (expects.type === "yes_no") {
    const box = make("input");
    box.type = "checkbox";
    box.checked = content?.type === "yes_no" && content.value;
    box.onchange = () => save({ type: "yes_no", value: box.checked });
    return labelled(box, field.name);
  }
  if (expects.type === "date") return dateField(field.name, content, save, options);
  const input = make("input");
  input.value = content ? asText(content, options.overview()) : "";
  if (expects.type === "number") input.inputMode = "decimal";
  input.onchange = () => {
    const value = input.value.trim();
    save(expects.type === "number" ? { type: "number", value } : { type: "text", value });
  };
  return labelled(input, field.name);
}

/** Year, month and day, as far as they are known. */
function dateField(
  name: string,
  content: Content | undefined,
  save: (content: Content) => void,
  options: FieldsOptions,
): HTMLElement {
  const when = content?.type === "date" ? content.value : NO_DATE;
  const { calendar } = options.overview();
  const { element, read } = dateInput(name, when.from, calendar);
  // What was counted from an age is not exact, and the three fields cannot say that.
  const estimated = when.from && when.certainty === "estimated";
  const note = make("small", estimated ? whenText(when, calendar) : "", "estimated");
  element.onchange = () => {
    const from = read();
    const own = estimated ? { ...when, to: null, words: "" } : when;
    save({ type: "date", value: { ...own, from, certainty: from ? "exact" : "unknown" } });
    note.remove();
  };
  if (estimated) element.append(note);
  return element;
}

const labelled = <T extends HTMLElement>(element: T, label: string): T => {
  element.setAttribute("aria-label", label);
  return element;
};

/** For what has no editor of its own on this page. */
export function asText(content: Content, overview: Pick<Overview, "calendar">): string {
  if (content.type === "yes_no") return content.value ? texts.yes : texts.no;
  return content.type === "date" ? whenText(content.value, overview.calendar) : content.value;
}

function chip(inside: HTMLElement, label: string, remove: () => void): HTMLElement {
  const element = make("span", "", "chip");
  element.append(inside, labelled(button("×", remove), label));
  return element;
}

export function linkList(links: LinkRow[], options: FieldsOptions, withLabel = false): HTMLElement {
  const line = make("div", "", "links");
  line.append(
    ...links.map((link) => {
      const element = chip(
        leads(link.record, button(link.name, () => options.openRecord(link.record))),
        texts.removeLink(link.name),
        () => options.change(() => backend.removeLink(link.id)),
      );
      paint(element, lookOf(link.record));
      const said = detailsText(link.details, options.overview().calendar);
      if (said) element.append(make("small", said));
      element.children[1].before(
        detailsMark(link.name, link, options),
        eyeOf(link.name, link, options),
      );
      if (withLabel) element.prepend(make("small", link.label));
      return element;
    }),
  );
  return line;
}

/** Links that no field shows, and a way to add one of any type. */
export function otherLinks(page: Page, options: FieldsOptions): HTMLElement {
  const area = make("div", "", "field");
  area.dataset.field = "links";
  const add = button("", () => {
    const form = newLink(page, options);
    add.replaceWith(form);
    form.querySelector("select")!.focus();
  });
  withIcon(add, "link", texts.addLink).id = "add-link";
  area.append(make("h2", texts.links), linkList(otherLinksOf(page), options, true), add);
  return area;
}

/** Asks for a link from one record to another. */
export function askLink(record: Named, options: Pick<FieldsOptions, "overview" | "records" | "change">) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = newLink(record, options);
  form.className = "link-form";
  ask(texts.linkOf(record.name), "", [form, button(texts.cancel, () => dialog.close())]);
  form.querySelector("select")!.focus();
}

function newLink(page: Named, options: Pick<FieldsOptions, "overview" | "records" | "change">): HTMLElement {
  const kind = labelled(make("select"), texts.kindOfLink);
  const choices = relationChoices(options.overview());
  kind.append(...choices.map((c, i) => new Option(c.name, String(i))));
  const link = (to: string) => {
    const { id, inverse } = choices[Number(kind.value)];
    return backend.addLink(page.id, id, inverse, to);
  };
  const form = recordPicker(texts.addRecordTo, [page.id], link, options);
  form.prepend(kind);
  return form;
}

/** Finds a record by its name, or offers to create it. */
export function recordPicker(
  label: string,
  without: string[],
  connect: (to: string) => Promise<unknown>,
  options: Pick<FieldsOptions, "records" | "change">,
): HTMLElement {
  const form = make("form");
  const input = labelled(make("input"), label);
  input.placeholder = texts.addRecordTo;
  const known = make("datalist");
  known.id = `records-${crypto.randomUUID()}`;
  const offered = options.records().filter((r) => !without.includes(r.id));
  known.append(...[...new Set(offered.map((r) => r.name))].map((name) => new Option(name, name)));
  input.setAttribute("list", known.id);
  form.append(input, known, make("button", texts.add));
  form.onsubmit = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    const dialog = $<HTMLDialogElement>("ask");
    const link = (find: () => Promise<string>) => {
      dialog.close();
      options.change(() => asOne(async () => connect(await find())));
    };
    const found = offered.filter((r) => r.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr"));
    if (found.length === 1) return link(async () => found[0].id);
    const cancel = button(texts.cancel, () => dialog.close());
    if (found.length) {
      void offer(found, link).then((choices) => ask(texts.whichRecordHere(name), "", [...choices, cancel]));
      return;
    }
    ask(texts.noRecord(name), "", [
      button(texts.createRecord, () => link(() => backend.addRecord(name)), "main"),
      cancel,
    ]);
  };
  return form;
}

const offer = (records: { id: string; name: string }[], link: (find: () => Promise<string>) => void) =>
  recordChoices(records, (id) => link(async () => id));

/** Records with the same name, told apart by how their text begins. */
export const recordChoices = (records: { id: string; name: string }[], choose: (id: string) => void) =>
  Promise.all(
    records.map(async (record) => {
      const { sections } = await backend.page(record.id);
      const text = sections.map((s) => (s.content.type === "text" ? s.content.value : "")).find(Boolean) ?? "";
      const option = button("", () => choose(record.id), "option");
      option.append(make("strong", record.name), make("span", text.slice(0, 120)));
      return option;
    }),
  );
