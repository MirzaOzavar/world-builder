// The row of buttons on the map: lists that open under a button, and the strip of
// tools that "Edit map" opens. What the buttons do is decided in `main`.
import { $, button, make, withIcon } from "./dom";
import { icon, paint, type Look, type Sign } from "./look";
import { texts } from "./texts";

/** A line of a list: a heading, a rule, or something to click. */
export type Entry = { head: string } | "rule" | { text: string; does: () => void; sign?: Sign; on?: boolean; title?: string };

/** The tools that change the map, in the order of the strip. A gap parts what belongs together. */
export const MAP_TOOLS = {
  shape: { color: "nature", sign: "mountain" },
  environment: { color: "place", sign: "forest" },
  "paint-map": { color: "nation", sign: "flag" },
  "add-road": { color: "archive", sign: "road" },
  automize: { color: "campaign", sign: "network" },
  "pin-icons": { color: "faith", sign: "pin" },
  "name-pins": { color: "cosmos", sign: "search" },
} satisfies Record<string, Look>;
export type MapTool = keyof typeof MAP_TOOLS;

/** Says what a tool is called now, and whether it is in use. */
export function nameTool(id: MapTool, text: string, title: string) {
  const now = $(id);
  now.title = title;
  now.setAttribute("aria-label", text);
  if (now.textContent !== text) withIcon(now, MAP_TOOLS[id].sign, text);
}
export const pressTool = (id: MapTool, on: boolean) => $(id).setAttribute("aria-pressed", String(on));

/** Opens a list under a button. A click anywhere or Escape closes it. */
export function dropDown(start: HTMLElement, entries: () => Entry[]) {
  const area = make("div", "", "drop");
  const list = make("div");
  list.hidden = true;
  start.replaceWith(area);
  area.append(start, list);
  start.setAttribute("aria-expanded", "false");
  const close = () => {
    list.hidden = true;
    list.replaceChildren();
    start.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
  };
  // The button closes it by itself.
  const onClick = (event: Event) => !area.contains(event.target as Node) && close();
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (event.key === "Escape") {
      close();
      start.focus();
    } else if (step) {
      const all = [...list.querySelectorAll("button")];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[at < 0 ? (step > 0 ? 0 : all.length - 1) : (at + step + all.length) % all.length]?.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  };
  start.onclick = () => {
    if (!list.hidden) return close();
    list.replaceChildren(
      ...entries().map((entry) => {
        if (entry === "rule") return make("hr");
        if ("head" in entry) return make("h4", entry.head);
        const { text, does, sign, on, title } = entry;
        const one = button(text, () => {
          close();
          does();
        });
        if (sign) withIcon(one, sign, text);
        if (title) one.title = title;
        if (on !== undefined) one.setAttribute("aria-pressed", String(on));
        if (on) one.append(icon("check"));
        return one;
      }),
    );
    list.hidden = false;
    start.setAttribute("aria-expanded", "true");
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
  };
}

/** Two buttons for how a map is shown. */
export const flatOr3d = (in3d: boolean, change: (in3d: boolean) => void): HTMLElement[] =>
  [false, true].map((to) => {
    const one = button(to ? texts.show3d : texts.show2d, () => to !== in3d && change(to));
    one.title = to ? texts.show3dHelp : texts.show2dHelp;
    one.setAttribute("aria-pressed", String(to === in3d));
    return one;
  });

/** Whether the strip of tools is open. It stays so on every map. */
let editing = false;

/** Shows the strip where there is a map to change. */
export function showEditing(offered: boolean) {
  $("edit-map").hidden = !offered;
  $("edit-map").setAttribute("aria-pressed", String(editing));
  $("map-tools").hidden = !offered || !editing;
}

/** `stop` puts away the tool that is in use. */
export function setUpMapBar(stop: () => void) {
  const edit = withIcon($("edit-map"), "pencil", texts.editMap);
  edit.title = texts.editMapHelp;
  edit.onclick = () => {
    editing = !editing;
    if (!editing) stop();
    showEditing(true);
  };
  $("map-tools").setAttribute("aria-label", texts.editMap);
  for (const [id, look] of Object.entries(MAP_TOOLS)) paint($(id), look);
  // The panels begin where the buttons end, however many rows these need.
  const [row, tools] = [$("map-row"), $("map-tools")];
  const watch = new ResizeObserver(() => {
    const height = row.offsetHeight + (tools.offsetHeight && tools.offsetHeight + 8);
    if (height) $("map-area").style.setProperty("--bar", `${height}px`);
  });
  watch.observe(row);
  watch.observe(tools);
}
