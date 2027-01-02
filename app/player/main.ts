// The page for players: what one player knows, over a map in 2D or 3D. It opens the copy
// that Eä wrote for that player, and nothing can be changed here.
import type { MapView } from "../src/backend";
import { Coast } from "../src/coast-map";
import { dayText, NO_DATE, weekdayOf, whenText } from "../src/dates";
import { detailsText } from "../src/details";
import { $, button, make } from "../src/dom";
import { PARTS, pathOf } from "../src/lines";
import { icon, lookOf, lookOfHeading, paint, readPlayerLooks, type Look, type Sign } from "../src/look";
import { dress, partySign, pinInside } from "../src/pins";
import { plainShown } from "../src/plain-tables";
import { Political } from "../src/political";
import { texts } from "../src/texts";
import { Copy, Wrong, type Link, type Moment, type PlayerMap, type Record, type Said, type Text } from "./copy";
import type { Deep } from "./deep";
import { Pan } from "./pan";
import { ready } from "./stand-in";
import "../src/theme.css";
import "./style.css";
import { linksIn, wordsOf, written } from "./text";

const wide = matchMedia("(min-width: 700px)");
const select = (id: string) => $(id).querySelector("select")!;
const order = new Intl.Collator("tr");
/** Without capitals and accents, letter by letter, so that positions stay the same. */
const fold = (text: string) =>
  Array.from(text, (c) => {
    const plain = c.toLocaleLowerCase("tr").normalize("NFD")[0];
    return c.length > 1 ? c : plain === "ı" ? "i" : plain;
  }).join("");

// ---- what the player knows -----------------------------------------------------------

type Known = Record & { find: string; body: string; inBody: string };
let copy: Copy;
let all: Known[] = [];
const byId = new Map<string, Known>();
const comeFrom = new Map<string, Set<string>>();
/** Where the pins of each record are. */
const places = new Map<string, { map: PlayerMap; pin: PlayerMap["pins"][number] }[]>();
/** Pins that open no record, but have something to say. */
const signposts = new Map<string, PlayerMap["pins"][number]>();

const momentText = (m: Moment) => [whenText({ ...NO_DATE, ...m }, copy.contents.calendar), m.rumor && texts.truthShort.rumor].filter(Boolean).join(", ");
const saidText = ({ rumor, from, to, note }: Said) => detailsText({ truth: rumor ? "rumor" : "true", believed_by: "", from, to, note }, copy.contents.calendar);
function plainOf({ value }: Text): string {
  if (value.type === "text") return wordsOf(value.value);
  if (value.type === "number") return value.value;
  return value.type === "date" ? momentText(value.value) : value.value ? texts.yes : texts.no;
}
const isSaid = (text: Text) => !!plainOf(text);

function fill() {
  const { records, maps } = copy.contents;
  const filed = new Map<Record["heading"], string[]>();
  for (const r of records) filed.set(r.heading, [...(filed.get(r.heading) ?? []), r.id]);
  readPlayerLooks({
    headings: [...filed].map(([key, records]) => ({ key, records })),
    records: records.map(({ id, name }) => ({ id, name, standing: null, template: null, species: null, picture: null })),
    maps: maps.map(asView),
  });
  for (const r of records) {
    const texts = [...r.fields.flatMap((f) => f.values.map((v) => ({ ...v, title: f.name }))), ...r.sections];
    const body = [...r.names.map((n) => n.name), ...texts.map((t) => `${t.title}: ${plainOf(t)}`), ...r.pictures.map((p) => p.caption)].filter(Boolean).join(" · ");
    byId.set(r.id, { ...r, body, find: fold(r.name), inBody: fold(body) });
    const links = [...r.links, ...r.fields.flatMap((f) => f.links)].map((l) => l.record);
    for (const to of [...links, ...texts.flatMap((t) => (t.value.type === "text" ? linksIn(t.value.value) : []))]) {
      if (to === r.id) continue;
      if (!comeFrom.has(to)) comeFrom.set(to, new Set());
      comeFrom.get(to)!.add(r.id);
    }
  }
  for (const map of maps) {
    for (const pin of map.pins) {
      if (pin.record) places.set(pin.record, [...(places.get(pin.record) ?? []), { map, pin }]);
      else signposts.set(pin.id, pin);
    }
  }
  all = [...byId.values()].sort((a, b) => order.compare(a.name, b.name));
}

/** The map as the code of Eä reads it. */
const asView = (m: PlayerMap): MapView => ({
  ...m,
  open: true,
  political: m.political.map((p) => ({ ...p, open: true })),
  pins: m.pins.map((p) => ({ ...p, open: true, template: null, lettering: null })),
  roads: m.roads.map((r) => ({ ...r, open: true, automatic: false })),
  party: m.party && { x: m.party[0], y: m.party[1], moved: 0, hidden: false, open: true },
});

// ---- the map -------------------------------------------------------------------------

const PICTURE = "picture";
const CLEAN = "clean";
type Mark = { el: HTMLElement; pin: PlayerMap["pins"][number]; at: [number, number]; long: number; on: boolean; fits: boolean };

