// Documents for paper, made of records or of the plan of a session. What they look like is
// in `print.css`, and what goes into them is chosen in `print.ts`.
import { backend, imageUrl, type Category, type Combat, type LinkRow, type Named, type Overview, type Page, type Picture, type Plan, type PlanCard, type Secret } from "./backend";
import { dayText, whenText } from "./dates";
import { detailsText } from "./details";
import { make } from "./dom";
import { drawText } from "./editor";
import { asText } from "./fields";
import { plainText } from "./history";
import { isKnown } from "./known";
import { lookOf, topic } from "./look";
import { plainShown } from "./plain-tables";
import { roman } from "./plan-text";
import { partsOf } from "./record-links";
import { otherLinksOf, tabOf, titleOfTab } from "./tabs";
import { texts } from "./texts";

const words = texts.printing;

/** Records in the order in which they are printed, under the name of their category. */
export type Chapter = { name: string; depth: number; records: Named[] };
export type Choices = {
  /** Nothing is for the owner. Without `player` it is what all players see. */
  players?: { player?: string };
  title: string;
  pictures: boolean;
  facts: boolean;
  contents: boolean;
  newPages: boolean;
  happened: boolean;
  pages: boolean;
};
/** `left` counts records that these players do not see. For a session, `linked` counts the
 * records that are linked in its plan. */
export type Document = { parts: HTMLElement[]; left: number; linked?: number; happened?: boolean };

/** A category with those below it. A record that is in several of them comes once. */
export function chaptersOf({ categories, records }: Overview, category: Category): Chapter[] {
  const start = categories.indexOf(category);
  const end = categories.findIndex((c, i) => i > start && c.depth <= category.depth);
  const seen = new Set<string>();
  return categories.slice(start, end < 0 ? undefined : end).map(({ name, depth, records: filed }) => {
    const here = new Set(filed.filter((id) => !seen.has(id)));
    filed.forEach((id) => seen.add(id));
    return { name, depth: depth - category.depth, records: records.filter((r) => here.has(r.id)) };
  });
}

/** Keeps a heading on the sheet of what follows it. Not every system knows that by itself.
 * Only the first paragraph of a text or a short list is held, so that no sheet stays empty. */
function together(heading: HTMLElement[], [first, ...rest]: HTMLElement[]): HTMLElement[] {
  const element = make("div", "", "doc-together");
  element.append(...heading);
  if (!first) return [element];
  // A section already holds its own heading, so its first part goes along.
  const isSection = first.classList.contains("doc-section");
  if (isSection || (first.classList.contains("doc-text") && first.childElementCount > 1)) {
    const begins = make("div", "", isSection ? "doc-section" : "doc-text");
    begins.append(first.firstElementChild!);
    element.append(begins);
    return [element, ...(first.childElementCount ? [first] : []), ...rest];
  }
  const rows = first.querySelectorAll(":scope > li, :scope > tbody > tr").length;
  if (rows > MOST_HELD) return [element, first, ...rest];
  element.append(first);
  return [element, ...rest];
}
const MOST_HELD = 8;

/** What is known while a document is made. */
class Maker {
  /** The place in the document of each record that is in it, to which links lead. */
  readonly places = new Map<string, string>();
  private readonly secrets: Set<string>;

  constructor(
    readonly overview: Overview,
    readonly choices: Choices,
    records: Named[],
  ) {
    records.forEach((r, i) => this.places.set(r.id, `on-paper-${i + 1}`));
    const secrets = choices.players ? [] : (overview.campaign?.secrets ?? []);
    this.secrets = new Set(secrets.filter((s) => !isKnown(s)).map((s) => s.section));
  }

  get calendar() {
    return this.overview.calendar;
  }

  /** A name that leads to its page, if that is in the document too. */
  name(record: string | undefined, name: string): HTMLElement {
    const place = this.places.get(record ?? "");
    if (!place) return make("span", name);
    const link = make("a", name);
    link.href = `#${place}`;
    return link;
  }

  /** A text as the editor draws it. Nothing in it tells of a record besides its name. */
  text(markdown: string): HTMLElement {
    const element = make("div", "", "doc-text");
    element.append(drawText(markdown, (record) => this.places.get(record)));
    return element;
  }

  private links(links: LinkRow[]): HTMLElement {
    const line = make("span");
    links.forEach((link, i) => {
      const said = detailsText(link.details, this.calendar);
      line.append(...(i ? [", "] : []), this.name(link.record, link.name), ...(said ? [` (${said})`] : []));
    });
    return line;
  }

  /** Links with the same label stand in one row. */
  private byLabel(links: LinkRow[]): HTMLElement[] {
    const labels = [...new Set(links.map((l) => l.label))];
    return labels.flatMap((label) => row(label, this.links(links.filter((l) => l.label === label))));
  }

