// The small bar over selected text: bold, italic, heading, list, link, table, show to players.
import type { Editor } from "@tiptap/core";
import { CellSelection, isInTable } from "@tiptap/pm/tables";
import { $, button, make } from "./dom";
import { KEYS, type Keys } from "./keys";
import { icon, type Sign } from "./look";
import { addTable } from "./tables";
import { texts } from "./texts";
import { tells } from "./tip";

type Tool = { name: string; label: string; title: string; keys?: Keys; sign?: Sign; run: (editor: Editor, does: Does) => unknown };
/** What is done with the selection outside the text. */
type Does = { link: () => void; tell?: () => void };

const TOOLS: Tool[] = [
  { name: "bold", label: "B", title: texts.bold, keys: KEYS.bold, run: (e) => e.chain().focus().toggleBold().run() },
  { name: "italic", label: "I", title: texts.italic, keys: KEYS.italic, run: (e) => e.chain().focus().toggleItalic().run() },
  { name: "heading", label: texts.heading, title: texts.heading, keys: ["###", texts.shortcutWords.space], run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { name: "bulletList", label: texts.list, title: texts.list, keys: ["-", texts.shortcutWords.space], run: (e) => e.chain().focus().toggleBulletList().run() },
  { name: "link", label: texts.linkButton, title: texts.shortcutWords.linkSelected, keys: KEYS.link, run: (_, { link }) => link() },
  { name: "table", label: texts.tables.button, title: texts.tables.add, keys: KEYS.table, run: (e) => addTable(e) },
  { name: "tell", label: "", sign: "eye", title: texts.showing.passage, run: (_, { tell }) => tell?.() },
];

/** What a cell cannot hold. */
const NOT_IN_CELLS = ["heading", "bulletList", "table"];

/** Between the bar and the text, and between it and the edge of the window. */
const GAP = 7;

/** Shows the bar while something in this text is selected. `short` is for the text of a
 * field, which has no headings. `link` asks for a record and links the selection to it. */
export function formatBar(editor: Editor, short: boolean, does: Does) {
  const { dom } = editor.view;
  const tools = TOOLS.filter((t) => (!short || t.name !== "heading") && (does.tell || t.name !== "tell"));
  let bar: HTMLElement | undefined;
  /** While the mouse still selects, the bar would be in its way. */
  let selecting = false;
  /** Put away with Esc, until something else is selected. */
  let unwanted = false;

  const hide = () => {
    if (!bar) return;
    bar.remove();
    bar = undefined;
    document.removeEventListener("scroll", place, true);
    window.removeEventListener("resize", place);
  };

  const build = () => {
    const element = make("div", "", "format-bar");
    element.setAttribute("role", "toolbar");
    element.setAttribute("aria-label", texts.formatBar);
    // Keeps the selection in the text while a button is pressed.
    element.addEventListener("mousedown", (event) => event.preventDefault());
    for (const { name, label, sign, title, keys, run } of tools) {
      const one = button(label, () => run(editor, does));
      if (sign) one.append(icon(sign));
      one.dataset.format = name;
      if (keys) tells(one, title, keys);
      else {
        one.title = title;
        one.setAttribute("aria-label", title);
      }
      element.append(one);
    }
    document.body.append(element);
    document.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return element;
  };

  function place() {
    if (!bar) return;
    const { from, to } = editor.state.selection;
    const start = editor.view.coordsAtPos(from, 1);
    const end = editor.view.coordsAtPos(to, -1);
    const seen = $("page-area").getBoundingClientRect();
    const { width, height } = bar.getBoundingClientRect();
    bar.style.visibility = end.bottom < seen.top || start.top > seen.bottom ? "hidden" : "";
    const oneLine = Math.abs(start.top - end.top) < 4;
    const left = oneLine ? (start.left + end.right - width) / 2 : start.left;
    bar.style.left = `${Math.max(GAP, Math.min(left, innerWidth - width - GAP))}px`;
    const above = start.top - height - GAP;
    // At the top edge it goes below a short selection, and stays in sight over a long one.
    const top = above >= seen.top ? above : end.bottom + height + GAP < seen.bottom ? end.bottom + GAP : seen.top + GAP;
    bar.style.top = `${top}px`;
  }

  const look = () => {
    const { selection, doc } = editor.state;
    const { from, to, empty } = selection;
    // Over whole cells stands the bar of the table.
    const calm = !(selection instanceof CellSelection);
    const wanted = !empty && calm && !selecting && !unwanted && editor.view.hasFocus() && !!doc.textBetween(from, to, " ").trim();
    if (!wanted) return hide();
    bar ??= build();
    const inCell = isInTable(editor.state);
    for (const one of bar.children as Iterable<Element> & HTMLCollection) {
      (one as HTMLElement).hidden = inCell && NOT_IN_CELLS.includes((one as HTMLElement).dataset.format!);
      one.setAttribute("aria-pressed", String(editor.isActive((one as HTMLElement).dataset.format!)));
    }
    place();
  };

  const selected = () => {
    selecting = false;
    // The browser tells the editor of the last change a moment later.
    setTimeout(() => editor.isDestroyed || look());
  };
  dom.addEventListener("pointerdown", () => {
    selecting = true;
    hide();
    document.addEventListener("pointerup", selected, { once: true });
    document.addEventListener("pointercancel", selected, { once: true });
  });
  dom.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !bar) return;
    event.preventDefault();
    event.stopPropagation();
    unwanted = true;
    hide();
  });
  editor.on("selectionUpdate", () => void (unwanted = false));
  editor.on("transaction", look);
  editor.on("focus", look);
  editor.on("blur", hide);
  editor.on("destroy", hide);
}
