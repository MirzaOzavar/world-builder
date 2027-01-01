// The free sections of a page, below the fields of its template.
import { backend, type Page, type Section } from "./backend";
import { $, ask, askName, bin, button, make, withIcon } from "./dom";
import { detailsLine } from "./details";
import { SectionEditor } from "./editor";
import { foldable } from "./fold";
import { marks } from "./marks";
import { asText, type FieldsOptions } from "./fields";
import { ownTabs, tabOf } from "./tabs";
import { texts } from "./texts";
import { deleteWithUndo } from "./undo";

export function sections(page: Page, options: FieldsOptions): {
  elements: Map<string, HTMLElement>;
  add: HTMLElement;
  editors: SectionEditor[];
} {
  const editors: SectionEditor[] = [];
  const elements = new Map<string, HTMLElement>();
  for (const section of page.sections) {
    const { id, title, content } = section;
    const change = button(texts.edit, () => editSection(page, section, options));
    change.setAttribute("aria-label", `${texts.edit}: ${title}`);
    const aside = make("div", "", "aside");
    aside.append(marks(title, section, async () => id, options), change, bin(texts.deleteThis(title), () => deleteSection(section, options)));
    if (content.type === "text") {
      const editor = new SectionEditor(
        { id, title, text: content.value },
        // What stands there is shown already.
        title === texts.showing.known ? { ...options, tell: undefined } : options,
      );
      editor.element.prepend(aside);
      editor.element.querySelector("h2")!.after(...detailsLine(section, options.overview()));
      foldable(id, title, editor.element);
      editors.push(editor);
      elements.set(id, editor.element);
      continue;
    }
    // The value of a field that the template of this record does not have.
    const row = make("div", "", "field former");
    row.append(make("h2", title), make("span", asText(content, options.overview())), aside, ...detailsLine(section, options.overview()));
    elements.set(id, row);
  }
  const addOne = () =>
    askName(texts.newSectionName, texts.add, "", (name) =>
      options.change(async () => options.follow(await backend.addSection(page.id, name))),
    );
  const add = withIcon(button("", addOne), "text", texts.newSection);
  add.id = "add-section";
  return { elements, add, editors };
}

const deleteSection = ({ id, title }: Section, options: FieldsOptions) =>
  deleteWithUndo(id, texts.isDeleted(title), () => backend.deletePart(id), options.change);

function editSection(page: Page, section: Section, options: FieldsOptions) {
  const { id, title } = section;
  const dialog = $<HTMLDialogElement>("ask");
  // Moving means among those that are shown together.
  const tab = tabOf(section, page.place);
  const together = page.sections.filter((s) => tabOf(s, page.place) === tab).map((s) => s.id);
  const place = together.indexOf(id);
  const then = (work: () => Promise<unknown>) => () => {
    dialog.close();
    options.change(work);
  };
  const up = button(texts.moveUp, then(() => backend.movePart(together[place - 1], id)));
  up.disabled = place === 0;
  const down = button(texts.moveDown, then(() => backend.movePart(id, together[place + 1])));
  down.disabled = place === together.length - 1;
  const buttons = make("div", "", "buttons");
  buttons.append(
    button(texts.rename, () =>
      askName(texts.newNameFor(title), texts.rename, title, (name) =>
        options.change(() => backend.renameSection(id, name)),
      ),
    ),
    up,
    down,
    button(texts.chooseTab, () => askTab(page, section, options)),
    button(texts.delete, () => {
      dialog.close();
      deleteSection(section, options);
    }),
    button(texts.cancel, () => dialog.close()),
  );
  ask(title, texts.editSectionText, [buttons]);
}

function askTab(page: Page, { id, title, tab }: Section, options: FieldsOptions) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form");
  const input = make("input");
  input.value = tab;
  input.setAttribute("aria-label", texts.tabTitle(title));
  const known = make("datalist");
  known.id = "known-tabs";
  const names = [...ownTabs(page), ...(page.place ? Object.values(texts.tabs) : [texts.tabs.main])];
  known.append(...[...new Set(names)].map((name) => new Option(name, name)));
  input.setAttribute("list", known.id);
  form.append(input, known, make("button", texts.save, "main"), button(texts.cancel, () => dialog.close()));
  form.onsubmit = (event) => {
    event.preventDefault();
    // The list of names closes with it.
    input.blur();
    dialog.close();
    options.change(async () => {
      await backend.setTab(id, input.value);
      options.follow(id);
    });
  };
  ask(texts.tabTitle(title), texts.tabText, [form]);
  input.select();
}
