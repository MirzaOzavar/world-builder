// The templates of a world with their fields, and its types of links.
import { backend, type FieldKind, type Named, type Overview, type Template, type TemplateField, type WordList } from "./backend";
import { $, ask, askName, bin, button, labelled, make } from "./dom";
import { texts } from "./texts";
import { deleteWithUndo } from "./undo";

type Tell = {
  overview: () => Overview;
  /** Runs a change, then draws this page anew. */
  change: (work: () => Promise<unknown>) => void;
  openList: (list: WordList) => void;
};

/** Some fields of a character have a page for their list. */
const LISTS: WordList[] = ["species", "languages"];
/** So many choices of a field are told beside it. */
const NAMED = 12;

/** The templates whose fields are shown. */
const opened = new Set<string>();

export async function templatesPage(tell: Tell): Promise<HTMLElement[]> {
  const templates = await backend.templates();
  return [
    make("h1", texts.templates),
    make("p", texts.templatesText),
    ...templates.map((template) => card(template, tell)),
    button(texts.newTemplate, () =>
      askName(texts.newTemplateName, texts.add, "", (name) =>
        tell.change(async () => opened.add(await backend.addTemplate(name))),
      ),
    ),
    make("h2", texts.kindsOfLinks),
    make("p", texts.kindsOfLinksText),
    ...links(tell),
  ];
}

function card(template: Template, tell: Tell): HTMLElement {
  const area = make("details", "", "template");
  area.open = opened.has(template.id);
  area.ontoggle = () => (area.open ? opened.add(template.id) : opened.delete(template.id));
  const head = make("summary", template.name);
  head.append(make("small", texts.usedBy(template.used)));
  const list = make("ol");
  template.fields.forEach((field, place) => {
    const item = make("li");
    const name = make("span", field.name);
    name.append(make("small", kindText(field.expects, tell.overview())));
    const move = (label: string, after: string | null, possible: boolean) => {
      const element = button(label === texts.moveUp ? "↑" : "↓", () =>
        tell.change(() => backend.moveField(field.id, after)),
      );
      element.setAttribute("aria-label", `${label}: ${field.name}`);
      element.disabled = !possible;
      return element;
    };
    item.append(
      name,
      move(texts.moveUp, template.fields[place - 2]?.id ?? null, place > 0),
      move(texts.moveDown, template.fields[place + 1]?.id ?? null, place < template.fields.length - 1),
      ...LISTS.filter((list) => field.id === tell.overview()[list]?.field).map((list) => button(texts.wordLists[list].title, () => tell.openList(list))),
      button(texts.edit, () => editField(field, tell)),
      bin(texts.deleteThis(field.name), () => deleteKind(field, tell)),
    );
    list.append(item);
  });
  const buttons = make("div", "", "buttons");
  buttons.append(
    button(texts.newField, () => newField(template, tell), "main"),
    button(texts.rename, () =>
      askName(texts.newNameFor(template.name), texts.rename, template.name, (name) =>
        tell.change(() => backend.renameTemplate(template.id, name)),
      ),
    ),
    bin(texts.deleteThis(template.name), () => deleteTemplate(template, tell)),
  );
  area.append(head, list, buttons);
  return area;
}

const deleteKind = ({ id, name }: Named, tell: Tell) =>
  deleteWithUndo(id, texts.isDeleted(name), () => backend.deleteKind(id), tell.change);

function deleteTemplate(template: Template, tell: Tell) {
  const dialog = $<HTMLDialogElement>("ask");
  const remove = () => {
    dialog.close();
    deleteKind(template, tell);
  };
  if (!template.used) return remove();
  ask(texts.deleteTemplateTitle(template.name), texts.deleteTemplateText(template.used), [
    button(texts.delete, remove),
    button(texts.cancel, () => dialog.close()),
  ]);
}

function kindText(expects: FieldKind, overview: Overview): string {
  if (expects.type === "choice") return `${texts.fieldKinds.choice}: ${expects.options.slice(0, NAMED).join(", ")}${expects.options.length > NAMED ? "…" : ""}`;
  if (expects.type !== "records") return texts.fieldKinds[expects.type];
  const relation = overview.relations.find((r) => r.id === expects.relation);
  const name = expects.inverse ? relation?.inverse : relation?.name;
  return [texts.fieldKinds.records, name].filter(Boolean).join(": ");
}

