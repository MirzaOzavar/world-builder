// What players may see, on a screen of its own, for showing it at the table. It looks like
// the one for writing, without anything to change.
// Everything here comes from the player's side of the core, so a private text
// never reaches this screen.
import { backend, type Named, type Page } from "./backend";
import { $, button, make, withIcon } from "./dom";
import { KEYS } from "./keys";
import { icon, lookOf, lookOfHeading, paint, readPlayerLooks } from "./look";
import { placeOf } from "./lines";
import type { MapScreen } from "./map";
import { dropDown, flatOr3d } from "./map-bar";
import { isWide, nameWiden, widenPage } from "./panel";
import { showPlayerPages } from "./player-pages";
import { readOnlyBanner } from "./pictures";
import { PlayerList } from "./player-list";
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
export async function showPlayerView(
  who: { name: string; inCampaign: boolean; players: Named[] | undefined },
  onError: (error: unknown) => void,
  left: () => void,
  /** The player through whose eyes it is, and what was open through those before. */
  { player, record, map: before }: { player?: string; record?: string; map?: string } = {},
) {
  const { name: world, inCampaign } = who;
  const all = await backend.forPlayers(player);
  readPlayerLooks(all);
  const byName = new Intl.Collator("tr");
  all.records.sort((a, b) => byName.compare(a.name, b.name));
  const run = (work: Promise<unknown>) => void work.catch(onError);
  /** Counts what was asked for, so that a slow answer does not replace a later one. */
  let turn = 0;

  const screen = $("players");
  if (player) screen.dataset.player = player;
  else delete screen.dataset.player;
  const top = make("header", "", "top");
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
  const sign = withIcon(make("span", "", "here"), "eye", texts.playerView);
  const eyes = make("select");
  eyes.append(new Option(texts.who.all, ""), ...(who.players ?? []).map((p) => new Option(p.name, p.id)));
  eyes.value = player ?? "";
  eyes.disabled = !who.players?.length;
  eyes.title = eyes.disabled ? texts.who.noEyes : texts.who.eyes;
  eyes.setAttribute("aria-label", texts.who.eyes);
  eyes.onchange = () => {
    turn++;
    reading.close();
    map?.close();
    map = undefined;
    run(showPlayerView(who, onError, left, { player: eyes.value || undefined, record: opened, map: chosen }));
  };
  if (who.players) sign.append(eyes);
  const pages = who.players && button(texts.playerPages.button, () => showPlayerPages(who.players!), "pages");
  if (pages) pages.title = texts.playerPages.help;
  top.append(make("strong", world), ways, search, sign, ...(pages ? [pages] : []), button(texts.leavePlayerView, () => leave(left)));
  const list = new PlayerList(all, inCampaign, (id) => run(open(id)));
  const area = make("div", "", "area");
  const drawing = make("div", "", "drawing");
  const panel = make("div", "", "panel");
  const scroll = make("div", "", "scroll");
  const page = make("div", "", "page");
  scroll.append(page);
  const widen = button("", () => {
    widenPage(!isWide());
    nameWiden(widen);
    show(!panel.hidden);
  });
  nameWiden(widen);
  const close = button("", () => closePage(), "close");
  close.append(icon("close"));
  close.title = texts.closePage;
  close.setAttribute("aria-label", texts.closePage);
  const controls = make("div", "", "controls");
  controls.append(widen, close);
  panel.append(scroll, controls);
  /** The map that is shown or about to be. */
  let chosen = (all.maps.find((m) => m.id === before) ?? all.maps[0])?.id as string | undefined;
  let opened: string | undefined;
  // The same buttons as for writing, as far as they change nothing.
  const bar = make("div", "", "map-bar");
  const row = make("div", "", "map-row");
  const maps = button("", () => {});
  maps.title = texts.chooseMap;
  const dimensions = make("div", "", "map-3d");
  dimensions.setAttribute("role", "group");
  dimensions.setAttribute("aria-label", texts.dimensions);
  row.append(maps, make("i", "", "between"), dimensions);
  dropDown(maps, () =>
    all.maps.map((m) => ({
      text: m.name,
      on: m.id === chosen,
      does: () => {
        if (m.id === chosen) return;
        chosen = m.id;
        steps.changeMap(m.name);
        run(showMap());
      },
    })),
  );
  const day = todayForPlayers(all, (record) => run(open(record)));
  bar.append(...(all.maps.length ? [row] : []), ...(day ? [day] : []));
  area.append(drawing, ...(all.maps.length ? [] : [make("p", texts.noMapForPlayers, "no-map")]), bar, panel);
  screen.replaceChildren(top, list.element, area);
  screen.hidden = false;
  behind(true);

  const show = (open: boolean) => {
    panel.hidden = !open;
    area.classList.toggle("with-page", open);
    const covers = () => panel.getBoundingClientRect().right - drawing.getBoundingClientRect().left;
    map?.cover(open ? covers() : 0);
  };
  const closePage = () => {
    turn++;
    steps.leave();
    const back = steps.arrive("nothing", HERE, shownView()?.name ?? world);
    reading.close();
    page.replaceChildren();
    search.value = "";
    opened = undefined;
    list.mark();
    show(false);
    map?.mark();
    if (back) run(showMapOf(back));
  };
  /** The map as it was when the user left this step. */
  const showMapOf = async (step: Step) => {
    const mine = turn;
    if (step.map && step.map !== chosen) {
      chosen = step.map;
      await showMap();
    }
    await map?.ready;
    if (mine === turn) lookAgain(step, map, drawnMap);
  };
  const showItsPin = (record: string, clicked?: string, back?: Step) => {
    const pins = all.maps.flatMap((m) => m.pins.filter((p) => p.record === record).map((p) => ({ id: p.id, map: m.id })));
    const found = pins.find((p) => p.id === clicked) ?? pins.find((p) => p.map === chosen) ?? pins[0];
    if (back?.map) {
      const mine = turn;
      return run(showMapOf(back).then(() => mine === turn && map?.mark(...(found ? [found.id] : []))));
    }
    if (!found) return map?.mark();
    const change = found.map !== chosen;
    if (change) chosen = found.map;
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
  /** The heading of a page, which leads there. */
  const under = ({ heading: { now } }: Page) => {
    const line = make("div", "", "meta-line");
    const look = lookOfHeading(now);
    line.append(withIcon(paint(button("", () => list.openHeading(now), "in"), look), look.sign, texts.headings[now]));
    return line;
  };
  const open = async (id: string, pin?: string) => {
    const mine = ++turn;
    const found: Page = await backend.page(id, true, player);
    if (mine !== turn || screen.hidden) return;
    steps.leave();
    opened = id;
    const back = steps.arrive({ record: id }, HERE, found.name);
    search.value = "";
    list.mark(id);
    reading.close();
    const [first, ...pictures] = found.pictures;
    paint(page, lookOf(id));
    page.replaceChildren(
      ...(first ? [readOnlyBanner(first)] : []),
      make("h1", found.name),
      under(found),
      ...reading.show({ ...found, pictures }, all, (to) => run(open(to))),
    );
    scroll.scrollTop = back?.scroll ?? 0;
    show(true);
    showItsPin(id, pin, back);
  };
  const shownView = () => all.maps.find((m) => m.id === chosen) ?? all.maps[0];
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
    withIcon(maps, "map", view.name);
    dimensions.replaceChildren(
      ...flatOr3d(in3d, (to) => {
        setIn3d(view.id, to);
        run(showMap());
      }),
    );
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
    const painted = coast && view.political.find((p) => p.id === politicalOf(view.id));
    if (!painted) return;
    const political = await Political.open(painted, coast, { onError: () => {} });
    political.close();
    if (map === now) now.lay(political);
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
    const hits = await backend.search(query, true, player);
    if (mine !== turn) return;
    steps.leave();
    const back = steps.arrive({ search: query }, HERE, texts.searchFor(query));
    reading.close();
    list.mark();
    page.style.removeProperty("--topic");
    page.replaceChildren(...resultsPage(query, hits, (hit) => run(open(hit.id))));
    searched = query;
    show(true);
    scroll.scrollTop = back?.scroll ?? 0;
    if (back) await showMapOf(back);
  };
  const again = all.records.find((r) => r.id === record)?.id;
  if (all.maps.length) {
    steps.arrive("nothing", HERE, shownView().name);
    show(false);
    if (again) await open(again);
  } else if (all.records[0]) await open(again ?? all.records[0].id);
  else page.replaceChildren(make("h1", texts.nothingOpen), make("p", texts.nothingOpenText));
}

/** What is behind the screen cannot be reached with the keyboard either. */
function behind(covered: boolean) {
  document.querySelectorAll<HTMLElement>("body > :is(header, nav, main)").forEach((part) => (part.inert = covered));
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
