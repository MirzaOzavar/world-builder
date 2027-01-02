// What enemies can be: the ready creatures of the open rules, and those the user wrote.
import { backend, type Creature, type Known } from "./backend";
import "./creatures.css";
import { isLink } from "./creature-link";
import { $, ask, bin, button, labelled, make, withIcon } from "./dom";
import { icon } from "./look";
import { PlainArea } from "./plain-area";
import { plainParts, tableOf } from "./plain-tables";
import { texts } from "./texts";

/** In front of the identity of every ready one. */
const READY = "srd:";
/** More than anybody reads. Another word finds the rest. */
const MOST_FOUND = 40;

export const isReady = (id: string) => id.startsWith(READY);
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

// ---- all of them -----------------------------------------------------------------------

let ready: Creature[] | undefined;
/** Read only once a fight is open. */
async function loadReady() {
  ready ??= (await import("./creatures.json")).default as Creature[];
  return ready;
}

export class Creatures {
  private own: Creature[] = [];
  private ready: Creature[] = [];
  private readonly known = new Map<string, Creature>();

  async load() {
    const [ready, own] = await Promise.all([loadReady(), backend.creatures()]);
    this.ready = ready;
    this.own = own;
    this.known.clear();
    for (const creature of [...ready, ...own]) this.known.set(creature.id, creature);
  }

  get(id: string | null) {
    return id === null ? undefined : this.known.get(id);
  }

  /** Every word has to be in the name, the kind or the challenge. Without a word
   * there are only the user's own ones. */
  search(query: string): Creature[] {
    const words = query.toLowerCase().replace(/\bcr\s+(?=\d)/g, "cr").split(/\s+/).filter(Boolean);
    if (!words.length) return this.own;
    const wanted = words.join(" ");
    const place = (creature: Creature) => {
      const name = creature.name.toLowerCase();
      if (name.startsWith(wanted)) return 0;
      if (name.includes(` ${wanted}`)) return 1;
      return words.every((word) => name.includes(word)) ? 2 : 3;
    };
    const found = [...this.own, ...this.ready].filter((creature) => {
      const about = `${creature.name} ${creature.about}`.toLowerCase();
      return words.every((word) => (/^cr\d/.test(word) ? word === `cr${creature.challenge}` : about.includes(word)));
    });
    // The user's own stay before others that fit as well.
    return found.sort((a, b) => place(a) - place(b)).slice(0, MOST_FOUND);
  }
}

export const inShort = (creature: Creature) =>
  [
    creature.challenge && `${texts.challenge} ${creature.challenge}`,
    creature.armor !== null && `${texts.columns.armor} ${creature.armor}`,
    creature.hp !== null && `${texts.columns.hp} ${creature.hp}`,
    creature.about,
  ]
    .filter(Boolean)
    .join(" · ");

export const asKnown = ({ id, name, armor, hp }: Creature): Known => ({ creature: id, name, armor, hp });

// ---- a stat block ------------------------------------------------------------------------

const HEADS = /^(traits|actions|bonus actions|reactions|legendary actions|lair actions|regional effects|mythic actions)$/i;
const LABELS =
  /^(Hit Dice|Speed|Skills|Saving Throws|Vulnerabilities|Resistances|Immunities|(?:Damage|Condition) (?:Vulnerabilities|Resistances|Immunities)|Gear|Senses|Languages|XP|CR|Challenge(?: Rating)?|Proficiency Bonus|AC|Armor Class|HP|Hit Points|Initiative|Legendary Action Uses):?\s+(.+)$/;
const ABILITY = /\b(STR|DEX|CON|INT|WIS|CHA)\s+(\d{1,2})\s+([+−–-]?\d{1,2})\s+([+−–-]?\d{1,2})(?=\s|$)/gi;
/** What the rules print in italics. */
const TERMS = /((?:Melee or Ranged|Melee|Ranged) Attack Roll:|\w+ Saving Throw:|(?:First |Second )?Failure(?: or Success)?:|Success:|Hit(?: or Miss)?:|Trigger:|Response:)/;

/** "Mucus Cloud (1/Day)" of "Mucus Cloud (1/Day). While underwater, …". A name is
 * told from a short sentence by its capital letters. */