let chosen: PlayerMap | undefined;
let layer = PICTURE;
/** The clean map of the chosen map, and the political one over it. */
let coast: Coast | undefined;
let political: Political | undefined;
const marks = new Map<string, Mark>();
let marked: string | undefined;
let thinnedAt = 0;
let roads: { points: [number, number][] }[] = [];

const map = new Pan($("flat"), 1, 1, {
  most: 6,
  show(x, y, s, moving) {
    $("drawn").style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    if (Math.abs(Math.log(s / thinnedAt)) > (moving ? 0.12 : 0.001)) thin(s);
    drawRoads(x, y, s);
    if (chosen?.party) $("party").style.transform = `translate(${(chosen.party[0] / PARTS) * map.width * s + x}px, ${(chosen.party[1] / PARTS) * map.height * s + y}px)`;
    const { clientWidth, clientHeight } = $("flat");
    for (const p of marks.values()) {
      const [px, py] = [p.at[0] * s + x, p.at[1] * s + y];
      const on = p.fits && px > -60 && py > -60 && px < clientWidth + 60 && py < clientHeight + 60;
      if (on !== p.on) {
        p.on = on;
        if (on) $("pins").append(p.el);
        else p.el.remove();
      }
      if (on) p.el.style.transform = `translate(${px}px, ${py}px)`;
    }
  },
  tap(x, y) {
    // The nearest pin within a fingertip.
    let best: string | undefined;
    let near = 30;
    for (const [id, p] of marks) {
      if (!p.on) continue;
      const away = Math.hypot(p.at[0] * map.s + map.x - x, p.at[1] * map.s + map.y - y);
      if (away < near) [near, best] = [away, id];
    }
    if (best) openPin(best);
    else if (sheet.at !== "closed") shut();
    else return false;
    return true;
  },
});

function drawRoads(x: number, y: number, s: number) {
  const canvas = $<HTMLCanvasElement>("roads");
  canvas.hidden = !roads.length;
  if (!roads.length) return;
  const { clientWidth, clientHeight } = $("flat");
  const sharp = Math.min(2, devicePixelRatio);
  const [width, height] = [clientWidth * sharp, clientHeight * sharp].map(Math.round);
  if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
  const c = canvas.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, width, height);
  c.setTransform(sharp, 0, 0, sharp, 0, 0);
  c.lineJoin = c.lineCap = "round";
  const line = new Path2D();
  for (const { points } of roads) points.forEach(([px, py], i) => (i ? line.lineTo(px * s + x, py * s + y) : line.moveTo(px * s + x, py * s + y)));
  for (const [color, thick] of [["rgb(40 24 10 / 70%)", 5], ["#e3c48d", 2.5]] as const) {
    Object.assign(c, { strokeStyle: color, lineWidth: thick });
    c.stroke(line);
  }
}

/** Which pins and names have room at this scale. The first ones are the most important. */
function thin(s: number) {
  thinnedAt = s;
  const taken: number[][] = [];
  const free = (a: number[]) => !taken.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  const zoom = (s / map.least) * 100;
  const sorted = [...marks.values()].sort((p, q) => Number(q.pin.id === marked) - Number(p.pin.id === marked));
  for (const p of sorted) {
    const [x, y] = [p.at[0] * s, p.at[1] * s];
    const box = [x - 17, y - 17, x + 17, y + 17];
    p.fits = p.pin.id === marked || (zoom >= p.pin.from_zoom - 1 && free(box));
    if (p.fits) taken.push(box);
  }
  // All places show before any name does.
  for (const p of sorted) {
    const [x, y] = [p.at[0] * s, p.at[1] * s];
    const box = [x - p.long / 2, y + 18, x + p.long / 2, y + 34];
    const fits = p.fits && free(box);
    if (fits) taken.push(box);
    p.el.classList.toggle("bare", !fits);
    p.el.classList.toggle("on", p.pin.id === marked);
  }
}

function setPins(view: MapView) {
  for (const p of marks.values()) p.el.remove();
  marks.clear();
  view.pins.forEach((pin, i) => {
    const el = button("", () => {}, "mark");
    const [name] = pinInside(pin).querySelectorAll("span");
    const sign = make("i");
    sign.append(...pinInside(pin).querySelectorAll("svg"));
    el.append(sign, name);
    dress(el, pin, false);
    // Fingers are read by the map; this is for the keyboard and screen readers.
    el.onclick = (e) => void (e.detail === 0 && openPin(pin.id));
    const at: [number, number] = [(pin.x / PARTS) * map.width, (pin.y / PARTS) * map.height];
    marks.set(pin.id, { el, pin: chosen!.pins[i], at, long: pin.label.length * 7.6 + 6, on: false, fits: false });
  });
  thinnedAt = 0;
}

/** Counts what was asked for, so that a slow answer does not replace a later one. */
let turn = 0;

