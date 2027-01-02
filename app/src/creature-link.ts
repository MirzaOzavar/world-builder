// A creature from the page that a link leads to. What a page says is brought into the form
// in which creatures are written here; the user sees it before anything is kept.
import { backend, type Creature } from "./backend";
import { readBlock } from "./creatures";
import { button, labelled, make, ask, $ } from "./dom";
import { texts } from "./texts";

type Written = Omit<Creature, "id">;

/** Their terms rule out tools that take something from their pages. */
const NOT_READ = ["dndbeyond.com", "roll20.net"];

export const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text.trim());

/** Why a link cannot be read, before anything is opened. */
function refused(link: string): string | undefined {
  let host: string;
  try {
    host = new URL(link).hostname;
  } catch {
    return texts.linkWrong;
  }
  const site = NOT_READ.find((one) => host === one || host.endsWith(`.${one}`));
  return site && texts.linkNotRead(site);
}

// ---- from the words of a page ------------------------------------------------------------

const KIND = /^(tiny|small|medium|large|huge|gargantuan)\b.{3,}/i;
const ABILITIES = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
/** One thing in a table of abilities, however it is laid out. */
const PIECE = /(?:\b(str|dex|con|int|wis|cha)(?:ength|terity|stitution|elligence|dom|risma)?\b|([+−–-]?\d{1,2})\b|\b(?:mod(?:ifier)?|saves?|scores?|(?:physical |mental )?abilit(?:y|ies))\b|[\s()|/:.]+)/iy;
const ALONE = /^(Armor Class|Hit Points|AC|HP|Initiative|Speed|Skills|Saving Throws|Senses|Languages|Challenge(?: Rating)?|CR|Gear|Proficiency Bonus|(?:Damage |Condition )?(?:Vulnerabilities|Resistances|Immunities)):?$/i;

const toNumber = (text: string) => Number(text.replace(/[−–]/, "-"));
const withSign = (n: number) => (n < 0 ? `-${-n}` : `+${n}`);

