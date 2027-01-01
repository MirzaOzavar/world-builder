// What the players may see of one record, chosen in one place. The eyes on its page
// change the same marks one by one.
import { backend, type Details, type Heading, type Named, type Overview, type Page } from "./backend";
import { whenText } from "./dates";
import { $, ask, button, make } from "./dom";
import { asText } from "./fields";
import { plainText } from "./history";
import { isKnown } from "./known";
import { icon, type Sign } from "./look";
import { partsOf } from "./record-links";
import { texts } from "./texts";
import { offerUndo } from "./undo";
import { askWho, EVERYONE, isSame, isSeen, namesOf, NOBODY, playersOf, audienceOf, whoList, type Seen } from "./who";

type Part = { id: string; before: Seen; name: string; sign: Sign; text: string; notes: string[] };

type Options = {
  overview: () => Overview;
  /** How many campaigns follow the world that is open. */
  campaigns: number;
  change: (work: () => Promise<unknown>) => void;
};

/** What can be shown of a record. What is empty is left out, since there is nothing to see. */
function partsOfPage(page: Page, overview: Overview): Part[] {
  const { calendar, campaign, maps } = overview;
  const before = (item: { id: string; open: boolean }) => ({ id: item.id, before: audienceOf(overview, item) });
  const waiting = new Set(campaign?.secrets.filter((s) => !isKnown(s)).map((s) => s.section));
  const said = ({ truth }: Details) => (texts.truthShort[truth] ? [texts.truthShort[truth]] : []);
  const written = [
    ...page.sections.map((s) => ({ ...s, name: s.title })),
    ...page.fields.flatMap((f) => f.values.map((v) => ({ ...v, name: f.name }))),
  ].map(({ id, open, name, content, details }) => ({
    ...before({ id, open }),
    name,
    sign: "text" as const,
    text: asText(content, { calendar }).trim(),
    notes: [...(waiting.has(id) ? [texts.showing.secret] : []), ...said(details)],
  }));
  const { event } = page;
  return [
    ...written.filter((p) => p.text),
    ...page.pictures.map((p) => ({ ...before(p), name: p.caption || texts.showing.picture, sign: "picture" as const, text: "", notes: [] })),
    ...page.names.map((n) => ({ ...before(n), name: `${texts.alsoCalled}: ${n.name}`, sign: "text" as const, text: "", notes: said(n.details) })),
    ...(event ? [{ ...before(event), name: whenText(event.when, calendar) || texts.onTimeline, sign: "timeline" as const, text: "", notes: said(event.details) }] : []),
    ...maps.flatMap((map) =>
      map.pins
        .filter((pin) => pin.record === page.id)
        .map((pin) => ({ ...before(pin), name: texts.showing.pin(map.name), sign: "pin" as const, text: "", notes: map.open ? [] : [texts.showing.mapHidden] })),
    ),
  ];
}

/** Only the description is meant to be shown, unless something was chosen before. */
function chosenAtFirst(page: Page, parts: Part[]): Map<string, Seen> {
  const chosen = new Map(parts.filter((p) => isSeen(p.before)).map((p) => [p.id, p.before]));
  const isText = (id: string) => page.sections.some((s) => s.id === id);
  if (page.session || [...chosen.keys()].some(isText)) return chosen;
  const first = parts.find((p) => isText(p.id) && p.name === texts.showing.description);
  // A secret is never proposed.
  if (first && !first.notes.length) chosen.set(first.id, EVERYONE);
  return chosen;
}