async function showMap(to: PlayerMap, then?: PlayerMap["pins"][number]) {
  const mine = ++turn;
  deep?.close();
  deep = undefined;
  building = undefined;
  coast?.close();
  political?.close();
  coast = political = undefined;
  chosen = to;
  layer = PICTURE;
  $("map-name").textContent = to.name;
  select("maps").value = to.id;
  const view = asView(to);
  await ready(copy, to.image);
  const picture = make("img");
  picture.alt = "";
  picture.draggable = false;
  picture.src = await copy.url(to.image);
  await picture.decode();
  if (mine !== turn) return;
  // The same size on the screen, however many points the picture has.
  const scale = 1600 / Math.max(picture.naturalWidth, picture.naturalHeight);
  [map.width, map.height] = [picture.naturalWidth * scale, picture.naturalHeight * scale];
  Object.assign($("drawn").style, { width: `${map.width}px`, height: `${map.height}px` });
  $("drawn").replaceChildren(picture);
  roads = view.roads.map((r) => ({ points: pathOf(r, view.pins).map(([u, v]) => [u * map.width, v * map.height]) }));
  $("party").hidden = !to.party;
  setPins(view);
  const choices = [[PICTURE, texts.picture2d], ...(to.coast ? [[CLEAN, texts.cleanMap], ...to.political.filter((p) => p.colors).map((p) => [p.id, p.name])] : [])];
  $("layers").hidden = choices.length < 2;
  select("layers").replaceChildren(...choices.map(([value, name]) => new Option(name, value)));
  $("layers").querySelector("span")!.textContent = choices[0][1];
  whole(false);
  if (then) mark(then, true);
  if (in3d) await show3d();
}

/** The picture of the map, its clean map, or colors over that. */
async function showLayer(to: string) {
  const [mine, now] = [turn, chosen!];
  layer = to;
  $("layers").querySelector("span")!.textContent = select("layers").selectedOptions[0].text;
  if (to !== PICTURE) coast ??= await Coast.open(asView(now), { onError: console.error });
  const colors = now.political.find((p) => p.id === to);
  const next = colors && (await Political.open({ ...colors, open: true }, coast!, { onError: console.error }));
  if (mine !== turn || layer !== to) return next?.close();
  political?.close();
  political = next;
  const [picture] = $("drawn").children;
  $("drawn").replaceChildren(picture, ...(to === PICTURE ? [] : [coast!.canvas]), ...(next ? [next.canvas] : []));
  if (in3d) {
    deep?.close();
    deep = undefined;
    await show3d();
  }
}

/** A little closer than the whole map on a narrow screen, where it would be a strip. */
function whole(move = true) {
  if (in3d) return deep?.whole();
  const { clientWidth: w, clientHeight: h } = $("flat");
  const s = Math.min(Math.max(map.least, Math.min(h / map.height, (w / map.width) * 1.5)), 6);
  map.to((w - map.width * s) / 2, (h - map.height * s) / 2, s, move);
}

/** Shows which pin is meant, and goes there. */
function mark(pin: PlayerMap["pins"][number] | undefined, go = true) {
  marked = pin?.id;
  thinnedAt = 0;
  deep?.mark(marked);
  if (!pin) return in3d ? undefined : map.set(map.x, map.y, map.s);
  if (!go) return;
  if (in3d) return deep?.reveal(pin);
  const { clientWidth: w, clientHeight: h } = $("flat");
  const left = wide.matches && sheet.at !== "closed" ? $("sheet").offsetWidth + 10 : 0;
  const bottom = wide.matches || sheet.at !== "half" ? 0 : h - sheet.top("half");
  map.center((pin.x / PARTS) * map.width, (pin.y / PARTS) * map.height, left + (w - left) / 2, (h - bottom) / 2, Math.max(map.s, map.least * 2.1));
}

/** Where a record is: on the map that is shown if it can be, or else on another. */
const placeOn = (record: string) => {
  const found = places.get(record);
  return found?.find((p) => p.map === chosen) ?? found?.[0];
};
function goTo(record: string) {
  const place = placeOn(record);
  if (!place) return mark(undefined);
  if (place.map !== chosen) void showMap(place.map, place.pin).catch(failed);
  else mark(place.pin);
}

// ---- the map in 3D, which is loaded only when somebody asks for it

let in3d = false;
let deep: Deep | undefined;
let building: number | undefined;

