// A place to write several lines without bold letters or links, such as a note. It is
// used like a `textarea`, and can hold tables. What is stored stays plain text.
import { Editor, Extension } from "@tiptap/core";
import { Fragment, type Node, type Schema, Slice } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { make } from "./dom";
import { plainParts, written } from "./plain-tables";
import { tableBar, tables } from "./tables";

// Only lines and tables.
const plain = StarterKit.configure({
  blockquote: false, bold: false, bulletList: false, code: false, codeBlock: false, heading: false, horizontalRule: false,
  italic: false, link: false, listItem: false, listKeymap: false, orderedList: false, strike: false, underline: false,
});

const wordsOf = (node: Node) => node.textBetween(0, node.content.size, "\n", "\n");

function textOf(content: Fragment): string {
  const parts: string[] = [];
  content.forEach((block) => {
    if (block.type.name !== "table") return void parts.push(wordsOf(block));
    const rows: string[][] = [];
    block.forEach((row) => {
      const cells: string[] = [];
      row.forEach((cell) => void cells.push(wordsOf(cell)));
      rows.push(cells);
    });
    parts.push(written(rows));
  });
  return parts.join("\n");
}

function contentOf(schema: Schema, text: string): Fragment {
  const { paragraph, table, tableRow, tableHeader, tableCell } = schema.nodes;
  const lines = (all: string[]) => all.map((line) => paragraph.create(null, line ? schema.text(line) : null));
  const blocks = plainParts(text.replace(/\r\n?/g, "\n"), lines, (rows) => [
    table.create(null, rows.map((row, n) => tableRow.create(null, row.map((cell) => (n ? tableCell : tableHeader).create(null, lines(cell.split("\n"))))))),
  ]);
  return Fragment.from(blocks.flat());
}

/** What is pasted comes as plain text, but for tables. */
const pasting = Extension.create({
  name: "plainPasting",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handlePaste: (view, event) => {
          const data = event.clipboardData;
          const text = data?.getData("text/plain");
          if (!text || /<table[\s>]/i.test(data!.getData("text/html"))) return false;
          const content = contentOf(view.state.schema, text);
          const open = (node: Node | null) => (node?.type.name === "paragraph" ? 1 : 0);
          view.dispatch(view.state.tr.replaceSelection(new Slice(content, open(content.firstChild), open(content.lastChild))).scrollIntoView());
          return true;
        },
        clipboardTextSerializer: (slice) => textOf(slice.content),
      },
    }),
  ],
});

export class PlainArea {
  readonly element = make("div", "", "plain-area");
  readonly editor: Editor;
  /** Called after each change that the user makes. */
  oninput: (() => void) | undefined;
  /** As it was given, and the document that was made of it. */
  private given: { text: string; doc: Node };

  constructor(text: string, label: string, { hint = "", lines = 1 } = {}) {
    this.editor = new Editor({
      element: this.element,
      injectCSS: false,
      extensions: [plain, ...tables, pasting],
      editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, spellcheck: "false" } },
      onUpdate: () => {
        this.look();
        this.oninput?.();
      },
    });
    this.element.style.setProperty("--lines", String(lines));
    if (hint) this.element.dataset.hint = hint;
    this.given = { text: "", doc: this.editor.state.doc };
    this.value = text;
    tableBar(this.editor);
  }

  get value(): string {
    const { doc } = this.editor.state;
    // What was not touched stays letter by letter.
    return doc.eq(this.given.doc) ? this.given.text : textOf(doc.content).trimEnd();
  }

  set value(text: string) {
    const { state, view } = this.editor;
    const tr = state.tr.replaceWith(0, state.doc.content.size, contentOf(state.schema, text));
    view.dispatch(tr.setMeta("addToHistory", false).setMeta("preventUpdate", true));
    this.given = { text, doc: this.editor.state.doc };
    this.look();
  }

  set label(text: string) {
    this.editor.view.dom.setAttribute("aria-label", text);
  }

  private look() {
    const { doc } = this.editor.state;
    this.element.classList.toggle("empty", doc.childCount === 1 && !doc.firstChild!.content.size);
  }

  get hasFocus() {
    return this.editor.isFocused;
  }

  focus() {
    this.editor.commands.focus("end");
  }

  blur() {
    this.editor.view.dom.blur();
  }

  /** Called before the area itself looks at a key. */
  set onkeydown(look: (event: KeyboardEvent) => void) {
    this.element.addEventListener("keydown", look, true);
  }

  close() {
    this.editor.destroy();
  }
}
