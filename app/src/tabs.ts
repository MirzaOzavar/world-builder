// The tabs of a page. A place has some by itself, and any page has those that the
// user gave to its sections. A page with nothing but its main part shows none.
import type { Page, PlaceTabs, Section } from "./backend";
import { whenText } from "./dates";
import { button, make } from "./dom";
import { linkList, type FieldsOptions } from "./fields";
import { lookOf, paint, topic, type Look, type Sign } from "./look";
import { leads } from "./preview";
import { texts } from "./texts";

const MAIN = "main";
/** From `theme.css`; the others have none. */
const COLORS: Record<string, string> = { main: "accent", people: "people", places: "place", events: "event" };
const SIGNS: Record<keyof typeof texts.tabs, Sign> = { main: "page", people: "people", places: "map", events: "clock", notes: "note", secrets: "key", map: "pin" };
const lookOfTab = (key: string): Look => ({ color: COLORS[key] ?? "soft", sign: SIGNS[key as "main"] ?? "page", part: key in texts.tabs ? `tab-${key}` : undefined });
/** For the options. */
export const tabLooks = () => ofPlace.map(([key, name]) => ({ name, look: lookOfTab(key) }));
type Tab = { key: string; title: string; count?: number; parts: HTMLElement[] };

const same = (a: string, b: string) => a.toLocaleLowerCase("tr") === b.toLocaleLowerCase("tr");
const ofPlace = Object.entries(texts.tabs) as [string, string][];

/** Where a section is shown. A tab of the user with the name of one that is there
 * anyway is that one, so that a private text can stay on the main tab. */
export function tabOf(section: Section, place: PlaceTabs | null): string {
  if (section.tab) return ofPlace.find(([, title]) => same(title, section.tab))?.[0] ?? own(section.tab);
  if (place?.notes.includes(section.id)) return "notes";
  return place?.secrets.includes(section.id) ? "secrets" : MAIN;
}
const own = (name: string) => `own ${name.toLocaleLowerCase("tr")}`;

/** What is written above such a tab. */
export const titleOfTab = (key: string, page: Page): string =>
  ofPlace.find(([known]) => known === key)?.[1] ?? page.sections.find((s) => own(s.tab) === key)?.tab ?? "";

/** The links of a page that no tab of a place shows. */
export function otherLinksOf({ links, place }: Page): Page["links"] {
  if (!place) return links;
  const shown = new Set([
    ...[...place.people, ...place.places].map((l) => l.record),
    ...place.events.map((e) => e.record),
  ]);
  return links.filter((l) => !shown.has(l.record));
}

/** The names of the tabs that the user made on this page. */
export const ownTabs = (page: Page) => [...new Set(page.sections.map((s) => s.tab).filter(Boolean))];

/** Everything below the head of a page. `main` surrounds the sections of the main
 * tab, `elements` are all sections by their identity. */
export function tabs(
  page: Page,
  main: { before: HTMLElement[]; after: HTMLElement[] },
  elements: Map<string, HTMLElement>,
  chosen: { tab: string },
  options: FieldsOptions & { showMap: (map: string) => void },
): HTMLElement[] {
  const { place } = page;
  const sections = (key: string) =>
    page.sections.filter((s) => tabOf(s, place) === key).map((s) => elements.get(s.id)!);
  const links = (links: PlaceTabs["people"]) => (links.length ? [linkList(links, options, true)] : []);
  const maps = (place?.maps ?? []).map((m) => button(texts.showItsMap(m.name), () => options.showMap(m.id)));
  const content: Record<string, HTMLElement[]> = {
    main: [...parents(page, options), ...main.before, ...sections(MAIN), ...main.after],
    people: [...links(place?.people ?? []), ...sections("people")],
    places: [...links(place?.places ?? []), ...sections("places")],
    events: [...events(place?.events ?? [], options), ...sections("events")],
    notes: sections("notes"),
    secrets: sections("secrets"),
    map: [...maps, ...sections("map")],
  };
  const counts: Record<string, number> = {
    people: place?.people.length ?? 0,
    places: place?.places.length ?? 0,
    events: place?.events.length ?? 0,
  };
  const all: Tab[] = ofPlace.map(([key, title]) => ({ key, title, count: counts[key], parts: content[key] }));
  for (const title of ownTabs(page)) {
    const key = own(title);
    const known = all.some((t) => t.key === key) || ofPlace.some(([, name]) => same(name, title));
    if (!known) all.push({ key, title, parts: sections(key) });
  }
  const filled = all.filter((t) => t.key === MAIN || t.parts.length);
  return filled.length > 1 ? withBar(filled, chosen) : filled[0].parts;
}

function withBar(tabs: Tab[], chosen: { tab: string }): HTMLElement[] {
  const bar = make("div", "", "tabs");
  bar.setAttribute("role", "tablist");
  const show = (key: string) => {
    chosen.tab = key;
    tabs.forEach((tab, i) => {
      const now = tab.key === key;
      panels[i].hidden = !now;
      heads[i].setAttribute("aria-selected", String(now));
      heads[i].tabIndex = now ? 0 : -1;
    });
  };
  const heads = tabs.map(({ key, title, count }) => {
    const head = button(title, () => show(key));
    head.dataset.tab = key;
    head.style.setProperty("--topic", topic(lookOfTab(key)));
    head.setAttribute("role", "tab");
    head.setAttribute("aria-controls", `tab-${key}`);
    if (count) head.append(make("small", String(count)));
    return head;
  });
  const panels = tabs.map(({ key, title, parts }) => {
    const panel = make("div");
    panel.id = `tab-${key}`;
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-label", title);
    panel.append(...parts);
    return panel;
  });
  bar.onkeydown = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (heads.findIndex((h) => h.tabIndex === 0) + step + tabs.length) % tabs.length;
    show(tabs[next].key);
    heads[next].focus();
  };
  bar.append(...heads);
  show(tabs.some((t) => t.key === chosen.tab) ? chosen.tab : MAIN);
  return [bar, ...panels];
}

function parents({ place }: Page, options: FieldsOptions): HTMLElement[] {
  if (!place?.parents.length) return [];
  const line = make("p", `${texts.isIn}: `, "backlinks");
  line.append(...place.parents.map((p) => paint(leads(p.id, button(p.name, () => options.openRecord(p.id))), lookOf(p.id))));
  return [line];
}

/** In the order of the calendar. */
function events(events: PlaceTabs["events"], options: FieldsOptions): HTMLElement[] {
  if (!events.length) return [];
  const list = make("ul", "", "results");
  for (const event of events) {
    const when = whenText(event.when, options.overview().calendar);
    const state = event.progress === "happened" ? "" : texts.progress[event.progress];
    const entry = leads(event.record, button("", () => options.openRecord(event.record)));
    entry.append(make("strong", event.name), make("span", [when, state].filter(Boolean).join(", ")));
    const item = make("li");
    item.append(entry);
    list.append(item);
  }
  return [list];
}