/** The part of the map that the sheet hides. */
function cover() {
  const open = sheet.at !== "closed";
  deep?.cover(wide.matches && open ? $("sheet").offsetWidth + 10 : 0, !wide.matches && sheet.at === "half" ? sheet.top("half") : 0);
}
function hint(text: string, ms: number) {
  $("hint").textContent = text;
  $("hint").hidden = false;
  setTimeout(() => ($("hint").hidden = true), ms);
}
function no3d(error?: unknown) {
  if (error) console.error(error);
  deep = building = undefined;
  $("relief").replaceChildren();
  turnTo(false);
  hint("This device could not show the map in 3D.", 8000);
}
function turnTo(to: boolean) {
  in3d = to;
  $("flat").hidden = to;
  $("relief").hidden = !to;
  for (const b of $("view").children as HTMLCollectionOf<HTMLElement>) b.setAttribute("aria-pressed", String((b.dataset.view === "3d") === to));
  rest();
  $("loading").hidden = true;
  if (to) return void show3d();
  thinnedAt = 0;
  map.set(map.x, map.y, map.s);
  const pin = chosen?.pins.find((p) => p.id === marked);
  if (pin) mark(pin);
}
let hinted = false;
async function show3d() {
  const mine = turn;
  const pin = () => chosen?.pins.find((p) => p.id === marked);
  if (deep) {
    cover();
    return void (pin() && mark(pin()));
  }
  if (building === mine) return;
  building = mine;
  $("loading").hidden = false;
  try {
    // Lets the notice appear first.
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 30)));
    const { openDeep } = await import("./deep");
    const made = await openDeep($("relief"), asView(chosen!), {
      openPin,
      ground: () => void (sheet.at !== "closed" && shut()),
      failed: no3d,
      clean: layer === PICTURE ? undefined : coast,
    });
    if (mine !== turn) return made.close();
    deep = made;
    building = undefined;
    if (political) deep.lay(political);
    deep.mark(marked);
    $("loading").hidden = true;
    rest();
    cover();
    if (in3d && !hinted) hint("One finger moves the map, two fingers zoom and turn it.", 6000);
    hinted = true;
    if (in3d && pin()) mark(pin());
  } catch (error) {
    if (mine === turn) no3d(error);
  }
}
/** The water stands still while the map is not seen. */
const rest = () => document.body.toggleAttribute("data-web-3d", !(in3d && tab === "map" && sheet.at !== "full"));

for (const b of $("view").children as HTMLCollectionOf<HTMLElement>) b.onclick = () => (b.dataset.view === "3d") !== in3d && chosen && turnTo(!in3d);
$("whole").onclick = () => whole();
select("maps").onchange = (e) => {
  shut();
  void showMap(copy.contents.maps.find((m) => m.id === (e.target as HTMLSelectElement).value)!).catch(failed);
};
select("layers").onchange = (e) => void showLayer((e.target as HTMLSelectElement).value).catch(failed);

// ---- the sheet with a record -----------------------------------------------------------

type At = "full" | "half" | "closed";
const HIDDEN = () => (wide.matches ? "translateX(-110%)" : "translateY(105%)");
const sheet = {
  at: "closed" as At,
  wait: 0,
  top: (at: At) => ({ full: 0, half: Math.round($("stage").clientHeight * 0.5), closed: $("stage").clientHeight })[at],
  go(at: At) {
    const el = $("sheet");
    this.at = at;
    el.classList.remove("held");
    clearTimeout(this.wait);
    $("page").inert = at === "closed";
    if (at === "closed") {
      el.classList.remove("near");
      el.style.transform = HIDDEN();
      this.wait = setTimeout(() => void (this.at === "closed" && (el.hidden = true)), 280);
    } else {
      if (el.hidden) {
        el.hidden = false;
        el.style.transform = HIDDEN();
        // It slides in from there.
        void el.offsetHeight;
      }
      el.style.transform = wide.matches ? "none" : `translateY(${this.top(at)}px)`;
      el.classList.toggle("near", tab === "map" && (at === "half" || wide.matches));
      // At half height the end of the text must still be reachable.
      $("page").style.paddingBottom = wide.matches ? "" : `${40 + this.top(at)}px`;
    }
    cover();
    rest();
  },
};
let tab = "map";
/** The record that is open, or the pin without one. */
let now: string | undefined;
let recent: string[] = [];

const around = { knows: (id: string) => byId.has(id), paint: (link: HTMLElement, id: string) => void paint(link, lookOf(id)) };
function chip({ id, name }: { id: string; name: string }, before = "", after = "") {
  const it = paint(button("", () => {}), lookOf(id));
  it.dataset.open = id;
  it.append(icon(lookOf(id).sign), ...(before ? [make("small", before)] : []), make("span", name), ...(after ? [make("small", after)] : []));
  return it;
}
const chips = (links: HTMLElement[]) => {
  const line = make("div", "", "chips");
  line.append(...links);
  return line;
};
const linkChips = (links: Link[], labels: boolean) => chips(links.map((l) => chip(byId.get(l.record)!, labels ? l.label : "", saidText(l.said))));
function textOf(text: Text): HTMLElement[] {
  const { value, said } = text;
  const inside = make("div", "", "text");
  if (value.type === "text") inside.append(...written(value.value, around));
  else inside.append(make("p", plainOf(text)));
  const line = saidText(said);
  return [...(line ? [make("p", line, "about")] : []), inside];
}
/** Nobody else at the table need hear of it. */
const notAll = () => make("p", "Not every player knows this.", "about some-sign");

