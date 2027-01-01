// Tables as they are stored in a text: lines of cells between | signs, the first line
// being the heading, as in Markdown. Nothing here needs the editor, so the page for the
// players can use it too.
import { make } from "./dom";

/** The words of each cell, row by row. Lines in a cell are parted by "\n". */
export type Rows = string[][];

const LINE = /^\s*\|.*\|\s*$/;
/** What stands between the heading and the rest. */
const RULE = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/;
const BREAK = /<br\s*\/?>/gi;

const cut = (line: string) =>
  line
    .trim()
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll("\\|", "|").trim());

/** A text in its parts: lines that follow each other, and tables. `cells` changes what
 * stands in a cell. */
function parts<T>(text: string, lines: (lines: string[]) => T, table: (rows: Rows) => T): T[] {
  const found: T[] = [];
  const all = text.split("\n");
  let waiting: string[] = [];
  for (let i = 0; i < all.length; i++) {
    const heads = LINE.test(all[i]) && RULE.test(all[i + 1] ?? "") ? cut(all[i]) : [];
    if (!heads.length || heads.length !== cut(all[i + 1]).length) {
      waiting.push(all[i]);
      continue;
    }
    if (waiting.length) found.push(lines(waiting));
    waiting = [];
    const rows = [heads];
    for (i += 2; i < all.length && LINE.test(all[i]); i++) {
      const cells = cut(all[i]);
      rows.push(heads.map((_, n) => cells[n] ?? ""));
    }
    i--;
    found.push(table(rows));
  }
  if (waiting.length) found.push(lines(waiting));
  return found;
}

/** Calls one of the two for each part of a text without other signs, such as a note. */
export const plainParts = <T>(text: string, lines: (lines: string[]) => T, table: (rows: Rows) => T): T[] =>
  parts(text, lines, (rows) => table(rows.map((row) => row.map((cell) => cell.replace(BREAK, "\n")))));

/** A table as it is stored in such a text. */
export function written(rows: Rows): string {
  const line = (cells: string[]) => `|${cells.map((words) => (words ? ` ${words} ` : " ")).join("|")}|`;
  const cell = (words: string) => words.trim().replaceAll("|", "\\|").replaceAll("\n", "<br>");
  const [heads = [], ...rest] = rows.map((row) => row.map(cell));
  return [line(heads), line(heads.map(() => "---")), ...rest.map(line)].join("\n");
}

/** A text of which only the words are shown, with its tables as lines of words. */
export const withoutTables = (text: string): string =>
  text.includes("|")
    ? parts(
        text,
        (lines) => lines.join("\n"),
        (rows) => rows.map((row) => row.map((cell) => cell.replace(BREAK, " ")).filter(Boolean).join(" · ")).join("\n"),
      ).join("\n")
    : text;

/** A table to look at. */
export function tableOf(rows: Rows): HTMLElement {
  const around = make("div", "", "tableWrapper");
  const table = make("table");
  rows.forEach((row, n) => {
    const line = make("tr");
    line.append(...row.map((cell) => make(n ? "td" : "th", cell)));
    table.append(line);
  });
  around.append(table);
  return around;
}

/** A text without other signs, to look at. */
export const plainShown = (text: string): HTMLElement[] =>
  plainParts<string | HTMLElement>(text, (lines) => lines.join("\n").trim(), tableOf).flatMap((part) =>
    typeof part === "string" ? (part ? [make("p", part)] : []) : [part],
  );
