// The keys that do the same as a button, as they are written on the keyboard of this
// system. The buttons, the list of shortcuts and the commands all tell them from here.
export const isMac = navigator.userAgent.includes("Mac");

export const ctrl = isMac ? "⌘" : "Ctrl";
export const shift = isMac ? "⇧" : "Shift";

/** Keys that are pressed together. */
export type Keys = readonly string[];

export const KEYS = {
  search: [ctrl, "K"],
  back: isMac ? ["⌘", "["] : ["Alt", "←"],
  forward: isMac ? ["⌘", "]"] : ["Alt", "→"],
  undo: [ctrl, "Z"],
  redo: [ctrl, shift, "Z"],
  note: [ctrl, shift, "N"],
  keepNote: [ctrl, "Enter"],
  replace: [ctrl, shift, "H"],
  print: [ctrl, "P"],
  options: [ctrl, ","],
  focus: ["F9"],
  resetCamera: ["R"],
  guide: ["F1"],
  list: ["?"],
  bold: [ctrl, "B"],
  italic: [ctrl, "I"],
  link: [ctrl, "L"],
  table: [ctrl, shift, "T"],
  stop: ["Esc"],
} satisfies Record<string, Keys>;

/** In one line. */
export const together = (keys: Keys) => keys.join(isMac ? "" : " + ");
