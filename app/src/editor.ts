import { Editor, Extension } from "@tiptap/core";
import Link from "@tiptap/extension-link";
import { Markdown } from "@tiptap/markdown";
import { DOMSerializer } from "@tiptap/pm/model";
import { PluginKey } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { backend, type Named } from "./backend";
import { openBeside, wantsBeside } from "./beside";
import { formatBar } from "./format-bar";
import { lookOf, topic } from "./look";
import { chooseRecord, plain } from "./linking";
import { linkTo, recordOf } from "./record-links";
import { tableBar, tables } from "./tables";
import { texts } from "./texts";

export type EditorOptions = {
  records: () => Named[];
  openRecord: (id: string) => void;
  /** Called when a record was created from the editor. */
  recordAdded: () => void;
  /** The record whose page it is. */
  own?: string;
  /** Shows some words, with their links, to the players. */
  tell?: (words: string) => void;
  onState: (state: "saving" | "saved") => void;
  onError: (error: unknown) => void;
};

/** A text that has no identity yet gets one when it is first saved. */
type Written = { id: string | null; title: string; text: string };

type Kind = {
  /** Without a title, for the short text of a field. */
  plain?: boolean;
  /** Stores the text, and tells the identity it then has. */
  save?: (text: string) => Promise<string>;
};

type Entry = { id: string | null; name: string };

/** A link to a record has the color of what that record is about. */
const RecordLink = Link.extend({
  renderHTML({ HTMLAttributes, ...rest }) {
    const href = String(HTMLAttributes.href ?? "");
    const record = recordOf(href);
    const style = record ? `--topic: ${topic(lookOf(record))}` : undefined;
    return this.parent!({ ...rest, HTMLAttributes: { ...HTMLAttributes, style } });
  },
}).configure({
  openOnClick: false,
  autolink: false,
  protocols: ["record"],
  isAllowedUri: (url, context) => !!recordOf(url) || context.defaultValidate(url),
});

const withLinks = [StarterKit.configure({ link: false }), RecordLink, ...tables];

/** Opens the record whose link was clicked. */
function followLink(event: MouseEvent, openRecord: (id: string) => void): boolean {
  const record = recordOf((event.target as HTMLElement).closest("a")?.getAttribute("href") ?? "");
  if (!record) return false;
  const open = wantsBeside(event) && !(event.target as HTMLElement).closest("#players") ? openBeside : openRecord;
  open(record);
  return true;
}

/** A text to look at, drawn as the editor draws it. */
export class ReadOnlyText {
  readonly element = document.createElement("div");
  private readonly editor: Editor;

  constructor(text: string, openRecord: (id: string) => void) {
    this.element.className = "text";
    this.editor = new Editor({
      element: this.element,
      editable: false,
      injectCSS: false,
      extensions: [...withLinks, Markdown],
      content: text,
      contentType: "markdown",
      editorProps: { handleClick: (_view, _pos, event) => followLink(event, openRecord) },
    });
  }

  close() {
    this.editor.destroy();
  }
}

let drawer: Editor | undefined;

/** The same for paper, where nothing is clicked. A link to a record leads to the place
 * that `placeOf` tells, and is plain text without one. Other links stay. */
export function drawText(markdown: string, placeOf: (record: string) => string | undefined): DocumentFragment {
  drawer ??= new Editor({ element: null, injectCSS: false, extensions: [...withLinks, Markdown] });
  const { schema, markdown: reader } = drawer;
  const { content } = schema.nodeFromJSON(reader!.parse(markdown));
  const drawn = DOMSerializer.fromSchema(schema).serializeFragment(content) as DocumentFragment;
  for (const link of drawn.querySelectorAll("a")) {
    const record = recordOf(link.getAttribute("href") ?? "");
    if (!record) continue;
    const place = placeOf(record);
    if (!place) {
      link.replaceWith(...link.childNodes);
      continue;
    }
    for (const { name } of [...link.attributes]) link.removeAttribute(name);
    link.href = `#${place}`;
  }
  return drawn;
}

/** One section of a page: its title and the text. Saves by itself. */
export class SectionEditor {
  readonly editor: Editor;
  readonly element: HTMLElement;
  private timer: number | undefined;
  /** The text as it is stored, as far as this editor knows. */
  private stored: string;
  /** One at a time, so that a first save has given the identity to the next. */
  private saving: Promise<void> = Promise.resolve();
  /** How many saves are on their way. */
  private writing = 0;

  constructor(
    private readonly section: Written,
    private readonly options: EditorOptions,
    private readonly kind: Kind = {},
  ) {
    this.stored = section.text;
    this.element = document.createElement("article");
    const title = document.createElement("h2");
    title.textContent = section.title;
    const text = document.createElement("div");
    if (kind.plain) this.element.append(text);
    else this.element.append(title, text);

    this.editor = new Editor({
      element: text,
      injectCSS: false,
      extensions: [
        ...withLinks,
        Markdown,
        recordLinks(options),
        linkKey(() => chooseRecord(this.editor, options)),
      ],
      content: section.text,
      contentType: "markdown",
      editorProps: {
        attributes: { role: "textbox", "aria-label": section.title, spellcheck: "false" },
        handleClick: (_view, _pos, event) => followLink(event, options.openRecord),
      },
      onUpdate: () => {
        options.onState("saving");
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => void this.save(), 500);
      },
    });