/** Asks what the players may see of a record, and shows what they will read. */
export async function askShow(page: Page, { overview, campaigns, change }: Options) {
  const now = overview();
  const known = new Set((await backend.forPlayers()).records.map((r) => r.id));
  const parts = partsOfPage(page, now);
  const chosen = chosenAtFirst(page, parts);
  const dialog = $<HTMLDialogElement>("ask");
  const save = make("button", "", "main");
  const list = make("div", "", "showing");
  const players = playersOf(now);
  /** Who sees what is chosen, if that is the same for all of it. */
  const common = () => {
    const [first = EVERYONE, ...others] = chosen.values();
    return others.every((o) => isSame(o, first)) ? first : undefined;
  };
  const after = (p: Part) => chosen.get(p.id) ?? NOBODY;
  const { now: foundNow, chosen: byHand, asks, offered } = page.heading;
  // What players know already stays where they know it from.
  let heading = parts.some((p) => isSeen(p.before)) ? foundNow : offered;
  // Everyday pages go where they belong without a question.
  const headings = parts.length && (asks || byHand) ? headingList(page.name, heading, (to) => ((heading = to), adapt())) : undefined;
  const moves = () => !!headings && chosen.size > 0 && heading !== foundNow;
  const who = whoList(players ?? [], common(), (to) => {
    for (const id of chosen.keys()) chosen.set(id, to);
    forNew = to;
    adapt();
  });
  /** What is ticked next is seen by the same players. */
  let forNew = common() ?? EVERYONE;
  const onlySome = new Map<string, HTMLElement>();
  const adapt = () => {
    save.textContent = chosen.size ? texts.showing.show : texts.showing.hide;
    save.disabled = [...chosen.values()].some((to) => !isSeen(to)) || (!moves() && parts.every((p) => isSame(p.before, after(p))));
    const mixed = !common();
    for (const [id, note] of onlySome) {
      const to = chosen.get(id);
      note.hidden = !mixed || !to;
      note.textContent = !to ? "" : to.open ? texts.who.all : texts.who.only(namesOf(to, players));
    }
  };
  for (const part of parts) {
    const row = make("label", "", "part");
    const box = make("input");
    box.type = "checkbox";
    box.checked = chosen.has(part.id);
    box.onchange = () => {
      if (box.checked) chosen.set(part.id, forNew);
      else chosen.delete(part.id);
      if (chosen.size) who.show(common());
      adapt();
    };
    const head = make("strong");
    head.append(icon(part.sign), make("span", part.name), ...part.notes.map((n) => make("small", n)));
    const only = make("small");
    onlySome.set(part.id, only);
    head.append(only);
    const inside = make("div");
    inside.append(head);
    if (part.text) inside.append(make("p", plainText(part.text)));
    const linked = partsOf(part.text).filter((p) => p.record && p.record !== page.id && !known.has(p.record));
    const hidden = [...new Set(linked.map((p) => p.words))];
    if (hidden.length) {
      const some = hidden.slice(0, MOST_NAMED);
      inside.append(make("small", texts.showing.names(texts.andMore(some, hidden.length - some.length)), "named"));
    }
    row.append(box, inside);
    list.append(row);
  }
  adapt();
  const buttons = make("div", "", "buttons");
  buttons.append(...(parts.length ? [save] : []), button(texts.cancel, () => dialog.close()));
  const form = make("form");
  const found = headings ? [] : [texts.showing.foundUnder(texts.headings[foundNow])];
  const hints = parts.length ? [...found, texts.showing.later, ...(campaigns ? [texts.showing.world(campaigns)] : [])] : [];
  form.append(...(parts.length && players ? [who.element] : []), ...(headings ? [headings] : []), list, ...hints.map((h) => make("small", h)), buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    const changed = parts.filter((p) => !isSame(p.before, after(p)));
    const moved = moves();
    const to = (seen: (p: Part) => Seen, heading: Heading | null) => () =>
      backend.showParts(changed.map((p) => [p.id, seen(p)]), moved ? { record: page.id, heading } : undefined);
    change(async () => {
      await to(after, heading)();
      offerUndo(chosen.size ? texts.showing.shown(page.name) : texts.showing.hidden(page.name), () => change(to((p) => p.before, byHand)));
    });
  };
  ask(texts.showing.title(page.name), parts.length ? texts.showing.text : texts.showing.nothing, [form]);
}
const MOST_NAMED = 12;

/** “In (…)”: the headings of the player view, one of which is chosen. */
function headingList(name: string, start: Heading, changed: (to: Heading) => void): HTMLElement {
  const element = make("label", "", "found-under");
  const list = make("select");
  const all = Object.entries(texts.headings) as [Heading, string][];
  list.append(...all.map(([key, text]) => new Option(text, key)));
  list.value = start;
  list.setAttribute("aria-label", texts.showing.under(name));
  list.onchange = () => changed(list.value as Heading);
  element.append(make("strong", texts.showing.in), list, make("small", texts.showing.underText));
  return element;
}

/** Shows some words of a page to players, and nothing else of it. */
export function tellPlayers(page: { id: string; name: string }, words: string, players: Named[] | undefined, change: Options["change"]) {
  const tell = (to: Seen) =>
    change(async () => {
      const [section, before] = await backend.tellPlayers(page.id, words, to);
      const undo = () => (before === null ? backend.deletePart(section) : backend.saveText(section, before));
      const some = namesOf(to, players);
      offerUndo(some ? texts.who.told(some, page.name) : texts.showing.told(page.name), () => change(undo));
    });
  if (!players) return tell(EVERYONE);
  askWho(texts.who.passage, `“${words.trim()}”`, players, EVERYONE, tell, false);
}