/** The heads of such a table, just before it. */
const HEADS = /(?:^(?:physical abilities|ability scores?|abilit(?:y|ies)|scores?|mod|saves?|[|\s])+$\n?)+(?![\s\S])/im;
/** "Tail Swipe (1/Day)." alone in a line, with what it does in the next one. */
const isLead = (line: string) =>
  /^(?:[^.:()\d]|\([^)]*\)){2,70}\.$/.test(line) && line.replace(/\(.*/, "").split(" ").every((word, i) => (i > 0 && word.length <= 3) || /^[^\p{Ll}]/u.test(word));

/** The table of abilities as one line, and the text without it. */
function abilities(text: string): { line: string; before: string; after: string; dexterity: number } | undefined {
  for (const start of text.matchAll(/\b(?:STR|Strength)\b/gi)) {
    const names: string[] = [];
    /** The numbers that stand after each name. */
    const after: string[][] = [];
    let at = start.index;
    for (;;) {
      PIECE.lastIndex = at;
      const piece = PIECE.exec(text);
      if (!piece) break;
      // The first word after the table is not a seventh ability.
      if (piece[1]) {
        if (names.length === 6) break;
        names.push(piece[1].toUpperCase());
        after.push([]);
      } else if (piece[2]) after.at(-1)?.push(piece[2]);
      at = PIECE.lastIndex;
    }
    const numbers = after.flat();
    if (names.length !== 6 || numbers.length % 6 || !numbers.length || numbers.length > 18) continue;
    const each = numbers.length / 6;
    // Each name with its numbers, or a row of names above rows of numbers.
    const beside = after.every((some) => some.length === each);
    const signs = (n: string) => /^[+−–-]/.test(n);
    const inRows = !beside && each > 1 && numbers.slice(0, 6).every((n) => !signs(n));
    const of = (i: number) =>
      beside ? after[i] : inRows ? Array.from({ length: each }, (_, row) => numbers[row * 6 + i]) : numbers.slice(i * each, (i + 1) * each);
    const line: string[] = [];
    let dexterity = 0;
    for (const name of ABILITIES) {
      const [score, modifier, save] = of(names.indexOf(name)) ?? [];
      if (score === undefined) return undefined;
      const mod = modifier === undefined ? Math.floor((Number(score) - 10) / 2) : toNumber(modifier);
      if (name === "DEX") dexterity = mod;
      const wanted = new RegExp(`^Saving Throws:?.*\\b${name}\\w*\\.?\\s*([+−–-]?\\d+)`, "im").exec(text);
      line.push(`${name} ${score} ${withSign(mod)} ${withSign(save !== undefined ? toNumber(save) : wanted ? toNumber(wanted[1]) : mod)}`);
    }
    return { line: line.join(" "), before: text.slice(0, start.index).replace(HEADS, ""), after: text.slice(at), dexterity };
  }
  return undefined;
}

/** What a page says, as if somebody had typed it here. */
export function fromPage(heading: string, said: string, link: string): Written {
  let lines = said
    .replace(/[\u00a0\u2009\u202f\t]/g, " ")
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .split("\n")
    .map((line) => line.replace(/ {2,}/g, " ").trim())
    .filter(Boolean);
  const kind = lines.findIndex((line) => KIND.test(line));
  // Without the name of the site behind it.
  const title = heading.split(/\s+[|–—-]\s+|\n/)[0].trim();
  // Who copies a creature begins with its name; buttons may follow before the kind.
  const copied = !title && kind <= 4;
  const above = kind > 0 ? lines[copied ? 0 : kind - 1] : "";
  // The title is often nearer to the truth than a button above the kind.
  const inTitle = title && lines.slice(0, Math.max(kind, 0)).some((line) => line.toLowerCase() === title.toLowerCase());
  const name = (inTitle ? title : above.length > 1 && above.length <= 80 ? above : title).slice(0, 80);
  if (kind >= 0) lines = lines.slice(kind);

  // A label and what it says stand in two lines on some pages.
  const joined: string[] = [];
  for (let line of lines) {
    line = line.replace(/^Initiative Bonus\b/i, "Initiative");
    const last = joined.at(-1);
    if (last && (ALONE.test(last) || isLead(last))) joined[joined.length - 1] = `${last} ${line}`;
    else joined.push(line);
  }
  const isSkills = (line: string) => /^(Skills|Saving Throws)\b/.test(line);
  let text = joined.map((line) => (isSkills(line) ? line.replace(/(\d)(?=[A-Z])/g, "$1, ") : line)).join("\n");
  const table = abilities(text);
  if (table) text = [table.before.trim(), table.line, table.after.trim()].filter(Boolean).join("\n");
  const read = readBlock(`${name || "?"}\n${text}`);
  const about = kind >= 0 ? lines[0] : "";
  const source = link && texts.fromPage(link);
  if (about) text = text.split("\n").slice(1).join("\n");
  return {
    name,
    about: about.replace(/\s+SRD[-\w. ]*$/, "").slice(0, 200),
    armor: read.armor ?? null,
    hp: read.hp ?? null,
    initiative: read.initiative ?? table?.dexterity ?? null,
    challenge: read.challenge ?? "",
    text: [text, source].filter(Boolean).join("\n\n"),
  };
}

// ---- asking for it -------------------------------------------------------------------------

/** Asks for a link, reads the page and gives what it found. Where that is not possible, the
 * text of the page can be pasted instead. With a link it begins at once. */
export function askLink(done: (creature: Written) => void, link = "") {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form", "", "creature");
  const input = make("input");
  input.value = link;
  input.placeholder = "https://";
  input.spellcheck = false;
  const told = make("p", "", "told");
  told.setAttribute("role", "status");
  const read = make("button", texts.readLink, "main");
  let reading = false;
  const close = () => dialog.close();
  const buttons = make("div", "", "buttons");
  buttons.append(read, button(texts.cancel, close));
  const pasted = make("textarea");
  pasted.rows = 4;
  pasted.placeholder = texts.textOfPageHelp;
  form.append(labelled(texts.linkOfPage, input), told, labelled(texts.textOfPage, pasted), buttons);
  const stop = () => {
    if (reading) void backend.stopReadingPage();
  };
  dialog.addEventListener("close", stop, { once: true });
  const start = async () => {
    const address = input.value.trim();
    if (reading) return;
    if (pasted.value.trim()) {
      dialog.close();
      return done(fromPage("", pasted.value, isLink(address) ? address : ""));
    }
    if (!address) return;
    const why = navigator.onLine ? refused(address) : texts.linkOffline;
    if (why) return void (told.textContent = why);
    reading = read.disabled = input.readOnly = true;
    told.textContent = texts.linkReading;
    let found: Written | undefined;
    let wrong = "";
    try {
      const page = await backend.readPage(address);
      found = fromPage(page.heading, page.text, address);
    } catch (error) {
      wrong = texts.linkProblems[String(error) as keyof typeof texts.linkProblems] ?? String(error);
    }
    reading = read.disabled = input.readOnly = false;
    // Another question may have taken its place.
    if (!dialog.open || !form.isConnected) return;
    told.textContent = wrong;
    if (!found) return;
    dialog.removeEventListener("close", stop);
    dialog.close();
    done(found);
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    void start();
  };
  ask(texts.creatureFromLink, texts.creatureFromLinkHelp, [form]);
  input.focus();
  if (link) void start();
}