function named(line: string): [string, string] | undefined {
  const parts = /^([^.:(]{2,60}(?:\([^)]*\))?)\.\s+(.+)$/.exec(line);
  if (!parts) return undefined;
  const words = parts[1].replace(/\(.*/, "").trim().split(/\s+/);
  const isName = words.length <= 7 && words.every((w) => w.length <= 3 || !/^\p{Ll}/u.test(w)) && /^[^\p{Ll}]/u.test(words[0]);
  return isName ? [parts[1], parts[2]] : undefined;
}

function withTerms(text: string): (string | HTMLElement)[] {
  return text.split(TERMS).map((part, i) => (i % 2 ? make("em", part) : part));
}

/** Text as it stands in a book, or as somebody typed it, with its parts told apart. */
export function statBlock(text: string): HTMLElement[] {
  return plainParts(text, blockLines, (rows) => [tableOf(rows)]).flat();
}

function blockLines(lines: string[]): HTMLElement[] {
  const shown: HTMLElement[] = [];
  let table: HTMLElement | undefined;
  let list: HTMLElement | undefined;
  for (const raw of lines) {
    const line = raw.trim();
    // The heads of a table of abilities, which gets its own.
    if (!line || /^((mod|save)\s*)+$/i.test(line)) continue;
    const abilities = [...line.matchAll(ABILITY)];
    if (abilities.length && !line.replace(ABILITY, "").trim()) {
      if (!table) shown.push((table = make("div", "", "abilities")));
      for (const [, name, score, modifier, save] of abilities) {
        const cell = make("div");
        cell.append(make("small", name.toUpperCase()), make("strong", score), make("span", modifier));
        const saves = make("span", "", "save");
        saves.append(make("small", texts.saveShort), save);
        saves.title = texts.savingThrow;
        cell.append(saves);
        table.append(cell);
      }
      continue;
    }
    const item = /^[-•]\s+(.+)$/.exec(line);
    if (item) {
      if (!list) shown.push((list = make("ul")));
      list.append(make("li", item[1]));
      continue;
    }
    list = undefined;
    if (HEADS.test(line)) {
      shown.push(make("h3", line));
      continue;
    }
    const paragraph = make("p");
    const label = LABELS.exec(line);
    const lead = label ? undefined : named(line);
    if (label) {
      paragraph.className = "fact";
      paragraph.append(make("strong", label[1]), " ", label[2]);
    } else if (lead) paragraph.append(make("strong", `${lead[0]}.`), " ", ...withTerms(lead[1]));
    else paragraph.append(...withTerms(line));
    shown.push(paragraph);
  }
  return shown;
}

/** What a pasted stat block says in its first lines. */
export function readBlock(text: string): Partial<Omit<Creature, "id">> {
  const number = (found: RegExpExecArray | null) => (found ? Number(found[1].replace(/[−–]/, "-")) : undefined);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const about = lines.slice(0, 3).findIndex((l) => /^(tiny|small|medium|large|huge|gargantuan)\b.{3,}/i.test(l));
  // The name stands just before that.
  const name = about > 0 ? lines[about - 1] : undefined;
  return {
    name: name && name.length <= 80 ? name : undefined,
    about: about < 0 ? undefined : lines[about],
    armor: number(/\b(?:AC|Armor Class):?\s+(\d{1,3})\b/i.exec(text)),
    hp: number(/\b(?:HP|Hit Points):?\s+(\d{1,5})\b/i.exec(text)),
    initiative: number(/\bInitiative:?\s+([+−–-]?\d{1,2})\b/i.exec(text)),
    challenge: /\b(?:CR|Challenge(?: Rating)?):?\s+(\d+(?:\/\d+)?)/i.exec(text)?.[1],
  };
}

/** The name and the kind stand above the text already. */
function withoutHead(text: string, ...said: string[]) {
  const lines = text.trim().split("\n");
  for (const what of said) if (what.trim() && lines[0]?.trim() === what.trim()) lines.shift();
  return lines.join("\n").trim();
}

// ---- beside the fight ----------------------------------------------------------------------

type Doing = {
  /** Writes one of the user's anew. */
  change: (creature: Creature) => void;
  /** Makes one of the user's from it. */
  copy: (creature: Creature) => void;
  remove: (creature: Creature) => void;
  closed: () => void;
};

/** Shows a creature next to the page of the fight. */
export function showBeside(creature: Creature, doing: Doing) {
  const area = $("beside");
  const same = area.dataset.creature === creature.id;
  const own = !isReady(creature.id);
  const head = make("div", "", "head");
  const names = make("div");
  names.append(make("h2", creature.name));
  if (creature.about) names.append(make("p", creature.about, "about"));
  const close = button("", () => {
    closeBeside();
    doing.closed();
  }, "close");
  close.append(icon("close"));
  close.title = texts.closeCreature;
  close.setAttribute("aria-label", texts.closeCreature);
  head.append(names, ...(own ? [bin(texts.deleteThis(creature.name), () => doing.remove(creature))] : []), close);

  const numbers = make("div", "", "numbers");
  const { columns } = texts;
  for (const [label, value] of [
    [columns.armor, creature.armor],
    [columns.hp, creature.hp],
    [columns.initiative, creature.initiative === null ? null : signed(creature.initiative)],
    [texts.challenge, creature.challenge || null],
  ] as const) {
    if (value === null) continue;
    const cell = make("div");
    cell.append(make("small", label), make("strong", String(value)));
    numbers.append(cell);
  }
  const block = make("div", "", "stat-block");
  block.append(...(creature.text.trim() ? statBlock(creature.text) : [make("p", texts.noDetails, "none")]));

  const foot = make("div", "", "foot");
  if (own) {
    foot.append(button(texts.changeCreature, () => doing.change(creature)));
  } else {
    const source = make("p", "", "source");
    const [before, first, between, second, after] = texts.srdSource;
    source.append(before, address(first), between, address(second), after);
    foot.append(button(texts.copyCreature, () => doing.copy(creature)), source);
  }
  area.dataset.creature = creature.id;
  area.setAttribute("aria-label", creature.name);
  area.replaceChildren(head, numbers, block, foot);
  area.hidden = false;
  document.body.toggleAttribute("data-beside", true);
  if (!same) area.scrollTop = 0;
}

/** An address to read or to copy. The window itself stays where it is. */
const address = (text: string) => make("span", text, "address");

export const shownBeside = () => ($("beside").hidden ? undefined : $("beside").dataset.creature);

export function closeBeside() {
  const area = $("beside");
  area.hidden = true;
  delete area.dataset.creature;
  area.replaceChildren();
  document.body.removeAttribute("data-beside");
}

// ---- writing one ------------------------------------------------------------------------------

type Written = Omit<Creature, "id">;
export const nothingYet: Written = { name: "", about: "", armor: null, hp: null, initiative: null, challenge: "", text: "" };

/** What was not saved when the window was closed by accident. */
let left: { of: string; values: Record<string, string> } | undefined;

/** Asks for a creature. `of` tells for what, so that a text that was left there is
 * found again. */
export function askCreature(title: string, of: string, now: Written, save: (creature: Written) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const form = make("form", "", "creature");
  const field = (label: string, value: string, example = "", numeric = false) => {
    const input = make("input");
    input.value = value;
    input.placeholder = example;
    if (numeric) {
      input.inputMode = "numeric";
      input.maxLength = 6;
      input.pattern = "[+−\\-]?\\d{1,5}";
      input.title = texts.wholeNumber;
    } else input.maxLength = 200;
    return { input, label: labelled(label, input) };
  };
  const written = (n: number | null) => (n === null ? "" : String(n));
  const { columns } = texts;
  const fields = {
    name: field(texts.creatureName, now.name),
    about: field(texts.creatureKind, now.about, "Large Aberration, Lawful Evil"),
    armor: field(columns.armor, written(now.armor), "16", true),
    hp: field(columns.hp, written(now.hp), "50", true),
    initiative: field(columns.initiative, now.initiative === null ? "" : signed(now.initiative), "+2", true),
    challenge: field(texts.challenge, now.challenge, "1/4"),
  };
  fields.name.input.required = true;
  const text = new PlainArea(now.text, texts.creatureText, { hint: texts.creatureTextHelp, lines: 9 });
  const all = { ...Object.fromEntries(Object.entries(fields).map(([key, f]) => [key, f.input])), text } as Record<
    keyof Written,
    HTMLInputElement | PlainArea
  >;
  if (left?.of === of) for (const [key, value] of Object.entries(left.values)) all[key as keyof Written].value = value;
  const remember = () => {
    left = { of, values: Object.fromEntries(Object.entries(all).map(([key, input]) => [key, input.value])) };
  };
  form.oninput = remember;
  text.oninput = remember;
  // The first lines of a stat block fill what is still empty.
  text.element.addEventListener("paste", () =>
    setTimeout(() => {
      for (const [key, value] of Object.entries(readBlock(text.value))) {
        const input = all[key as keyof Written];
        if (value !== undefined && !input.value.trim()) {
          input.value = key === "initiative" ? signed(value as number) : String(value);
        }
      }
      remember();
    }),
  );
  const numbers = make("div", "", "numbers");
  numbers.append(fields.armor.label, fields.hp.label, fields.initiative.label, fields.challenge.label);
  const cancel = button(texts.cancel, () => {
    left = undefined;
    dialog.close();
  });
  const buttons = make("div", "", "buttons");
  buttons.append(make("button", texts.saveCreature, "main"), cancel);
  form.append(fields.name.label, fields.about.label, numbers, make("div", texts.creatureText, "label"), text.element, buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    const number = (key: "armor" | "hp" | "initiative") => {
      const value = all[key].value.trim().replace("−", "-");
      return value ? Number(value) : null;
    };
    const { name, about, challenge } = all;
    if (!name.value.trim()) return;
    left = undefined;
    dialog.close();
    save({
      name: name.value.trim(),
      about: about.value.trim(),
      armor: number("armor"),
      hp: number("hp"),
      initiative: number("initiative"),
      challenge: challenge.value.trim(),
      text: withoutHead(text.value, name.value, about.value),
    });
  };
  ask(title, "", [form]);
  (now.name ? text : fields.name.input).focus();
}

// ---- finding one --------------------------------------------------------------------------------

/** A field to search, and what it finds. */
export function finder(creatures: Creatures, doing: {
  add: (creature: Creature, count: number) => void;
  look: (creature: Creature) => void;
  /** Only the user's own can be deleted. */
  remove: (creature: Creature) => void;
  /** A link instead of a name. */
  read: (link: string) => void;
  most: number;
}) {
  const form = make("form", "", "find");
  const input = make("input");
  input.type = "search";
  input.placeholder = texts.findCreature;
  input.setAttribute("aria-label", texts.findCreature);
  const count = make("input");
  count.type = "number";
  count.min = "1";
  count.max = String(doing.most);
  count.value = "1";
  count.title = texts.howMany;
  count.setAttribute("aria-label", texts.howMany);
  const list = make("ul", "", "found");
  const hint = make("p");
  let found: Creature[] = [];
  const add = (creature: Creature) => {
    const wanted = Math.min(Math.max(Math.round(Number(count.value)) || 1, 1), doing.most);
    count.value = "1";
    input.select();
    doing.add(creature, wanted);
  };
  const draw = () => {
    found = creatures.search(input.value);
    hint.textContent = found.length ? "" : isLink(input.value) ? texts.linkInSearch : input.value.trim() ? texts.noCreature : texts.creatureHint;
    hint.hidden = found.length > 0;
    list.hidden = !found.length;
    list.replaceChildren(
      ...found.map((creature) => {
        const row = make("li");
        const pick = button("", () => add(creature), "pick");
        pick.append(make("strong", creature.name));
        if (!isReady(creature.id)) pick.append(make("span", texts.ownCreature, "own"));
        pick.append(make("small", inShort(creature)));
        pick.title = texts.addCreature(creature.name);
        const look = withIcon(button("", () => doing.look(creature), "look"), "book", texts.creatureDetails);
        look.setAttribute("aria-label", texts.openCreature(creature.name));
        row.append(pick, look);
        if (!isReady(creature.id)) row.append(bin(texts.deleteThis(creature.name), () => doing.remove(creature)));
        return row;
      }),
    );
  };
  input.oninput = draw;
  form.append(input, make("span", "×"), count);
  form.onsubmit = (event) => {
    event.preventDefault();
    if (isLink(input.value)) return doing.read(input.value.trim());
    if (input.value.trim() && found[0]) add(found[0]);
  };
  draw();
  return { elements: [form, hint, list], input, draw };
}
