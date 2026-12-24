// What players may see, on a screen of its own, for showing it at the table.
// Everything here comes from the player's side of the core, so a private text
// never reaches this screen.
import { backend } from "./backend";
import { $, button, make } from "./dom";
import { plainText } from "./history";
import { WorldMap } from "./map";
import { Reading } from "./reading";
import { texts } from "./texts";

let map: WorldMap | undefined;
const reading = new Reading();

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
    reading.close();
    page.replaceChildren(make("h1", found.name), ...reading.show(found, all, (to) => run(open(to))));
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
    reading.close();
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

/** What is behind the screen cannot be reached with the keyboard either. */
function behind(covered: boolean) {
  document.querySelectorAll<HTMLElement>("header, nav, main").forEach((part) => (part.inert = covered));
}

function leave() {
  behind(false);
  reading.close();
  map?.close();
  map = undefined;
  $("players").replaceChildren();
  $("players").hidden = true;
}
