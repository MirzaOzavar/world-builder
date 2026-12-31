// The records that were opened last, offered in the search field while it is empty.
// They are remembered for each world and campaign, on this computer only.
import type { RecordRow } from "./backend";
import { button, make } from "./dom";
import { icon, lookOf, paint } from "./look";
import { texts } from "./texts";

const SHOWN = 10;
/** One more is kept, since the open one is not offered. */
const KEPT = SHOWN + 5;
const keyOf = (place: string) => `recent ${place}`;

/** The latest first. */
export const lastOpened = (place: string): string[] => JSON.parse(localStorage.getItem(keyOf(place)) ?? "[]");

export function rememberOpened(place: string, record: string) {
  const now = [record, ...lastOpened(place).filter((r) => r !== record)].slice(0, KEPT);
  localStorage.setItem(keyOf(place), JSON.stringify(now));
}

type Now = { place: string | undefined; records: RecordRow[]; openPage: string | undefined };

export function setUpRecent(input: HTMLInputElement, now: () => Now, open: (record: string) => void) {
  const list = make("div");
  list.id = "recent";
  list.hidden = true;
  document.body.append(list);
  const hide = () => (list.hidden = true);
  const entries = () => [...list.querySelectorAll<HTMLElement>("button")];

  const show = () => {
    hide();
    const { place, records, openPage } = now();
    if (!place || input.value) return;
    const known = new Map(records.map((r) => [r.id, r]));
    const rows = lastOpened(place)
      .flatMap((id) => (id === openPage ? [] : (known.get(id) ?? [])))
      .slice(0, SHOWN);
    if (!rows.length) return;
    list.replaceChildren(
      make("h2", texts.recent),
      ...rows.map(({ id, name }) => {
        const look = lookOf(id);
        const entry = paint(button("", () => choose(id)), look);
        entry.append(icon(look.sign), make("span", name));
        entry.tabIndex = -1;
        return entry;
      }),
    );
    const at = input.getBoundingClientRect();
    Object.assign(list.style, { left: `${at.left}px`, top: `${at.bottom + 6}px`, width: `${Math.max(at.width, 260)}px` });
    list.hidden = false;
  };
  const choose = (id: string) => {
    hide();
    input.blur();
    open(id);
  };

  // The field keeps the cursor, and the click still arrives.
  list.onpointerdown = (event) => event.preventDefault();
  list.onmousedown = (event) => event.preventDefault();
  input.addEventListener("focus", show);
  input.addEventListener("click", () => list.hidden && show());
  // Emptied again, the field gives back what was open before, which has to be seen.
  input.addEventListener("input", hide);
  input.addEventListener("blur", hide);
  window.addEventListener("resize", hide);
  input.addEventListener("keydown", (event) => {
    if (list.hidden) return;
    if (event.key === "Escape") return void hide();
    const all = entries();
    const at = all.findIndex((e) => e.classList.contains("chosen"));
    if (event.key === "Enter") return (all[at] ?? all[0]).click();
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(all.length - 1, at + step));
    all[at]?.classList.remove("chosen");
    all[next].classList.add("chosen");
  });
}
