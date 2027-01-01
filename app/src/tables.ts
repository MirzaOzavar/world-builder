// Tables in a text: how they behave while one writes, and the small bar at the one
// that the cursor is in.
import { type Editor, Extension, type Extensions } from "@tiptap/core";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { Fragment, type Node, type Schema } from "@tiptap/pm/model";
import { type EditorState, Plugin, TextSelection, type Transaction } from "@tiptap/pm/state";
import { CellSelection, isInTable, selectedRect } from "@tiptap/pm/tables";
import { $, button, make } from "./dom";
import { KEYS } from "./keys";
import { icon } from "./look";
import { texts } from "./texts";
import { tells } from "./tip";

/** How large a new table is, with its heading. */
const ROWS = 3;
const COLUMNS = 3;

// One that is pasted may have cells that go over several. They cannot be stored.
const single = { default: 1, parseHTML: () => 1, renderHTML: () => ({}) };
const ofCell = {
  content: "paragraph+",
  addAttributes() {
    return { ...(this as unknown as { parent?: () => object }).parent?.(), colspan: single, rowspan: single };
  },
};

const cellsOf = (schema: Schema) => [schema.nodes.tableHeader, schema.nodes.tableCell] as const;

/** The first row is the heading, and no other, as it is stored. */
function headingFirst(state: EditorState): Transaction | null {
  const [head, cell] = cellsOf(state.schema);
  const { tr } = state;
  state.doc.descendants((node, at) => {
    if (node.type.name !== "table") return !node.isTextblock;
    node.forEach((row, offset, n) => {
      row.forEach((one, inRow) => {
        const wanted = n ? cell : head;
        if (one.type !== wanted) tr.setNodeMarkup(at + 1 + offset + 1 + inRow, wanted, one.attrs);
      });
    });
    return false;
  });
  return tr.docChanged ? tr : null;
}

/** Cells that go over several, as spreadsheets have them, become one that is written in and
 * empty ones, so that all others stay in their column. */
function withSingleCells(html: string): string {
  if (!/(?:col|row)span/i.test(html)) return html;
  const read = new DOMParser().parseFromString(html, "text/html");
  for (const table of read.querySelectorAll("table")) {
    const rows = [...table.rows];
    const taken = rows.map(() => [] as HTMLTableCellElement[]);
    rows.forEach((row, n) => {
      let at = 0;
      for (const cell of [...row.cells]) {
        while (taken[n][at]) at++;
        const [wide, high] = [cell.colSpan, Math.min(cell.rowSpan || rows.length, rows.length - n)];
        cell.removeAttribute("colspan");
        cell.removeAttribute("rowspan");
        for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) taken[n + y][at + x] = x || y ? read.createElement("td") : cell;
      }
    });
    rows.forEach((row, n) => row.replaceChildren(...Array.from(taken[n], (cell) => cell ?? read.createElement("td"))));
  }
  return read.documentElement.outerHTML;
}

/** The cells in a line that was typed as "| Item | Price |". */
function typedCells(line: Node): Fragment[] | undefined {
  const text = line.textBetween(0, line.content.size, undefined, "\ufffc");
  if (!/^\s*\|(?:[^|]*\|){2,}\s*$/.test(text) || !/[^|\s]/.test(text)) return undefined;
  const signs = [...text.matchAll(/\|/g)].map((m) => m.index);
  return signs.slice(1).map((end, n) => {
    let from = signs[n] + 1;
    while (from < end && /\s/.test(text[from])) from++;
    while (end > from && /\s/.test(text[end - 1])) end--;
    return line.content.cut(from, end);
  });
}

function newTable(schema: Schema, heads: (Fragment | null)[], rows: number): Node {
  const [head, cell] = cellsOf(schema);
  const { paragraph, table, tableRow } = schema.nodes;
  const row = (n: number) =>
    tableRow.create(null, heads.map((words) => (n ? cell : head).create(null, paragraph.create(null, n ? null : words))));
  return table.create(null, Array.from({ length: rows }, (_, n) => row(n)));
}