  /** The name is a heading of its own only among others. `chapter` begins with it. */
  page(page: Page, alone: boolean, chapter?: string): HTMLElement {
    const { calendar, choices } = this;
    const { pictures, facts } = choices;
    const element = make("div", "", "doc-record");
    element.id = this.places.get(page.id) ?? "";
    element.style.setProperty("--topic", topic(lookOf(page.id)));
    const head = make(alone ? "h1" : "h2", page.name);
    const names = page.names.map(({ name, details }) => {
      const said = detailsText(details, calendar);
      return said ? `${name} (${said})` : name;
    });
    const when = page.event && whenText(page.event.when, calendar);
    const truth = page.event && detailsText(page.event.details, calendar);
    const under = [
      this.overview.templates.find((t) => t.id === page.template)?.name,
      when && [when, truth].filter(Boolean).join(", "),
      names.length && `${texts.alsoCalled}: ${names.join("; ")}`,
    ].filter(Boolean);
    const [first, ...others] = pictures ? page.pictures : [];
    const blocks: HTMLElement[] = first ? [figure(first, "doc-first")] : [];

    const { place } = page;
    const rows = !facts ? [] : [
      ...(place?.parents.length ? row(texts.isIn, this.list(place.parents.map((p) => this.name(p.id, p.name)))) : []),
      ...page.fields.flatMap((field) => {
        const values = field.values
          .filter((v) => asText(v.content, { calendar }).trim())
          .map((v) => {
            const { content } = v;
            const value = content.type === "text" ? this.text(content.value) : make("span", asText(content, { calendar }));
            const said = detailsText(v.details, calendar);
            if (said) value.append(make("small", said));
            return value;
          });
        const all = [...values, ...(field.links.length ? [this.links(field.links)] : [])];
        return all.length ? row(field.name, ...all) : [];
      }),
      ...this.byLabel(otherLinksOf(page)),
    ];
    if (rows.length) blocks.push(table(rows));

    const written = page.sections.filter((s) => asText(s.content, { calendar }).trim());
    const tabs = [...new Set(["main", ...page.sections.map((s) => tabOf(s, place))])];
    // What a field has said already is not said again.
    const inFields = new Set(page.fields.flatMap((f) => f.links.map((l) => l.record)));
    const more = (links: LinkRow[] = []) => (facts ? this.byLabel(links.filter((l) => !inFields.has(l.record))) : []);
    const lists: Record<string, HTMLElement[]> = {
      people: more(place?.people),
      places: more(place?.places),
      events: place && facts ? place.events.flatMap((e) => row(whenText(e.when, calendar) || "–", this.name(e.record, e.name))) : [],
    };
    for (const key of Object.keys(lists)) if (lists[key].length && !tabs.includes(key)) tabs.push(key);
    for (const key of tabs) {
      const here = written.filter((s) => tabOf(s, place) === key);
      const list = lists[key] ?? [];
      if (!here.length && !list.length) continue;
      const ofTab = list.length ? [table(list)] : [];
      for (const one of here) {
        const { title, content } = one;
        const section = make("div", "", "doc-section");
        const name = make("h3", title);
        if (this.secrets.has(one.id)) name.append(make("small", words.secret));
        const said = detailsText(one.details, calendar);
        const text = content.type === "text" ? this.text(content.value) : make("p", asText(content, { calendar }));
        section.append(...together([name, ...(said ? [make("p", said, "doc-said")] : [])], [text]));
        ofTab.push(section);
      }
      blocks.push(...(key === "main" ? ofTab : together([make("p", titleOfTab(key, page), "doc-tab")], ofTab)));
    }
    if (others.length) {
      const row = make("div", "", "doc-pictures");
      row.append(...others.map((p) => figure(p)));
      blocks.push(row);
    }
    const heading = [
      ...(chapter === undefined ? [] : [make("h2", chapter, "doc-chapter")]),
      head,
      ...(under.length ? [make("p", under.join(" · "), "doc-under")] : []),
    ];
    element.append(...together(heading, blocks));
    return element;
  }

  list(elements: HTMLElement[]): HTMLElement {
    const line = make("span");
    elements.forEach((e, i) => line.append(...(i ? [", "] : []), e));
    return line;
  }

  secret({ record, title, text }: Secret): HTMLElement {
    const item = make("li");
    const name = make("strong");
    name.append(this.name(record.id, record.name), title ? `: ${title}` : "");
    item.append(name, this.text(text));
    return item;
  }
}

