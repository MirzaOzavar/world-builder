// The list of all keys and other quick ways, so that nobody has to know them by heart.
import { $, ask, button, make, withIcon } from "./dom";
import { ctrl, isMac, KEYS, shift, type Keys } from "./keys";
import { texts } from "./texts";
import { tells } from "./tip";

const words = texts.shortcutWords;

/** Keys that are pressed together, and other ways to the same. */
type Ways = Keys[];

const LIST: [string, [Ways, string][]][] = [
  [
    words.everywhere,
    [
      [[KEYS.search], words.search],
      [[KEYS.back, [words.sideButton]], words.back],
      [[KEYS.forward, [words.sideButton]], words.forward],
      [[KEYS.undo], words.undo],
      [isMac ? [KEYS.redo] : [KEYS.redo, [ctrl, "Y"]], words.redo],
      [[KEYS.note], words.note],
      [[KEYS.replace], words.replace],
      [[KEYS.print], words.print],
      [[KEYS.options], words.options],
      [[KEYS.focus], words.focus],
      [isMac ? [[words.rightClick]] : [[words.rightClick], [shift, "F10"]], words.menu],
      [[[words.drag]], words.carry],
      [[[isMac ? "⌥" : ctrl, words.drag]], words.carryBoth],
      [[KEYS.guide], words.guide],
      [[KEYS.list], words.list],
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
      [[KEYS.link], words.linkSelected],
      [[KEYS.table], texts.tables.add],
      [[KEYS.bold, KEYS.italic], words.bold],
      [[["-", words.space]], words.startList],
      [[["###", words.space]], words.startHeading],
      [[KEYS.keepNote], words.keepNote],
    ],
  ],
  [
    words.onMap,
    [
      [[[words.doubleClick]], words.addPin],
      [[KEYS.resetCamera], words.resetCamera],
      [[KEYS.stop], words.stop],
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

export const isWriting = (at: Element | null) =>
  !!at?.closest("input:not([type=checkbox], [type=radio], [type=range]), textarea, select, [contenteditable=true]");

export function setUpShortcuts() {
  const opens = withIcon($("keys"), "keyboard", texts.shortcuts);
  tells(opens, texts.shortcuts, KEYS.list);
  opens.onclick = showShortcuts;
  document.addEventListener("keydown", (event) => {
    if (event.key !== "?" || isWriting(document.activeElement) || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    // Players may look at the other screen.
    if (!document.querySelector("dialog[open]") && $("players").hidden) showShortcuts();
  });
}