/** Puts a new table where the cursor is: in the place of an empty line, or else below
 * what stands there. Never into a list or another table. */
export function addTable(editor: Editor) {
  const { state, view } = editor;
  const { $to } = state.selection;
  const block = $to.depth ? $to.node(1) : undefined;
  const isEmpty = block?.type.name === "paragraph" && !block.content.size;
  const from = !$to.depth ? $to.pos : isEmpty ? $to.before(1) : $to.after(1);
  const tr = state.tr.replaceWith(from, isEmpty ? $to.after(1) : from, newTable(state.schema, Array(COLUMNS).fill(null), ROWS));
  view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(from + 1))).scrollIntoView());
  view.focus();
}

const typing = Extension.create({
  name: "typingTables",
  // Before a new line is made.
  priority: 200,
  addKeyboardShortcuts() {
    return {
      "Mod-Shift-t": ({ editor }) => {
        if (!isInTable(editor.state)) addTable(editor);
        return true;
      },
      Enter: ({ editor: { state, view } }) => {
        const { $from, empty } = state.selection;
        if (!empty || $from.depth !== 1 || $from.parent.type.name !== "paragraph" || $from.parentOffset !== $from.parent.content.size) return false;
        const heads = typedCells($from.parent);
        if (!heads) return false;
        const from = $from.before();
        const table = newTable(state.schema, heads, 2);
        const tr = state.tr.replaceWith(from, $from.after(), table);
        const second = from + 1 + table.firstChild!.nodeSize;
        view.dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(second))).scrollIntoView());
        return true;
      },
    };
  },
  addProseMirrorPlugins: () => [
    new Plugin({
      props: { transformPastedHTML: withSingleCells },
      appendTransaction: (changes, _, state) => (changes.some((c) => c.docChanged) ? headingFirst(state) : null),
    }),
  ],
});

/** What an editor needs for tables. */
export const tables: Extensions = [
  Table.extend({
    renderMarkdown(node, help, context) {
      // Not padded, or one long cell would change every line.
      const text = this.parent!(node, help, context);
      return text.replace(/^\| [-| ]+ \|$/m, (rule) => rule.replace(/-+/g, "---")).replace(/ {2,}/g, " ").trim();
    },
  }).configure({ renderWrapper: true }),
  TableRow,
  TableHeader.extend(ofCell),
  TableCell.extend(ofCell),
  typing,
];

// ---- the bar -----------------------------------------------------------------------------

/** Between the bar and the table, and between it and the edge of the window. */
const GAP = 6;

type Tool = { name: string; sign: string; title: string; run: (editor: Editor) => unknown; off?: (editor: Editor) => boolean };

const or = (done: boolean, editor: Editor) => done || editor.commands.deleteTable();
/** Nothing stands above the heading. */
const inHeading = ({ state }: Editor) => selectedRect(state).top === 0;

const { tables: words } = texts;
const TOOLS: [string, Tool[]][] = [
  [
    words.row,
    [
      { name: "row-above", sign: "↑ +", title: words.rowAbove, run: (e) => e.chain().focus().addRowBefore().run(), off: inHeading },
      { name: "row-below", sign: "↓ +", title: words.rowBelow, run: (e) => e.chain().focus().addRowAfter().run() },
      { name: "row-delete", sign: "−", title: words.deleteRow, run: (e) => or(e.chain().focus().deleteRow().run(), e) },
    ],
  ],
  [
    words.column,
    [
      { name: "column-left", sign: "← +", title: words.columnLeft, run: (e) => e.chain().focus().addColumnBefore().run() },
      { name: "column-right", sign: "→ +", title: words.columnRight, run: (e) => e.chain().focus().addColumnAfter().run() },
      { name: "column-delete", sign: "−", title: words.deleteColumn, run: (e) => or(e.chain().focus().deleteColumn().run(), e) },
    ],
  ],
];

/** Shows a bar below the table that the cursor is in, and on an empty line a small button
 * that puts a table there. */