    tableBar(this.editor);
    const { tell } = options;
    formatBar(this.editor, !!kind.plain, {
      link: () => chooseRecord(this.editor, options),
      tell: tell && (() => tell(this.selected())),
    });
  }

  /** The selected words as they would be stored. */
  private selected(): string {
    const { doc, selection } = this.editor.state;
    return this.editor.markdown!.serialize(doc.cut(selection.from, selection.to).toJSON());
  }

  /** Writes waiting changes now. */
  save(): Promise<void> {
    if (this.timer === undefined) return this.saving;
    clearTimeout(this.timer);
    this.timer = undefined;
    const text = this.editor.getMarkdown().trimEnd();
    this.writing++;
    this.saving = this.saving.then(() => this.store(text));
    return this.saving;
  }

  private async store(text: string) {
    const { section, kind } = this;
    try {
      if (kind.save) section.id = await kind.save(text);
      else await backend.saveText(section.id!, text);
      this.stored = text;
      this.writing--;
      if (!this.waiting) this.options.onState("saved");
    } catch (error) {
      this.writing--;
      this.options.onError(error);
    }
  }

  /** Whether something is not stored yet. */
  get waiting() {
    return this.timer !== undefined || this.writing > 0;
  }

  get id() {
    return this.section.id;
  }

  /** Shows a text that came from the other computer, leaving the cursor where it
   * is. What the user is writing at this moment is newer and stays. */
  receive(text: string) {
    if (text === this.stored || this.waiting) return;
    this.stored = text;
    const { from, to } = this.editor.state.selection;
    this.editor.commands.setContent(text, { contentType: "markdown", emitUpdate: false });
    const end = this.editor.state.doc.content.size;
    this.editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
  }

  async close() {
    await this.save();
    this.editor.destroy();
  }
}

/** The key that links the selected words. */
const linkKey = (choose: () => void) =>
  Extension.create({
    name: "linkKey",
    addKeyboardShortcuts: () => ({
      "Mod-l": () => {
        choose();
        return true;
      },
    }),
  });

/** Typing @ offers records to link to, and creating one that does not exist. */
function recordLinks(options: EditorOptions) {
  return Extension.create({
    name: "recordLinks",
    addProseMirrorPlugins() {
      const list = document.createElement("ul");
      list.className = "suggestions";
      let entries: Entry[] = [];
      let chosen = 0;
      let current: SuggestionProps<Entry> | undefined;

      const draw = () => {
        list.replaceChildren(
          ...entries.map((entry, i) => {
            const item = document.createElement("li");
            item.textContent = entry.id ? entry.name : texts.create(entry.name);
            item.classList.toggle("chosen", i === chosen);
            item.addEventListener("mousedown", (e) => {
              e.preventDefault();
              current?.command(entry);
            });
            return item;
          }),
        );
        const place = current?.clientRect?.();
        if (place) {
          list.style.left = `${Math.min(place.left, innerWidth - 260)}px`;
          list.style.top = `${place.bottom + 4}px`;
        }
      };
      const show = (props: SuggestionProps<Entry>) => {
        current = props;
        entries = props.items;
        chosen = 0;
        draw();
      };

      return [
        Suggestion<Entry>({
          editor: this.editor,
          pluginKey: new PluginKey("recordLinks"),
          char: "@",
          allowSpaces: true,
          items: ({ query }) => {
            const wanted = plain(query.trim());
            const found: Entry[] = options
              .records()
              .filter((r) => plain(r.name).includes(wanted))
              .slice(0, 8);
            const exists = options.records().some((r) => plain(r.name) === wanted);
            if (wanted && !exists && query.length < 60) found.push({ id: null, name: query.trim() });
            return found;
          },
          command: ({ editor, range, props }) => {
            const insert = (id: string) =>
              editor
                .chain()
                .focus()
                .insertContentAt(range, [
                  { type: "text", text: props.name, marks: [{ type: "link", attrs: { href: linkTo({ id, name: props.name }, props.name) } }] },
                  { type: "text", text: " " },
                ])
                .unsetMark("link")
                .run();
            if (props.id) insert(props.id);
            else {
              backend
                .addRecord(props.name)
                .then((id) => {
                  insert(id);
                  options.recordAdded();
                })
                .catch(options.onError);
            }
          },
          render: () => ({
            onStart: (props) => {
              document.body.append(list);
              show(props);
            },
            onUpdate: show,
            onKeyDown: ({ event }) => {
              if (!entries.length) return false;
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                const step = event.key === "ArrowDown" ? 1 : -1;
                chosen = (chosen + step + entries.length) % entries.length;
                draw();
                return true;
              }
              if (event.key === "Enter" || event.key === "Tab") {
                current?.command(entries[chosen]);
                return true;
              }
              return false;
            },
            onExit: () => list.remove(),
          }),
        }),
      ];
    },
  });
}