const choicesOf = (area: HTMLTextAreaElement) => [
  ...new Set(
    area.value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  ),
];

function choiceArea(options: string[]) {
  const area = make("textarea");
  area.rows = 5;
  area.value = options.join("\n");
  return area;
}

function newField(template: Template, tell: Tell) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = make("input");
  const kind = make("select");
  const kinds = Object.entries(texts.fieldKinds) as [FieldKind["type"], string][];
  kind.append(...kinds.map(([value, text]) => new Option(text, value)));
  const options = choiceArea([]);
  const relation = make("select");
  const both = relationChoices(tell.overview());
  relation.append(...both.map((r, i) => new Option(r.name, String(i))));
  const [choices, linked] = [labelled(texts.choicesOnLines, options), labelled(texts.kindOfLink, relation)];
  const adapt = () => {
    choices.hidden = kind.value !== "choice";
    linked.hidden = kind.value !== "records";
  };
  kind.onchange = adapt;
  adapt();
  const form = make("form");
  form.append(
    labelled(texts.fieldName, name),
    labelled(texts.fieldHolds, kind),
    choices,
    linked,
    make("button", texts.add, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const type = kind.value as FieldKind["type"];
    const { id, inverse } = both[Number(relation.value)] ?? {};
    if (!name.value.trim() || (type === "records" && !id)) return;
    const expects: FieldKind =
      type === "choice"
        ? { type, options: choicesOf(options) }
        : type === "records"
          ? { type, relation: id, inverse }
          : { type };
    dialog.close();
    tell.change(() => backend.addField(template.id, name.value, expects));
  };
  ask(texts.newFieldFor(template.name), "", [form]);
  name.focus();
}

function editField(field: TemplateField, tell: Tell) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = make("input");
  name.value = field.name;
  const { expects } = field;
  const options = expects.type === "choice" ? choiceArea(expects.options) : undefined;
  const form = make("form");
  form.append(
    labelled(texts.fieldName, name),
    ...(options ? [labelled(texts.choicesOnLines, options)] : []),
    make("button", texts.saveField, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!name.value.trim()) return;
    dialog.close();
    tell.change(() => backend.changeField(field.id, name.value, options ? choicesOf(options) : null));
  };
  ask(field.name, "", [form]);
}

/** Every type of link, seen from both sides. */
export function relationChoices({ relations }: Overview): { id: string; name: string; inverse: boolean }[] {
  const both = relations.flatMap(({ id, name, inverse }) => {
    const there = { id, name, inverse: false };
    return name === inverse ? [there] : [there, { id, name: inverse, inverse: true }];
  });
  return both.sort((a, b) => a.name.localeCompare(b.name));
}

function links(tell: Tell): HTMLElement[] {
  const list = make("ul", "", "kinds");
  const relations = [...tell.overview().relations].sort((a, b) => a.name.localeCompare(b.name));
  for (const relation of relations) {
    const item = make("li");
    const both = relation.name === relation.inverse ? texts.bothWays : relation.inverse;
    const name = make("span", relation.name);
    name.append(make("small", both));
    item.append(
      name,
      button(texts.edit, () => editRelation(relation, tell)),
      bin(texts.deleteThis(relation.name), () => deleteKind(relation, tell)),
    );
    list.append(item);
  }
  return [list, button(texts.newKindOfLink, () => editRelation(undefined, tell))];
}

function editRelation(relation: Overview["relations"][number] | undefined, tell: Tell) {
  const dialog = $<HTMLDialogElement>("ask");
  const [name, inverse] = [make("input"), make("input")];
  name.value = relation?.name ?? "";
  inverse.value = relation?.inverse ?? "";
  name.placeholder = texts.linkExample;
  inverse.placeholder = texts.linkExampleBack;
  const form = make("form");
  form.append(
    labelled(texts.linkName, name),
    labelled(texts.linkNameBack, inverse),
    make("button", relation ? texts.saveField : texts.add, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const one = name.value.trim();
    if (!one) return;
    dialog.close();
    // Without a name for the other side the link means the same both ways.
    tell.change(() => backend.saveRelation(relation?.id ?? null, one, inverse.value.trim() || one));
  };
  ask(relation?.name ?? texts.newKindOfLink, texts.linkNameText, [form]);
  name.focus();
}
