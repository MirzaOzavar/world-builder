// Reads the text of files that were made elsewhere: PDF, Word, Markdown and plain
// text. All of it happens on this computer.
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { withoutTables } from "./plain-tables";

/** A heading, a paragraph or an item of a list. */
export type Piece = {
  /** 1 is the highest heading. What is no heading has 0. */
  level: number;
  text: string;
  /** The same as Markdown, without the signs of a heading. */
  markdown: string;
  item: boolean;
};

/** Why a file gave nothing. */
export type Trouble = "scanned" | "locked" | "unknown" | "damaged";
export class NotRead extends Error {
  constructor(readonly trouble: Trouble) {
    super(trouble);
  }
}

export const KINDS_OF_FILES = ".pdf,.docx,.md,.markdown,.txt,.text";

/** What a file is called without its ending. */
export const bareName = (file: string) => file.replace(/\.[^.]+$/, "").trim();

/** Reads all files as one text. With several files the name of each is a heading. */
export async function readFiles(files: File[], onProgress: (part: number) => void = () => {}): Promise<Piece[]> {
  const all: Piece[] = [];
  for (const [i, file] of files.entries()) {
    const pieces = await readFile(file, (part) => onProgress((i + part) / files.length));
    if (files.length > 1) all.push(...underName(bareName(file.name), pieces));
    else all.push(...pieces);
  }
  return all;
}

function underName(name: string, pieces: Piece[]): Piece[] {
  const [first] = pieces;
  const says = first?.level === 1 && plainName(first.text) === plainName(name);
  if (says && !pieces.slice(1).some((p) => p.level === 1)) return pieces;
  const rest = says ? pieces.slice(1) : pieces;
  const least = Math.min(...rest.filter((p) => p.level).map((p) => p.level));
  return [
    { level: 1, text: name, markdown: escaped(name), item: false },
    ...rest.map((p) => (p.level ? { ...p, level: Math.min(p.level - least + 2, 9) } : p)),
  ];
}

export async function readFile(file: File, onProgress: (part: number) => void = () => {}): Promise<Piece[]> {
  const bytes = await file.arrayBuffer();
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 5));
  let pieces: Piece[];
  if (head === "%PDF-") pieces = await readPdf(bytes, onProgress);
  else if (head.startsWith("PK")) pieces = await readWord(bytes);
  else if (/\.(md|markdown|txt|text)$/i.test(file.name)) {
    const text = decoded(bytes);
    const marked = /\.(md|markdown)$/i.test(file.name) || /^#{1,6}\s+\S/m.test(text);
    pieces = marked ? readMarkdown(text) : readPlain(text);
  } else throw new NotRead("unknown");
  if (!pieces.length) throw new NotRead(head === "%PDF-" ? "scanned" : "damaged");
  return pieces;
}

