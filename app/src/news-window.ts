// The window with the notes of all versions. It is loaded only when it opens.
import "./news.css";
import { $, button, make } from "./dom";
import { isNewer } from "./news";
import { NOTES, type Note } from "./patch-notes";
import { texts } from "./texts";

const t = texts.news;
const PARTS = ["added", "changed", "fixed", "removed"] as const;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function draw(note: Note, open: boolean): HTMLElement {
  const area = make("details");
  area.open = open;
  area.dataset.version = note.version;
  const head = make("summary");
  head.append(make("strong", note.title), make("small", t.versionOf(note.version, day.format(new Date(note.date)))));
  area.append(head);
  for (const part of PARTS) {
    const lines = note[part];
    if (!lines) continue;
    const list = make("ul");
    list.append(...lines.map((line) => make("li", line)));
    area.append(make("h4", t.parts[part], part), list);
  }
  return area;
}

export function openNews(since?: string) {
  const dialog = $<HTMLDialogElement>("news");
  const fresh = since ? NOTES.filter((n) => isNewer(n.version, since)) : NOTES.slice(0, 1);
  const earlier = NOTES.slice(fresh.length);
  const list = make("div", "", "versions");
  list.tabIndex = -1;
  if (fresh.length > 1) list.append(make("p", t.several(fresh.length)));
  list.append(
    ...fresh.map((note) => draw(note, true)),
    ...(earlier.length ? [make("h3", t.earlier)] : []),
    ...earlier.map((note) => draw(note, false)),
  );
  dialog.setAttribute("aria-label", t.title);
  dialog.replaceChildren(make("h2", t.title), list, button(texts.close, () => dialog.close(), "main"));
  if (!dialog.open) dialog.showModal();
  list.scrollTop = 0;
  // Not on the first line, which would get a ring. The arrows scroll.
  list.focus({ preventScroll: true });
}