function photo(r: Record, n: number): HTMLElement {
  const { file, caption, some } = r.pictures[n];
  const open = button("", () => void openPhoto(file, caption).catch(failed), "photo");
  open.setAttribute("aria-label", caption || "Open the picture");
  const image = make("img");
  image.alt = "";
  void copy.url(file).then((url) => (image.src = url), failed);
  const figure = make("figure");
  figure.append(Object.assign(open, {}), ...(caption ? [make("figcaption", caption)] : []), ...(some ? [notAll()] : []));
  open.append(image);
  return figure;
}

function drawPage(r: Known) {
  const page = $("page");
  const place = placeOn(r.id);
  const block = (title: string, ...inside: HTMLElement[]) => [make("h2", title), ...inside];
  const goes = place ? [button("Show on map", () => toMap(r.id), "goto")] : [];
  goes[0]?.prepend(icon("map"));
  if (place?.map === chosen) goes[0]?.classList.add("self");
  const own = copy.contents.maps.filter((m) => m.record === r.id && m !== chosen).map((m) => {
    const open = button(`Open the map “${m.name}”`, () => {
      shut();
      show("map");
      void showMap(m).catch(failed);
    }, "goto");
    open.prepend(icon("map"));
    return open;
  });
  const when = r.when && momentText(r.when);
  const names = r.names.map((n) => (saidText(n.said) ? `${n.name} (${saidText(n.said)})` : n.name));
  const facts = make("dl");
  for (const f of r.fields) {
    const values = f.values.filter(isSaid);
    if (!values.length && !f.links.length) continue;
    const inside = make("dd");
    inside.append(...(f.links.length ? [linkChips(f.links, false)] : []), ...values.flatMap((v) => [...textOf(v), ...(v.some ? [notAll()] : [])]));
    const fact = make("div");
    fact.append(make("dt", f.name), inside);
    facts.append(fact);
  }
  const sections = r.sections.filter(isSaid).flatMap((s) => {
    if (!s.some) return block(s.title, ...textOf(s));
    const box = make("div", "", "secret");
    box.append(...block(s.title, ...textOf(s)), notAll());
    return [box];
  });
  const from = [...(comeFrom.get(r.id) ?? [])].map((id) => byId.get(id)!).sort((a, b) => order.compare(a.name, b.name));
  const first = r.pictures.length ? [photo(r, 0)] : [];
  page.replaceChildren(
    make("h1", r.name),
    make("p", texts.headings[r.heading], "about"),
    ...goes,
    ...own,
    ...first,
    ...(names.length ? [make("p", `${texts.alsoCalled}: ${names.join("; ")}`, "about")] : []),
    ...(when ? [make("p", when, "about")] : []),
    ...(facts.childElementCount ? [facts] : []),
    ...sections,
    ...r.pictures.slice(1).map((_, i) => photo(r, i + 1)),
    ...(r.links.length ? block(texts.links, linkChips(r.links, true)) : []),
    ...(from.length ? block("Linked from", chips(from.slice(0, 12).map((f) => chip(f))), ...(from.length > 12 ? [make("p", `and ${from.length - 12} more`, "about")] : [])) : []),
  );
  paint(page, lookOfHeading(r.heading));
}

// The phone's own back gesture walks through the records, so each one is a step in the
// history. The address stays as it is, because the code for the copy is in it.
let depth = 0;
function noteOf(note: string) {
  const shown = make("div", "", "text");
  shown.append(...plainShown(note));
  return shown;
}

const step = (state: object) => history.pushState(state, "");

function open(id: string, { isStep = true, at, go = true }: { isStep?: boolean; at?: At; go?: boolean } = {}) {
  const r = byId.get(id);
  const sign = signposts.get(id);
  if (!r && !sign) return;
  if (isStep && now !== id) step({ id, depth: ++depth });
  now = id;
  if (r) {
    recent = [id, ...recent.filter((x) => x !== id)].slice(0, 20);
    drawPage(r);
  } else {
    $("page").replaceChildren(make("h1", sign!.label), ...(sign!.note ? [noteOf(sign!.note)] : []));
    paint($("page"), lookOf(null));
  }
  $("page").scrollTop = 0;
  $("small-name").textContent = r?.name ?? sign!.label;
  $("sheet").classList.remove("down");
  $("back").classList.toggle("none", depth < 2);
  $("sheet").classList.toggle("linked", depth > 1);
  sheet.go(at ?? (sheet.at !== "closed" ? sheet.at : tab === "map" ? "half" : "full"));
  if (!go) return;
  if (sign) mark(sign);
  else if (tab === "map") goTo(id);
}
/** A pin on the map that is shown. */
function openPin(id: string) {
  const pin = chosen?.pins.find((p) => p.id === id);
  if (!pin) return;
  open(pin.record ?? id, { go: false });
  mark(pin);
}
function toMap(id: string) {
  show("map");
  sheet.go(wide.matches ? "full" : "half");
  goTo(id);
}
function shut(isStep = true) {
  if (now === undefined && sheet.at === "closed") return;
  now = undefined;
  sheet.go("closed");
  mark(undefined);
  if (isStep && depth) {
    const back = depth;
    depth = 0;
    history.go(-back);
  }
  if (tab === "search") search();
  if (tab === "records" && !$("home").hidden) home();
}
addEventListener("popstate", ({ state }) => {
  $("viewer").hidden = true;
  const id = state?.id as string | undefined;
  depth = state?.depth ?? 0;
  if (id === now) return;
  if (id) open(id, { isStep: false });
  else shut(false);
});