export function tableBar(editor: Editor) {
  const { dom } = editor.view;
  let shown: HTMLElement | undefined;
  let kind: "bar" | "button" | undefined;

  const hide = () => {
    if (!shown) return;
    shown.remove();
    shown = kind = undefined;
    document.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
  };

  const build = (wanted: "bar" | "button") => {
    hide();
    kind = wanted;
    if (wanted === "button") {
      shown = tells(button("", () => addTable(editor), "add-table"), words.add, KEYS.table);
      shown.append(icon("table"));
    } else {
      shown = make("div", "", "format-bar table-bar");
      shown.setAttribute("role", "toolbar");
      shown.setAttribute("aria-label", words.change);
      for (const [label, tools] of TOOLS) {
        const group = make("span");
        group.append(make("small", label));
        for (const { name, sign, title, run } of tools) {
          const one = button(sign, () => run(editor));
          one.dataset.table = name;
          one.title = title;
          one.setAttribute("aria-label", title);
          group.append(one);
        }
        shown.append(group);
      }
      const remove = button("", () => editor.chain().focus().deleteTable().run());
      remove.dataset.table = "delete";
      remove.title = words.deleteTable;
      remove.setAttribute("aria-label", words.deleteTable);
      remove.append(icon("trash"));
      shown.append(remove);
    }
    // Keeps the cursor in the text while a button is pressed.
    shown.addEventListener("mousedown", (event) => event.preventDefault());
    // What is open as a dialog lies over everything else.
    (dom.closest("dialog") ?? document.body).append(shown);
    document.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
  };

  /** The element that the cursor is in, right below the text or a cell further up. */
  const at = () => {
    const { $from } = editor.state.selection;
    const found = $from.depth ? editor.view.nodeDOM($from.before(1)) : null;
    return found instanceof HTMLElement ? found : undefined;
  };

  function place() {
    const of = at();
    if (!shown || !of) return;
    const seen = (dom.closest("dialog") ?? $("page-area")).getBoundingClientRect();
    const box = of.getBoundingClientRect();
    const { width, height } = shown.getBoundingClientRect();
    shown.style.visibility = box.bottom < seen.top || box.top > seen.bottom ? "hidden" : "";
    if (kind === "button") {
      shown.style.left = `${box.right - width}px`;
      shown.style.top = `${box.top + (box.height - height) / 2}px`;
      return;
    }
    shown.style.left = `${Math.max(GAP, Math.min(box.left, innerWidth - width - GAP))}px`;
    // Below, because what stands above a table often says what it is about. Where there is
    // no room it goes above, and over a long table it stays in sight at the lower edge.
    const above = box.top - height - GAP;
    const fits = box.bottom + GAP + height <= Math.min(seen.bottom, innerHeight);
    const top = fits ? box.bottom + GAP : above >= seen.top ? above : Math.min(seen.bottom, innerHeight) - height - GAP;
    shown.style.top = `${top}px`;
  }

  const look = () => {
    const { state } = editor;
    const { selection } = state;
    const inTable = isInTable(state);
    // Over selected words stands the bar for these.
    const calm = selection.empty || selection instanceof CellSelection;
    const { $from } = selection;
    const isEmpty = selection.empty && $from.depth === 1 && $from.parent.type.name === "paragraph" && !$from.parent.content.size;
    const wanted = !editor.view.hasFocus() || !calm ? undefined : inTable ? "bar" : isEmpty ? "button" : undefined;
    if (!wanted) return hide();
    if (kind !== wanted) build(wanted);
    if (wanted === "bar") {
      for (const tool of TOOLS.flatMap(([, tools]) => tools)) {
        shown!.querySelector<HTMLButtonElement>(`[data-table="${tool.name}"]`)!.disabled = !!tool.off?.(editor);
      }
    }
    place();
  };
  editor.on("transaction", look);
  editor.on("focus", look);
  editor.on("blur", hide);
  editor.on("destroy", hide);
}
