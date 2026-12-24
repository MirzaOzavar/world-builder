// The free sections of a page, below the fields of its template.
import { backend, type Page, type Section } from "./backend";
import { $, ask, askName, button, make } from "./dom";
import { detailsLine } from "./details";
import { SectionEditor } from "./editor";
import { marks } from "./marks";
import { asText, type FieldsOptions } from "./fields";
import { texts } from "./texts";

export function sections(page: Page, options: FieldsOptions): { elements: HTMLElement[]; editors: SectionEditor[] } {
  const editors: SectionEditor[] = [];
  const elements = page.sections.map((section) => {
    const { id, title, content } = section;
    const change = button(texts.edit, () => editSection(page, section, options));
    change.setAttribute("aria-label", `${texts.edit}: ${title}`);
    const aside = make("div", "", "aside");
    aside.append(marks(title, section, async () => id, options), change);
    if (content.type === "text") {
      const editor = new SectionEditor({ id, title, text: content.value }, options);
      editor.element.prepend(aside);
      editor.element.querySelector("h2")!.after(...detailsLine(section, options.overview()));
      editors.push(editor);
      return editor.element;
    }
    // The value of a field that the template of this record does not have.
    const row = make("div", "", "field former");
    row.append(make("h2", title), make("span", asText(content, options.overview())), aside, ...detailsLine(section, options.overview()));
    return row;
  });
  const add = button(texts.newSection, () =>
    askName(texts.newSectionName, texts.add, "", (name) =>
      options.change(() => backend.addSection(page.id, name)),
    ),
  );
  add.id = "add-section";
  return { elements: [...elements, add], editors };
}

function editSection(page: Page, { id, title }: Section, options: FieldsOptions) {
  const dialog = $<HTMLDialogElement>("ask");
  const place = page.sections.findIndex((s) => s.id === id);
  const then = (work: () => Promise<unknown>) => () => {
    dialog.close();
    options.change(work);
  };
  const up = button(texts.moveUp, then(() => backend.movePart(id, page.sections[place - 2]?.id ?? null)));
  up.disabled = place === 0;
  const down = button(texts.moveDown, then(() => backend.movePart(id, page.sections[place + 1].id)));
  down.disabled = place === page.sections.length - 1;
  const buttons = make("div", "", "buttons");
  buttons.append(
    button(texts.rename, () =>
      askName(texts.newNameFor(title), texts.rename, title, (name) =>
        options.change(() => backend.renameSection(id, name)),
      ),
    ),
    up,
    down,
    button(texts.delete, then(() => backend.deletePart(id))),
    button(texts.cancel, () => dialog.close()),
  );
  ask(title, texts.editSectionText, [buttons]);
}