// Pulling the sheet up and down.
{
  const [grip, el] = [$("grip"), $("sheet")];
  let held: { from: number; top: number; last: [y: number, at: number]; speed: number } | undefined;
  // As in pan.ts: the tap after a quick pull must count.
  grip.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
  grip.addEventListener("pointerdown", (e) => {
    if (wide.matches || (e.target as Element).closest("button") || e.button) return;
    grip.setPointerCapture(e.pointerId);
    held = { from: e.clientY, top: sheet.top(sheet.at), last: [e.clientY, e.timeStamp], speed: 0 };
    el.classList.add("held");
  });
  grip.addEventListener("pointermove", (e) => {
    if (!held) return;
    const ms = e.timeStamp - held.last[1];
    if (ms > 0) held.speed = (e.clientY - held.last[0]) / ms;
    held.last = [e.clientY, e.timeStamp];
    el.style.transform = `translateY(${Math.max(0, held.top + e.clientY - held.from)}px)`;
  });
  const end = (e: PointerEvent) => {
    if (!held) return;
    const { from, top, speed } = held;
    held = undefined;
    const moved = e.clientY - from;
    // A tap on the handle switches between half and full.
    if (Math.abs(moved) < 6) return sheet.go(sheet.at === "full" ? "half" : "full");
    const aim = top + moved + speed * 220;
    const [at] = (["full", "half", "closed"] as At[]).sort((a, b) => Math.abs(sheet.top(a) - aim) - Math.abs(sheet.top(b) - aim));
    if (at === "closed") shut();
    else sheet.go(at);
  };
  grip.addEventListener("pointerup", end);
  grip.addEventListener("pointercancel", end);
  $("page").addEventListener("scroll", () => el.classList.toggle("down", $("page").scrollTop > 44), { passive: true });
}
$("back").onclick = () => history.back();
$("close").onclick = () => shut();

// ---- a picture, large

const pictured = new Pan($("viewer"), 1, 1, { most: 6, show: (x, y, s) => ($("large").style.transform = `translate(${x}px, ${y}px) scale(${s})`) });
async function openPhoto(file: string, caption: string) {
  const large = $<HTMLImageElement>("large");
  large.src = await copy.url(file);
  await large.decode();
  $("caption").textContent = caption;
  $("viewer").hidden = false;
  [pictured.width, pictured.height] = [large.naturalWidth, large.naturalHeight];
  pictured.whole();
  step({ id: now, depth, photo: true });
}
const closePhoto = () => void ($("viewer").hidden || history.back());
$("viewer-close").onclick = closePhoto;

// ---- search ----------------------------------------------------------------------------

/** Small pictures are decrypted once their row comes near the screen. */
const near = new IntersectionObserver((seen) => {
  for (const { isIntersecting, target } of seen) {
    if (!isIntersecting) continue;
    near.unobserve(target);
    const image = target as HTMLImageElement;
    void copy.url(image.dataset.file!).then((url) => (image.src = url), failed);
  }
});
/** The words that were found stand out. */
function cut(text: string, folded: string, words: string, from: number, to: number): Node[] {
  const at = words ? folded.indexOf(words, from) : -1;
  if (at < 0 || at >= to) return [document.createTextNode(text.slice(from, to))];
  const end = at + words.length;
  return [document.createTextNode(text.slice(from, at)), make("mark", text.slice(at, end)), document.createTextNode(text.slice(end, to))];
}
function row(r: Known, words = ""): HTMLElement {
  const it = paint(button("", () => {}, "row"), lookOfHeading(r.heading));
  it.dataset.open = r.id;
  const sign = make("i");
  if (r.small) {
    const image = make("img");
    image.alt = "";
    image.dataset.file = r.small;
    sign.append(image);
    near.observe(image);
  } else sign.append(icon(lookOf(r.id).sign));
  const [name, under] = [make("b"), make("small", texts.headings[r.heading])];
  name.append(...cut(r.name, r.find, words, 0, r.name.length));
  if (words && !r.find.includes(words)) {
    const at = r.inBody.indexOf(words);
    const from = Math.max(0, at - 14);
    under.replaceChildren(from ? "…" : "", ...cut(r.body, r.inBody, words, from, at + words.length + 60));
  }
  const said = make("div");
  said.append(name, under);
  it.append(sign, said);
  return it;
}
const MOST_FOUND = 60;
function search() {
  const typed = $<HTMLInputElement>("words").value.trim();
  const words = fold(typed);
  const out = $("found");
  out.scrollTop = 0;
  if (!words) {
    const last = recent.slice(0, 8).map((id) => row(byId.get(id)!));
    return out.replaceChildren(...(last.length ? [make("h2", "Opened last", "title"), ...last] : [make("p", "Names come first, then texts. Capitals and accents don’t matter.", "note")]));
  }
  const at = (r: Known) => r.find.indexOf(words);
  const hits = [...all.filter((r) => at(r) === 0), ...all.filter((r) => at(r) > 0), ...all.filter((r) => at(r) < 0 && r.inBody.includes(words))];
  const count = `${hits.length.toLocaleString("en")} ${hits.length === 1 ? "record" : "records"}${hits.length > MOST_FOUND ? `, the first ${MOST_FOUND} are shown` : ""}`;
  const note = make("p", hits.length ? count : `Nothing found for “${typed}”. Try fewer letters.`, "note");
  note.setAttribute("role", "status");
  out.replaceChildren(note, ...hits.slice(0, MOST_FOUND).map((r) => row(r, words)));
}
$("words").oninput = search;
$("words").onkeydown = (e) => void (e.key === "Enter" && $("words").blur());
// Reading the results puts the keyboard away.
$("found").addEventListener("touchmove", () => $("words").blur(), { passive: true });