const row = (name: string, ...values: HTMLElement[]): HTMLElement[] => {
  const element = make("tr");
  const cell = make("td");
  cell.append(...values);
  const head = make("th", name);
  head.scope = "row";
  element.append(head, cell);
  return [element];
};
function table(rows: HTMLElement[]): HTMLElement {
  const element = make("table", "", "doc-facts");
  const body = make("tbody");
  body.append(...rows);
  element.append(body);
  return element;
}

function figure({ image, caption }: Pick<Picture, "image" | "caption">, kind = ""): HTMLElement {
  const element = make("figure", "", kind);
  const picture = make("img");
  picture.alt = caption;
  // One that is wider than high takes a line of its own.
  picture.onload = () => element.classList.toggle("doc-wide", picture.naturalWidth > picture.naturalHeight * 1.25);
  picture.src = imageUrl(image);
  element.append(picture, ...(caption ? [make("figcaption", caption)] : []));
  return element;
}

/** Reads some at a time, so that a large category does not ask for everything at once. */
async function pagesOf(records: Named[], { players }: Choices): Promise<Map<string, Page>> {
  const found = new Map<string, Page>();
  for (let i = 0; i < records.length; i += AT_ONCE) {
    const pages = await Promise.all(records.slice(i, i + AT_ONCE).map((r) => backend.page(r.id, !!players, players?.player)));
    for (const page of pages) found.set(page.id, page);
  }
  return found;
}
const AT_ONCE = 24;

const head = (title: string, under: string) => {
  const element = make("div", "", "doc-head");
  element.append(make("h1", title), ...(under ? [make("p", under, "doc-under")] : []));
  return element;
};

/** `chapters` with one record and no name are that record alone. */
export async function paperOfRecords(overview: Overview, chapters: Chapter[], choices: Choices): Promise<Document> {
  const { players } = choices;
  const seen = players && new Set((await backend.forPlayers(players.player)).records.map((r) => r.id));
  const shown = chapters
    .map((c) => ({ ...c, records: seen ? c.records.filter((r) => seen.has(r.id)) : c.records }))
    .filter((c) => c.records.length);
  const records = shown.flatMap((c) => c.records);
  const count = (of: Chapter[]) => of.reduce((sum, c) => sum + c.records.length, 0);
  const left = count(chapters) - records.length;
  if (!records.length) return { parts: [], left };
  const maker = new Maker(overview, choices, records);
  const pages = await pagesOf(records, choices);
  if (count(chapters) === 1) return { parts: [maker.page(pages.get(records[0].id)!, true)], left };

  // The name of a category can be a secret.
  const named = !players && shown.some((c) => c.depth > 0);
  const parts: HTMLElement[] = [head(choices.title, [choices.title === overview.name ? "" : overview.name, words.records(records.length)].filter(Boolean).join(" · "))];
  if (choices.contents) {
    const contents = make("div", "", "doc-contents");
    contents.append(make("h2", words.contents));
    for (const chapter of shown) {
      if (named && chapter.depth) contents.append(make("h3", chapter.name));
      const list = make("ul");
      list.append(
        ...chapter.records.map((r) => {
          const item = make("li");
          item.append(maker.name(r.id, r.name));
          return item;
        }),
      );
      contents.append(list);
    }
    parts.push(contents);
  }
  for (const chapter of shown) {
    const name = named && chapter.depth ? chapter.name : undefined;
    parts.push(...chapter.records.map((r, i) => maker.page(pages.get(r.id)!, false, i ? undefined : name)));
  }
  return { parts, left };
}

// ---- the plan of a session ------------------------------------------------------------

const dated = new Intl.DateTimeFormat("en-GB", { dateStyle: "long" });
const timed = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

/** The records that are linked in a plan, each once. */
function linkedIn({ session, steps, cards }: Plan, overview: Overview): Named[] {
  const ids = new Set([...cards.map((c) => c.record), ...steps.flatMap((s) => partsOf(s.written).map((p) => p.record))]);
  return overview.records.filter((r) => r.id !== session && ids.has(r.id));
}

