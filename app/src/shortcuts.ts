// The list of all keys and other quick ways, so that nobody has to know them by heart.
import { $, ask, button, make, withIcon } from "./dom";
import { isMac } from "./steps";
import { texts } from "./texts";

/** Keys as they are written on the keyboard of this system. */
const ctrl = isMac ? "⌘" : "Ctrl";
const shift = isMac ? "⇧" : "Shift";
const words = texts.shortcutWords;

/** The keys for finding and replacing, as a button tells them. */
export const replaceKeys = isMac ? "⇧⌘H" : "Ctrl+Shift+H";

/** Keys that are pressed together, and other ways to the same. */
type Ways = string[][];

const LIST: [string, [Ways, string][]][] = [
  [
    words.everywhere,
    [
      [[[ctrl, "K"]], words.search],
      [isMac ? [["⌘", "["], [words.sideButton]] : [["Alt", "←"], [words.sideButton]], words.back],
      [isMac ? [["⌘", "]"], [words.sideButton]] : [["Alt", "→"], [words.sideButton]], words.forward],
      [[[ctrl, shift, "N"]], words.note],
      [[[ctrl, shift, "H"]], words.replace],
      [[[ctrl, ","]], words.options],
      [[["F9"]], words.focus],
      [isMac ? [[words.rightClick]] : [[words.rightClick], [shift, "F10"]], words.menu],
      [[[words.drag]], words.carry],
      [[[isMac ? "⌥" : ctrl, words.drag]], words.carryBoth],
      [[["F1"]], words.guide],
      [[["?"]], words.list],
    ],
  ],
  [
    words.inSearch,
    [
      [[["↑"], ["↓"]], words.choose],
      [[["Enter"]], words.openChosen],
      [[[">"]], words.allCommands],
    ],
  ],
  [
    words.inList,
    [
      [[[ctrl, words.click]], words.selectOne],
      [[[shift, words.click]], words.selectUpTo],
    ],
  ],
  [
    words.writing,
    [
      [[[ctrl, words.click], [words.middleClick]], words.beside],
      [[["@"]], words.link],
      [[[words.selectText]], words.formats],
      [[[ctrl, "L"]], words.linkSelected],
      [[[ctrl, "B"], [ctrl, "I"]], words.bold],
      [[["-", words.space]], words.startList],
      [[["###", words.space]], words.startHeading],
      [[[ctrl, "Z"], [ctrl, shift, "Z"]], words.undo],
      [[[ctrl, "Enter"]], words.keepNote],
    ],
  ],
  [
    words.onMap,
    [
      [[[words.doubleClick]], words.addPin],
      [[["Esc"]], words.stop],
    ],
  ],
  [
    words.network,
    [
      [[["W"], ["A"], ["S"], ["D"]], words.fly],
      [[["E"], ["Q"]], words.upDown],
      [[["Shift"]], words.faster],
    ],
  ],
];

export function showShortcuts() {
  const dialog = $<HTMLDialogElement>("ask");
  const groups = LIST.map(([title, rows]) => {
    const group = make("section");
    const list = make("dl");
    for (const [ways, what] of rows) {
      const keys = make("dt");
      for (const [i, way] of ways.entries()) {
        if (i) keys.append(" ");
        const together = make("span");
        together.append(...way.map((key) => make("kbd", key)));
        keys.append(together);
      }
      list.append(keys, make("dd", what));
    }
    group.append(make("h3", title), list);
    return group;
  });
  const all = make("div", "", "shortcuts");
  all.append(...groups);
  ask(texts.shortcuts, "", [all, button(texts.close, () => dialog.close())]);
}

const isWriting = (at: Element | null) =>
  !!at?.closest("input:not([type=checkbox], [type=radio], [type=range]), textarea, select, [contenteditable=true]");

export function setUpShortcuts() {
  const opens = withIcon($("keys"), "keyboard", texts.shortcuts);
  opens.title = `${texts.shortcuts} (?)`;
  opens.setAttribute("aria-label", opens.title);
  opens.onclick = showShortcuts;
  document.addEventListener("keydown", (event) => {
    if (event.key !== "?" || isWriting(document.activeElement) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    // Players may look at the other screen.
    if (!document.querySelector("dialog[open]") && $("players").hidden) showShortcuts();
  });
}