// ---- lists -----------------------------------------------------------------------------

function home() {
  const { campaign, player, today, calendar, week } = copy.contents;
  const day = today && [weekdayOf(today.date, calendar, week), dayText(today.date, calendar)].filter(Boolean).join(", ");
  const head = make("div", "", "world");
  head.append(make("h1", campaign), make("p", `What ${player.name} knows`), ...(day ? [make("p", day, "day")] : []));
  const boxes = make("div", "", "boxes");
  const box = (name: string, count: number, { sign, ...look }: Look, opens: () => void, className = "box") => {
    const it = paint(button("", opens, className), { sign, ...look });
    const line = make("span", String(count));
    line.prepend(icon(sign));
    it.append(line, make("b", name));
    boxes.append(it);
  };
  for (const key of Object.keys(texts.headings) as Record["heading"][]) {
    const some = all.filter((r) => r.heading === key);
    if (some.length) box(texts.headings[key], some.length, lookOfHeading(key), () => list(texts.headings[key], some));
  }
  box(texts.allRecords, all.length, { color: "plain", sign: "box" }, () => list(texts.allRecords, all), "box all");
  const made = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" }).format(copy.contents.made);
  $("home").replaceChildren(head, boxes, make("p", `Your copy is from ${made}.`, "note"));
}

type Line = { y: number; h: number; letter?: string; record?: Known };
const [LETTER, ROW] = [34, 64];
let lines: Line[] = [];
let drawnRows = "";
function list(name: string, some: Known[]) {
  lines = [];
  let y = 0;
  const add = (h: number, line: Partial<Line>) => {
    lines.push({ y, h, ...line });
    y += h;
  };
  const many = some.length > 40;
  const letters: [string, number][] = [];
  for (const record of some) {
    const letter = record.name[0]?.toLocaleUpperCase("tr") ?? "";
    if (many && letter !== letters.at(-1)?.[0]) {
      letters.push([letter, y]);
      add(LETTER, { letter });
    }
    add(ROW, { record });
  }
  $("list-name").textContent = name;
  $("list-count").textContent = some.length.toLocaleString("en");
  $("list").classList.toggle("short", !many);
  $("rail").replaceChildren(
    ...letters.map(([letter, at]) => {
      const it = make("span", letter);
      it.dataset.y = String(at);
      return it;
    }),
  );
  $("tall").style.height = `${y + 20}px`;
  $("home").hidden = true;
  $("list").hidden = false;
  $("rows").scrollTop = 0;
  drawnRows = "";
  rows();
}
/** Only the rows near the screen exist, so 3,000 cost as little as 30. */
function rows() {
  const top = $("rows").scrollTop - 500;
  const end = top + $("rows").clientHeight + 1000;
  const from = Math.max(0, lines.findIndex((l) => l.y + l.h >= top));
  const after = lines.findIndex((l) => l.y >= end);
  const some = lines.slice(from - (from % 4), after < 0 ? undefined : after + 4 - (after % 4));
  const key = `${from - (from % 4)} ${some.length}`;
  if (key === drawnRows) return;
  drawnRows = key;
  $("tall").replaceChildren(
    ...some.map(({ y, letter, record }) => {
      const it = record ? row(record) : make("div", letter, "letter");
      it.style.top = `${y}px`;
      return it;
    }),
  );
}
$("rows").addEventListener("scroll", rows, { passive: true });
{
  const rail = $("rail");
  const jump = (e: PointerEvent) => {
    const { top, height } = rail.getBoundingClientRect();
    const y = e.clientY - top;
    const away = (s: HTMLElement) => Math.abs(s.offsetTop + s.offsetHeight / 2 - y);
    const letter = ([...rail.children] as HTMLElement[]).reduce((a, b) => (away(b) < away(a) ? b : a));
    rail.dataset.now = letter.textContent!;
    rail.style.setProperty("--at", `${Math.min(height - 30, Math.max(30, y))}px`);
    $("rows").scrollTop = Number(letter.dataset.y);
  };
  rail.onpointerdown = (e) => {
    rail.setPointerCapture(e.pointerId);
    rail.classList.add("held");
    jump(e);
  };
  rail.onpointermove = (e) => void (rail.classList.contains("held") && jump(e));
  rail.onpointerup = rail.onpointercancel = () => rail.classList.remove("held");
}
function toHome() {
  $("list").hidden = true;
  $("home").hidden = false;
  home();
}
$("up").onclick = toHome;

