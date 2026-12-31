// The menu that a right-click opens, in one place for the whole window. What stands in
// it is said by whoever drew the thing that was clicked.
import { button, make } from "./dom";
import { icon, type Sign } from "./look";
import { isMac } from "./steps";
import { texts } from "./texts";

/** One line of a menu. With `inside` it opens other lines in place of these. */
export type Entry = { text: string; sign?: Sign; help?: string; deletes?: boolean; off?: boolean } & (
  | { run: () => void; inside?: undefined }
  | { inside: () => Entry[] }
);
/** What belongs together stands between two lines. Empty groups are left out. */
export type Menu = { title: string; groups: Entry[][] };
type At = { x: number; y: number };

const GAP = 6;
/** So far the pointer may move while the right button is held, for it to be a click. */
const STILL = 5;

const offered = new WeakMap<Element, () => Menu | undefined>();

/** Says what a right-click on an element, or on something in it, offers. */
export function offers<T extends Element>(element: T, menu: () => Menu | undefined): T {
  offered.set(element, menu);
  return element;
}

let open: { element: HTMLElement; close: () => void } | undefined;
export const closeMenu = () => open?.close();

export function openMenu(at: At, { title, groups }: Menu) {
  closeMenu();
  const before = document.activeElement as HTMLElement | null;
  const element = make("div", "", "context-menu");
  element.setAttribute("role", "menu");
  element.setAttribute("aria-label", title);
  element.tabIndex = -1;

  const lines = () => [...element.querySelectorAll<HTMLButtonElement>("button:enabled")];
  const show = (groups: Entry[][], back?: () => void, name = title) => {
    const head = make("div", name, "title");
    if (back) {
      const up = button("", back, "up");
      up.append(icon("back"), make("span", name));
      up.setAttribute("aria-label", texts.menuBack);
      head.replaceChildren(up);
    }
    const parts = groups
      .filter((group) => group.length)
      .map((group) => {
        const part = make("div", "", "group");
        part.setAttribute("role", "group");
        part.append(...group.map((entry) => line(entry, groups)));
        return part;
      });
    element.replaceChildren(head, ...parts);
    place();
  };
  const line = (entry: Entry, among: Entry[][]) => {
    const row = button("", () => {
      if (entry.inside) {
        show([entry.inside()], () => (show(among), lines()[0]?.focus()), entry.text);
        return lines()[1]?.focus();
      }
      close();
      entry.run();
    });
    row.setAttribute("role", "menuitem");
    row.classList.toggle("deletes", !!entry.deletes);
    row.disabled = !!entry.off;
    if (entry.help) row.title = entry.help;
    row.append(entry.sign ? icon(entry.sign) : make("i"), make("span", entry.text));
    if (entry.inside) {
      row.setAttribute("aria-haspopup", "menu");
      row.append(icon("forward"));
    }
    return row;
  };
  /** Beside the pointer, and always whole in the window. */
  const place = () => {
    const { width, height } = element.getBoundingClientRect();
    const left = at.x + width + GAP > innerWidth ? at.x - width : at.x;
    const top = at.y + height + GAP > innerHeight ? Math.min(at.y, innerHeight - GAP) - height : at.y;
    element.style.left = `${Math.max(GAP, Math.min(left, innerWidth - width - GAP))}px`;
    element.style.top = `${Math.max(GAP, top)}px`;
  };
  const close = () => {
    if (open?.element !== element) return;
    open = undefined;
    const had = element.contains(document.activeElement);
    element.remove();
    removeEventListener("pointerdown", outside, true);
    removeEventListener("wheel", outside, true);
    removeEventListener("keydown", keys, true);
    removeEventListener("resize", close);
    removeEventListener("blur", close);
    if (had && before?.isConnected) before.focus({ preventScroll: true });
  };
  const outside = (event: Event) => {
    if (!element.contains(event.target as Node)) close();
  };
  const keys = (event: KeyboardEvent) => {
    const all = lines();
    const now = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = { ArrowDown: now + 1, ArrowUp: now < 0 ? all.length - 1 : now - 1, Home: 0, End: all.length - 1 }[event.key];
    const chosen = all[now];
    if (to !== undefined) all[(to + all.length) % all.length]?.focus();
    else if (event.key === "Escape" || event.key === "Tab") close();
    else if (event.key === "ArrowRight" && chosen?.hasAttribute("aria-haspopup")) chosen.click();
    else if (event.key === "ArrowLeft") element.querySelector<HTMLElement>(".up")?.click();
    else if (event.key === "Enter" || event.key === " ") chosen?.click();
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      // The next one that begins with this letter.
      const begins = (b: HTMLElement) => b.textContent!.toLocaleLowerCase().startsWith(event.key.toLocaleLowerCase());
      [...all.slice(now + 1), ...all.slice(0, now + 1)].find(begins)?.focus();
    } else return;
    // The map and the texts listen to the same keys.
    event.preventDefault();
    event.stopPropagation();
  };
  element.oncontextmenu = (event) => (event.preventDefault(), event.stopPropagation());

  open = { element, close };
  // What is open as a dialog lies over everything else.
  (document.querySelector("dialog[open]") ?? document.body).append(element);
  show(groups);
  element.focus({ preventScroll: true });
  addEventListener("pointerdown", outside, true);
  addEventListener("wheel", outside, true);
  addEventListener("keydown", keys, true);
  addEventListener("resize", close);
  addEventListener("blur", close);
}