/** Older Turkish files are not in UTF-8. */
function decoded(bytes: ArrayBuffer): string {
  const start = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (start[0] === 0xff && start[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (start[0] === 0xfe && start[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
}

/** For comparing names: small letters, without accents and signs. */
export const plainName = (name: string) =>
  name
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Text in which nothing is taken for a sign of Markdown. */
export const escaped = (text: string) =>
  text
    .replace(/[\\`*_[\]<>~]/g, "\\$&")
    .replace(/^(\s*)([#+-])(?=\s)/, "$1\\$2")
    .replace(/^(\s*\d+)([.)])(?=\s)/, "$1\\$2");

// ---- lines with a look, from PDF and Word --------------------------------------------------

type Part = { text: string; bold: boolean };
type Line = {
  parts: Part[];
  /** Of its letters. */
  size: number;
  /** If the file itself says that it is a heading. */
  level: number;
  item: boolean;
  /** It begins a new paragraph. */
  begins: boolean;
};

const BULLET = /^\s*(?:[•●▪■◦○‣*·]|[-–—](?=\s))\s*/;
const NUMBER = /^\s*\d{1,2}[.)]\s+/;
/** Longer lines are sentences. */
const LONGEST_HEADING = 90;

const textOf = (line: Line) => line.parts.map((p) => p.text).join("").replace(/\s+/g, " ").trim();
const allBold = (line: Line) => line.parts.every((p) => p.bold || !p.text.trim());

function markdownOf(parts: Part[]): string {
  const joined: Part[] = [];
  for (const part of parts) {
    const last = joined.at(-1);
    if (last && (last.bold === part.bold || !part.text.trim())) last.text += part.text;
    else joined.push({ ...part });
  }
  const text = joined
    .map(({ text, bold }) => {
      const [, before, inner, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
      const safe = inner.replace(/[\\`*_[\]<>~]/g, "\\$&");
      return bold && inner ? `${before}**${safe}**${after}` : before + safe + after;
    })
    .join("");
  return text.replace(/\s+/g, " ").trim().replace(/^([#+-])(?=\s)/, "\\$1");
}

/** Tells headings from text by how they look, where the file does not say it. */
function piecesOf(lines: Line[]): Piece[] {
  const letters = new Map<number, number>();
  for (const line of lines) {
    letters.set(line.size, (letters.get(line.size) ?? 0) + textOf(line).length);
  }
  const usual = [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const said = lines.some((l) => l.level);
  const boldLetters = lines.filter((l) => allBold(l)).reduce((sum, l) => sum + textOf(l).length, 0);
  const allLetters = lines.reduce((sum, l) => sum + textOf(l).length, 0);
  const boldIsUsual = boldLetters > allLetters / 3;

  /** How much a line stands out. Lines that do so alike are headings of one level. */
  const look = (line: Line): string | undefined => {
    if (line.level) return `0 ${line.level}`;
    const text = textOf(line);
    if (line.item || !text || text.length > LONGEST_HEADING || !/\p{L}/u.test(text)) return undefined;
    // In a file with real headings a bold line is still one, but below them.
    const larger = line.size > usual * 1.08 && !said;
    const bold = allBold(line) && !boldIsUsual && !/[.,;]$/.test(text) && !/:\s*\S/.test(text);
    if (!larger && !bold) return undefined;
    return `1 ${(1000 - (said ? 0 : line.size)).toFixed(1).padStart(6, "0")} ${bold ? 0 : 1}`;
  };
  const looks = lines.map(look);
  // Text in another size is still text: its lines are long, or go on in one another.
  const groups = new Map<string, { lines: number; letters: number }>();
  let run: number[] = [];
  const endRun = () => {
    const letters = run.reduce((sum, i) => sum + textOf(lines[i]).length, 0);
    if (letters > 140 || run.length > 3) for (const i of run) looks[i] = undefined;
    run = [];
  };
  lines.forEach((line, i) => {
    if (line.level || looks[i] === undefined) return endRun();
    if (line.begins || looks[i] !== looks[run.at(-1) ?? i]) endRun();
    run.push(i);
  });
  endRun();
  lines.forEach((line, i) => {
    const text = textOf(line);
    if (looks[i] === undefined || line.level) return;
    if (/^\p{Ll}/u.test(text) && looks[i - 1] !== looks[i]) return void (looks[i] = undefined);
    const group = groups.get(looks[i]!) ?? { lines: 0, letters: 0 };
    groups.set(looks[i]!, { lines: group.lines + 1, letters: group.letters + text.length });
  });
  for (const [key, group] of groups) {
    if (group.letters / group.lines < 48 && group.letters < allLetters * 0.2) continue;
    lines.forEach((line, i) => looks[i] === key && !line.level && (looks[i] = undefined));
  }
  const levels = [...new Set(looks.filter((l) => l !== undefined))].sort();
  const pieces: Piece[] = [];
  let parts: Part[] = [];
  let item = false;
  const end = () => {
    const text = parts.map((p) => p.text).join("").replace(/\s+/g, " ").trim();
    if (text) pieces.push({ level: 0, text, markdown: markdownOf(parts), item });
    parts = [];
  };
  lines.forEach((line, i) => {
    const mine = looks[i];
    if (mine !== undefined) {
      end();
      const text = textOf(line).replace(/:$/, "");
      const last = pieces.at(-1);
      // A long heading goes on in the next line.
      if (last?.level && looks[i - 1] === mine && !line.begins) {
        last.text += ` ${text}`;
        last.markdown = escaped(last.text);
      } else {
        const level = Math.min(levels.indexOf(mine) + 1, 9);
        pieces.push({ level, text, markdown: escaped(text), item: false });
      }
      return;
    }
    if (line.begins || line.item || !parts.length) {
      end();
      item = line.item;
      parts = line.parts.map((p) => ({ ...p }));
      return;
    }
    // A word that was divided at the end of the line.
    const last = parts.at(-1)!;
    const next = line.parts[0]?.text ?? "";
    if (/\p{Ll}[-\u00ad]$/u.test(last.text.trimEnd()) && /^\s*\p{Ll}/u.test(next)) {
      last.text = last.text.trimEnd().slice(0, -1);
    } else parts.push({ text: " ", bold: false });
    parts.push(...line.parts.map((p) => ({ ...p })));
  });
  end();
  return withoutContents(pieces);
}

/** A table of contents says every heading before it comes. */
function withoutContents(pieces: Piece[]): Piece[] {
  const headings = new Set(pieces.filter((p) => p.level).map((p) => plainName(p.text)));
  const isEntry = (p: Piece) => {
    const entry = /^(.+?)[\s.…·]*\s\d{1,4}$|^(.+?)[.…·]{3,}\s*\d{1,4}$/.exec(p.text);
    return !!entry && (/[.…·]{4,}/.test(p.text) || headings.has(plainName(entry[1] ?? entry[2])));
  };
  const isTitle = (p: Piece) => /^(table of )?contents$|^i[cç]indekiler$/.test(plainName(p.text));
  return pieces.filter((p) => !(isEntry(p) || (p.level && isTitle(p))));
}

// ---- PDF -----------------------------------------------------------------------------------

type Placed = Line & { x: number; y: number; right: number; page: number };

async function readPdf(bytes: ArrayBuffer, onProgress: (part: number) => void): Promise<Piece[]> {
  const [pdf, { default: PdfWorker }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("pdfjs-dist/legacy/build/pdf.worker.mjs?worker"),
  ]);
  const port = new PdfWorker();
  const worker = pdf.PDFWorker.create({ port });
  const task = pdf.getDocument({ data: new Uint8Array(bytes), worker, disableFontFace: true, fontExtraProperties: true, verbosity: 0 });
  try {
    const document = await task.promise;
    const bold = new Map<string, boolean>();
    const lines: Placed[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      const written = items.filter((i): i is TextItem => "str" in i);
      const unknown = [...new Set(written.map((i) => i.fontName))].filter((f) => !bold.has(f));
      if (unknown.length) {
        // The names of the typefaces come with what is drawn.
        await page.getOperatorList();
        for (const font of unknown) {
          const known = page.commonObjs.has(font) ? page.commonObjs.get(font) : undefined;
          bold.set(font, !!known && (!!known.bold || !!known.black || /bold|black|heavy|semibold/i.test(known.name ?? "")));
        }
      }
      lines.push(...linesOf(written, bold, number));
      page.cleanup();
      onProgress(number / document.numPages);
    }
    return piecesOf(paragraphs(withoutEdges(lines, document.numPages)));
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw new NotRead("locked");
    if (error instanceof Error && error.name === "InvalidPDFException") throw new NotRead("damaged");
    throw error;
  } finally {
    await task.destroy();
    worker.destroy();
    port.terminate();
  }
}

function linesOf(items: TextItem[], bold: Map<string, boolean>, page: number): Placed[] {
  const lines: Placed[] = [];
  let line: Placed | undefined;
  /** How many letters of the line have each size. */
  let sizes = new Map<number, number>();
  const end = () => {
    if (!line) return;
    line.size = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? line.size;
    const text = line.parts.map((p) => p.text).join("");
    if (text.trim()) {
      line.item = BULLET.test(text);
      if (line.item) line.parts = withoutStart(line.parts, BULLET.exec(text)![0].length);
      if (line.parts.length) lines.push(line);
    }
    line = undefined;
    sizes = new Map();
  };
  for (const { str, transform, width, fontName } of items) {
    if (!str) continue;
    const size = Math.round(Math.hypot(transform[2], transform[3]) * 2) / 2;
    const [x, y] = [transform[4], transform[5]];
    // Small raised letters stay in their line.
    const reach = Math.max(size, line?.size ?? 0) * 0.5;
    if (line && (Math.abs(line.y - y) > reach || x < line.right - size * 2)) end();
    if (!line) {
      if (!str.trim()) continue;
      line = { parts: [], size, level: 0, item: false, begins: false, x, y, right: x, page };
    }
    const last = line.parts.at(-1);
    const gap = x - line.right;
    const apart = !!last && !/\s$/.test(last.text) && !/^\s/.test(str) && gap > size * 0.18;
    line.parts.push({ text: (apart ? " " : "") + str, bold: bold.get(fontName) ?? false });
    line.right = Math.max(line.right, x + width);
    const letters = str.trim().length;
    if (letters) sizes.set(size, (sizes.get(size) ?? 0) + letters);
  }
  end();
  return lines;
}

function withoutStart(parts: Part[], letters: number): Part[] {
  const rest: Part[] = [];
  for (const part of parts) {
    const text = part.text.slice(letters);
    letters = Math.max(0, letters - part.text.length);
    if (text) rest.push({ ...part, text });
  }
  return rest;
}

/** Leaves out the numbers of the pages and what stands at the edge of many pages. */
function withoutEdges(lines: Placed[], pages: number): Placed[] {
  const byPage = new Map<number, Placed[]>();
  for (const line of lines) {
    const here = byPage.get(line.page);
    if (here) here.push(line);
    else byPage.set(line.page, [line]);
  }
  const edges = new Map<Placed, string>();
  const times = new Map<string, number>();
  for (const here of byPage.values()) {
    const sorted = [...here].sort((a, b) => b.y - a.y);
    for (const line of new Set([...sorted.slice(0, 2), ...sorted.slice(-2)])) {
      const key = `${Math.round(line.y / 4)} ${textOf(line).replace(/\d+/g, "#")}`;
      edges.set(line, key);
      times.set(key, (times.get(key) ?? 0) + 1);
    }
  }
  return lines.filter((line) => {
    const key = edges.get(line);
    if (key === undefined) return true;
    if (pages > 1 && /^\W*(?:(?:page|sayfa)\s*)?\d{1,4}(?:\s*(?:\/|of)\s*\d{1,4})?\W*$/i.test(textOf(line))) return false;
    // With a number in it, it can also be the name of a chapter with its pages.
    return times.get(key)! < (key.includes("#", key.indexOf(" ")) ? 3 : Math.max(3, pages * 0.25));
  });
}

/** Finds where paragraphs begin, from the room between lines and at their end. */
function paragraphs(lines: Placed[]): Placed[] {
  const rights = new Map<number, number>();
  for (const { page, right } of lines) rights.set(page, Math.max(rights.get(page) ?? 0, right));
  const steps: number[] = [];
  lines.forEach((line, i) => {
    const before = lines[i - 1];
    if (before?.page === line.page && before.y > line.y) steps.push((before.y - line.y) / line.size);
  });
  const usual = steps.sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 1.2;
  lines.forEach((line, i) => {
    const before = lines[i - 1];
    if (!before) return void (line.begins = true);
    const text = textOf(line);
    const said = textOf(before);
    if (before.page !== line.page || before.y < line.y) {
      // It goes on after the page, or in the next column.
      line.begins = /[.!?:"”»)]$/.test(said) || !/^\p{Ll}/u.test(text);
      return;
    }
    const step = (before.y - line.y) / line.size;
    const edge = rights.get(line.page)!;
    const short = before.right < edge - (edge - before.x) * 0.22;
    line.begins =
      step > usual * 1.3 ||
      (short && !/^\p{Ll}/u.test(text)) ||
      NUMBER.test(text) ||
      (line.x > before.x + line.size && /[.!?:"”»]$/.test(said) && !before.item);
  });
  return lines;
}

// ---- Word ----------------------------------------------------------------------------------

const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

async function readWord(bytes: ArrayBuffer): Promise<Piece[]> {
  const files = zipped(bytes);
  const parse = async (name: string) => {
    const content = files.get(name);
    if (!content) return undefined;
    const xml = new DOMParser().parseFromString(await content(), "application/xml");
    if (xml.getElementsByTagName("parsererror").length) throw new NotRead("damaged");
    return xml;
  };
  if (!files.has("word/document.xml")) throw new NotRead("unknown");
  const [document, styles] = [(await parse("word/document.xml"))!, await parse("word/styles.xml")];
  const own = (element: Element | undefined, name: string) =>
    [...(element?.children ?? [])].find((c) => c.localName === name && c.namespaceURI === WORD);
  const value = (element: Element | undefined) => element?.getAttributeNS(WORD, "val") ?? undefined;
  const isOn = (element: Element | undefined) => !!element && !/^(0|false|off|none)$/.test(value(element) ?? "1");

  /** What a style says, or the style it is based on. */
  const styleOf = new Map<string, { level: number; size?: number; bold: boolean }>();
  const elements = new Map(
    [...(styles?.getElementsByTagNameNS(WORD, "style") ?? [])].map((s) => [s.getAttributeNS(WORD, "styleId") ?? "", s]),
  );
  const style = (id: string | undefined, depth = 0): { level: number; size?: number; bold: boolean } => {
    const element = id === undefined ? undefined : elements.get(id);
    if (!element || depth > 9) return { level: 0, bold: false };
    const known = styleOf.get(id!);
    if (known) return known;
    const base = style(value(own(element, "basedOn")), depth + 1);
    const name = value(own(element, "name")) ?? "";
    const outline = value(own(own(element, "pPr"), "outlineLvl"));
    const heading = /^heading (\d)/i.exec(name)?.[1];
    const letters = own(element, "rPr");
    const size = value(own(letters, "sz"));
    const says = {
      level: /^title$/i.test(name) ? 1 : heading ? Number(heading) + 1 : outline && Number(outline) < 9 ? Number(outline) + 2 : base.level,
      size: size ? Number(size) / 2 : base.size,
      bold: own(letters, "b") ? isOn(own(letters, "b")) : base.bold,
    };
    styleOf.set(id!, says);
    return says;
  };

  const lineOf = (paragraph: Element): Line => {
    const about = own(paragraph, "pPr");
    const says = style(value(own(about, "pStyle")) ?? "Normal");
    const sizes = new Map<number, number>();
    const parts: Part[] = [];
    for (const run of paragraph.getElementsByTagNameNS(WORD, "r")) {
      const letters = own(run, "rPr");
      let text = "";
      for (const part of run.children) {
        if (part.localName === "t") text += part.textContent;
        else if (part.localName === "tab" || part.localName === "br") text += " ";
        else if (part.localName === "noBreakHyphen") text += "-";
      }
      const size = Number(value(own(letters, "sz")) ?? 2 * (says.size ?? 11)) / 2;
      if (text.trim()) sizes.set(size, (sizes.get(size) ?? 0) + text.length);
      const set = own(letters, "b");
      if (text) parts.push({ text, bold: set ? isOn(set) : says.bold });
    }
    const list = own(about, "numPr");
    const item = !!list && value(own(list, "numId")) !== "0" && !says.level;
    const typed = !item && BULLET.exec(parts.map((p) => p.text).join(""));
    return {
      parts: typed ? withoutStart(parts, typed[0].length) : parts,
      size: [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? says.size ?? 11,
      level: says.level,
      item: item || !!typed,
      begins: true,
    };
  };
  const lines: Line[] = [];
  const walk = (area: Element) => {
    for (const child of area.children) {
      if (child.localName === "p") lines.push(lineOf(child));
      else if (child.localName === "tbl") lines.push(...rowsOf(child));
      // Text can lie in a box for its contents or an insertion.
      else if (child.localName === "sdt") walk(own(child, "sdtContent") ?? child);
      else if (child.localName === "ins") walk(child);
    }
  };
  /** A table of two columns is mostly a list of facts. */
  const rowsOf = (table: Element): Line[] =>
    [...table.children].filter((r) => r.localName === "tr").map((row) => {
      const cells = [...row.children].filter((c) => c.localName === "tc");
      const said = cells.map((cell) =>
        [...cell.getElementsByTagNameNS(WORD, "p")].map((p) => textOf(lineOf(p))).filter(Boolean).join("; "),
      );
      const text = said.length === 2 && said[0] && said[1] ? `${said[0].replace(/:$/, "")}: ${said[1]}` : said.filter(Boolean).join(" · ");
      return { parts: [{ text, bold: false }], size: 0, level: 0, item: false, begins: true };
    });
  const body = document.getElementsByTagNameNS(WORD, "body")[0];
  if (body) walk(body);
  return piecesOf(lines.filter((l) => textOf(l)));
}

/** The files in a ZIP, each read when it is asked for. */
function zipped(bytes: ArrayBuffer): Map<string, () => Promise<string>> {
  const view = new DataView(bytes);
  const files = new Map<string, () => Promise<string>>();
  let end = bytes.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new NotRead("damaged");
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (at + 46 > bytes.byteLength || view.getUint32(at, true) !== 0x02014b50) throw new NotRead("damaged");
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const [name, extra, comment] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
    const start = view.getUint32(at + 42, true);
    files.set(new TextDecoder().decode(new Uint8Array(bytes, at + 46, name)), async () => {
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const packed = new Blob([new Uint8Array(bytes, from, size)]);
      if (method === 0) return packed.text();
      return new Response(packed.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    });
    at += 46 + name + extra + comment;
  }
  return files;
}

// ---- Markdown and plain text ---------------------------------------------------------------

/** What Markdown says, without its signs. */
const bare = (markdown: string) =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|\*|_|~~|`)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/\\([\\`*_[\]<>~#+-])/g, "$1")
    .trim();

export function readMarkdown(source: string): Piece[] {
  const pieces: Piece[] = [];
  let text = source.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "");
  const front = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (front) {
    text = text.slice(front[0].length);
    for (const line of front[1].split("\n")) if (/^[^\s:]+:\s*\S/.test(line)) add(0, escaped(line), false);
  }
  // Links of other programs, such as [[Name|as it is written]].
  text = text.replace(/!\[\[[^\]]*\]\]/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]/g, "$1");
  text = text.replace(/<!--[\s\S]*?-->/g, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  function add(level: number, markdown: string, item: boolean) {
    const said = bare(markdown);
    if (said) pieces.push({ level, text: said, markdown: markdown.trim(), item });
  }
  let paragraph: string[] = [];
  const end = () => {
    if (paragraph.length) add(0, paragraph.join(" "), false);
    paragraph = [];
  };
  const lines = text.split("\n");
  /** The lines of a table stay as they are. */
  let table: string[] = [];
  const isRow = (line = "") => /^\s*\|.*\|\s*$/.test(line);
  for (const [i, line] of lines.entries()) {
    if (isRow(line) && (table.length || /^[\s|:-]*-[\s|:-]*$/.test(lines[i + 1] ?? "") && isRow(lines[i + 1]))) {
      end();
      table.push(line.trim());
      if (!isRow(lines[i + 1])) {
        const said = bare(withoutTables(table.join("\n")));
        if (said) pieces.push({ level: 0, text: said, markdown: table.join("\n"), item: false });
        table = [];
      }
      continue;
    }
    const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s+)?(.*)$/.exec(line);
    if (heading) {
      end();
      add(heading[1].length, heading[2], false);
    } else if (/^\s*(=+|-{3,})\s*$/.test(line) && paragraph.length === 1) {
      const [title] = paragraph;
      paragraph = [];
      add(line.includes("=") ? 1 : 2, title, false);
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || !line.trim()) end();
    else if (item) {
      end();
      add(0, item[1], true);
    } else {
      // Facts often stand in lines of their own without a blank one between them.
      if (isFact(line)) end();
      paragraph.push(line.trim().replace(/^>\s?/, ""));
      if (isFact(line)) end();
    }
  }
  end();
  return pieces;
}

const isFact = (line: string) => /^\s*(?:\*\*|__)?\p{Lu}[\p{L} ]{1,24}(?:\*\*|__)?:(?:\*\*|__)?\s+\S.{0,120}$/u.test(line);

export function readPlain(source: string): Piece[] {
  const lines = source.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "").split("\n");
  const pieces: Piece[] = [];
  let paragraph: string[] = [];
  const add = (level: number, text: string, item = false) => {
    text = text.replace(/\s+/g, " ").trim();
    if (text) pieces.push({ level, text, markdown: escaped(text), item });
  };
  const end = () => {
    add(0, paragraph.join(" "));
    paragraph = [];
  };
  const isCapital = (line: string) => /\p{Lu}{2}/u.test(line) && line === line.toLocaleUpperCase(/[ıİğşŞĞ]/.test(line) ? "tr" : "en");
  lines.forEach((line, i) => {
    const text = line.trim();
    const [before, after] = [lines[i - 1]?.trim() ?? "", lines[i + 1]?.trim() ?? ""];
    if (!text) return end();
    if (/^([=\-*_~])\1{2,}$/.test(text)) return;
    const short = text.length <= LONGEST_HEADING && !before && !/[.,;!?]$/.test(text) && !BULLET.test(line);
    if (short && /^={3,}$/.test(after)) return add(1, text);
    if (short && isCapital(text)) return add(1, text.replace(/:$/, ""));
    if (short && text.length < 60 && /^[\p{Lu}\p{N}]/u.test(text) && !/:\s*\S/.test(text) && (/^-{3,}$/.test(after) || headsText(lines, i)))
      return add(2, text.replace(/:$/, ""));
    const bullet = BULLET.exec(line);
    if (bullet || NUMBER.test(line)) {
      end();
      return add(0, bullet ? line.slice(bullet[0].length) : line, !!bullet);
    }
    if (isFact(text)) {
      end();
      return add(0, text);
    }
    paragraph.push(text);
  });
  end();
  return pieces;
}

/** Whether a short line stands over a text, and not among other short lines. */
function headsText(lines: string[], i: number): boolean {
  const next = lines.slice(i + 1, i + 3).find((l) => l.trim())?.trim() ?? "";
  return next.length > lines[i].trim().length && (next.length > 60 || isFact(next) || BULLET.test(next) || /[.!?]$/.test(next));
}
