// What players may see, on a screen of its own, for showing it at the table.
// Everything here comes from the player's side of the core, so a private text
// never reaches this screen.
import { backend, type Page } from "./backend";
import { $, button, make } from "./dom";
import { KEYS } from "./keys";
import { icon, lookOf, paint, readLooks } from "./look";
import { placeOf } from "./lines";
import type { MapScreen } from "./map";
import { readOnlyBanner } from "./pictures";
import { Reading } from "./reading";
import { chooseByKeys, resultsPage } from "./results";
import { Coast, drawBridges } from "./coast-map";
import { isClean, isIn3d, load3d, politicalOf, setIn3d, showScreen } from "./screens";
import { lookAgain, Steps, type Step } from "./steps";
import { Political } from "./political";
import { texts } from "./texts";
import { tells } from "./tip";
import { todayForPlayers } from "./today";

let map: MapScreen | undefined;
/** One step back or forward on this screen, which has steps of its own. */
export let stepInPlayerView: (by: 1 | -1) => void = () => {};
const reading = new Reading();
/** Only one world or campaign is shown at a time. */
const HERE = "";

/** `left` is called when the owner goes back to writing. */
export async function showPlayerView(world: string, onError: (error: unknown) => void, left: () => void) {
  const all = await backend.forPlayers();
  // A template or category can be a secret, so they give no color here.
  readLooks({ ...all, categories: [], templates: [] });
  const byName = new Intl.Collator("tr");
  all.records.sort((a, b) => byName.compare(a.name, b.name));
  const run = (work: Promise<unknown>) => void work.catch(onError);
  /** Counts what was asked for, so that a slow answer does not replace a later one. */
  let turn = 0;

  const screen = $("players");
  const top = make("div", "", "top");
  const search = make("input");
  search.type = "search";
  search.placeholder = texts.search;
  tells(search, texts.search, KEYS.search);
  const steps = new Steps(
    () => ({ scroll: scroll.scrollTop, map: drawnMap, view: map?.viewNow() }),
    () => true,
    (by) => stepInPlayerView(by),
  );
  const ways = make("div", "", "steps");
  ways.append(...steps.buttons);
  top.append(make("strong", world), ways, search, button(texts.leavePlayerView, () => leave(left)));
  const list = make("ul");
  const area = make("div", "", "area");
  const drawing = make("div", "", "drawing");
  const maps = make("select");
  maps.setAttribute("aria-label", texts.mapName);
  maps.hidden = all.maps.length < 2;
  const panel = make("div", "", "panel");
  const scroll = make("div", "", "scroll");
  const page = make("div", "", "page");
  scroll.append(page);
  const close = button("", () => closePage(), "close");
  close.append(icon("close"));
  close.title = texts.closePage;
  close.setAttribute("aria-label", texts.closePage);
  // Without a map there is nothing to see behind the page.
  close.hidden = !all.maps.length;
  area.classList.toggle("no-map", !all.maps.length);
  panel.append(scroll, close);
  // The same choice as for writing.
  const other = button("", () => {
    const view = shownView();
    setIn3d(view.id, !isIn3d(view.id));
    run(showMap());
  });
  const tools = make("div", "", "tools");
  tools.append(maps, other);
  other.hidden = !all.maps.length;
  const day = todayForPlayers(all, (record) => run(open(record)));
  area.append(drawing, tools, ...(day ? [day] : []), panel);
  screen.replaceChildren(top, list, area);
  screen.hidden = false;
  behind(true);

  const show = (open: boolean) => {
    panel.hidden = !open;
    const covers = () => panel.getBoundingClientRect().right - drawing.getBoundingClientRect().left;
    map?.cover(open ? covers() : 0);
  };
  const markOpen = (id?: string) => {
    for (const entry of list.querySelectorAll("button")) {
      entry.setAttribute("aria-current", String(entry.dataset.record === id));
    }
  };
  const closePage = () => {
    turn++;
    steps.leave();
    const back = steps.arrive("nothing", HERE, shownView()?.name ?? world);
    reading.close();
    page.replaceChildren();
    search.value = "";
    markOpen();
    show(false);
    map?.mark();
    if (back) run(showMapOf(back));
  };
  /** The map as it was when the user left this step. */
  const showMapOf = async (step: Step) => {
    const mine = turn;
    if (step.map && step.map !== maps.value) {
      maps.value = step.map;
      await showMap();
    }
    await map?.ready;
    if (mine === turn) lookAgain(step, map, drawnMap);
  };
  const showItsPin = (record: string, clicked?: string, back?: Step) => {
    const pins = all.maps.flatMap((m) => m.pins.filter((p) => p.record === record).map((p) => ({ id: p.id, map: m.id })));
    const found = pins.find((p) => p.id === clicked) ?? pins.find((p) => p.map === maps.value) ?? pins[0];
    if (back?.map) {
      const mine = turn;
      return run(showMapOf(back).then(() => mine === turn && map?.mark(...(found ? [found.id] : []))));
    }
    if (!found) return map?.mark();
    const change = found.map !== maps.value;
    if (change) maps.value = found.map;
    const mine = turn;
    run(
      (change ? showMap() : Promise.resolve(map?.ready)).then(() => {
        const shown = map;
        if (mine !== turn || panel.hidden) return;
        show(true);
        shown?.mark(found.id);
        shown?.reveal(found.id, found.id !== clicked);
      }),
    );
  };
  stepInPlayerView = (by) => {
    const what = steps.go(by)?.what;
    if (!what) return;
    if (what === "nothing") return closePage();
    if ("record" in what) return run(open(what.record));
    if (!("search" in what)) return;
    search.value = what.search;
    run(find(++turn));
  };
  const open = async (id: string, pin?: string) => {
    const mine = ++turn;
    const found: Page = await backend.page(id, true);
    if (mine !== turn || screen.hidden) return;
    steps.leave();
    const back = steps.arrive({ record: id }, HERE, found.name);
    search.value = "";
    markOpen(id);
    reading.close();
    const [first, ...pictures] = found.pictures;
    paint(page, lookOf(id));
    page.replaceChildren(
      ...(first ? [readOnlyBanner(first)] : []),
      make("h1", found.name),
      ...reading.show({ ...found, pictures }, all, (to) => run(open(to))),
    );
    scroll.scrollTop = back?.scroll ?? 0;
    show(true);
    showItsPin(id, pin, back);
  };
  list.replaceChildren(
    ...all.records.map((record) => {
      const look = lookOf(record.id);
      const item = paint(make("li"), look);
      const entry = button("", () => run(open(record.id)));
      entry.append(icon(look.sign), make("span", record.name));
      entry.dataset.record = record.id;
      item.append(entry);
      return item;
    }),
  );
  const shownView = () => all.maps.find((m) => m.id === maps.value) ?? all.maps[0];
  /** Counts the maps, because loading what 3D needs can take a moment. */
  let drawn = 0;
  let drawnMap: string | undefined;
  const showMap = async () => {
    const mine = ++drawn;
    const view = shownView();
    map?.close();
    map = drawnMap = undefined;
    if (!view) return;
    const in3d = isIn3d(view.id);
    other.textContent = in3d ? texts.show2d : texts.show3d;
    other.title = in3d ? texts.show2dHelp : texts.show3dHelp;
    if (in3d) await load3d();
    if (mine !== drawn || screen.hidden) return;
    // As it is shown to the owner, if there is a clean map already.
    const coast =
      view.coast && isClean(view.id) ? await Coast.open(view, { onError: () => {} }).catch(() => undefined) : undefined;
    // What is on its canvas stays.
    coast?.close();
    if (mine !== drawn || screen.hidden) return;
    const openPin = (pin: string) => {
      const record = view.pins.find((p) => p.id === pin)?.record;
      if (record) run(open(record, pin));
    };
    const flat = () => {
      setIn3d(view.id, false);
      run(showMap());
    };
    try {
      map = showScreen(drawing, view, in3d, { clean: coast, openPin, failed: flat });
    } catch (error) {
      if (!in3d) throw error;
      return flat();
    }
    drawnMap = view.id;
    show(!panel.hidden);
    const now = map;
    await now.ready;
    if (map === now) {
      now.pave(view.roads);
      if (view.roads.length) run(drawBridges(now, view));
      if (view.party) now.stand({ at: placeOf(view.party), title: texts.party });
    }
    // Only one that players may see is among these.
    const chosen = coast && view.political.find((p) => p.id === politicalOf(view.id));
    if (!chosen) return;
    const political = await Political.open(chosen, coast, { onError: () => {} });
    political.close();
    if (map === now) now.lay(political);
  };
  maps.append(...all.maps.map((m) => new Option(m.name, m.id)));
  maps.onchange = () => {
    steps.changeMap(shownView().name);
    run(showMap());
  };
  run(showMap());
  search.oninput = () => run(find(++turn));
  /** What the results on the page were searched for. */
  let searched = "";
  chooseByKeys(search, () => page, () => searched === search.value.trim(), () => find(++turn).catch(onError));
  const find = async (mine: number) => {
    const query = search.value.trim();
    if (!query) {
      const before = steps.endSearch()?.what;
      if (before === "nothing") closePage();
      else if (before && "record" in before) await open(before.record);
      return;
    }
    const hits = await backend.search(query, true);
    if (mine !== turn) return;
    steps.leave();
    const back = steps.arrive({ search: query }, HERE, texts.searchFor(query));
    reading.close();
    markOpen();
    page.style.removeProperty("--topic");
    page.replaceChildren(...resultsPage(query, hits, (hit) => run(open(hit.id))));
    searched = query;
    show(true);
    scroll.scrollTop = back?.scroll ?? 0;
    if (back) await showMapOf(back);
  };
  if (all.maps.length) {
    steps.arrive("nothing", HERE, shownView().name);
    show(false);
  }
  else if (all.records[0]) await open(all.records[0].id);
  else page.replaceChildren(make("h1", texts.nothingOpen), make("p", texts.nothingOpenText));
}

/** What is behind the screen cannot be reached with the keyboard either. */
function behind(covered: boolean) {
  document.querySelectorAll<HTMLElement>("header, nav, main").forEach((part) => (part.inert = covered));
}

function leave(then: () => void) {
  behind(false);
  stepInPlayerView = () => {};
  reading.close();
  map?.close();
  map = undefined;
  $("players").replaceChildren();
  $("players").hidden = true;
  then();
}