export async function paperOfSession(overview: Overview, session: string, choices: Choices): Promise<Document> {
  const { plan } = await backend.actInSession(session, { do: "look" });
  const own = await backend.page(session);
  const linked = linkedIn(plan, overview);
  const added = choices.pages ? linked : [];
  const maker = new Maker(overview, choices, added);
  const combats = new Map<string, Combat>();
  for (const { combat } of plan.cards) {
    if (combat && !combats.has(combat.id)) combats.set(combat.id, await backend.stepCombat(combat.id, { do: "look" }));
  }
  const about = overview.campaign?.sessions.find((s) => s.record === session);
  const day = about?.played_on ? dated.format(new Date(`${about.played_on}T12:00`)) : "";
  const today = overview.today && dayText(overview.today.date, overview.calendar);
  const under = [overview.name, about && texts.session(about.number), day, today].filter(Boolean).join(" · ");
  const parts: HTMLElement[] = [head(own.name, under)];

  // What is written on the page of the session itself. Its name stands above already.
  const first = maker.page(own, true);
  first.querySelector("h1")!.remove();
  first.querySelector(".doc-under")?.remove();
  if (first.childElementCount) parts.push(first);

  const cards = (of: PlanCard[]) => of.map((card) => cardOf(card, combats.get(card.combat?.id ?? ""), maker));
  const whole = plan.cards.filter((c) => !c.step);
  const plans = make("div", "", "doc-plan");
  let number = 0;
  for (const step of plan.steps) {
    if (!step.level) number++;
    const element = make("div", "", `doc-step doc-level-${Math.min(step.level, 2)}`);
    const name = make(step.level ? "h3" : "h2");
    const box = make("i", "", step.progress === "happened" ? "doc-box doc-done" : "doc-box");
    const written = partsOf(step.written).map((p) => (p.record ? maker.name(p.record, p.words) : p.words));
    name.append(box, ...(step.level ? [] : [`${roman(number)}. `]), ...written);
    element.append(...together([name], [...(step.text.trim() ? [maker.text(step.text)] : []), ...cards(plan.cards.filter((c) => c.step === step.id))]));
    plans.append(element);
  }
  if (plan.steps.length) parts.push(plans);
  if (whole.length) parts.push(titled(texts.forWholeSession, cards(whole)));

  const there = new Set([...linked.map((r) => r.id), ...(about?.stops ?? []).map((s) => s.record)]);
  const secrets = (overview.campaign?.secrets ?? []).filter((s) => !isKnown(s) && there.has(s.record.id));
  if (secrets.length) parts.push(titled(texts.couldLearn, [listOf(secrets.map((s) => maker.secret(s)))]));
  if (choices.happened && plan.happenings.length) {
    const lines = plan.happenings.map(({ text, written }) => {
      const item = make("li");
      // The first words stand beside the time, a table below them.
      const shown = plainShown(text);
      const first = shown[0]?.tagName === "P" ? shown.shift()!.textContent : "";
      item.append(make("small", timed.format(written)), ` ${first}`, ...shown);
      return item;
    });
    parts.push(titled(texts.whatHappened, [listOf(lines)]));
  }
  if (added.length) {
    const pages = await pagesOf(added, choices);
    const more = added.map((r, i) => maker.page(pages.get(r.id)!, false, i ? undefined : words.linkedPages));
    more[0].classList.add("doc-new-page");
    parts.push(...more);
  }
  return { parts, left: 0, happened: plan.happenings.length > 0, linked: linked.length };
}

const listOf = (items: HTMLElement[]) => {
  const list = make("ul", "", "doc-lines");
  list.append(...items);
  return list;
};
const titled = (title: string, content: HTMLElement[]) => {
  const element = make("div", "", "doc-part");
  element.append(...together([make("h2", title)], content));
  return element;
};

function cardOf(card: PlanCard, combat: Combat | undefined, maker: Maker): HTMLElement {
  const element = make("div", "", "doc-card");
  const name = make("p");
  const title = make("strong");
  title.append(maker.name(card.record ?? undefined, card.name));
  name.append(title, make("small", texts.cardKinds[card.what]));
  element.append(name);
  // Its page follows, if it is in the document.
  if (card.says && !maker.places.has(card.record ?? "")) element.append(make("p", plainText(card.says), "doc-says"));
  if (card.about.trim()) {
    const about = make("div", "", "doc-about");
    about.append(...plainShown(card.about));
    element.append(about);
  }
  if (combat?.fighters.length) element.append(fight(combat));
  return element;
}

/** With room to write while it is fought. */
function fight({ fighters }: Combat): HTMLElement {
  const element = make("table", "", "doc-fight");
  const line = (tag: "th" | "td", cells: (string | number | null)[]) => {
    const tr = make("tr");
    tr.append(...cells.map((c) => make(tag, c === null ? "" : String(c))));
    return tr;
  };
  const top = make("thead");
  top.append(line("th", words.fight));
  const body = make("tbody");
  body.append(
    ...fighters.map((f) => {
      const hp = f.part === "lair" ? null : f.hp === null || f.hp === f.max_hp ? f.max_hp : `${f.hp} / ${f.max_hp ?? "?"}`;
      return line("td", [f.initiative, f.name, f.armor, hp, f.conditions.map((c) => c.name).join(", ")]);
    }),
  );
  element.append(top, body);
  return element;
}