// ---- tabs ------------------------------------------------------------------------------

const TABS: { [tab: string]: [string, Sign] } = { map: ["Map", "map"], search: ["Search", "search"], records: ["Records", "box"] };
const tabs = [...$("tabs").children] as HTMLElement[];
function show(name: string) {
  tab = name;
  for (const t of Object.keys(TABS)) $(t).hidden = t !== name;
  for (const b of tabs) {
    if (b.dataset.tab === name) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  // What changed while another tab was shown.
  if (name === "map" && chosen && !in3d) {
    thinnedAt = 0;
    map.set(map.x, map.y, map.s);
  }
  rest();
  if (name === "search") search();
  if (name === "records") {
    if ($("list").hidden) return home();
    drawnRows = "";
    rows();
  }
}
for (const b of tabs) {
  const name = b.dataset.tab!;
  b.append(icon(TABS[name][1]), make("span", TABS[name][0]));
  b.onclick = () => {
    const again = name === tab && now === undefined;
    shut();
    show(name);
    // The keyboard comes up only if this happens within the tap.
    if (name === "search") $("words").focus();
    if (again && name === "records") toHome();
    if (again && name === "map" && chosen) whole();
  };
}

for (const event of ["click", "keydown"] as const) {
  document.addEventListener(event, (e) => {
    const to = (e.target as Element).closest<HTMLElement>("[data-open]");
    if (!to || (e instanceof KeyboardEvent && !(e.key === "Enter" && to.tagName === "A"))) return;
    open(to.dataset.open!);
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if ($("viewer").hidden) shut();
  else closePhoto();
});
$("back").append(icon("back"));
$("up").append(icon("back"));
$("close").append(icon("close"));
$("viewer-close").append(icon("close"));

/** Keeps what was in the middle there when the phone is turned. */
let was = [0, 0];
new ResizeObserver(() => {
  const { clientWidth: w, clientHeight: h } = $("flat");
  if (!w || !h) return;
  if (sheet.at !== "closed") sheet.go(sheet.at);
  if (was[0] && chosen && (w !== was[0] || h !== was[1])) map.set(map.x + (w - was[0]) / 2, map.y + (h - was[1]) / 2, Math.max(map.s, map.least * 0.9));
  was = [w, h];
}).observe($("flat"));

function failed(error: unknown) {
  console.error(error);
  hint("Something could not be shown. Load the page again.", 8000);
}

// ---- opening the copy ------------------------------------------------------------------

async function begin(file: Blob, code: string) {
  copy = await Copy.open(file, code);
  $("enter").hidden = true;
  $("stage").hidden = $("tabs").hidden = false;
  document.title = copy.contents.campaign;
  fill();
  $("party").replaceChildren(partySign("The party"));
  const { maps } = copy.contents;
  select("maps").replaceChildren(...maps.map((m) => new Option(m.name, m.id)));
  $("maps").classList.toggle("only", maps.length < 2);
  $("no-map").hidden = !!maps.length;
  $("tools").hidden = !maps.length;
  history.replaceState(null, "");
  show(maps.length ? "map" : "records");
  turnTo(false);
  if (maps.length) await showMap(maps[0]);
}

function ask(wrong = "") {
  $("enter").hidden = false;
  $("wrong").hidden = !wrong;
  $("wrong").textContent = wrong;
}
const NOT_OPENED = "This did not open. Check that the code belongs to this file, and that it is whole.";
$("enter").onsubmit = (e) => {
  e.preventDefault();
  const [file] = $<HTMLInputElement>("file").files!;
  begin(file, $<HTMLInputElement>("code").value).catch((error) => (error instanceof Wrong ? ask(NOT_OPENED) : failed(error)));
};

/** An address says after its # which copy to open, and the code for it. A browser sends
 * neither to where the page comes from. */
async function start() {
  const [name, code] = location.hash.slice(1).split(".");
  if (!name || !code) return ask();
  // The name leads to a file beside this page, and nowhere else.
  const answer = /^[\w-]+$/.test(name) ? await fetch(`copy/${name}`) : undefined;
  if (!answer?.ok) return ask("There is no copy at this address any more. Ask for a new one, or open a file.");
  await begin(await answer.blob(), code);
}
addEventListener("hashchange", () => location.reload());
start().catch((error) => (error instanceof Wrong ? ask(NOT_OPENED) : failed(error)));
