// What players may see, on a screen of its own, for showing it at the table.
// Everything here comes from the player's side of the core, so a private text
// never reaches this screen.
import { backend, type ForPlayers, type Page } from "./backend";
import { $, button, make } from "./dom";
import { ReadOnlyText } from "./editor";
import { asText } from "./fields";
import { plainText } from "./history";
import { WorldMap } from "./map";
import { texts } from "./texts";

let map: WorldMap | undefined;
let shownTexts: ReadOnlyText[] = [];

export async function showPlayerView(world: string, onError: (error: unknown) => void) {
  const all = await backend.forPlayers();
  const byName = new Intl.Collator("tr");
  all.records.sort((a, b) => byName.compare(a.name, b.name));
  const run = (work: Promise<unknown>) => void work.catch(onError);

  const screen = $("players");
  const top = make("div", "", "top");
  const search = make("input");
  search.type = "search";
  search.placeholder = texts.search;
  search.setAttribute("aria-label", texts.search);
  top.append(make("strong", world), search, button(texts.leavePlayerView, leave));
  const list = make("ul");
  const page = make("div", "", "page");
  const drawing = make("div", "", "drawing");
  const maps = make("select");
  maps.setAttribute("aria-label", texts.mapName);
  const beside = make("div", "", "beside");
  beside.append(maps, drawing);
  beside.hidden = !all.maps.length;
  screen.replaceChildren(top, list, page, beside);
  screen.hidden = false;
  behind(true);

  const open = async (id: string) => {
    const found = await backend.page(id, true);
    search.value = "";
    for (const entry of list.querySelectorAll("button")) {
      entry.setAttribute("aria-current", String(entry.dataset.record === id));
    }
    showPage(page, found, all, (to) => run(open(to)));
  };
  list.replaceChildren(
    ...all.records.map((record) => {
      const item = make("li");
      const entry = button(record.name, () => run(open(record.id)));
      entry.dataset.record = record.id;
      item.append(entry);
      return item;
    }),
  );
  const showMap = () => {
    const view = all.maps.find((m) => m.id === maps.value) ?? all.maps[0];
    map?.close();
    map = undefined;
    if (!view) return;
    const openPin = (pin: string) => {
      const record = view.pins.find((p) => p.id === pin)?.record;
      if (record) run(open(record));
    };
    map = new WorldMap(drawing, view, { openPin });
  };
  maps.append(...all.maps.map((m) => new Option(m.name, m.id)));
  maps.onchange = showMap;
  showMap();
  let turn = 0;
  search.oninput = () => run(find(++turn));
  const find = async (mine: number) => {
    const query = search.value.trim();
    if (!query) return;
    const hits = await backend.search(query, true);
    if (mine !== turn) return;
    forget();
    const results = make("ul", "", "results");
    for (const hit of hits) {
      const entry = button("", () => run(open(hit.record)));
      entry.append(make("strong", hit.name), make("span", plainText(hit.text).slice(0, 160)));
      const item = make("li");
      item.append(entry);
      results.append(item);
    }
    page.replaceChildren(make("h1", texts.results(query)), hits.length ? results : make("p", texts.nothingFound));
  };
  if (all.records[0]) await open(all.records[0].id);
  else page.replaceChildren(make("h1", texts.nothingOpen), make("p", texts.nothingOpenText));
}

function showPage(area: HTMLElement, page: Page, all: ForPlayers, open: (id: string) => void) {
  forget();
  const known = new Set(all.records.map((r) => r.id));
  const written = (text: string) => {
    const shown = new ReadOnlyText(withoutLinksTo(text, (id) => !known.has(id)), open);
    shownTexts.push(shown);
    return shown.element;
  };
  const links = (links: Page["links"], labels: boolean) => {
    const line = make("div", "", "links");
    for (const link of links) {
      const chip = make("span", "", "chip");
      if (labels) chip.append(make("small", link.label));
      chip.append(button(link.name, () => open(link.record)));
      line.append(chip);
    }
    return line;
  };
  const fields = page.fields.map((field) => {
    const row = make("div", "", "field");
    row.append(make("h2", field.name));
    if (field.links.length) row.append(links(field.links, false));
    for (const { content } of field.values) {
      row.append(content.type === "text" ? written(content.value) : make("span", asText(content, all)));
    }
    return row;
  });
  const sections = page.sections.map(({ title, content }) => {
    const section = make("article");
    const inside = content.type === "text" ? written(content.value) : make("p", asText(content, all));
    section.append(make("h2", title), inside);
    return section;
  });
  area.replaceChildren(make("h1", page.name), ...fields, ...sections);
  if (page.links.length) {
    const row = make("div", "", "field");
    row.append(make("h2", texts.links), links(page.links, true));
    area.append(row);
  }
}

/** Not even that a page exists is told, so its link becomes plain text. */
const withoutLinksTo = (text: string, hidden: (id: string) => boolean) =>
  text.replace(/\[((?:\\.|[^\]\\])*)\]\(record:([^)]*)\)/g, (link, name, id) => (hidden(id) ? name : link));

function forget() {
  shownTexts.forEach((text) => text.close());
  shownTexts = [];
}

/** What is behind the screen cannot be reached with the keyboard either. */
function behind(covered: boolean) {
  document.querySelectorAll<HTMLElement>("header, nav, main").forEach((part) => (part.inert = covered));
}

function leave() {
  behind(false);
  forget();
  map?.close();
  map = undefined;
  $("players").replaceChildren();
  $("players").hidden = true;
}