/** Where it was clicked. With a key there is no such place, so the menu opens at the
 * thing itself. */
function placeOf(event: MouseEvent, target: Element): At {
  const { left, right, top, bottom } = target.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  if ((x || y) && x >= left && x <= right && y >= top && y <= bottom) return { x, y };
  return { x: left + 12, y: Math.min(bottom, innerHeight) };
}

const WRITTEN = "input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable=true]";
const selected = (target: Element) => {
  const selection = getSelection();
  return !!selection && !selection.isCollapsed && selection.containsNode(target, true);
};

/** `linked` tells what is offered for a link to a record, wherever that stands. */
export function setUpMenus(linked: (target: Element) => Menu | undefined) {
  document.addEventListener("contextmenu", (event) => {
    if (event.defaultPrevented) return;
    const target = event.target as Element;
    let menu = linked(target);
    let of: Element = target;
    for (let at: Element | null = target; at && !menu; at = at.parentElement) {
      // Cutting, pasting and the spelling are offered by the system.
      if (at.matches(WRITTEN)) return;
      menu = offered.get(at)?.();
      of = at;
    }
    // So is copying, and what can be done with a picture.
    if (!menu && (selected(target) || target.matches("img, select"))) return;
    // What the web view offers besides would only load the window anew.
    event.preventDefault();
    if (menu) openMenu(placeOf(event, of), menu);
  });
  // The other systems have a key for it.
  if (!isMac) return;
  document.addEventListener("keydown", (event) => {
    if (event.key !== "F10" || !event.shiftKey) return;
    event.preventDefault();
    document.activeElement?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));
  });
}

/** Tells of a right-click on something that the right button also moves. Some systems
 * announce the menu when the button goes down, before it is known which one is meant. */
export function onRightClick(element: HTMLElement, clicked: (pressed: PointerEvent) => void) {
  let from: PointerEvent | undefined;
  let moved = false;
  element.addEventListener(
    "pointerdown",
    (event) => {
      from = event.button === 2 || (isMac && event.button === 0 && event.ctrlKey) ? event : undefined;
      moved = false;
    },
    true,
  );
  const far = (event: PointerEvent) => !!from && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > STILL;
  element.addEventListener("pointermove", (event) => void (moved ||= far(event)), true);
  element.addEventListener("pointerup", (event) => {
    const pressed = moved || far(event) ? undefined : from;
    from = undefined;
    if (pressed) clicked(pressed);
  });
  element.addEventListener("contextmenu", (event) => event.preventDefault());
}
