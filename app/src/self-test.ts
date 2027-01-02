// Runs inside the real window with `--self-test`, so the browser engines of
// Windows, macOS and Linux are compared with the same steps. It works through
// the page like a user where a script can: clicks, inserted text, drags. A
// second computer writes in the background, with a folder in place of the cloud.
import type { Editor } from "@tiptap/core";
import { findNet, type Net } from "./automize";
import { backend, type Content, type Overview, type Tie } from "./backend";
import { type Asked, fromFile as coastFromFile, toFile as coastToFile, FRESH, LAND, LONGER_SIDE, SEA } from "./coast";
import { statBlock } from "./creatures";
import { readMarkdown } from "./import-read";
import { excerpt } from "./results";
import { styles } from "./self-test-maps";
import Finding from "./coast-find?worker";
import { fromFile as colorsFromFile, fromHex, toFile as colorsToFile, type Color } from "./colors";
import { brushForest, plantForests, middleOf, takenBack, type Wanted } from "./forests";
import { waysOf } from "./journey";
import { dayText } from "./dates";
import { daylight } from "./daylight";
import { AS_CELL, BARE, CELL, cellsOf, CLEARED, FINEST, GROWN, isWood, PARTLY, PLANTED, SPARED, WOODS, woodAt, estimate, follow, fromFile, toFile, type Relief } from "./heights";
import { TARGETS, type Target } from "./guide/targets";
import { TOPICS } from "./guide/read";
import { isNewer, newsAfterUpdate } from "./news";
import { NOTES } from "./patch-notes";
import { STOPS } from "./guide/tour";
import { openGuide } from "./help";
import { openWorld, state } from "./main";
import type { WorldMap } from "./map";
import { buildingOf } from "./buildings";
import { signOf } from "./pins";
import { chosenColor, contrast, READABLE, resetColors, setUpColors } from "./own-colors";
import { lookOfCategory } from "./look";
import { colorOfLook } from "./network-draw";
import { roman, stepsIn } from "./plan-text";
import { LISTS, toneOf, TONES, type Tone } from "./random/lists";
import { Memory } from "./random/memory";
import { READY } from "./random/tables";
import { FromWorld } from "./random/world";
import { Writer } from "./random/write";
import { asDraft, canChange, KINDS, make, makePart, readable } from "./random/kinds";
import { fromFile as regionsOf, PAINTABLE, toFile as regionsToFile } from "./regions";
import type { ReliefMap } from "./relief";
import { pdfOf, wordOf } from "./sample-files";
import { bringOver, isUsual, reset, setSetting, setting, SETTING_NAMES, type Setting, type Value, usualOf, valuesOf } from "./settings";
import { PARTS, SETS, SET_NAMES, stylesOf, wearEverywhere, type Styles } from "./styles";
import { USUAL_RADIUS } from "./strokes";
import { texts } from "./texts";
import { daysOf, distanceInWords, measure, milesOf, paceOf, placeAfter, sizeInWords, timeInWords, type Found, type Measured } from "./travel";
import { findWay } from "./way";
import { ctrl, isMac, KEYS } from "./keys";
import { crossings } from "./bridges";
import { PARTS as WHOLE, asPoints, curve, jointsOf, lengthOf, nearest } from "./lines";
import { Land } from "./way-land";
import { Along, nearestPoint, pavedBy } from "./way-search";

/** The map that is shown, in the kind that it now is. */
const flat = () => state().map as WorldMap | undefined;
const relief = () => state().map as ReliefMap | undefined;

/** The test computers have no graphics card. Some draw 3D without one. */
const has3d = !!document.createElement("canvas").getContext("webgl2");

const results: { name: string; error?: string }[] = [];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function until<T>(what: string, find: () => T | undefined | null | false, seconds = 5): Promise<T> {
  for (let i = 0; i < seconds * 20; i++) {
    const found = find();
    if (found) return found;
    await wait(50);
  }
  const { sync } = state();
  const about = [heading(), document.getElementById("status")!.textContent, sync.phase, sync.detail];
  throw new Error(`waited in vain for ${what} (${about.filter(Boolean).join("; ")})`);
}

function equal(actual: unknown, expected: unknown, what: string) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: expected ${e}, got ${a}`);
}

async function check(name: string, work: () => Promise<void>, seconds = 30) {
  try {
    // A step that hangs must be named, not only stop the whole test.
    const late = wait(1000 * seconds).then(() => Promise.reject(new Error(`no end after ${seconds} seconds`)));
    await Promise.race([work(), late]);
    results.push({ name });
  } catch (error) {
    results.push({ name, error: String(error) });
  }
}

const click = (selector: string, text?: string) => {
  const all = [...document.querySelectorAll<HTMLElement>(selector)];
  const target = text ? all.find((e) => e.textContent?.includes(text)) : all[0];
  if (!target) throw new Error(`no ${selector} ${text ?? ""}`);
  target.click();
};

/** Clicks a tool of the strip that "Edit map" opens. */
const useTool = (id: string) => {
  if (document.getElementById("map-tools")!.hidden) click("#edit-map");
  const it = document.getElementById(id) as HTMLButtonElement;
  if (it.disabled || !it.checkVisibility()) throw new Error(`${id} cannot be clicked`);
  it.click();
};
/** Chooses a line of the list that a button of the map opens. */
const fromList = (start: "maps" | "layers", text: string) => {
  click(`#${start}`);
  click(`#${start} + div button`, text);
};
/** Shows the map in the other way: flat or in 3D. */
const turnMap = () => click('#map-3d [aria-pressed="false"]');
/** Shows the clean map in place of the picture, or the picture again. */
const otherDrawing = () => {
  click("#layers");
  click(`#layers + div [aria-pressed="false"]`);
};

/** The same heights with lakes and forest, as versions 0.13 to 0.49 kept them. Never changed. */
const SECOND_RELIEF = "V0JSMhEACQBVAHicU6jIaPeImG6x/bjGcY7nHM9fzOjPD8jvD8gPANP9Afkc/TAAEuzPD2hHlg3o7+8/gSwL0iuBLAsC5ciyIL3syLIgtkY/mr3MrALCakyKEtwMXJIKzOwyMoqMBroGjLoGumCaUdeAnREGQIKMBrrCyLK6jIyMDMiyIL2iyLIgwIosC9KrgCwLYiszotnLyMDAwDAoCUYA+wpT9g==";

/** The same heights as versions 0.50 to 0.62 kept them, with each kind of cell. Never changed. */
const THIRD_RELIEF = "V0JSMxEACQBVAHicU6jIaPeImG6x/bjGcY7nHM9fzOjPD8jvD8gPANP9Afkc/TAAEuzPD2hHlg3o7+8/gSwL0iuBLAsC5ciyIL3syLIgtkY/mr3MrALCakyKEtwMXJIKzOwyMoqMBroGjLoGumCaUdeAnREGQIKMBrrCyLK6jIyMDMiyIL2iyLIgwIosC9KrgCwLYiszotnLyMDAwDAYCUYmAPsNU/g=";

/** A small political map as the first version with them kept it. Never changed. */
const FIRST_COLORS = "V0JQMQcABQACtUg6AQL/eJxjYGRkIIAAAbsAGA==";

/** A small map with painted looks as the first version with them kept it. Never changed. */
const FIRST_LOOKS = "V0JMMQQAAwBYAAAAW3siZm9yZXN0IjoiYXV0dW1uIiwiZ3JvdW5kIjoic25vdyJ9LHsid2F0ZXIiOiJmcm9tIGEgbGF0ZXIgdmVyc2lvbiIsIm1vdW50YWlucyI6InJlZCJ9XXicY2BkZGBiYmBgZGBgAgAARQAK";

/** The rows of the filter that is open, with what is ticked: x for all, - for a part. */
const filterRows = () =>
  [...document.querySelectorAll<HTMLElement>(".filter-list .row")].map((row) => {
    const box = row.querySelector("input")!;
    return `${box.indeterminate ? "-" : box.checked ? "x" : " "} ${row.querySelector("label span")!.textContent} ${row.querySelector("small")!.textContent}`;
  });
const filterRow = (name: string) => {
  const row = [...document.querySelectorAll<HTMLElement>(".filter-list .row")].find((r) => r.dataset.choice === name || r.querySelector("label span")!.textContent === name);
  if (!row) throw new Error(`no “${name}” in the filter: ${filterRows()}`);
  return row;
};
const tickIn = (name: string) => filterRow(name).querySelector("input")!.click();
const onlyIn = (name: string) => filterRow(name).querySelector<HTMLElement>(".only")!.click();

const rightClick = (target: Element) =>
  target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 }));

const menuLines = () => [...document.querySelectorAll<HTMLButtonElement>(".context-menu button")].map((b) => b.textContent!.trim());
/** Opens the menu of something and chooses a line of it. */
const fromMenu = (target: Element, line: string) => {
  rightClick(target);
  const found = [...document.querySelectorAll<HTMLElement>(".context-menu button")].find((b) => b.textContent!.trim() === line);
  if (!found) throw new Error(`no “${line}” in the menu: ${menuLines()}`);
  found.click();
};
type Spot = { clientX: number; clientY: number };
const middle = (element: Element): Spot => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { clientX: left + width / 2, clientY: top + height / 2 };
};
/** Carries something to a place in the window. `both` holds the key that leaves it where it was too. */
async function carry(from: Element, to: Spot, { both = false, drop = true, on = async () => {} } = {}) {
  const start = middle(from);
  const send = (target: Element, type: string, at: Spot, buttons: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { ...at, buttons, button: type === "pointermove" ? -1 : 0, pointerType: "mouse", pointerId: 77, bubbles: true, cancelable: true, [isMac ? "altKey" : "ctrlKey"]: both }),
    );
  send(from, "pointerdown", start, 1);
  send(document.body, "pointermove", { clientX: start.clientX + 9, clientY: start.clientY + 2 }, 1);
  send(document.body, "pointermove", to, 1);
  await on();
  if (drop) send(document.body, "pointerup", to, 0);
  else document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  // Where it is let go, no click may arrive.
  await wait(20);
}
const undoLine = () => document.querySelector(".undone span")?.textContent;

/** A small clean map as the first version with them kept it. Never changed. */
const FIRST_COAST = "V0JDMQcABQB4nGNgZGRgYmRgZGIAMrCzAQIhAB4=";

/** Heights that version 0.12.0 kept, for a small map. Never change it: maps that
 * users have saved look like this. */
const FIRST_RELIEF = "V0JSMREACQBVAHicU6jIaPeImG6x/bjGcY7nHM9fzOjPD8jvD8gPANP9Afkc/TAAEuzPD2hHlg3o7+8/gSwL0iuBLAsC5ciyIL3syLIgtkY/mr3MrALCakyKEtwMXJIKzOwyMoqMBroGjLoGumCaUdeAnREGQIKMBrrCyLK6jIyMDMiyIL2iyLIgwIosC9KrgCwLYiszotkLACvZU9Y=";

/** Inserts text the way the browser itself does, not through the editor. Enter
 * is a key the editor handles. */
async function type(text: string) {
  for (const part of text.split("\n").flatMap((line, i) => (i ? ["\n", line] : [line]))) {
    if (part === "\n") {
      const enter = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(enter);
    } else if (part) document.execCommand("insertText", false, part);
    await wait(20);
  }
}

const titled = (title: string) => {
  const article = [...document.querySelectorAll("article")].find((a) => a.querySelector("h2")?.textContent === title);
  return article?.querySelector<HTMLElement>(".tiptap");
};
const heading = () => document.querySelector("#page h1")?.textContent;
const opened = (name: string) => until(`page ${name}`, () => state().editors.length && heading() === name);
const openRecord = async (name: string) => {
  // The page before it stays until the new one is there.
  const before = state().editors;
  if (!listed(".record").includes(name)) click("#all-records");
  const entry = [...document.querySelectorAll<HTMLElement>("#records .record")].find(
    (e) => e.querySelector("span")!.textContent === name,
  );
  if (!entry) throw new Error(`no record ${name}`);
  entry.click();
  await until(`page ${name}`, () => state().editors !== before);
  await opened(name);
};
const second = () => state().second;
const pageShown = () => !document.getElementById("panel")!.hidden;
/** The names in the list on the left, without their signs and counts. */
const listed = (rows: string) =>
  [...document.querySelectorAll(`#records ${rows} span`)].map((name) => name.textContent!);
const category = (name: string) => {
  const row = [...document.querySelectorAll<HTMLElement>("#records .category")].find(
    (c) => c.querySelector("span")!.textContent === name,
  );
  if (!row) throw new Error(`no category ${name}`);
  return row;
};
const toggle = (name: string) => category(name).querySelector("button")!.click();
const editCategory = (name: string, what: string) => {
  category(name).querySelector<HTMLElement>(".edit")!.click();
  click("#ask button", what);
};
/** Moves the pointer over a row of the list on the left. */
const point = (name: string) => {
  const row = [...document.querySelectorAll("#records li")].find((r) => r.querySelector("span")?.textContent === name);
  if (!row) throw new Error(`no row ${name}`);
  row.firstElementChild!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
};
const deleteThis = (inside: string, name: string) => click(`${inside} [aria-label="${texts.deleteThis(name)}"]`);
const recordId = (name: string) => state().overview.records.find((r) => r.name === name)!.id;
const stored = async (record: string) => {
  const { content } = (await backend.page(recordId(record))).sections[0];
  return content.type === "text" ? content.value : undefined;
};
const saved = async () => {
  await wait(50);
  await until("saving", () => state().editors.every((e) => !e.waiting));
  await wait(100);
};
const atEnd = () => {
  // The fields of a template come before the description.
  const { editor } = state().editors.at(-1)!;
  editor.commands.setTextSelection(editor.state.doc.content.size);
  editor.view.focus();
  return editor;
};
/** Waits until the other computer received a text. */
const otherHas = async (record: string, text: string) => {
  for (let i = 0; i < 40 && (await backend.otherComputer(record)) !== text; i++) await wait(250);
};
const fill = (selector: string, value: string) => {
  const input = document.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};
/** The place for several lines in an element, such as that of a note. */
const areaIn = (within: string | Element) =>
  ((typeof within === "string" ? document.querySelector(within)! : within).querySelector(".tiptap") as HTMLElement & { editor: Editor }).editor;
const linesIn = (within: string | Element) => areaIn(within).getText({ blockSeparator: "\n" });
const writeIn = (within: string | Element, text: string) => {
  const lines = text.split("\n").map((line) => ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] }));
  areaIn(within).chain().clearContent().insertContent(lines).run();
};
const submit = (selector: string) => document.querySelector<HTMLFormElement>(selector)!.requestSubmit();
const addRecord = async (name: string) => {
  // A page with the same name may be open already, and is not the new one.
  const before = state().editors;
  fill("#new-name", name);
  submit("#new-record");
  await until(`page ${name}`, () => state().editors !== before);
  await opened(name);
};
const pins = () => state().overview.maps[0].pins;
const pinNamed = (label: string) => pins().find((p) => p.label === label);
const marker = (label: string) => flat()!.markers.get(pinNamed(label)!.id)!.getElement()!;
/** Does something while one of the options is set. */
async function withSetting<S extends Setting>(name: S, to: Value<S>, work: () => Promise<void>) {
  setSetting(name, to);
  await work().finally(() => reset(name));
}
const world = () => document.getElementById("world")!.textContent!;
/** The line that offers it comes after what was changed is seen. */
const undoChange = async () => (await until("the offer to undo", () => document.querySelector<HTMLElement>(".undone button"))).click();
const dialog = (id: string) => document.getElementById(id) as HTMLDialogElement;

/** A drawing of the size of a real map, made on the spot. */
async function drawing(land = "#d9cfa8"): Promise<File> {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [6000, 4000];
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#cfe3e6";
  c.fillRect(0, 0, 6000, 4000);
  c.fillStyle = land;
  c.beginPath();
  c.ellipse(2800, 2000, 2000, 1300, 0.3, 0, 7);
  c.fill();
  // A lake, and what a clean map leaves out: a town at the coast, a name, a title.
  c.fillStyle = "#7fb4c4";
  c.beginPath();
  c.ellipse(2200, 1500, 260, 150, 0, 0, 7);
  c.fill();
  c.fillStyle = "#8c2f24";
  for (let i = 0; i < 6; i++) c.fillRect(3300 + i * 45, 1700, 36, 24);
  c.fillStyle = "#2b2118";
  // A river, and a bridge that covers a part of it.
  c.strokeStyle = "#7fb4c4";
  c.lineWidth = 26;
  c.beginPath();
  c.moveTo(1500, 2150);
  c.lineTo(2500, 2350);
  c.stroke();
  c.fillStyle = "#5a5048";
  for (let i = 0; i < 5; i++) c.fillRect(1960 + i * 20, 2228 + i * 4, 11, 44);
  c.fillStyle = "#2b2118";
  c.font = "60px serif";
  c.fillText("Old Land", 2700, 2400);
  c.font = "bold 420px serif";
  c.fillText("SAMPLE", 4100, 3850);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
  return new File([blob!], "Sample coast.jpg", { type: "image/jpeg" });
}

/** Double-clicks the map at a part of its picture and names the pin. */
async function addPin(x: number, y: number, name: string, label = name) {
  const box = document.querySelector(".leaflet-image-layer")!.getBoundingClientRect();
  const at = { clientX: box.left + box.width * x, clientY: box.top + box.height * y };
  document
    .getElementById("map")!
    .dispatchEvent(new MouseEvent("dblclick", { ...at, bubbles: true, cancelable: true }));
  await until("name of the pin", () => dialog("ask").open && document.querySelector("#ask input"));
  fill("#ask input", name);
  submit("#ask form");
  await until(`pin ${label}`, () => pinNamed(label));
}

export async function run() {
  // Also what fails between two checks ends the test, instead of leaving it waiting.
  await steps().catch((error) => results.push({ name: "the steps between the checks", error: String(error) }));

  const failed = results.filter((r) => r.error);
  const report = [
    navigator.userAgent,
    ...results.map((r) => (r.error ? `FAILED ${r.name}: ${r.error}` : `ok ${r.name}`)),
    ...times,
    `${failed.length} failed`,
  ].join("\n");
  await backend.finishSelfTest(report, failed.length === 0);
}

/** Presses the key that takes back the last change, or the one that does it again.
 * Says whether the window took it, and did not leave it to a field. */
const keyBack = (again = false) =>
  !(document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent("keydown", { key: again ? "Z" : "z", shiftKey: again, ctrlKey: !isMac, metaKey: isMac, bubbles: true, cancelable: true }),
  );

/** Drags a pin to the right with the mouse. */
async function dragPin(icon: HTMLElement, by: number) {
  const spot = icon.getBoundingClientRect();
  const [x, y] = [spot.left + spot.width / 2, spot.top + spot.height / 2];
  const pointer = (kind: string, dx: number) =>
    icon.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x + dx, clientY: y }));
  pointer("mousedown", 0);
  for (const part of [0.125, 0.5, 1]) {
    pointer("mousemove", by * part);
    await wait(30);
  }
  pointer("mouseup", by);
}

const press = (key: string, at: Element = document.body) =>
  at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

/** The color that something is drawn with, and one of `theme.css`. */
const ofTopic = (element: Element) => getComputedStyle(element).getPropertyValue("--topic").trim();
const ofVariable = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** Every "Show me" of the guide finds what it speaks of, where one of these is true. */
async function showsAll(...needs: (typeof TARGETS)[Target][1][]) {
  const lost: string[] = [];
  for (const [target, [, needed]] of Object.entries(TARGETS)) {
    if (!needs.includes(needed)) continue;
    const topic = TOPICS.find((t) => t.text.includes(`[show](${target})`));
    if (!topic) throw new Error(`the guide never shows ${target}`);
    await openGuide(topic.id);
    click(`#guide [data-target="${target}"]`);
    if (dialog("guide").open) throw new Error("the guide still lies over it");
    if (document.querySelector(".pointed span")?.textContent !== texts.helping.here) lost.push(target);
    press("Escape");
    if (document.querySelector(".pointed")) throw new Error("Escape does not end it");
  }
  equal(lost, [], "not to be seen");
}

async function steps() {
  // A test that broke off may have left the categories as boxes, and what a page is open.
  localStorage.removeItem("categories of worlds");
  localStorage.removeItem("page details open");
  // And the tour is only for somebody who has not seen it.
  localStorage.removeItem("tour was shown");
  await check("a new world", async () => {
    await until("welcome", () => !document.getElementById("welcome")!.hidden);
    fill("#welcome input", "Sample World");
    submit("#welcome form");
    await until("world", () => document.getElementById("world")!.textContent === "Sample World");
    equal(document.getElementById("welcome")!.hidden, true, "welcome hidden");
  });

  await check("a tour shows somebody new around, once, and again from Help", async () => {
    const card = () => document.querySelector<HTMLElement>(".pointed .tour");
    const step = () => card()?.querySelector("strong")?.textContent;
    const titles = texts.helping.tour.map((s) => s.title);
    equal(titles.length, STOPS.length, "a text for each stop");
    const inside = () => {
      const all = card()!.parentElement!.getBoundingClientRect();
      if (all.left < 0 || all.top < 0 || all.right > innerWidth || all.bottom > innerHeight) throw new Error(`${step()} is cut off`);
      if (document.querySelector(".pointing.nowhere")) throw new Error(`${step()} points at nothing`);
    };
    await until("the tour", card);
    for (const title of titles) {
      equal(step(), title, "step");
      inside();
      // What lies below cannot be used meanwhile.
      click("#timeline");
      equal(pageShown(), false, "the tool is quiet");
      click(".tour .main");
    }
    equal(card(), null, "it has ended");

    click("#help button");
    equal([...document.querySelectorAll("#help button")].slice(1, 3).map((b) => b.textContent), [texts.helping.guide, texts.helping.takeTour], "first in Help");
    click("#help button", texts.helping.takeTour);
    await until("the tour again", card);
    press("ArrowRight");
    press("ArrowRight");
    press("ArrowLeft");
    equal(step(), titles[1], "with the arrows");
    click(".tour button", texts.helping.skip);
    equal(card(), null, "skipped");
  });

  await check("what is new is told once after an update, and always in Help", async () => {
    const news = dialog("news");
    const { version } = await backend.start();
    equal(NOTES[0].version, version, "the newest note is of this version");
    for (const [i, { version, date, title, added, changed, fixed, removed }] of NOTES.entries()) {
      const lines = [added, changed, fixed, removed].flatMap((part) => part ?? []);
      if (!title || !lines.length || lines.some((line) => !line.trim())) throw new Error(`the note of ${version} is empty`);
      if (Number.isNaN(Date.parse(date))) throw new Error(`the note of ${version} has no date`);
      if (i && !isNewer(NOTES[i - 1].version, version)) throw new Error(`the note of ${version} is not in its place`);
    }
    equal([isNewer("0.100.0", "0.99.9"), isNewer("1.0.0", "1.0.0"), isNewer("0.9.9", "0.10.0")], [true, false, false], "what is newer");

    const key = "version seen last";
    const open = () => [...news.querySelectorAll<HTMLElement>("details[open]")].map((d) => d.dataset.version);
    const starts = async (seen: string | undefined, hasWorlds = true) => {
      if (seen) localStorage.setItem(key, seen);
      else localStorage.removeItem(key);
      await newsAfterUpdate(version, hasWorlds);
      equal(localStorage.getItem(key), seen && isNewer(seen, version) ? seen : version, "remembered");
      return news.open;
    };
    // The start of this test was that of a new user.
    equal([localStorage.getItem(key), news.open], [version, false], "nothing for a new user");
    equal(await starts(undefined, false), false, "nothing without a world");
    equal(await starts(undefined), true, "after a version that did not remember");
    equal(open(), [version], "only the newest");
    click("#news button", texts.close);
    equal(await starts(NOTES[3].version), true, "after an update over three versions");
    equal(open(), NOTES.slice(0, 3).map((n) => n.version), "all that are new");
    equal(news.querySelectorAll("details").length, NOTES.length, "the earlier ones below");
    const list = news.querySelector(".versions")!;
    for (const all of news.querySelectorAll("details")) all.open = true;
    if (list.scrollWidth > list.clientWidth) throw new Error("the notes are wider than their window");
    click("#news button", texts.close);
    equal(await starts(version), false, "not again");
    equal(await starts("99.0.0"), false, "not in an older version");
    setSetting("news", "off");
    equal(await starts(NOTES[1].version), false, "switched off");
    reset("news");

    // It waits for what is asked at the start.
    localStorage.setItem(key, NOTES[1].version);
    dialog("ask").showModal();
    const waits = newsAfterUpdate(version, true);
    await wait(50);
    equal(news.open, false, "the question first");
    dialog("ask").close();
    await waits;
    equal(news.open, true, "then the news");
    news.close();

    click("#help button");
    click("#help button", texts.helping.news);
    await until("the notes from Help", () => news.open);
    equal(open(), [version], "the newest open");
    news.close();
  });

  await check("without a token it says how updates are set up, and opens", async () => {
    equal(document.getElementById("updating")!.getClientRects().length, 0, "update screen covers the window");
    const { version } = await backend.start();
    equal(document.getElementById("version")!.textContent, texts.versionSetUp(version), "version");
    click("#version");
    equal(document.querySelectorAll("#ask li").length, texts.accessSteps.length, "steps");
    click("#ask button", texts.close);
  });

  await check("the tools stand in the top bar, with their names as far as there is room", async () => {
    const header = document.querySelector<HTMLElement>("header")!;
    const shown = () => [...document.querySelectorAll<HTMLElement>("#tools button")].filter((b) => !b.hidden);
    equal(shown().map((b) => b.id), ["notes", "timeline", "network", "templates", "similar", "replace", "gaps", "contradictions", "random", "trash"], "tools of a world");
    const fits = () => {
      const edges = [...header.children].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
      edges.forEach((r, i) => {
        if (i && r.left < edges[i - 1].right) throw new Error(`part ${i} of the bar lies over the one before`);
      });
      if (edges.at(-1)!.right > header.getBoundingClientRect().right) {
        const parts = [...header.children].map((e) => `${e.id || e.className} ${Math.round(e.getBoundingClientRect().width)}`);
        throw new Error(`the bar is cut off at ${header.style.width}: ${parts.join(", ")}`);
      };
    };
    const attention = document.getElementById("attention")!;
    const named = () => shown().filter((b) => b.querySelector("span")!.getClientRects().length).length;
    try {
      const places: string[] = [];
      for (let width = 2800; width >= 800; width -= 40) {
        header.style.width = `${width}px`;
        window.dispatchEvent(new Event("resize"));
        fits();
        const place = header.dataset.names!;
        if (places.at(-1) !== place) places.push(place);
        equal(named(), place === "none" ? 0 : shown().length, `names in ${width} pixels`);
      }
      // The widest it can become: a question from the other computer as well.
      attention.hidden = false;
      attention.textContent = texts.chooseVersion;
      window.dispatchEvent(new Event("resize"));
      fits();
      equal(places, ["beside", "below", "none"], "places of the names from wide to narrow");
      for (const b of shown()) if (!b.title || !b.querySelector(".icon")) throw new Error(`${b.id} has no sign or name`);
    } finally {
      attention.hidden = true;
      header.style.width = "";
      window.dispatchEvent(new Event("resize"));
    }
    fits();
    click("#timeline");
    await until("its button", () => document.querySelector('#tools [aria-current="true"]')?.id === "timeline");
    click("#close-page");
    await until("no button", () => !document.querySelector('#tools [aria-current="true"]'));
  });

  await check("records in Turkish alphabetical order", async () => {
    for (const name of ["The Grey Heron", "Işık Limanı", "Akçakale", "İnci Koyu"]) await addRecord(name);
    click("#all-records");
    equal(listed(".record"), ["Akçakale", "Işık Limanı", "İnci Koyu", "The Grey Heron"], "order");
  });

  await check("typing Turkish letters", async () => {
    await openRecord("The Grey Heron");
    atEnd();
    await type("IŞIK, ışık, İğde, çöğür ve şimşek.\nA ship.");
    await saved();
    equal(await stored("The Grey Heron"), "IŞIK, ışık, İğde, çöğür ve şimşek.\n\nA ship.", "text");
  });

  const formatBar = () => document.querySelector<HTMLElement>(".format-bar");
  await check("the bar over selected text: bold, heading and list, and undo", async () => {
    await openRecord("Işık Limanı");
    const editor = atEnd();
    const press = async (format: string) => (await until("the bar", formatBar)).querySelector<HTMLElement>(`[data-format="${format}"]`)!.click();
    /** A paragraph of one word. */
    const selectWord = (word: string) => {
      let from = 0;
      editor.state.doc.descendants((node, at) => void (node.text === word && (from = at)));
      editor.commands.setTextSelection({ from, to: from + word.length });
    };
    await type("A harbour.");
    equal(!!formatBar(), false, "a bar without a selection");
    editor.commands.setTextSelection({ from: 3, to: 10 });
    const { top, left, right, height } = (await until("the bar", formatBar)).getBoundingClientRect();
    const word = editor.view.coordsAtPos(3);
    const beside = top + height <= word.top || top >= word.bottom;
    if (!beside || !height || left < 0 || right > innerWidth) throw new Error(`the bar is at ${[left, top, right]}, the text at ${word.top}`);
    await press("bold");
    equal(formatBar()!.querySelector("[data-format=bold]")!.getAttribute("aria-pressed"), "true", "bold is marked");
    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    equal(!!formatBar(), false, "a bar after Esc");
    atEnd();
    await type("\nFener");
    selectWord("Fener");
    await press("heading");
    editor.commands.setTextSelection(editor.state.selection.to);
    equal(!!formatBar(), false, "a bar after the selection");
    await type("\nbirinci");
    selectWord("birinci");
    await press("bulletList");
    editor.commands.setTextSelection(editor.state.selection.to);
    await type("\nikinci");
    await saved();
    const text = "A **harbour**.\n\n### Fener\n\n- birinci\n- ikinci";
    equal(await stored("Işık Limanı"), text, "Markdown");
    await wait(600);
    await type(" Yanlış.");
    editor.commands.undo();
    equal(editor.getMarkdown().trimEnd(), text, "after undo");
    await saved();
  });

  await check("a table in a text: typed, changed with its bar, stored, and read again", async () => {
    const table = () => document.querySelector<HTMLElement>("#page .tableWrapper table");
    const cells = () => [...(table()?.querySelectorAll("tr") ?? [])].map((row) => [...row.children].map((cell) => (cell as HTMLElement).innerText.trim()));
    const bar = () => document.querySelector<HTMLElement>(".table-bar");
    const use = async (name: string) => (await until("the bar of the table", bar)).querySelector<HTMLElement>(`[data-table="${name}"]`)!.click();
    await addRecord("Rope and Lamp");
    let editor = atEnd();
    await type("| Ware | Price |");
    press("Enter", editor.view.dom);
    equal(cells(), [["Ware", "Price"], ["", ""]], "a table from what was typed");
    await type("Oil | lamp");
    press("Tab", editor.view.dom);
    await type("2 silver");
    press("Enter", editor.view.dom);
    await type("or a favor");
    press("Tab", editor.view.dom);
    await type("Rope");
    equal(cells().length, 3, "Tab adds a row at the end");
    const { top, left, right, height } = (await until("the bar", bar)).getBoundingClientRect();
    const box = table()!.getBoundingClientRect();
    if ((top + height > box.top && top < box.bottom) || left < 0 || right > innerWidth) throw new Error(`the bar at ${[left, top, right]} lies over the table`);
    await use("column-right");
    equal(cells().map((row) => row.length), [3, 3, 3], "one more column");
    press("Tab", editor.view.dom);
    await use("column-delete");
    await use("row-above");
    equal(cells().length, 4, "one more row");
    await saved();
    equal(
      await stored("Rope and Lamp"),
      "| Ware | Price |\n| --- | --- |\n| Oil \\| lamp | 2 silver<br>or a favor |\n| | |\n| Rope | |",
      "what is stored",
    );
    await openRecord("Akçakale");
    await openRecord("Rope and Lamp");
    equal(cells(), [["Ware", "Price"], ["Oil | lamp", "2 silver\nor a favor"], ["", ""], ["Rope", ""]], "read again");
    equal(table()!.querySelectorAll("tr:first-child th").length, 2, "the heading");

    // The first row is always the heading.
    editor = atEnd();
    editor.commands.setTextSelection(4);
    await use("row-delete");
    equal([...table()!.querySelectorAll("th")].map((c) => c.textContent), ["Oil | lamp", "2 silveror a favor"], "the next row is the heading");
    // What is done at once is undone at once.
    await wait(600);
    await use("delete");
    equal(table(), null, "no table");
    equal(bar(), null, "nor its bar");
    editor.commands.undo();
    equal(cells().length, 3, "undone");

    // On an empty line a button waits.
    editor.commands.clearContent();
    editor.view.focus();
    (await until("the button", () => document.querySelector<HTMLElement>(".add-table"))).click();
    equal(cells().map((row) => row.length), [3, 3, 3], "a new table");
    await use("delete");
    await type("Closed.");
    await saved();
    equal(await stored("Rope and Lamp"), "Closed.", "without the table");
    if (document.querySelectorAll(".add-table, .table-bar").length) throw new Error("something is left over");

    // Cells from a spreadsheet, of which one goes over two columns.
    const data = new DataTransfer();
    data.setData("text/html", "<table><tr><td rowspan=2>Day</td><td colspan=2>Hour</td></tr><tr><td>1</td><td>2</td></tr></table>");
    const paste = new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true });
    // Some web views make the event without its data.
    if (paste.clipboardData?.getData("text/html")) {
      await type("\n");
      editor.view.dom.dispatchEvent(paste);
      equal(cells(), [["Day", "Hour", ""], ["", "1", "2"]], "pasted");
      await saved();
      equal(await stored("Rope and Lamp"), "Closed.\n\n| Day | Hour | |\n| --- | --- | --- |\n| | 1 | 2 |", "stored");
    }
  });

  await check("typing @ links to a record, and creates one that does not exist", async () => {
    await openRecord("The Grey Heron");
    atEnd();
    const choose = async (text: string) => {
      const entry = await until(`suggestion ${text}`, () =>
        [...document.querySelectorAll<HTMLElement>(".suggestions li")].find((e) => e.textContent === text),
      );
      entry.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    };
    await type(" Home: @akca");
    await choose("Akçakale");
    await type("Captain: @Yelda");
    await choose(texts.create("Yelda"));
    await until("new record", () => state().overview.records.some((r) => r.name === "Yelda"));
    await saved();
    const text = (await stored("The Grey Heron")) ?? "";
    for (const name of ["Akçakale", "Yelda"]) {
      if (!text.includes(`[${name}](record:${recordId(name)})`)) throw new Error(`no link to ${name} in ${text}`);
    }
    await openRecord("Akçakale");
    equal(document.querySelector(".backlinks button")?.textContent, "The Grey Heron", "linked from");
  });

  await check("search", async () => {
    fill("#search", "simsegi");
    const hit = await until("result", () => document.querySelector(".results button strong"));
    equal(hit.textContent, "The Grey Heron", "found record");
    // The words stand in the text that is shown, and are marked there.
    const marks = [...document.querySelectorAll(".results li:first-child mark")].map((m) => m.textContent);
    equal(marks.length > 0 && marks.every((m) => /şimşe/i.test(m!)), true, `marked: ${marks}`);
    // A slip of the hand, and then what is linked to the page.
    fill("#search", "akcakle");
    const names = () => [...document.querySelectorAll(".results strong")].map((e) => e.textContent);
    await until("the town", () => names()[0] === "Akçakale");
    equal(names().includes("The Grey Heron"), true, "linked to it");
    fill("#search", "zeppelin");
    await until("nothing", () => document.querySelector("#page p")?.textContent === texts.nothingFound);
    // Enter opens the first without waiting for the list.
    fill("#search", "akcakle");
    const field = document.querySelector<HTMLInputElement>("#search")!;
    const press = (key: string) => field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    press("Enter");
    await opened("Akçakale");
    equal(field.value, "", "the field is empty again");
    // Arrows choose another.
    fill("#search", "heron");
    await until("both", () => names().length > 1 && names()[0] === "The Grey Heron");
    press("ArrowDown");
    press("ArrowDown");
    const second = names()[1]!;
    equal(document.querySelector(".results .chosen strong")?.textContent, second, "chosen");
    press("Enter");
    await opened(second);
    fill("#search", "heron");
    await until("results", () => names().length);
    fill("#search", "");
    await until("page", () => document.querySelector("article"));
  });

  await check("adding a map", async () => {
    click("#add-map");
    const input = document.querySelector<HTMLInputElement>("#ask input[type=file]")!;
    const files = new DataTransfer();
    files.items.add(await drawing());
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
    equal(document.querySelector<HTMLInputElement>("#ask form input")!.value, "Sample coast", "suggested name");
    submit("#ask form");
    await until("map", () => state().map);
    await state().map!.ready;
    const image = await until("image", () => document.querySelector<HTMLImageElement>(".leaflet-image-layer"));
    await until("drawn image", () => image.complete && image.naturalWidth);
    equal([image.naturalWidth, image.naturalHeight], [6000, 4000], "image size");
  });

  await check("a pin with the name of a record opens it", async () => {
    await openRecord("The Grey Heron");
    await addPin(0.4, 0.4, "akçakale", "Akçakale");
    await opened("Akçakale");
    await openRecord("The Grey Heron");
    // It now shows the name of its record.
    marker("Akçakale").click();
    await opened("Akçakale");
    equal(marker("Akçakale").classList.contains("marked"), true, "marked pin");
  });

  await check("the user guide is whole: every page, picture, link and place that it shows", async () => {
    const guide = dialog("guide");
    const content = () => guide.querySelector(".topic")!;
    const headings = new Map<string, (string | null)[]>();
    const links: string[] = [];
    for (const { id, title } of TOPICS) {
      await openGuide(id);
      equal(content().querySelector("h2")?.textContent, title, "title");
      if (/\*\*|`|\]\(|undefined/.test(content().textContent!)) throw new Error(`${title} shows signs that nobody should see`);
      for (const image of content().querySelectorAll("img")) await until(`the picture ${image.alt}`, () => image.complete && image.naturalWidth);
      if (content().scrollWidth > content().clientWidth) throw new Error(`${title} is wider than its window`);
      headings.set(id, [...content().querySelectorAll("h3")].map((h) => h.textContent));
      links.push(...[...content().querySelectorAll<HTMLElement>("[data-to]")].map((e) => e.dataset.to!));
      for (const { dataset } of content().querySelectorAll<HTMLElement>("[data-target]")) {
        if (!(dataset.target! in TARGETS)) throw new Error(`${title} shows ${dataset.target}`);
      }
    }
    for (const link of links) {
      const [id, heading] = link.split("#");
      if (!headings.has(id) || (heading && !headings.get(id)!.includes(heading))) throw new Error(`a link leads nowhere: ${link}`);
    }

    // What new users ask first.
    const first = () => content().querySelector(".hits small, .hits strong") && [...content().querySelectorAll(".hits button")][0].textContent!;
    for (const [asked, topic] of [["link a pin to a record", "Pins"], ["how do names become links", "Links"], ["undo", ""], ["sync two computers", ""]]) {
      fill("#guide input", asked);
      if (!first()?.includes(topic)) throw new Error(`"${asked}" finds ${first()}`);
    }
    fill("#guide input", "zeppelin");
    equal(content().querySelector("p")?.textContent, texts.helping.nothing, "nothing found");
    guide.close();

    // On the page of a record, over a map.
    equal([heading(), pageShown()], ["Akçakale", true], "open page");
    await showsAll("world", "inWorld", "map", "page");
    if (!document.getElementById("map-tools")!.hidden) click("#edit-map");
    press("F1");
    await until("the guide about pages", () => guide.open && content().querySelector("h2")?.textContent === TOPICS.find((t) => t.id === "records")!.title);
    guide.close();
  });

  await check("the page closes, widens, and the map moves to the pin of a record", async () => {
    const map = document.getElementById("map")!;
    const at = () => {
      const [pin, all] = [marker("Akçakale").getBoundingClientRect(), map.getBoundingClientRect()];
      return { x: pin.left + pin.width / 2, y: pin.top + pin.height / 2, all };
    };
    const panel = document.getElementById("panel")!;
    const seen = () => {
      const { x, y, all } = at();
      return x > panel.getBoundingClientRect().right && x < all.right && y > all.top && y < all.bottom;
    };
    click("#close-page");
    await until("the whole map", () => !pageShown());
    equal(state().page, undefined, "open page");
    equal(marker("Akçakale").classList.contains("marked"), false, "marked pin");
    // Away from it, as far as the map goes.
    flat()!.map.panBy([4000, 4000], { animate: false });
    await openRecord("Akçakale");
    await until("the pin beside the page", seen);
    equal(marker("Akçakale").classList.contains("marked"), true, "marked pin");
    const width = panel.offsetWidth;
    click("#widen-page");
    if (panel.offsetWidth <= width) throw new Error("the page is not wider");
    click("#widen-page");
    equal(panel.offsetWidth, width, "width again");
  });

  await check("back and forward through what was open", async () => {
    const steps = () => [...document.querySelectorAll<HTMLButtonElement>("#steps button")];
    const [back, forward] = [() => steps()[0].click(), () => steps()[1].click()];
    const area = document.getElementById("page-area")!;
    const field = document.querySelector<HTMLInputElement>("#search")!;
    const zoomed = () => {
      const { lat, lng } = flat()!.map.getCenter();
      return [lat, lng, flat()!.map.getZoom() * 100].map(Math.round);
    };
    await openRecord("Yelda");
    await addRecord("A long page");
    atEnd();
    for (let i = 0; i < 40; i++) await type(`Line ${i}.\n`);
    await type("@yelda");
    const entry = await until("the suggestion", () =>
      [...document.querySelectorAll<HTMLElement>(".suggestions li")].find((e) => e.textContent === "Yelda"),
    );
    entry.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await saved();
    // From the link at the end of a long text to its page, and back to the same place.
    await wait(500);
    flat()!.map.setView(flat()!.map.getCenter(), flat()!.map.getZoom() + 0.5, { animate: false });
    area.scrollTop = 500;
    const [top, view] = [area.scrollTop, zoomed()];
    if (top < 300) throw new Error(`the page is too short: ${top}`);
    await openRecord("Akçakale");
    equal(area.scrollTop, 0, "a page that is opened begins at its top");
    await wait(600);
    equal(steps().map((b) => b.disabled), [false, true], "buttons that can do nothing");
    equal(steps()[0].title.startsWith(texts.stepBack("A long page")), true, steps()[0].title);
    back();
    await opened("A long page");
    await until("the map", () => JSON.stringify(zoomed()) === JSON.stringify(view)).catch(() => {});
    equal(zoomed(), view, "the map as it was");
    equal(area.scrollTop, top, "place on the page");
    equal(steps().map((b) => b.disabled), [false, false], "buttons on the way");
    forward();
    await opened("Akçakale");
    // Twice at once.
    back();
    back();
    await opened("Yelda");
    // The keys of this system, and the buttons at the side of a mouse.
    const mac = navigator.userAgent.includes("Mac");
    const press = (by: 1 | -1) => {
      const key = by < 0 ? "ArrowLeft" : "ArrowRight";
      const how = mac ? { code: by < 0 ? "BracketLeft" : "BracketRight", metaKey: true } : { key, altKey: true };
      document.body.dispatchEvent(new KeyboardEvent("keydown", { ...how, bubbles: true, cancelable: true }));
    };
    press(1);
    await opened("A long page");
    press(-1);
    await opened("Yelda");
    const side = (button: number) =>
      document.getElementById("map")!.dispatchEvent(new MouseEvent("mouseup", { button, bubbles: true, cancelable: true }));
    side(4);
    await opened("A long page");
    side(3);
    await opened("Yelda");
    // Not behind a question.
    click("#world");
    press(1);
    await wait(200);
    equal(heading(), "Yelda", "page behind a question");
    dialog("ask").close();
    // The results of a search, and what was open before it.
    fill("#search", "heron");
    await until("the results", () => document.querySelector(".results button"));
    click(".results button", "The Grey Heron");
    await opened("The Grey Heron");
    back();
    await until("the results again", () => document.querySelector(".results button"));
    equal(field.value, "heron", "search");
    fill("#search", "");
    await opened("Yelda");
    // A screen of the bar at the top, also after a search there.
    click("#timeline");
    await until("the timeline", () => heading() === texts.timeline);
    fill("#search", "heron");
    await until("the results", () => document.querySelector(".results button"));
    fill("#search", "");
    await until("the timeline again", () => heading() === texts.timeline);
    await openRecord("Akçakale");
    back();
    await until("the timeline once more", () => heading() === texts.timeline);
    // The map alone.
    click("#close-page");
    await until("the whole map", () => !pageShown());
    back();
    await until("the timeline from the map", () => pageShown() && heading() === texts.timeline);
    forward();
    await until("the map again", () => !pageShown());
    // What was deleted is passed over.
    await openRecord("A long page");
    await openRecord("Akçakale");
    await backend.deleteRecord(recordId("A long page"));
    await openRecord("Yelda");
    back();
    await opened("Akçakale");
    back();
    await until("the map before the deleted page", () => !pageShown());
  });

  await check("a card beside a link shows the beginning of its page", async () => {
    const card = () => document.querySelector<HTMLElement>(".preview");
    const rest = (at: Element, type = "pointerover") =>
      at.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse" }));
    await openRecord("Akçakale");
    rest(document.querySelector(".backlinks button")!);
    equal(card(), null, "at once");
    const seen = await until("the card", card);
    equal(seen.querySelector("strong")!.textContent, "The Grey Heron", "name");
    equal(seen.querySelector("p")!.textContent!.startsWith("IŞIK, ışık, İğde"), true, "text");
    equal(seen.textContent!.includes("record:"), false, "links are only their names");
    const box = seen.getBoundingClientRect();
    if (box.left < 0 || box.right > innerWidth || box.top < 0 || box.bottom > innerHeight) throw new Error("it is cut off");
    rest(document.querySelector("#page h1")!);
    equal(card(), null, "after the pointer left");
    // A link in a text, to a page without words. The click takes the card away.
    await openRecord("The Grey Heron");
    const link = [...document.querySelectorAll<HTMLElement>('#page a[href^="record:"]')].find((a) => a.textContent === "Yelda")!;
    rest(link);
    await until("the card of the link", () => card()?.textContent?.includes(texts.nothingWritten));
    rest(link, "pointerdown");
    equal(card(), null, "after a click");
    // One that is only passed shows nothing.
    rest(link);
    rest(document.querySelector("#page h1")!);
    await wait(600);
    equal(card(), null, "on the way over the page");
  });

  await check("a button that the pointer rests on tells its name and its keys", async () => {
    const tip = () => document.querySelector<HTMLElement>(".tip");
    const pointer = (at: Element, type = "pointerover") =>
      at.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse" }));
    const away = () => pointer(document.querySelector("main")!);
    const keys = () => [...tip()!.querySelectorAll("kbd")].map((k) => k.textContent);
    const focus = document.getElementById("focus")!;
    pointer(focus);
    equal([tip(), focus.hasAttribute("title")], [null, false], "at once, without the box of the system");
    // Over the sign in it, it is still the same button.
    pointer(focus.querySelector("svg")!);
    const seen = await until("the box", tip);
    equal([seen.querySelector("span")!.textContent, keys()], [texts.focus, KEYS.focus], "name and keys");
    const [box, it] = [seen.getBoundingClientRect(), focus.getBoundingClientRect()];
    if (box.left < 0 || box.right > innerWidth || box.top < it.bottom) throw new Error("it is cut off, or over the button");
    // Another name meanwhile.
    focus.title = "Another";
    await until("the other name", () => tip()?.textContent?.startsWith("Another"));
    equal(focus.hasAttribute("title"), false, "still without the box of the system");
    focus.title = texts.focus;
    await until("its own name", () => tip()?.textContent?.startsWith(texts.focus));
    pointer(focus, "pointerdown");
    equal(tip(), null, "after a click");
    away();
    equal(focus.title, texts.focus, "the title is back");

    // Those of the search, and of a window over the others.
    for (const [id, expected] of [["search", KEYS.search], ["notes", KEYS.note], ["open-options", KEYS.options], ["select-records", [ctrl, texts.shortcutWords.click]]] as const) {
      pointer(document.getElementById(id)!);
      await until(`the box of ${id}`, tip);
      equal(keys(), expected, id);
      away();
      equal(tip(), null, `after ${id}`);
    }
    click("#notes");
    const keep = await until("the button", () => (dialog("ask").open && document.querySelector<HTMLElement>("#ask form:has(#note) button")) || undefined);
    pointer(keep);
    await until("the box in the window", () => dialog("ask").contains(tip()));
    equal(keys(), KEYS.keepNote, "keys to keep a note");
    dialog("ask").close();
    away();

    // Nothing new to tell: the name is in sight and there is no key. And nothing on the way.
    const side = document.getElementById("world-side")!;
    const help = side.title;
    side.title = side.innerText.trim();
    pointer(side);
    await wait(1200);
    equal(tip(), null, "a name that is in sight");
    away();
    side.title = help;
    pointer(focus);
    await wait(300);
    away();
    await wait(1000);
    equal(tip(), null, "on the way");
  });

  await check("the empty search field offers what was opened last", async () => {
    const field = document.querySelector<HTMLInputElement>("#search")!;
    const list = document.getElementById("recent")!;
    const names = () => [...list.querySelectorAll("span")].map((e) => e.textContent);
    const press = (key: string) => field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    // The window may not have the cursor on a test computer.
    const focus = (type: string) => field.dispatchEvent(new FocusEvent(type));
    await openRecord("Yelda");
    await openRecord("Akçakale");
    await openRecord("The Grey Heron");
    focus("focus");
    equal(names().slice(0, 2), ["Akçakale", "Yelda"], "the latest first, without the open one");
    if (names().length > 10) throw new Error(`${names().length} are too many`);
    press("ArrowDown");
    press("ArrowDown");
    equal(list.querySelector(".chosen span")!.textContent, "Yelda", "chosen");
    press("Enter");
    await opened("Yelda");
    equal(list.hidden, true, "closed after a choice");
    focus("focus");
    equal(names()[0], "The Grey Heron", "now the first");
    fill("#search", "heron");
    equal(list.hidden, true, "closed while something is searched");
    await until("results", () => document.querySelector(".results button"));
    fill("#search", "");
    await opened("Yelda");
    focus("blur");
    equal(list.hidden, true, "closed without the cursor");
  });

  await check("a record with a star stands above the list", async () => {
    const stars = () => [...document.querySelectorAll("#starred span")].map((e) => e.textContent);
    const onPage = () => document.querySelector<HTMLButtonElement>("#page .star")!;
    equal(document.getElementById("starred")!.hidden, true, "nothing without a star");
    await openRecord("Yelda");
    onPage().click();
    await until("the star", () => stars().length === 1 && onPage().getAttribute("aria-pressed") === "true");
    await openRecord("Akçakale");
    equal(onPage().getAttribute("aria-pressed"), "false", "of another page");
    onPage().click();
    await until("both", () => stars().length === 2);
    equal(stars(), ["Akçakale", "Yelda"], "by name");
    // They are there whatever the list shows.
    click("#by-category");
    equal(stars().length, 2, "beside the categories");
    click("#starred .record", "Yelda");
    await opened("Yelda");
    equal(document.querySelector('#starred [aria-current="true"]')?.textContent, "Yelda", "the open one");
    click("#all-records");
    for (const left of [1, 0]) {
      click("#starred .star");
      await until(`${left} left`, () => stars().length === left);
    }
    equal(document.getElementById("starred")!.hidden, true, "without a star again");
    equal(await backend.trash().then((t) => t.filter((i) => (i.kind as string) === "star").length), 0, "stars in the trash");
  });

  await check("the categories are boxes with pictures too", async () => {
    const list = document.getElementById("records")!;
    const boxes = () => listed("li");
    const path = () => [...document.querySelectorAll("#path button:not(.up, .edit), #path strong")].map((e) => e.textContent);
    const enter = (name: string) => {
      const box = [...list.querySelectorAll("li")].find((b) => b.querySelector("span")?.textContent === name);
      if (!box) throw new Error(`no box ${name}`);
      box.querySelector("button")!.click();
    };
    const back = () => document.querySelector<HTMLButtonElement>("#steps button")!.click();
    const show = (as: string) => click(`#views [aria-label="${as}"]`);
    // An own category with one below it, so that nothing else is in them.
    const top = await backend.addCategory(null, "Lamps");
    const below = await backend.addCategory(top, "Old lamps");
    await backend.setCategory(recordId("Akçakale"), top, true);
    await backend.setCategory(recordId("Yelda"), below, true);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1200];
    canvas.getContext("2d")!.fillRect(0, 0, 1600, 1200);
    const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg"));
    const picture = await backend.addPicture(recordId("Yelda"), "", await photo!.arrayBuffer());
    await openRecord("The Grey Heron");
    click("#by-category");
    show(texts.asBoxes);
    if (!boxes().includes("Lamps") || boxes().includes("Old lamps")) throw new Error(`at the top: ${boxes()}`);
    equal(document.getElementById("path")!.hidden, true, "a way at the top");
    const across = () => getComputedStyle(list).gridTemplateColumns.split(" ").length;
    equal(across(), 2, "boxes in a row");
    if (list.scrollWidth > list.clientWidth) throw new Error("the boxes are wider than their place");
    list.scrollTop = 150;
    const scrolled = list.scrollTop;

    enter("Lamps");
    equal(boxes(), ["Old lamps", "Akçakale", texts.newSubcategory], "categories before records");
    equal(list.querySelector("small")!.textContent, texts.records(1), "count");
    equal(path(), [texts.worldSide, "Lamps"], "way");
    equal(heading(), "The Grey Heron", "the page beside it");
    enter("Old lamps");
    equal(path(), [texts.worldSide, "Lamps", "Old lamps"], "way further down");
    const image = list.querySelector("img")!;
    await until("the small picture", () => image.complete && image.naturalWidth);
    equal([image.naturalWidth, image.naturalHeight], [360, 270], "its size");
    enter("Yelda");
    await opened("Yelda");
    equal(boxes()[0], "Yelda", "the boxes stay");
    equal(list.querySelector('[aria-current="true"] span')!.textContent, "Yelda", "the open one");

    // Back over the page, then over the categories, and forward.
    back();
    await opened("The Grey Heron");
    equal(path().at(-1), "Old lamps", "category beside the page before");
    const { editors } = state();
    back();
    await until("the category above", () => path().at(-1) === "Lamps");
    if (state().editors !== editors) throw new Error("the page was drawn anew");
    back();
    await until("the top", () => boxes().includes("Lamps"));
    equal(list.scrollTop, scrolled, "place in the boxes");
    document.querySelectorAll<HTMLButtonElement>("#steps button")[1].click();
    await until("forward", () => path().at(-1) === "Lamps");

    // Up with the button, and with the way.
    enter("Old lamps");
    click("#path .up");
    equal(path().at(-1), "Lamps", "one up");
    enter("Old lamps");
    click("#path .places button", texts.worldSide);
    equal(boxes().includes("Lamps"), true, "at the top again");
    // A record that is opened elsewhere shows where it is.
    click("#all-records");
    equal(document.getElementById("views")!.hidden, true, "no boxes for all records");
    click("#by-category");
    enter("Lamps");
    enter("Akçakale");
    await opened("Akçakale");
    click('#page a[href^="record:"], .backlinks button');
    await until("another page", () => heading() !== "Akçakale");
    equal(path()[0], texts.worldSide, "where it is filed");
    back();
    await opened("Akçakale");
    equal(path().at(-1), "Lamps", "where it was opened from");

    // New ones go into the open category, and it can be emptied and removed.
    await addRecord("A new lamp");
    equal(boxes(), ["Old lamps", "A new lamp", "Akçakale", texts.newSubcategory], "with the new one");
    await backend.deleteRecord(recordId("A new lamp"));
    enter("Old lamps");
    enter("Yelda");
    await opened("Yelda");
    click("#path .edit");
    click("#ask button", texts.delete);
    await until("the category above", () => path().at(-1) === "Lamps");

    // A wider list has room for more, and is remembered.
    const edge = document.getElementById("list-edge")!;
    const width = () => document.querySelector("nav")!.offsetWidth;
    const usual = width();
    for (let i = 0; i < 10; i++) edge.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    if (width() <= usual) throw new Error("the list is not wider");
    if (across() < 3) throw new Error(`${across()} boxes in a list of ${width()}`);
    equal(localStorage.getItem("width of the list"), String(width()), "remembered");
    edge.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    equal(width(), usual, "usual width");

    // The list opens at the same category.
    show(texts.asList);
    equal(category("Lamps").classList.contains("here"), true, "open in the list");
    equal(document.getElementById("path")!.hidden, true, "a way over the list");
    toggle("Lamps");
    await backend.deletePart(picture);
    await backend.deleteCategory(top);
    await openRecord("Akçakale");
    click("#all-records");
  });

  /** Closes what was opened in the list, as the later checks expect it. */
  const foldAll = () => {
    click("#by-category");
    for (;;) {
      const open = [...document.querySelectorAll<HTMLElement>('#records .category button[aria-expanded="true"]')].pop();
      if (!open) break;
      open.click();
    }
    click("#all-records");
  };

  await check("a right-click opens a menu for records, categories and links, and leaves texts to the system", async () => {
    click("#all-records");
    const row = (name: string) =>
      [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === name)!;
    const menu = () => document.querySelector<HTMLElement>(".context-menu");
    const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    // Where nothing is offered, the web view does not offer to load the window anew either.
    equal([rightClick(document.querySelector("header")!), !!menu()], [false, false], "the bar at the top");
    await openRecord("The Grey Heron");
    equal(rightClick(document.querySelector("#page .tiptap")!), true, "the menu of the system in a text");
    equal(!!menu(), false, "no menu over it");

    rightClick(row("Akçakale"));
    const box = menu()!.getBoundingClientRect();
    equal([box.left >= 0, box.top >= 0, box.right <= innerWidth, box.bottom <= innerHeight], [true, true, true, true], "the menu is in the window");
    equal(menuLines().slice(0, 3), [texts.open, texts.openBeside, texts.showOnMap], "the first lines");
    equal(menuLines().at(-1), texts.delete, "the last line");
    // With the keys only: down to the second line, and away.
    press("ArrowDown");
    press("ArrowDown");
    equal(document.activeElement!.textContent, texts.openBeside, "the chosen line");
    press("Escape");
    equal([!!menu(), heading()], [false, "The Grey Heron"], "closed, and nothing happened");
    rightClick(row("Akçakale"));
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    equal(!!menu(), false, "a click beside it closes it");

    fromMenu(row("Akçakale"), texts.starOn);
    await until("the star", () => state().overview.starred.includes(recordId("Akçakale")));
    fromMenu(document.querySelector("#starred li")!, texts.starOff);
    await until("no star", () => !state().overview.starred.length);
    fromMenu(row("Akçakale"), texts.rename);
    fill("#ask input", "Akçahisar");
    submit("#ask form");
    await until("the other name", () => row("Akçahisar"));
    fromMenu(row("Akçahisar"), texts.rename);
    fill("#ask input", "Akçakale");
    submit("#ask form");
    await until("the name again", () => row("Akçakale"));

    // A link in a text, and what stands on the page of the other one.
    const link = await until("the link", () => document.querySelector('#page a[href^="record:"]'));
    fromMenu(link, texts.open);
    await opened("Akçakale");
    fromMenu(await until("its link", () => document.querySelector(".backlinks button")), texts.open);
    await opened("The Grey Heron");
    // It can be linked without opening either page.
    fromMenu(row("İnci Koyu"), texts.linkToOther);
    fill("#ask .link-form input", "Işık Limanı");
    submit("#ask .link-form");
    const linked = async () => (await backend.page(recordId("İnci Koyu"))).links.map((l) => l.name);
    for (let i = 0; i < 40 && !(await linked()).length; i++) await wait(50);
    equal(await linked(), ["Işık Limanı"], "its links");
    await backend.removeLink((await backend.page(recordId("İnci Koyu"))).links[0].id);

    click("#by-category");
    const { name } = state().overview.categories[0];
    fromMenu(category(name), texts.newRecordHere);
    fill("#ask input", "Passing guest");
    submit("#ask form");
    await opened("Passing guest");
    equal(state().overview.categories[0].records.includes(recordId("Passing guest")), true, "in the category");
    fromMenu(document.querySelector("#page h1")!, texts.delete);
    await until("it is gone", () => !state().overview.records.some((r) => r.name === "Passing guest"));
    foldAll();
  });

  await check("a record is carried to another category, or into both, and back", async () => {
    await openRecord("The Grey Heron");
    click("#by-category");
    const [first, second] = state().overview.categories.filter((c) => !c.parent);
    const id = recordId("İnci Koyu");
    const isIn = () => [first, second].map((c) => state().overview.categories.find((n) => n.id === c.id)!.records.includes(id));
    const before = isIn();
    await backend.setCategory(id, first.id, true);
    await backend.setCategory(id, second.id, false);
    await openRecord("The Grey Heron");
    click("#by-category");
    await until("the start", () => String(isIn()) === "true,false");
    if (category(first.name).querySelector("button")!.getAttribute("aria-expanded") === "false") toggle(first.name);
    const row = () => [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === "İnci Koyu")!;
    const to = () => {
      category(second.name).scrollIntoView({ block: "nearest" });
      return middle(category(second.name));
    };
    await carry(row(), to(), {
      on: async () => {
        equal(document.querySelector(".carried small")?.textContent, texts.moveInto(second.name), "what is said beside the pointer");
        equal(category(second.name).classList.contains("takes"), true, "the marked category");
      },
      drop: false,
    });
    equal([String(isIn()), !!document.querySelector(".carried")], ["true,false", false], "Esc lets it stay");
    await carry(row(), to());
    await until("the other category", () => String(isIn()) === "false,true");
    equal(heading(), "The Grey Heron", "the page that was open");
    click(".undone button");
    await until("undone", () => String(isIn()) === "true,false");
    await carry(row(), to(), { both: true });
    await until("both categories", () => String(isIn()) === "true,true");
    equal(undoLine(), texts.nowIn("“İnci Koyu”", second.name, false), "what is said");
    // The same with the menu, without carrying.
    fromMenu(row(), texts.takeOut(first.name));
    await until("taken out", () => String(isIn()) === "false,true");
    // As boxes a category is a place too.
    const boxes = (as: string) => click(`#views [aria-label="${as}"]`);
    boxes(texts.asBoxes);
    try {
      const folder = (name: string) => [...document.querySelectorAll<HTMLElement>("#records .folder")].find((f) => f.querySelector("span")!.textContent === name)!;
      document.querySelector<HTMLElement>("#path .places button")?.click();
      await until("all boxes", () => folder(second.name) && folder(first.name));
      folder(second.name).querySelector("button")!.click();
      const box = await until("its box", () => row());
      equal(menuLines().length, 0, "no menu is open");
      fromMenu(box, texts.takeOut(second.name));
      await until("in none", () => String(isIn()) === "false,false");
    } finally {
      boxes(texts.asList);
    }
    await backend.setCategory(id, first.id, before[0]);
    await backend.setCategory(id, second.id, before[1]);
    await openRecord("The Grey Heron");
    foldAll();
  });

  await check("chosen records are carried together, and the menu opens a page beside or copies it", async () => {
    await openRecord("The Grey Heron");
    click("#all-records");
    const row = (name: string) =>
      [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === name)!;
    const [target] = state().overview.categories.filter((c) => !c.parent);
    const two = ["İnci Koyu", "Yelda"];
    const holds = () => state().overview.categories.find((c) => c.id === target.id)!.records;
    const inside = () => two.map((name) => holds().includes(recordId(name)));
    equal(inside(), [false, false], "before");
    fromMenu(row(two[0]), texts.selectThis);
    row(two[1]).click();
    rightClick(row(two[1]));
    equal(document.querySelector(".context-menu .title")!.textContent, texts.chosen(2), "the menu is for both");
    [...document.querySelectorAll<HTMLElement>(".context-menu button")].find((b) => b.textContent === texts.addTo)!.click();
    [...document.querySelectorAll<HTMLElement>("#ask .pick button")].find((b) => b.querySelector("span")!.textContent === target.name)!.click();
    await until("both in it", () => String(inside()) === "true,true");
    // Both are carried out of it by one of them.
    click("#by-category");
    if (category(target.name).querySelector("button")!.getAttribute("aria-expanded") === "false") toggle(target.name);
    fromMenu(row(two[0]), texts.selectThis);
    row(two[1]).click();
    const rest = () => category(texts.withoutCategory);
    rest().scrollIntoView({ block: "nearest" });
    await carry(row(two[0]), middle(rest()), {
      on: async () => equal(document.querySelector(".carried")!.textContent, texts.records(2) + texts.takeOut(target.name), "what is carried"),
    });
    await until("both out of it", () => String(inside()) === "false,false");
    click(".undone button");
    await until("both back", () => String(inside()) === "true,true");
    await backend.fileRecords(two.map((name) => ({ record: recordId(name), category: target.id, member: false })));

    foldAll();
    fromMenu(row("Akçakale"), texts.openBeside);
    await until("the page beside", () => state().second.record === recordId("Akçakale"));
    equal(heading(), "The Grey Heron", "the page that was open");
    state().second.close();
    fromMenu(row("Yelda"), texts.makeCopyOf);
    await until("the question", () => document.querySelector("#ask .copying input"));
    fill("#ask .copying input", "Yelda again");
    submit("#ask .copying");
    await opened("Yelda again");
    fromMenu(row("Yelda again"), texts.delete);
    await until("the copy is gone", () => !state().overview.records.some((r) => r.name === "Yelda again"));
    await openRecord("The Grey Heron");
  });

  await check("a record that is carried onto the map gets a pin there, and the map has a menu", async () => {
    const all = pins().length;
    const map = document.getElementById("map")!;
    const name = "İnci Koyu";
    equal(pinNamed(name), undefined, "a pin before");
    click("#close-page");
    await until("the whole map", () => !pageShown());
    click("#all-records");
    const row = () => [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === name)!;
    row().scrollIntoView({ block: "nearest" });
    const place = middle(map);
    await carry(row(), place, { on: async () => equal(document.querySelector(".carried small")?.textContent, texts.putPin("Sample coast"), "what is said") });
    await until("the pin", () => pinNamed(name));
    const { u, v } = flat()!.under(place);
    const pin = pinNamed(name)!;
    equal([Math.abs(pin.x / WHOLE - u) < 0.001, Math.abs(pin.y / WHOLE - v) < 0.001, pin.record], [true, true, recordId(name)], "where it stands, and its record");
    equal(pageShown(), false, "no page opened");
    // The second time it may be meant to move.
    await carry(row(), { clientX: place.clientX + 40, clientY: place.clientY });
    click("#ask button", texts.movePinHere);
    await until("the pin elsewhere", () => pinNamed(name)!.x > pin.x);
    equal(pins().length, all + 1, "pins");
    click(".undone button");
    await until("the pin back", () => pinNamed(name)!.x === pin.x);

    fromMenu(marker(name), texts.showPin);
    await until("shown to players", () => pinNamed(name)!.open);
    fromMenu(marker(name), texts.changeRecord);
    equal(document.querySelector("#ask h2")!.textContent, texts.recordOfPin(name), "what is asked");
    click("#ask button", texts.cancel);
    fromMenu(marker(name), texts.removePin);
    await until("no pin", () => pins().length === all);
    // The ground.
    map.dispatchEvent(new MouseEvent("contextmenu", { ...place, bubbles: true, cancelable: true, button: 2 }));
    equal(menuLines().slice(0, 2), [texts.addPinHere, texts.measureFromHere], "what the ground offers");
    [...document.querySelectorAll<HTMLElement>(".context-menu button")][0].click();
    fill("#ask input", name);
    submit("#ask form");
    await until("a pin", () => pinNamed(name));
    await opened(name);
    fromMenu(marker(name), texts.removePin);
    await until("no pin again", () => pins().length === all);
    await openRecord("The Grey Heron");
  });

  await check("the name of a pin is written large over the map, along a curve, and opens its record", async () => {
    const name = "Akçakale";
    const now = () => pinNamed(name)!.lettering;
    const drawn = () => document.querySelector<SVGElement>(`.map-name[data-pin="${pinNamed(name)!.id}"]`);
    const slide = (part: string, value: number, last = true) => {
      const slider = document.querySelector<HTMLInputElement>(`#shaping [data-part="${part}"]`)!;
      slider.value = String(value);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      if (last) slider.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const letters = () => [...drawn()!.querySelectorAll("g g:last-of-type text")].map((l) => l.textContent).join("");
    const angles = () => [...drawn()!.querySelectorAll("g g:last-of-type text")].map((l) => Number(/rotate\((.+)\)/.exec(l.getAttribute("transform")!)![1]));
    equal([now(), drawn()], [null, null], "before");
    fromMenu(marker(name), texts.lettering.write);
    // The name is on the map a moment before the panel opens.
    await until("the name and its panel", () => now() && drawn() && document.querySelector("#shaping.lettering"));
    equal(letters(), name, "what is written");
    // A town stands there, which stays.
    equal([now()!.alone, marker(name).classList.contains("written")], [false, true], "the pin stays, without its small name");
    slide("curve", 60, false);
    if (!(angles()[0] < -20 && angles().at(-1)! > 20)) throw new Error(`no curve: ${angles()}`);
    equal(now()!.curve, 20, "what is kept while the slider moves");
    slide("curve", 60);
    await until("the curve", () => now()!.curve === 60);
    slide("curve", 0);
    await until("a straight line", () => now()!.curve === 0 && angles().every((a) => a === 0));
    const wide = () => drawn()!.getBoundingClientRect().width;
    const small = wide();
    slide("size", 400);
    await until("larger letters", () => now()!.size === 400 && wide() > 1.3 * small);
    // The key does what the button of the panel does.
    keyBack();
    await until("the size before", () => now()!.size < 400);

    // The map may still be on its way to the pin of the page that was opened before this.
    const corner = () => flat()!.map.latLngToContainerPoint([0, 0]);
    const view = () => `${flat()!.map.getZoom()} ${corner()} ${flat()!.map.getSize()}`;
    let [seenView, since] = [view(), performance.now()];
    await until("a map that stands still", () => {
      if (view() !== seenView) [seenView, since] = [view(), performance.now()];
      return performance.now() - since > 500;
    });

    // It is drawn to another place, while the change before that is still being kept, and
    // does not jump back.
    click("#shaping .kinds button", texts.lettering.kinds.water);
    const area = drawn()!.querySelector(".name-area")!;
    const spot = middle(area);
    area.setPointerCapture = () => {};
    const before = now()!;
    const off = () => middle(drawn()!.querySelector(".name-area")!).clientX - spot.clientX;
    // The map under it stays as it is. Leaflet takes these for touches of a finger on macOS, and
    // one that an earlier check left behind for a second one.
    const [zoom, still] = [flat()!.map.getZoom(), corner()];
    const send = (type: string, x: number) => area.dispatchEvent(new PointerEvent(type, { clientX: spot.clientX + x, clientY: spot.clientY, button: 0, pointerId: 91, bubbles: true }));
    send("pointerdown", 0);
    send("pointermove", -40);
    send("pointerup", -40);
    const seen: number[] = [];
    for (let i = 0; i < 200 && !(now()!.dx < before.dx && i > 20); i++) {
      seen.push(Math.round(off()));
      await wait(10);
    }
    if (seen.some((x) => Math.abs(x + 40) > 2)) throw new Error(`it is not where it was let go: ${[...new Set(seen)]}; the map from ${seenView} to ${view()}`);
    equal([now()!.dx < before.dx, now()!.kind], [true, "water"], "the place and the letters of water");
    equal([flat()!.map.getZoom(), corner().distanceTo(still) < 2], [zoom, true], "the map stays as it was");
    // Where the map says that it is, the pointer finds it, and not far beyond its end.
    const finds = (u: number, v: number, x = 0) => {
      const { map, bounds } = flat()! as unknown as { map: import("leaflet").Map; bounds: import("leaflet").LatLngBounds };
      const at = map.latLngToContainerPoint([v * bounds.getSouth() + (1 - v) * bounds.getNorth(), u * bounds.getEast()]);
      const { left, top } = map.getContainer().getBoundingClientRect();
      return document.elementsFromPoint(left + at.x + x, top + at.y).includes(drawn()!.querySelector(".name-area")!);
    };
    const { x, y } = pinNamed(name)!;
    const [u, v] = [(x + now()!.dx) / WHOLE, (y + now()!.dy) / WHOLE];
    const long = drawn()!.querySelector<SVGPathElement>(".name-area")!.getTotalLength() * (parseFloat(drawn()!.style.width) / Number(drawn()!.getAttribute("viewBox")!.split(" ")[2]));
    equal([finds(u, v), finds(u, v, -long / 2 - 20)], [true, false], `the pointer finds it there (${[-80, -40, 40, 80].filter((x) => finds(u, v, x))}; ${JSON.stringify(middle(drawn()!))})`);
    document.querySelector<HTMLInputElement>('#shaping input[type="checkbox"]')!.click();
    await until("only the name", () => now()!.alone && !flat()!.map.hasLayer(flat()!.markers.get(pinNamed(name)!.id)!));
    click("#shaping button", texts.shapeDone);
    await until("no panel", () => document.getElementById("shaping")!.hidden);

    // One that is hidden by the filter or waits for a closer look goes as its pin does.
    flat()!.filter(() => false);
    equal(drawn(), null, "a name whose pin does not pass");
    flat()!.filter(() => true);
    drawn()!.querySelector(".name-area")!.dispatchEvent(new MouseEvent("click", { ...middle(drawn()!), detail: 1, bubbles: true, cancelable: true }));
    await opened(name);
    fromMenu(drawn()!.querySelector(".name-area")!, texts.lettering.change);
    await until("the panel", () => document.querySelector("#shaping.lettering"));
    click("#shaping button", texts.lettering.remove);
    await until("no name", () => !now() && !drawn());
    await undoChange();
    await until("the name again", () => now() && drawn());
    await backend.setLettering(pinNamed(name)!.id, null);
    await openRecord("The Grey Heron");
    await until("none at the end", () => !now() && !drawn() && flat()!.map.hasLayer(flat()!.markers.get(pinNamed(name)!.id)!));
  });

  await check("a list tells all shortcuts", async () => {
    press("?");
    await until("the list", () => dialog("ask").open && document.querySelector(".shortcuts"));
    const inside = dialog("ask");
    if (inside.scrollWidth > inside.clientWidth) throw new Error("it is wider than its window");
    equal(document.querySelectorAll(".shortcuts section").length, 6, "groups");
    click("#ask button", texts.close);
    click("#keys");
    equal(dialog("ask").open, true, "with the button");
    dialog("ask").close();
  });

  await check("focus leaves only the map, or only the texts, and gives everything back", async () => {
    const press = (key: string, more: KeyboardEventInit = {}) =>
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
    const seen = (selector: string) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return !!box?.width && !!box.height;
    };
    const left = () => ["nav", "#search", "#map-bar", "#map-foot", ".zoom-bar"].filter(seen);
    const size = () => document.getElementById("map")!.getBoundingClientRect();
    if (pageShown()) click("#close-page");
    await until("no page", () => !pageShown());
    await until("the map", () => flat() && seen("#map-bar"));
    const [before, view, pins, there] = [size().width, flat()!.percent, document.querySelectorAll("#map .pin").length, left()];

    press("F9");
    equal(left(), [], "beside the map");
    equal([size().width, size().height], [innerWidth, innerHeight], "size of the map");
    await until("a larger map", () => flat()!.map.getSize().x === innerWidth);
    await until("the same view", () => Math.abs(flat()!.percent - view) < 0.5);
    equal(document.querySelectorAll("#map .pin").length, pins, "pins");
    press("Escape");
    equal(left(), there, "after Escape");
    equal(size().width, before, "size after it");
    await until("the same view again", () => Math.abs(flat()!.percent - view) < 0.5);
    equal(document.querySelectorAll("#map .pin").length, pins, "pins after it");
    press("F9");
    click("#pin-icons");
    equal([seen("nav"), seen("#shaping")], [true, true], "a tool ends it, and shows its panel");
    click("#pin-icons");
    equal(seen("#shaping"), false, "the tool after it");

    await openRecord("Akçakale");
    const written = document.querySelector<HTMLElement>("#page > article .tiptap, #page > [role=tabpanel] > article .tiptap")!;
    written.focus();
    click("#focus");
    equal(left(), [], "beside the page");
    equal([".meta", ".tabs", ".backlinks", "#page-controls", "#page .star"].filter(seen), [], "beside the texts");
    equal([seen("#page h1"), document.activeElement === written], [true, true], "the name, and the cursor in the text");
    // What must be known is still told.
    const status = document.getElementById("status")!;
    const was = status.classList.contains("error");
    status.classList.add("error");
    equal(seen("#status"), true, "an error");
    status.classList.toggle("error", was);
    press("k", { code: "KeyK", ctrlKey: true });
    equal([seen("nav"), document.activeElement?.id], [true, "search"], "searching ends it");
    (document.activeElement as HTMLElement).blur();
    press("F9");
    equal(seen("nav"), false, "again");
    click("#close-page");
    await until("everything, without a page", () => seen("nav"));
    await openRecord("Akçakale");
  });

  await check("the options hold every setting, apply it at once and can be reset", async () => {
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: ",", ctrlKey: true, bubbles: true, cancelable: true }));
    await until("the options", () => dialog("options").open);
    const seen: string[] = [];
    const sections = [...document.querySelectorAll<HTMLElement>("#options nav button")].map((b) => b.dataset.section!);
    for (const section of sections) {
      click(`#options [data-section="${section}"]`);
      const inside = document.querySelector<HTMLElement>("#options .settings")!;
      if (inside.scrollWidth > inside.clientWidth) throw new Error(`${section} is wider than its window`);
      for (const row of document.querySelectorAll<HTMLElement>("#options [data-setting]")) {
        const name = row.dataset.setting as Setting;
        if (!SETTING_NAMES.includes(name)) continue;
        seen.push(name);
        if (!isUsual(name)) throw new Error(`${name} is not as usual at first`);
      }
    }
    equal(seen.sort(), [...SETTING_NAMES].sort(), "settings that are shown");
    click('#options [data-section="appearance"]');
    const back = () => document.querySelector<HTMLButtonElement>("#options .reset")!;
    equal(back().disabled, true, "nothing to reset");
    click('#options [data-setting="reading"] [data-value="large"]');
    click('#options [data-setting="toolNames"] [data-value="never"]');
    equal(document.documentElement.style.getPropertyValue("--reading"), "1.2", "size of the texts");
    equal(document.querySelector<HTMLElement>("header")!.dataset.names, "none", "names in the bar");
    equal(back().disabled, false, "something to reset");
    const wide = innerWidth;
    const size = document.querySelector<HTMLSelectElement>('#options [data-setting="size"] select')!;
    size.value = "110";
    size.dispatchEvent(new Event("change"));
    await until("everything larger", () => Math.abs(innerWidth - wide / 1.1) < 4);
    back().click();
    await until("everything as before", () => Math.abs(innerWidth - wide) < 2);
    equal(document.documentElement.style.getPropertyValue("--reading"), "1", "size of the texts after the reset");
    equal(back().disabled, true, "all is reset");
    click('#options [data-section="pages"]');
    click('#options [data-setting="previews"] input');
    equal([setting("previews"), localStorage.getItem("setting previews")], ["off", "off"], "a switch");
    reset("previews");
    equal(document.querySelector<HTMLInputElement>('#options [data-setting="previews"] input')!.checked, true, "the switch follows");
    localStorage.setItem("still maps", "yes");
    bringOver();
    equal([setting("moves"), localStorage.getItem("still maps")], ["off", null], "what version 0.50 kept");
    reset("moves");
    localStorage.setItem("setting quality", "from a later version");
    equal(setting("quality"), "auto", "a value that is not known");
    localStorage.removeItem("setting quality");
    click('#options [data-section="sync"]');
    click('#options [data-setting="backups"] button');
    await until("the backups over it", () => dialog("ask").open && dialog("ask").textContent?.includes(texts.backUpNow));
    dialog("ask").close();
    click('#options [data-section="graphics"]');
    click("#options > .main");
    equal(dialog("options").open, false, "closed");
  });

  await check("tabs, buttons and categories get the colors that are chosen, and their usual ones again", async () => {
    click("#open-options");
    await until("the options", () => dialog("options").open);
    click('#options [data-section="colors"]');
    const notes = document.getElementById("notes")!;
    const color = (selector: string) => getComputedStyle(document.querySelector(selector)!).color;
    const root = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
    const rgb = (hex: string) => `rgb(${fromHex(hex).join(", ")})`;
    const part = (name: string) => `#options [data-part="${name}"]`;
    const pick = (name: string, hex: string) => {
      const input = document.querySelector<HTMLInputElement>(`${part(name)} input`)!;
      input.value = hex;
      input.dispatchEvent(new Event("input"));
      equal(input.isConnected, true, "the window for the color stays open");
    };
    const categories = state().overview.categories.filter((c) => !c.parent);
    equal(document.querySelectorAll('#options [data-setting="categories"] .colored').length, categories.length, "every main category");
    const all = [...document.querySelectorAll<HTMLElement>("#options .colored")].map((e) => e.dataset.part!);
    equal(new Set(all).size, all.length, "each once");
    const reset = () => document.querySelector<HTMLButtonElement>("#options .reset")!;
    equal([reset().disabled, localStorage.getItem("colors")], [true, null], "usual colors at first");

    const before = { side: color("#campaign-side .icon"), sheet: root("campaign-sheet"), tool: getComputedStyle(notes).getPropertyValue("--topic"), enemy: root("enemy"), member: root("member") };
    pick("side-campaign", "#3ddc97");
    equal(color("#campaign-side .icon"), rgb("#3ddc97"), "the tab");
    equal(color("#campaign-side"), rgb("#3ddc97"), "its name");
    if (root("campaign-sheet") === before.sheet) throw new Error("the sheet keeps its color");
    for (const hex of ["#000000", "#0000ff", "#400000", "#ffffff"]) {
      pick("tool-notes", hex);
      const shown = getComputedStyle(notes).getPropertyValue("--topic").trim();
      if (contrast(fromHex(shown), fromHex(root("field"))) < READABLE) throw new Error(`${hex} cannot be read`);
    }
    equal(getComputedStyle(notes).getPropertyValue("--topic").trim(), "#ffffff", "a light color stays");
    const characters = categories.find((c) => c.key === "characters")!;
    pick("category-characters", "#ff66cc");
    equal(colorOfLook(lookOfCategory(characters.id)), "#ff66cc", "in the network");
    equal([root("enemy"), root("member")], [before.enemy, before.member], "what tells something");
    equal(JSON.parse(localStorage.getItem("colors")!), { "side-campaign": "#3ddc97", "tool-notes": "#ffffff", "category-characters": "#ff66cc" }, "kept");

    click(`${part("category-characters")} .back`);
    equal(colorOfLook(lookOfCategory(characters.id)), root("people"), "one has its usual color again");
    equal(reset().disabled, false, "the others can go back");
    reset().click();
    equal([color("#campaign-side .icon"), root("campaign-sheet"), getComputedStyle(notes).getPropertyValue("--topic")], [before.side, before.sheet, before.tool], "all as before");
    equal([reset().disabled, localStorage.getItem("colors")], [true, null], "nothing is kept");

    // What was chosen is there after a start, and what is no color does no harm.
    localStorage.setItem("colors", JSON.stringify({ "tool-notes": "red; }", "tool-trash": "#ffcc00" }));
    setUpColors();
    equal([chosenColor("tool-notes"), root("tool-trash")], [undefined, "#ffcc00"], "after a start");
    resetColors();
    equal(root("tool-trash"), "", "gone");
    click("#options > .main");
  });

  await check("a pin without a record finds one that is made later", async () => {
    await addPin(0.6, 0.5, "Karanlık Koru");
    equal(dialog("ask").open, false, "question open");
    marker("Karanlık Koru").click();
    await until("offer", () => dialog("ask").open);
    click("#ask button", texts.cancel);
    await addRecord("Karanlık Koru");
    await openRecord("Yelda");
    marker("Karanlık Koru").click();
    await opened("Karanlık Koru");
  });

  await check("a pin can make its record, and asks when two have its name", async () => {
    await addPin(0.3, 0.6, "Eski Kule");
    marker("Eski Kule").click();
    await until("offer", () => dialog("ask").open);
    click("#ask button", texts.createRecord);
    await opened("Eski Kule");
    await backend.addRecord("Eski Kule");
    await addPin(0.5, 0.7, "Eski Kule");
    await until("choice", () => dialog("ask").open && document.querySelectorAll("#ask .option").length === 2);
    click("#ask .option");
    await until("closed", () => !dialog("ask").open);
    await wait(300);
    equal(heading(), "Eski Kule", "page");
  });

  await check("a pin shows its record, which can be changed, and the page leads to the pin", async () => {
    const line = () => document.querySelector("#map-foot .its-record")?.textContent;
    const choose = async (name: string) => {
      fill("#ask input", name);
      submit("#ask form");
      await opened(name);
      await until("its line", () => line() === name);
    };
    marker("Karanlık Koru").click();
    await opened("Karanlık Koru");
    await until("its record", () => line() === "Karanlık Koru");
    const { id } = pinNamed("Karanlık Koru")!;
    const now = () => pins().find((p) => p.id === id)!;
    click("#map-foot button", texts.changeRecord);
    await choose("Yelda");
    equal([now().label, now().record], ["Yelda", recordId("Yelda")], "the pin");
    await undoChange();
    await opened("Karanlık Koru");
    equal(now().label, "Karanlık Koru", "taken back");

    // From the page to the pin, also when the page hides the map.
    click("#close-page");
    await until("no page", () => !pageShown());
    await openRecord("Karanlık Koru");
    const { map } = flat()!;
    const view: [ReturnType<typeof map.getCenter>, number] = [map.getCenter(), map.getZoom()];
    map.setZoom(map.getZoom() + 3, { animate: false });
    map.panBy([-4000, -4000], { animate: false });
    click("#widen-page");
    equal(document.body.hasAttribute("data-wide"), true, "a wide page");
    const lead = document.querySelector<HTMLElement>("#page .on-maps button")!;
    equal(lead.textContent, state().overview.maps[0].name, "the map on the page");
    lead.click();
    await until("the pin", () => {
      const [pin, whole] = [marker("Karanlık Koru"), document.getElementById("map")!].map((e) => e.getBoundingClientRect());
      return pin.left > document.getElementById("panel")!.getBoundingClientRect().right && pin.right < whole.right && pin.top > whole.top && pin.bottom < whole.bottom;
    });
    equal(document.body.hasAttribute("data-wide"), false, "the map is seen");
    equal(marker("Karanlık Koru").classList.contains("marked"), true, "marked");
    await wait(500);
    map.setView(...view, { animate: false, reset: true } as object);

    // One that has no record gets any that is there, whatever its name.
    await addPin(0.2, 0.2, "Lost Place");
    marker("Lost Place").click();
    await until("offer", () => dialog("ask").open);
    equal(document.getElementById("map-foot")!.textContent!.includes(texts.notLinked), true, "said under the map");
    click("#ask button", texts.linkRecord);
    await choose("Yelda");
    // Also to the record whose page is open already.
    await undoChange();
    await until("alone", () => document.getElementById("map-foot")!.textContent!.includes(texts.notLinked));
    click("#map-foot button", texts.linkRecord);
    await choose("Yelda");
    equal(document.querySelector("#page .on-maps")?.textContent?.includes(state().overview.maps[0].name), true, "on its page");
    await undoChange();
    await until("alone again", () => pinNamed("Lost Place") && document.getElementById("map-foot")!.textContent!.includes(texts.notLinked));
    equal(pinNamed("Lost Place")!.record, null, "no record");
    await until("nothing on the page", () => !document.querySelector("#page .on-maps"));
    click("#map-foot button", texts.removePin);
    await until("gone", () => !pinNamed("Lost Place"));
  });

  await check("a pin can be removed and brought back; its record stays", async () => {
    const before = pins().length;
    marker("Akçakale").click();
    await until("button", () => document.getElementById("map-foot")!.textContent!.includes(texts.removePin));
    await opened("Akçakale");
    click("#map-foot button", texts.removePin);
    await until("gone", () => !pinNamed("Akçakale"));
    equal(document.querySelectorAll(".pin").length, before - 1, "pins shown");
    recordId("Akçakale");
    click("#map-foot button", texts.undo);
    await until("back", () => pinNamed("Akçakale") && document.querySelectorAll(".pin").length === before);
  });

  await check("a pin has a sign, a color and a note, and waits for a closer look", async () => {
    marker("Akçakale").click();
    await opened("Akçakale");
    const look = async (values: Record<string, string>, note = "") => {
      click("#map-foot button", texts.changePin);
      for (const [id, value] of Object.entries(values)) {
        if (id === "sign") click(`#pin-sign input[value="${value}"]`);
        else document.querySelector<HTMLSelectElement>(`#pin-${id}`)!.value = value;
      }
      writeIn("#ask", note);
      submit("#ask form");
      await until("the look", () => pinNamed("Akçakale")!.from_zoom === Number(values.zoom));
    };
    await look({ sign: "anchor", color: "#3d7a3a", zoom: "0" }, "The old quay");
    const chosen = () => getComputedStyle(marker("Akçakale")).backgroundColor === "rgb(61, 122, 58)";
    await until("the color", () => marker("Akçakale") && chosen());
    if (!marker("Akçakale").querySelector("svg")) throw new Error("no sign");
    // The line under the map follows once everything else is drawn again.
    await until("the note", () => document.querySelector(".pin-note")?.textContent === "The old quay");

    const all = pins().length;
    const shown = () => document.querySelectorAll(".pin").length;
    const filter = document.getElementById("pin-filter")!;
    if (filter.hidden) throw new Error("no filter");
    filter.click();
    onlyIn("sign anchor");
    await until("one pin", () => shown() === 1);
    equal(filter.textContent, texts.filter.some(1, all), "what the button says");
    click(".filter-list .reset");
    await until("all pins", () => shown() === all);
    filter.click();
    equal(document.querySelector(".filter-list"), null, "the list is closed");

    await look({ sign: "anchor", zoom: "200" });
    await until("one pin less", () => shown() === all - 1);
    const { map } = flat()!;
    const zoom = map.getZoom();
    map.setZoom(zoom + 1, { animate: false });
    await until("all from close by", () => shown() === all);
    map.setZoom(zoom, { animate: false });
    await until("one pin less again", () => shown() === all - 1);
    // Its foot is still there, so it can be shown always again. Without a sign of
    // its own it is only a dot, although its record has one.
    await look({ sign: "dot", color: "", zoom: "0" });
    await until("all", () => shown() === all);
    equal(marker("Akçakale").querySelector("svg"), null, "sign of a dot");

    // The menu of a right-click leads to the look too, and opens no page.
    click("#close-page");
    await until("no page", () => !pageShown());
    const ask = document.querySelector<HTMLDialogElement>("#ask")!;
    fromMenu(marker("Akçakale"), texts.changePin);
    equal([ask.open, pageShown()], [true, false], "the look is asked for, without the page");
    equal(document.querySelector<HTMLInputElement>("#pin-sign input:checked")!.value, "dot", "chosen now");
    if (has3d) await until("the buildings as pictures", () => ask.querySelectorAll("#pin-sign img").length > 15);
    click('#pin-sign input[value=""]');
    submit("#ask form");
    await until("the sign of its record", () => marker("Akçakale")?.querySelector("svg"));
  });

  await check("the list above the map gives icons to several pins, and takes them back", async () => {
    const two = ["Akçakale", "Karanlık Koru"];
    const icons = () => two.map((name) => pinNamed(name)!.icon);
    const before = icons();
    const drawn = () => two.map((name) => marker(name).querySelector("path")?.getAttribute("d"));
    useTool("pin-icons");
    await until("the list", () => document.querySelectorAll('#shaping [name="pin-icon"]').length > 55);
    // Whatever was marked before is let go of.
    for (const pin of document.querySelectorAll<HTMLElement>(".pin.marked")) pin.click();
    for (const name of two) marker(name).click();
    equal(document.querySelectorAll(".pin.marked").length, 2, "marked pins");
    fill("#shaping [type=search]", "pyra");
    const offered = [...document.querySelectorAll<HTMLElement>("#shaping .signs label")].filter((l) => !l.hidden);
    equal(offered.map((l) => l.textContent), [texts.signs.pyramid], "found icons");
    click('#shaping [value="pyramid"]');
    await until("the icons", () => icons().every((i) => i === "pyramid") && new Set(drawn()).size === 1);
    equal(pageShown(), false, "no page opened");
    click("#shaping button", texts.undo);
    await until("the icons from before", () => JSON.stringify(icons()) === JSON.stringify(before));
    click("#shaping button", texts.shapeDone);
    equal(document.getElementById("shaping")!.hidden, true, "list closed");
    marker("Akçakale").click();
    await opened("Akçakale");
  });

  await check("a record can be renamed, also in links and on its pin", async () => {
    await openRecord("Akçakale");
    click(".head button", texts.rename);
    equal(document.querySelector<HTMLInputElement>("#ask input")!.value, "Akçakale", "name to change");
    fill("#ask input", "Yeni Akçakale");
    submit("#ask form");
    await opened("Yeni Akçakale");
    await until("pin", () => pinNamed("Yeni Akçakale"));
    await openRecord("The Grey Heron");
    equal(titled("Description")!.textContent!.includes("Yeni Akçakale"), true, "new name in the link");
    await openRecord("Yeni Akçakale");
    click(".head button", texts.rename);
    fill("#ask input", "Akçakale");
    submit("#ask form");
    await opened("Akçakale");
  });

  await check("a record can be deleted and brought back, with its pin", async () => {
    const [records, shown] = [state().overview.records.length, pins().length];
    await openRecord("Karanlık Koru");
    atEnd();
    await type("Trees.");
    const remove = async () => {
      click(".head button", texts.delete);
      await until("deleted", () => state().overview.records.length === records - 1);
      await until("pin gone", () => document.querySelectorAll(".pin").length === shown - 1);
    };
    await remove();
    click("#page button", texts.undo);
    await opened("Karanlık Koru");
    equal(titled("Description")!.textContent, "Trees.", "text");
    await remove();
    // From the list, while another page is open.
    click("#page button", texts.undo);
    await opened("Karanlık Koru");
    await openRecord("Akçakale");
    point("Karanlık Koru");
    click("#records .pointed .bin");
    await until("deleted from the list", () => state().overview.records.length === records - 1);
    equal(heading(), "Akçakale", "the open page stays");
    click(".undone button", texts.undo);
    await until("back in the list", () => state().overview.records.length === records);
    await openRecord("Karanlık Koru");
    await remove();
    click("#trash");
    await until("trash", () => dialog("ask").open);
    const row = [...document.querySelectorAll("#ask .row")].find((r) => r.textContent!.includes("Karanlık Koru"))!;
    row.querySelector("button")!.click();
    await opened("Karanlık Koru");
    await until("pin", () => document.querySelectorAll(".pin").length === shown);
  });

  await check("several records are chosen, put in a category, moved and deleted together", async () => {
    const list = document.getElementById("records")!;
    const entry = (name: string) => {
      const found = [...list.querySelectorAll<HTMLElement>(".record")].find((e) => e.querySelector("span")!.textContent === name);
      if (!found) throw new Error(`no record ${name} in the list`);
      return found;
    };
    const press = (name: string, keys: MouseEventInit = {}) =>
      entry(name).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...keys }));
    const chosen = () => [...list.querySelectorAll('.record[aria-pressed="true"] span')].map((e) => e.textContent);
    const bar = document.getElementById("chosen")!;
    const within = (id: string) => state().overview.categories.find((c) => c.id === id)!.records.length;
    const pick = (name: string) => {
      const found = [...document.querySelectorAll<HTMLButtonElement>("#ask .pick button")].find((b) => b.querySelector("span")!.textContent === name);
      if (!found) throw new Error(`no category ${name}`);
      return found;
    };
    const top = await backend.addCategory(null, "Lanterns");
    const below = await backend.addCategory(top, "Old lanterns");
    const names = ["Lantern one", "Lantern two", "Lantern three"];
    for (const name of names) await backend.addRecord(name);
    await openRecord("Akçakale");
    await until("the new ones", () => listed(".record").includes("Lantern two"));
    const all = state().overview.records.length;

    // The button begins, and then a click chooses.
    equal(bar.hidden, true, "the bar before");
    click("#select-records");
    equal(bar.hidden, false, "the bar");
    equal([...bar.querySelectorAll<HTMLButtonElement>(":scope > div:last-child button")].every((b) => b.disabled), true, "nothing to do yet");
    press("Lantern one");
    press("Lantern two");
    press("Lantern two");
    equal([chosen(), heading()], [["Lantern one"], "Akçakale"], "chosen, and the page stays");
    // By name one stands before three, and two after them.
    press("Lantern one");
    press("Lantern one");
    press("Lantern two", { shiftKey: true });
    equal(chosen(), ["Lantern one", "Lantern three", "Lantern two"], "up to that one");
    equal(bar.querySelector("strong")!.textContent, texts.chosen(3), "how many");
    click("#chosen button", texts.addTo);
    equal(document.querySelectorAll("#ask .pick button").length, state().overview.categories.length, "categories");
    fill("#ask input", "old lan");
    equal([...document.querySelectorAll("#ask .pick button:not([hidden]) span")].map((e) => e.textContent), ["Old lanterns"], "found");
    fill("#ask input", "");
    pick("Lanterns").click();
    await until("in the category", () => within(top) === 3);
    equal([bar.hidden, list.querySelectorAll("[aria-pressed]").length], [true, 0], "the bar afterwards");

    // In a category: Ctrl chooses without the button, and moving takes out of that one.
    await backend.setCategory(recordId("Lantern one"), below, true);
    click("#by-category");
    if (document.getElementById("views")!.querySelector('[aria-pressed="true"]')!.getAttribute("aria-label") !== texts.asList) throw new Error("no list");
    await until("the category", () => listed(".category").includes("Lanterns"));
    toggle("Lanterns");
    press("Lantern two", { ctrlKey: true });
    press("Lantern three", { ctrlKey: true });
    equal(chosen(), ["Lantern three", "Lantern two"], "chosen with Ctrl");
    click("#chosen button", texts.moveTo);
    equal(document.querySelector("#ask p")!.textContent, texts.moveLeaves(["Lanterns"]), "what they leave");
    equal(pick("Lanterns").disabled, true, "where they are");
    pick("Old lanterns").click();
    await until("moved", () => within(below) === 3 && within(top) === 1);
    click(".undone button", texts.undo);
    await until("moved back", () => within(below) === 1 && within(top) === 3);

    // As boxes too, and all of them at once.
    click(`#views [aria-label="${texts.asBoxes}"]`);
    click("#select-records");
    click("#chosen button", texts.selectAll);
    equal(chosen().length, 3, "all boxes");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    equal(bar.hidden, true, "after Escape");
    press("Lantern one", { ctrlKey: true });
    press("Lantern two", { ctrlKey: true });
    const remove = async () => {
      click("#chosen .bin");
      equal(document.querySelector("#ask h2")!.textContent, texts.deleteSeveral(2), "the question");
      click("#ask button", texts.delete);
      await until("gone", () => state().overview.records.length === all - 2);
    };
    await remove();
    equal(heading(), "Akçakale", "the open page");
    click(".undone button", texts.undo);
    await until("all again", () => state().overview.records.length === all && within(top) === 3);
    // One of them is open.
    entry("Lantern one").click();
    await opened("Lantern one");
    press("Lantern one", { ctrlKey: true });
    press("Lantern two", { ctrlKey: true });
    await remove();
    await until("no page", () => !heading());
    click(".undone button", texts.undo);
    await opened("Lantern one");
    click(`#views [aria-label="${texts.asList}"]`);
    click("#all-records");
    await openRecord("Akçakale");
    await backend.removeRecords(names.map(recordId));
    await backend.deleteCategory(below);
    await backend.deleteCategory(top);
    await openRecord("Yelda");
  });

  await check("a record is copied with what is wanted, and the original stays", async () => {
    await addRecord("Taşkale");
    atEnd();
    await type("Stone, with four towers.");
    await saved();
    const before = JSON.stringify(await backend.page(recordId("Taşkale")));
    const text = titled("Description")!.textContent!;
    click(".head .menu button", texts.makeCopyOf);
    const name = document.querySelector<HTMLInputElement>("#ask .copying input")!;
    equal(name.value, texts.copyOf("Taşkale"), "its name");
    name.value = "Bozkale";
    submit("#ask form");
    await opened("Bozkale");
    equal([text, titled("Description")!.textContent], ["Stone, with four towers.", text], "its text");
    atEnd();
    await type(" New.");
    await saved();
    equal(JSON.stringify(await backend.page(recordId("Taşkale"))), before, "the original");

    // Links are chosen one by one.
    const [relation] = state().overview.relations.filter((r) => r.name !== r.inverse);
    await backend.addLink(recordId("Bozkale"), relation.id, false, recordId("Yelda"));
    await backend.addLink(recordId("Bozkale"), relation.id, true, recordId("The Grey Heron"));
    await openRecord("Taşkale");
    await openRecord("Bozkale");
    click(".head .menu button", texts.makeCopyOf);
    const boxes = [...document.querySelectorAll<HTMLInputElement>("#ask .links-to-copy input")];
    equal(boxes.map((b) => b.checked).sort(), [false, true], "its own link, and not that of the other");
    submit("#ask form");
    await opened(texts.copyOf("Bozkale"));
    const { links } = await backend.page(recordId(texts.copyOf("Bozkale")));
    equal(links.map((l) => l.name), ["Yelda"], "links of the copy");
    await backend.removeRecords([recordId("Taşkale"), recordId("Bozkale"), recordId(texts.copyOf("Bozkale"))]);
    await openRecord("Yelda");
  });

  await check("a second page is read beside the one that is written", async () => {
    const area = document.getElementById("second")!;
    const name = () => area.querySelector("h2")?.textContent;
    const does = (label: string) => area.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;
    const lamp = await backend.addRecord("Taşkale");
    const [{ id: section }] = (await backend.page(lamp)).sections;
    await backend.saveText(section, `Seen from [Yelda](record:${recordId("Yelda")}).`);
    await openRecord("Yelda");
    click("#read-beside");
    equal(area.hidden, false, "it opens");
    fill("#second input", "taşk");
    click("#second .pick button", "Taşkale");
    await until("the page to read", () => name() === "Taşkale" && area.querySelector("article"));
    const [left, right] = [document.getElementById("panel")!.getBoundingClientRect(), area.getBoundingClientRect()];
    if (left.right > right.left || right.right > innerWidth || Math.abs(left.width - right.width) > 2) {
      throw new Error(`they stand at ${left.left}-${left.right} and ${right.left}-${right.right}`);
    }
    if (area.scrollWidth > area.clientWidth) throw new Error("the page to read is wider than its place");
    equal(area.querySelector("[contenteditable=true]"), null, "only for reading");
    // Its links open in it, and it has a way back.
    equal(area.querySelectorAll('a[href^="record:"]').length, 1, "links in the text");
    second().show(recordId("The Grey Heron"));
    await until("the next", () => name() === "The Grey Heron");
    equal(heading(), "Yelda", "the page that is written");
    does(texts.stepBack()).click();
    await until("the one before", () => name() === "Taşkale");
    equal(does(texts.stepBack()).disabled, true, "no step further back");

    // They change places, with what was just written.
    atEnd();
    await type(" Beside.");
    const written = titled("Description")!.textContent!;
    does(texts.writeHere("Taşkale")).click();
    await until("changed places", () => heading() === "Taşkale" && name() === "Yelda");
    if (!area.textContent!.includes(written)) throw new Error("the last words are missing");
    // The same page on both sides follows the writing.
    second().show(recordId("Taşkale"));
    await until("the same", () => name() === "Taşkale");
    atEnd();
    await type(" Both.");
    await until("the new words on the other side", () => area.textContent!.includes("Both."));

    // The middle button of the mouse, on the list and on links.
    const other = [...document.querySelectorAll<HTMLElement>("#records .record")].find((e) => e.textContent!.includes("Yelda"))!;
    other.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
    await until("the other from the list", () => name() === "Yelda");
    equal(heading(), "Taşkale", "the open page");
    // It goes when its record does.
    const gone = await backend.addRecord("Only for now");
    second().show(gone);
    await until("a short one", () => name() === "Only for now");
    equal(area.querySelector(".hint")?.textContent, texts.nothingWritten, "an empty page");
    await backend.removeRecords([gone]);
    await openRecord("Yelda");
    await until("the one before it", () => name() === "Yelda");
    does(texts.closeSecond).click();
    equal([area.hidden, document.body.hasAttribute("data-second")], [true, false], "closed");
    second().show(recordId("Taşkale"));
    await until("open again", () => !area.hidden);
    click("#close-page");
    await until("both closed", () => area.hidden && !pageShown());
    await backend.removeRecords([lamp]);
    await openRecord("Yelda");
  });

  await check("one row of buttons on the map, lists under them, and a strip of tools", async () => {
    const at = (id: string) => document.getElementById(id)!;
    const box = (id: string) => at(id).getBoundingClientRect();
    const seen = (id: string) => at(id).checkVisibility();
    const inUse = () => [...document.querySelectorAll('#map-tools [aria-pressed="true"]')].map((e) => e.id);
    const press = (key: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    if (pageShown()) click("#close-page");
    if (seen("map-tools")) click("#edit-map");
    equal([seen("add-map"), seen("maps"), seen("map-tools")], [false, true, false], "a map can be added from the list");
    if (box("map-row").width > 820) equal(box("map-row").height, 36, "height of the row");

    // The lists: by the keys, one at a time, and away with Escape or a click elsewhere.
    const lines = (start: string) => [...document.querySelectorAll(`#${start} + div button`)].map((e) => e.textContent);
    click("#maps");
    equal(lines("maps"), [...state().overview.maps.map((m) => m.name), texts.addMap, texts.seenByPlayers, texts.deleteThisMap], "under the name of the map");
    press("ArrowDown");
    press("ArrowUp");
    equal(document.activeElement!.textContent, texts.deleteThisMap, "from the first line up to the last");
    press("Escape");
    equal([lines("maps"), document.activeElement!.id], [[], "maps"], "closed by Escape");
    click("#maps");
    click("#layers");
    equal([lines("maps"), lines("layers")], [[], [texts.picture2d, texts.cleanMap]], "one list at a time");
    document.body.click();
    equal(lines("layers"), [], "closed by a click elsewhere");

    // The strip stays, whichever tool is in use.
    click("#edit-map");
    equal([seen("map-tools"), inUse()], [true, []], "the strip");
    equal([...document.querySelectorAll("#map-tools :disabled")].map((e) => e.id), ["shape", "paint-map"], "what needs the clean map or 3D");
    const free = () => Math.min(box("shaping").top, seen("today") ? box("today").top : Infinity) - box("map-tools").bottom;
    useTool("pin-icons");
    equal(inUse(), ["pin-icons"], "the first tool");
    await until("the panel under the strip", () => free() > 0);
    useTool("automize");
    equal([inUse(), at("shaping").hidden], [["automize"], false], "another with one click");
    useTool("add-road");
    equal([inUse(), at("shaping").hidden], [["add-road"], true], "and one without a panel");
    useTool("pin-icons");
    click("#shaping button", texts.shapeDone);
    equal([seen("map-tools"), inUse()], [true, []], "the strip stays when a tool is done");
    useTool("name-pins");
    equal(inUse(), ["name-pins"], "before it is closed");
    click("#edit-map");
    equal([seen("map-tools"), inUse(), at("shaping").hidden], [false, [], true], "closing it puts the tool away");

    // Beside a page there is less room, and nothing leaves the window.
    await openRecord("Akçakale");
    click("#edit-map");
    useTool("pin-icons");
    await until("room for all", () => free() > 0);
    const area = box("map-area");
    for (const id of ["map-row", "map-tools", "shaping", "edit-map"]) {
      const { left, right } = box(id);
      if (left < document.getElementById("panel")!.getBoundingClientRect().right || right > area.right) throw new Error(`${id} has no room: ${left} to ${right}`);
    }
    if (box("shaping").bottom > area.bottom) throw new Error("the panel is higher than the window");
    click("#edit-map");
    click("#close-page");
  });

  await check("the search finds commands, apart from the world, and runs none that was not chosen", async () => {
    const field = document.querySelector<HTMLInputElement>("#search")!;
    const press = (key: string, repeat = false) => field.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
    const all = () => [...document.querySelectorAll<HTMLButtonElement>(".commands [data-command]")];
    const names = () => all().map((e) => e.querySelector("strong")!.textContent);
    const command = (id: string) => all().find((e) => e.dataset.command === id);
    const chosen = () => document.querySelector<HTMLElement>("#page .chosen");
    const find = async (words: string, id: string) => {
      fill("#search", words);
      return until(`the command ${id}`, () => heading() === (words[0] === ">" ? texts.commands.title : texts.results(words)) && command(id));
    };
    const roadInUse = () => document.getElementById("add-road")!.getAttribute("aria-pressed") === "true";
    const { tools } = texts.commands;
    if (pageShown()) click("#close-page");
    await until("no page", () => !pageShown());

    // Apart from the world, with what it is, where it is, and only a few at first.
    await find("road", "add-road");
    equal(names().slice(0, 2), [tools["add-road"].name, tools.automize.name], "the commands about roads");
    equal(document.querySelector(".commands h2")!.textContent, texts.commands.title, "their heading");
    equal([document.querySelector(".results .commands"), document.querySelector(".commands .results")], [null, null], "in a box of their own");

    // Without a record, Enter only chooses, also when it is held down. The next one runs it.
    await find("automizer", "automize");
    equal(document.querySelectorAll(".results button").length, 0, "no record");
    press("Enter");
    await until("chosen", () => chosen()?.dataset.command === "automize");
    press("Enter", true);
    await wait(200);
    equal([pageShown(), document.getElementById("shaping")!.hidden], [true, true], "nothing runs yet");
    press("Enter");
    await until("the panel", () => document.getElementById("automize")!.getAttribute("aria-pressed") === "true");
    equal([field.value, pageShown(), document.getElementById("map-tools")!.hidden], ["", false, false], "on the whole map, with its strip open");

    // One in use stays in use. What is grey says why, and the keys pass over it.
    (await find("automizer", "automize")).click();
    await until("the map again", () => !pageShown());
    await wait(200);
    equal(document.getElementById("automize")!.getAttribute("aria-pressed"), "true", "still in use");
    const paint = await find("paint", "paint-map");
    equal([paint.disabled, paint.textContent!.includes(texts.onlyClean)], [true, true], "it needs the clean map");
    click("#edit-map");

    // Where the world has something of this name, Enter opens that, and the arrows lead up to the commands.
    fill("#search", "");
    await until("nothing", () => !pageShown());
    await addRecord("New road to the harbour");
    await find("new road", "add-road");
    press("Enter");
    await opened("New road to the harbour");
    equal(roadInUse(), false, "no command");
    await find("new road", "add-road");
    press("ArrowUp");
    equal(chosen()?.dataset.command, all().at(-1)!.dataset.command, "the nearest command");
    while (chosen()!.dataset.command !== "add-road") press("ArrowUp");
    press("Enter");
    await until("the tool", roadInUse);
    equal(heading(), "New road to the harbour", "beside the page that was open before");
    click("#edit-map");

    // A name of several words brings no command only because of one of them.
    fill("#search", "road harbour");
    await until("the record", () => document.querySelector(".results button") && heading() === texts.results("road harbour"));
    equal(names(), [], "no command");

    // All of them: each has words of its own, and every setting is there.
    await find(">", "add-road");
    equal(new Set(all().map((e) => e.dataset.command)).size, all().length, "each once");
    equal(all().filter((e) => e.querySelector("div > span")!.textContent!.length < 5).length, 0, "each says what it does");
    equal(SETTING_NAMES.filter((name) => !command(`option ${name}`)), [], "settings");
    equal(chosen()?.dataset.command, all().find((e) => !e.disabled)!.dataset.command, "the first is chosen");
    (await find("> fps", "option fps")).click();
    const options = document.querySelector<HTMLDialogElement>("#options")!;
    await until("the options", () => options.open && options.contains(document.activeElement));
    equal(document.activeElement!.closest<HTMLElement>("[data-setting]")?.dataset.setting, "fps", "at the setting");
    options.close();

    click("#close-page");
    await until("no page", () => !pageShown());
    await backend.deleteRecord(recordId("New road to the harbour"));
  });

  await check("the light of a map is changed from the search, and changed back", async () => {
    if (!has3d) return;
    if (pageShown()) click("#close-page");
    await until("no page", () => !pageShown());
    const before = setting("light");
    fill("#search", "night");
    (await until("the command", () => document.querySelector<HTMLElement>('[data-command="light night"]'))).click();
    await until("the night in 3D", () => relief()?.light === "night", 25);
    await undoChange();
    await until("as before", () => relief()?.light === before);
    fill("#search", "2d");
    (await until("the way back", () => document.querySelector<HTMLElement>('[data-command="turn"]'))).click();
    await until("the flat map", () => state().map && !relief()?.light && document.querySelectorAll(".pin").length);
  }, 60);

  await check("a map goes to the trash and comes back with its record", async () => {
    const before = pins().length;
    await openRecord("Sample coast");
    // The trash can beside the name of the map asks the same as that of its page.
    fromList("maps", texts.deleteThisMap);
    equal(dialog("ask").querySelector("h2")!.textContent, texts.deleteWithMap("Sample coast"), "question");
    click("#ask button", texts.delete);
    await until("no map", () => !state().overview.maps.length && !document.querySelector(".pin"));
    click("#page button", texts.undo);
    await opened("Sample coast");
    await until("map", () => document.querySelectorAll(".pin").length === before);
    await state().map!.ready;
    await until("image", () => document.querySelector<HTMLImageElement>(".leaflet-image-layer")?.naturalWidth);
  });

  await check("the bar shows a map exactly as near as wanted", async () => {
    const world = flat()!;
    const bar = document.querySelector<HTMLInputElement>("#map .zoom-bar input")!;
    const [less, more, shown] = document.querySelectorAll<HTMLButtonElement>("#map .zoom-bar button");
    const about = (percent: number, what: string) => {
      if (Math.abs(world.percent - percent) > 1) throw new Error(`${what}: ${world.percent}% and not ${percent}%`);
      equal(shown.textContent, `${percent}%`, what);
    };
    const drag = (place: number) => {
      bar.value = String(place);
      bar.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const all = pins().length;
    shown.click();
    about(100, "the whole map");
    const middle = world.map.getCenter();
    drag(Number(bar.max));
    about(500, "the right end");
    equal(more.disabled, true, "closer than the end of the bar");
    drag(0);
    about(25, "the left end");
    equal(less.disabled, true, "farther than the end of the bar");
    drag(Number(bar.max) / 2);
    about(112, "the middle");
    shown.click();
    about(100, "the whole map again");
    more.click();
    about(125, "closer");
    less.click();
    less.click();
    about(90, "farther away");
    // The wheel moves the bar too.
    world.map.setZoom(world.map.getZoom() + 1, { animate: false });
    about(180, "after the wheel");
    if (Number(bar.value) <= Number(bar.max) / 2) throw new Error("the bar did not follow");
    // Nothing of it reaches the map below.
    bar.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true }));
    await wait(100);
    equal([document.querySelector<HTMLDialogElement>("#ask")!.open, pins().length], [false, all], "a double-click on the bar");
    shown.click();
    world.map.setView(middle, world.map.getZoom(), { animate: false });
  });

  await check("the camera goes back to where it was at first", async () => {
    const world = flat()!;
    const seen = () => {
      const { lat, lng } = world.map.getCenter();
      return [lat, lng, world.percent];
    };
    const near = (a: number[], b: number[]) => a.every((n, i) => Math.abs(n - b[i]) < 2);
    if (pageShown()) click("#close-page");
    await until("no page", () => !pageShown());
    const before = world.viewNow()!;
    const away = () => world.map.setView(world.place(100_000, 900_000), world.map.getMaxZoom(), { animate: false });
    away();
    click("#map .zoom-bar .reset");
    await wait(600);
    const first = seen();
    if (first[2] < 99 || first[2] > 145) throw new Error(`${first[2]}% at first`);
    const { x, y } = world.map.latLngToContainerPoint(world.place(500_000, 500_000));
    const size = world.map.getSize();
    if (Math.hypot(x - size.x / 2, y - size.y / 2) > 2) throw new Error(`the middle of the map is at ${x}, ${y}`);
    away();
    // Not while something is written, and not for other keys with it.
    const field = document.querySelector<HTMLInputElement>("#search")!;
    field.focus();
    press("r", field);
    field.blur();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "r", ctrlKey: true, bubbles: true, cancelable: true }));
    await wait(600);
    equal(near(seen(), first), false, "still away");
    press("r");
    await until("the first view", () => near(seen(), first));
    await wait(600);
    // The steps after this one put pins where they see them.
    world.showView(before);
  });

  await check("all pins of a map get another size at once", async () => {
    const size = () => {
      const { width, height } = getComputedStyle(marker("Akçakale"));
      return [width, height].map(parseFloat);
    };
    const kept = () => state().overview.maps[0].pin_size;
    const before = size()[0];
    useTool("pin-icons");
    const slide = (percent: number, last = true) => {
      const slider = document.querySelector<HTMLInputElement>("#shaping .all-pins input")!;
      slider.value = String(percent);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      if (last) slider.dispatchEvent(new Event("change", { bubbles: true }));
    };
    slide(150, false);
    equal([size(), kept()], [[before * 1.5, before * 1.5], 100], "while the slider moves");
    slide(200);
    await until("the size", () => kept() === 200);
    equal(size(), [before * 2, before * 2], "twice as large");
    // The middle of a pin stays on its place.
    const world = flat()!;
    const { x, y } = pinNamed("Akçakale")!;
    const place = world.map.latLngToContainerPoint(world.place(x, y));
    const [spot, box] = [marker("Akçakale").getBoundingClientRect(), document.getElementById("map")!.getBoundingClientRect()];
    const off = Math.hypot(spot.left + spot.width / 2 - box.left - place.x, spot.top + spot.height / 2 - box.top - place.y);
    if (off > 1.5) throw new Error(`the pin is ${off.toFixed(1)} pixels off`);
    slide(50);
    await until("the smaller size", () => kept() === 50);
    click("#shaping button", texts.undo);
    await until("the size again", () => kept() === 200);
    click("#shaping .all-pins button");
    await until("the usual size", () => kept() === 100);
    equal(size()[0], before, "as it was");
    click("#shaping button", texts.shapeDone);
  });

  await check("pins keep their place while zooming, and can be dragged", async () => {
    const world = flat()!;
    const image = document.querySelector<HTMLImageElement>(".leaflet-image-layer")!;
    const box = document.getElementById("map")!.getBoundingClientRect();
    const zoom = world.map.getZoom();
    const middle = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    document
      .getElementById("map")!
      .dispatchEvent(new WheelEvent("wheel", { deltaY: -240, ...middle, bubbles: true, cancelable: true }));
    await until("zoom", () => world.map.getZoom() > zoom);
    await wait(400);
    const before = pinNamed("Karanlık Koru")!;
    const icon = marker("Karanlık Koru");
    const [shown, spot] = [image.getBoundingClientRect(), icon.getBoundingClientRect()];
    const x = spot.left + spot.width / 2;
    const y = spot.top + spot.height / 2;
    const off = Math.hypot(
      x - (shown.left + (shown.width * before.x) / 1e6),
      y - (shown.top + (shown.height * before.y) / 1e6),
    );
    if (off > 2) throw new Error(`pin is ${off.toFixed(1)} pixels off`);
    await dragPin(icon, 40);
    await until("moved pin", () => pinNamed("Karanlık Koru")!.x > before.x);
  });

  await check("a clean map has only land and water, and can be corrected", async () => {
    const kinds = () => state().coast!.now.kinds;
    const at = (u: number, v: number) => {
      const { width, height, kinds: all } = kinds();
      return all[Math.floor(v * height) * width + Math.floor(u * width)];
    };
    const pause = await longestPause(async () => {
      otherDrawing();
      await until("the clean map", () => document.querySelector(".clean-map"), 20);
    });
    note("longest pause while the clean map is made", pause, 1500);
    equal(document.querySelector(".leaflet-image-layer.clean-map") === document.querySelector("canvas.clean-map"), true, "drawn");
    equal(document.querySelectorAll(".leaflet-marker-icon.pin").length, state().overview.maps[0].pins.length, "pins");
    await showsAll("clean");
    if (!document.getElementById("map-tools")!.hidden) click("#edit-map");
    const places: [number, number, number, string][] = [
      [0.03, 0.03, SEA, "the sea"],
      [0.47, 0.6, LAND, "the land under a name"],
      [0.57, 0.43, LAND, "the land under a town"],
      [2200 / 6000, 1500 / 4000, FRESH, "the lake"],
    ];
    for (const [u, v, kind, what] of places) equal(at(u, v), kind, what);
    for (let t = 0.05; t < 1; t += 0.05) equal(at((1500 + 1000 * t) / 6000, (2150 + 200 * t) / 4000), FRESH, `the river at ${t.toFixed(2)}`);
    let titled = 0;
    for (let u = 0.67; u < 0.99; u += 0.002) for (let v = 0.86; v < 0.99; v += 0.004) titled += Number(at(u, v) !== SEA);
    equal(titled, 0, "points of the title that are not sea");
    await until("it is kept", () => state().overview.maps[0].coast);
    const first = state().overview.maps[0].coast;

    const world = flat()!;
    const box = world.map.getContainer();
    const spot = (u: number, v: number) => {
      const on = document.querySelector(".clean-map")!.getBoundingClientRect();
      return { clientX: on.left + u * on.width, clientY: on.top + v * on.height };
    };
    const pointer = (kind: string, u: number, v: number) =>
      box.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, ...spot(u, v) }));
    const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((k, i) => k === b[i]);
    const before = kinds().kinds.slice();
    useTool("shape");
    click("#shaping .kinds button", texts.waterTools.sea[0]);
    const started = performance.now();
    pointer("pointerdown", 0.45, 0.5);
    for (let i = 1; i <= 10; i++) pointer("pointermove", 0.45 + i / 100, 0.5);
    pointer("pointerup", 0.55, 0.5);
    note("a step of a stroke on the clean map", (performance.now() - started) / 11, 120);
    equal([at(0.45, 0.5), at(0.5, 0.5), at(0.55, 0.5)], [SEA, SEA, SEA], "painted");
    keyBack();
    equal(same(kinds().kinds, before), true, "undone");

    click("#shaping button", texts.wholeArea);
    click("#shaping .kinds button", texts.waterTools.land[0]);
    pointer("pointerdown", 2200 / 6000, 1500 / 4000);
    await until("the lake is land", () => at(2200 / 6000, 1500 / 4000) === LAND);
    equal([at(0.03, 0.03), at(0.47, 0.6)], [SEA, LAND], "the rest");
    click("#shaping button", texts.shapeDone);
    await until("the correction is kept", () => state().overview.maps[0].coast !== first);
    equal(document.getElementById("shaping")!.hidden, true, "tools closed");
    const corrected = kinds();
    const file = await backend.mapFile(state().overview.maps[0].coast!);
    equal(same((await coastFromFile(file)).kinds, corrected.kinds), true, "read from its file");

    if (has3d) {
      // The first map in 3D of the run: what draws it is loaded and prepared now, which
      // takes a busy computer longer. The steps after this one need it closed again.
      await timed("opening the first map in 3D", 20_000, async () => {
        turnMap();
        await until("the clean map in 3D", () => document.querySelector(".relief .pin"), 20);
      });
      equal(relief()!.heightAt(0.03, 0.03) < 0 && relief()!.heightAt(0.47, 0.6) > 0, true, "land above the sea");
      turnMap();
      await until("the flat map", () => document.querySelector(".clean-map"));
    }
    otherDrawing();
    await until("the picture", () => document.querySelector("img.leaflet-image-layer"));
  });

  await check("a clean map kept by version 0.14.0 is read unchanged", async () => {
    const file = Uint8Array.from(atob(FIRST_COAST), (c) => c.charCodeAt(0)).buffer;
    const { width, height, kinds } = await coastFromFile(file);
    equal([width, height, ...kinds], [7, 5, ...Array.from({ length: 35 }, (_, i) => (i * i) % 3 ? (i % 4 ? SEA : FRESH) : LAND)], "kinds");
  });

  await check("in 3D rivers run down, lakes are level, and other heights stay", async () => {
    const [width, height] = [241, 161];
    const count = width * height;
    // Land that climbs from the sea in the west, with hills across the way of the river.
    const heights = Float32Array.from({ length: count }, (_, i) => {
      const [x, y] = [i % width, Math.floor(i / width)];
      return x < 20 ? -0.05 : 0.02 + x * 0.002 + 0.15 * Math.max(0, Math.sin(x / 9)) + 0.05 * Math.max(0, Math.sin(y / 7));
    });
    const { across, down } = cellsOf({ width, height });
    const ground: Relief = { width, height, strength: 60, heights, lakes: new Uint8Array(count), forest: new Uint8Array(across * down), trees: new Uint8Array(count) };
    const clean = (river: boolean, lake: boolean) => {
      const [w, h] = [501, 335];
      const kinds = Uint8Array.from({ length: w * h }, (_, i) => {
        const [x, y] = [((i % w) / (w - 1)) * (width - 1), (Math.floor(i / w) / (h - 1)) * (height - 1)];
        if (x < 19.7) return SEA;
        if (river && x < 190 && Math.abs(y - 60 - 12 * Math.sin(x / 20)) < 1) return FRESH;
        return lake && Math.hypot(x - 120, y - 130) < 14 ? FRESH : LAND;
      });
      return { width: w, height: h, kinds };
    };
    const dry = follow(ground, clean(false, false));
    equal(dry.heights.every((h, i) => h === heights[i] || heights[i] < 0), true, "land without new water");
    const wet = follow(dry, clean(true, true));
    const course: number[] = [];
    for (let x = 21; x < 188; x++) course.push(wet.heights[Math.round(60 + 12 * Math.sin(x / 20)) * width + x]);
    const [rises, below] = [course.filter((h, i) => i && h < course[i - 1] - 0.0005).length, course.filter((h) => h <= 0).length];
    equal([rises, below], [0, 0], "places where the river runs up, or lies below the sea");
    const lake = [...wet.heights].filter((_, i) => wet.lakes[i] && Math.floor(i / width) > 110);
    if (lake.length < 400) throw new Error(`only ${lake.length} points of the lake`);
    equal(Math.max(...lake) - Math.min(...lake), 0, "the height of the lake from end to end");
    equal(wet.heights[20 * width + 220], dry.heights[20 * width + 220], "far from the water");
    const again = follow(wet, clean(true, true));
    equal(again.heights.every((h, i) => h === wet.heights[i]), true, "the same a second time");
    // A lake that is new leaves the river as it is.
    const [river, both] = [follow(dry, clean(true, false)), follow(follow(dry, clean(true, false)), clean(true, true))];
    equal(course.every((_, i) => both.heights[Math.round(60 + 12 * Math.sin((21 + i) / 20)) * width + 21 + i] === river.heights[Math.round(60 + 12 * Math.sin((21 + i) / 20)) * width + 21 + i]), true, "the river beside a new lake");
  });

  await check("waves of the cartoon water know where the coast is, also after a change", async () => {
    const { Shore } = await import("./cartoon");
    const [width, height] = [300, 200];
    const land = { width, height, heights: new Float32Array(width * height).fill(-0.1), lakes: new Uint8Array(width * height) };
    const island = (x: number, y: number, r: number, h: number) => {
      for (let i = 0; i < land.heights.length; i++) if (Math.hypot((i % width) - x, Math.floor(i / width) - y) < r) land.heights[i] = h;
    };
    const seen = (shore: InstanceType<typeof Shore>) => shore.uniforms.shore.value!.image.data as Uint8Array;
    island(100, 100, 40, 0.3);
    const [changed, fresh] = [new Shore(), new Shore()];
    changed.update(land, 0.02);
    const at = (x: number) => seen(changed)[(100 * width + x) * 4];
    equal([at(100) < at(141), at(141) < at(150), at(150) < at(170)], [true, true, true], "farther from the coast");
    island(230, 60, 12, 0.3);
    island(95, 105, 9, -0.1);
    land.lakes[100 * width + 120] = 1;
    changed.update(land, 0.02);
    fresh.update(land, 0.02);
    // Only the part around a change is made again, and it has to fit to the rest.
    const most = seen(changed).reduce((m, n, i) => Math.max(m, Math.abs(n - seen(fresh)[i])), 0);
    if (most > 1) throw new Error(`after a change a distance is ${most} off`);
    for (const shore of [changed, fresh]) shore.close();
  });
  await check("a river, a lake and the sea are made on the clean map in 2D and in 3D", async () => {
    const kinds = () => state().coast!.now.kinds;
    const at = (u: number, v: number) => {
      const { width, height, kinds: all } = kinds();
      return all[Math.floor(v * height) * width + Math.floor(u * width)];
    };
    const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((k, i) => k === b[i]);
    const tool = (name: keyof typeof texts.waterTools) => click("#shaping .brushes button", texts.waterTools[name][0]);
    otherDrawing();
    await until("the clean map", () => document.querySelector(".clean-map"));
    useTool("shape");
    const first = kinds().kinds.slice();
    const draw = (from: [number, number], to: [number, number]) => {
      const pointer = (kind: string, part: number) => {
        const on = document.querySelector(".clean-map")!.getBoundingClientRect();
        const [u, v] = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
        flat()!.map.getContainer().dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, clientX: on.left + u * on.width, clientY: on.top + v * on.height }));
      };
      pointer("pointerdown", 0);
      for (let i = 1; i <= 12; i++) pointer("pointermove", i / 12);
      pointer("pointerup", 1);
    };
    tool("river");
    equal([...document.querySelectorAll<HTMLElement>("#shaping label:not(.check)")].filter((l) => !l.hidden).map((l) => l.firstChild!.textContent), [texts.riverWidth], "what can be set for a river");
    draw([0.62, 0.62], [0.9, 0.75]);
    const wide = (u: number) => {
      const { width, height, kinds: all } = kinds();
      let points = 0;
      for (let y = Math.floor(height * 0.55); y < height * 0.8; y++) points += Number(all[y * width + Math.floor(u * width)] === FRESH);
      return points;
    };
    if (!wide(0.63) || wide(0.63) >= wide(0.74)) throw new Error(`the river is ${wide(0.63)} points wide at its spring and ${wide(0.74)} farther down`);
    equal([at(0.03, 0.03), at(0.9, 0.75)], [SEA, SEA], "the sea into which it flows");
    click("#shaping button", texts.undoStroke);
    equal(same(kinds().kinds, first), true, "undone in 2D");
    const pin = pinNamed("Akçakale")!;
    if (at(pin.x / 1e6, pin.y / 1e6) === LAND) {
      tool("lake");
      draw([pin.x / 1e6, pin.y / 1e6], [pin.x / 1e6, pin.y / 1e6]);
      equal(document.querySelector("#shaping")!.textContent!.includes(texts.pinsInWater(["Akçakale"])), true, "the pin in the water is named");
      click("#shaping button", texts.undoStroke);
    }
    click("#shaping button", texts.shapeDone);
    otherDrawing();
    await until("the picture", () => document.querySelector("img.leaflet-image-layer"));
    if (!has3d) return;

    turnMap();
    await until("the picture in 3D", () => document.querySelector(".relief .pin"), 20);
    useTool("shape");
    equal([...document.querySelectorAll<HTMLButtonElement>("#shaping .four button")].every((b) => b.disabled), true, "no water on the picture");
    click("#shaping button", texts.toCleanMap);
    await until("the tools on the clean map", () => document.querySelector("#shaping .four button:enabled"), 20);
    await wait(1000);
    const map = relief()!;
    const before = kinds().kinds.slice();
    const area = map.surface.getBoundingClientRect();
    const paint = (dx: number, dy: number) => {
      const spot = (part: number) => ({ clientX: area.left + area.width / 2 + dx * part, clientY: area.top + area.height / 2 + dy * part });
      map.surface.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, ...spot(0) }));
      for (let i = 1; i <= 6; i++) map.surface.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, ...spot(i / 6) }));
      map.surface.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, ...spot(1) }));
      return [map.under(spot(0))!, map.under(spot(0.5))!, map.under(spot(1))!];
    };
    const height = (spots: { u: number; v: number }[]) => spots.map(({ u, v }) => map.heightAt(u, v));
    tool("lake");
    const started = performance.now();
    const lake = paint(60, 0);
    note("a lake in 3D", performance.now() - started, 4000);
    equal(lake.map(({ u, v }) => at(u, v)), [FRESH, FRESH, FRESH], "a lake");
    const level = height(lake);
    if (Math.max(...level) - Math.min(...level) > 1e-6 || level[0] <= 0) throw new Error(`the lake lies at ${level.join(", ")}`);
    tool("sea");
    const sea = paint(0, 0);
    equal([at(sea[0].u, sea[0].v), map.heightAt(sea[0].u, sea[0].v) < 0], [SEA, true], "sea at the height of the sea");
    keyBack();
    click("#shaping button", texts.undoStroke);
    await until("undone in 3D", () => same(kinds().kinds, before));
    tool("river");
    const river = paint(80, 40);
    equal(at(river[1].u, river[1].v), FRESH, "a river");
    const kept = [kinds().kinds.slice(), height(river)] as const;
    equal(map.sound, true, "drawn without errors");
    click("#shaping button", texts.shapeDone);
    await until("it is kept", () => state().overview.maps[0].relief);
    turnMap();
    await until("the river in 2D", () => document.querySelector(".clean-map"));
    equal(same(kinds().kinds, kept[0]), true, "the same water in 2D");
    turnMap();
    await until("the map in 3D", () => document.querySelector(".relief .pin"), 20);
    const read = river.map(({ u, v }) => relief()!.heightAt(u, v));
    if (read.some((h, i) => Math.abs(h - kept[1][i]) > 0.001)) throw new Error(`kept ${kept[1].join(", ")}, read ${read.join(", ")}`);
    // As it was before, for the steps after this one.
    useTool("shape");
    click("#shaping button", texts.estimateAgain);
    // Whoever is done before the estimate is there gets it too.
    click("#shaping button", texts.shapeDone);
    await until("no saved heights", () => state().overview.maps[0].relief === null, 40);
    turnMap();
    await until("the flat map", () => document.querySelector(".clean-map"));
    useTool("shape");
    click("#shaping button", texts.undoStroke);
    await until("the river is gone", () => same(kinds().kinds, before));
    click("#shaping button", texts.shapeDone);
    otherDrawing();
    await until("the picture again", () => document.querySelector("img.leaflet-image-layer"));
  }, 90);

  await check("pale green rivers and small lakes are found on green land, and trees and names are not", async () => {
    const canvas = document.createElement("canvas");
    const [width, height] = [LONGER_SIDE, 1000];
    Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = "#516a70";
    c.fillRect(0, 0, width, height);
    c.fillStyle = "#939e4b";
    c.fillRect(0, 0, 1300, height);
    c.lineCap = "round";
    const river = (color: string, wide: number, points: [number, number][]) => {
      c.strokeStyle = color;
      c.lineWidth = wide;
      c.beginPath();
      points.forEach(([x, y]) => c.lineTo(x, y));
      c.stroke();
    };
    river("#7ea68c", 18, [[300, 200], [500, 420], [700, 450], [1310, 520]]);
    river("#7a9a90", 5, [[250, 800], [600, 760], [900, 880]]);
    c.fillStyle = "#7ea68c";
    c.beginPath();
    c.ellipse(900, 200, 45, 30, 0, 0, 7);
    c.fill();
    for (let i = 0; i < 40; i++) {
      c.fillStyle = i % 2 ? "#5b6c3a" : "#3c4a2a";
      c.beginPath();
      c.ellipse(200 + (i % 8) * 19, 500 + Math.floor(i / 8) * 24, 9, 14, 0, 0, 7);
      c.fill();
    }
    c.font = "bold 44px serif";
    c.lineWidth = 6;
    c.strokeStyle = "#2b2b20";
    c.fillStyle = "#ffffff";
    c.strokeText("GREENFORD", 800, 700);
    c.fillText("GREENFORD", 800, 700);
    const { data } = c.getImageData(0, 0, width, height);
    const worker = new Finding();
    const ask = (what: Asked) =>
      new Promise<Uint8Array>((done, failed) => {
        worker.onmessage = ({ data }) => done(data);
        worker.onerror = (e) => failed(new Error(e.message));
        worker.postMessage(what);
      });
    worker.postMessage({ picture: data, width, height, writing: [] } satisfies Asked);
    const kinds = await ask({ find: true });
    const at = (x: number, y: number) => kinds[y * width + x];
    equal([at(400, 310), at(600, 435), at(1100, 496)], [FRESH, FRESH, FRESH], "a river that flows into the sea");
    equal([at(425, 780), at(750, 820)], [FRESH, FRESH], "a thin river");
    equal([at(900, 200), at(1500, 500)], [FRESH, SEA], "a lake and the sea");
    let wrong = 0;
    for (let y = 480; y < 700; y++) for (let x = 180; x < 360; x++) wrong += Number(at(x, y) !== LAND);
    for (let y = 655; y < 715; y++) for (let x = 790; x < 1100; x++) wrong += Number(at(x, y) !== LAND);
    equal(wrong, 0, "points of trees and of a name that are not land");
    // A rough line beside a river finds it, and one on plain land finds nothing.
    const along = await ask({ along: [[250, 785], [600, 775], [890, 865]] });
    equal([along[780 * width + 425], along[820 * width + 750], along[(790 + 30) * width + 425]], [1, 1, 0], "the river beside a rough line");
    equal((await ask({ along: [[500, 900], [700, 960]] })).length, 0, "a river on plain land");
    worker.terminate();
  });

  await check("names, houses and trees on a picture are no mountains, and a name cuts no river", async () => {
    const canvas = document.createElement("canvas");
    const [width, height] = [LONGER_SIDE, 1100];
    Object.assign(canvas, { width, height });
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    const area = (color: string, points: [number, number][]) => {
      [c.fillStyle, c.strokeStyle, c.lineWidth] = [color, "#40301f", 3];
      c.beginPath();
      points.forEach(([x, y]) => c.lineTo(x, y));
      c.closePath();
      c.fill();
      c.stroke();
    };
    c.fillStyle = "#7fb2cf";
    c.fillRect(0, 0, width, height);
    area("#ddd5a5", [[200, 150], [1300, 150], [1300, 950], [200, 950]]);
    for (const [x, y] of [[380, 330], [470, 280], [560, 330], [430, 370], [520, 370]]) {
      area("#b3a68a", [[x - 60, y], [x, y - 90], [x + 14, y]]);
      area("#8a7c60", [[x, y - 90], [x + 62, y], [x + 14, y]]);
    }
    c.strokeStyle = "#5a92b8";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(780, 300);
    c.lineTo(780, 951);
    c.stroke();
    const house = (x: number, y: number) => {
      area("#f1e4c8", [[x - 26, y], [x - 26, y - 22], [x - 13, y - 34], [x, y - 22], [x, y]]);
      area("#c9543c", [[x, y], [x, y - 32], [x + 13, y - 47], [x + 26, y - 32], [x + 26, y]]);
    };
    house(400, 700);
    house(1160, 700);
    for (let i = 0; i < 30; i++) {
      c.fillStyle = "#6f955a";
      c.strokeStyle = "#3e5d33";
      c.beginPath();
      c.ellipse(950 + (i % 6) * 34, 260 + Math.floor(i / 6) * 34, 14, 14, 0, 0, 7);
      c.fill();
      c.stroke();
    }
    c.font = "bold 40px serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    const names: [string, number, number][] = [["Oakford", 400, 745], ["Long River", 780, 560], ["Port Sallow", 1290, 745]];
    const writing = names.map(([name, x, y]) => {
      [c.lineWidth, c.strokeStyle, c.fillStyle] = [7, "#f6ecd2", "#2a1f18"];
      c.strokeText(name, x, y);
      c.fillText(name, x, y);
      const along: [number, number] = [1, 0];
      return { x: x / width, y: y / height, along, length: (c.measureText(name).width + 14) / height, height: 48 / height };
    });
    const relief = await estimate(canvas, { width, height }, [], writing);
    const highest = (x: number, y: number, wide: number, high: number) => {
      let most = -1;
      const part = relief.width / width;
      for (let v = Math.round((y - high / 2) * part); v <= (y + high / 2) * part; v++) {
        for (let u = Math.round((x - wide / 2) * part); u <= (x + wide / 2) * part; u++) most = Math.max(most, relief.heights[v * relief.width + u]);
      }
      return most;
    };
    const flat = { "the first name": [400, 745, 170, 40], "the second name": [780, 560, 200, 40], "a house": [400, 680, 50, 45], "the other house": [1160, 680, 50, 45], trees: [1035, 330, 200, 170] };
    for (const [what, [x, y, wide, high]] of Object.entries(flat)) {
      const top = highest(x, y, wide, high);
      equal(top < 0.2, true, `${what} at ${top.toFixed(2)}`);
    }
    equal(highest(470, 320, 200, 100) > 0.4, true, "the mountains");
    const { data } = c.getImageData(0, 0, width, height);
    const worker = new Finding();
    const kinds = await new Promise<Uint8Array>((done, failed) => {
      worker.onmessage = ({ data }) => done(data);
      worker.onerror = (e) => failed(new Error(e.message));
      worker.postMessage({ picture: data, width, height, writing } satisfies Asked);
      worker.postMessage({ find: true } satisfies Asked);
    });
    worker.terminate();
    const at = (x: number, y: number) => kinds[y * width + x];
    let cut = 0;
    for (let y = 320; y < 900; y++) cut += Number(![-3, 0, 3].some((x) => at(780 + x, y) !== LAND));
    equal(cut, 0, "points where the river is cut");
    equal([at(1290, 745), at(1330, 745), at(1390, 745)], [LAND, SEA, SEA], "the coast behind a name");
  });

  for (const [style, draw] of Object.entries(styles)) {
    await check(`land and water are told apart on a map with ${style}`, async () => {
      const { data, land, water, flat = {}, sunk = {}, high = {} } = draw();
      const worker = new Finding();
      const kinds = await new Promise<Uint8Array<ArrayBuffer>>((done, failed) => {
        worker.onmessage = ({ data }) => done(data);
        worker.onerror = (e) => failed(new Error(e.message));
        worker.postMessage({ picture: data.data, width: data.width, height: data.height, writing: [] } satisfies Asked);
        worker.postMessage({ find: true } satisfies Asked);
      });
      worker.terminate();
      const isLand = ([x, y]: [number, number]) => kinds[y * data.width + x] === LAND;
      for (const [what, at] of Object.entries(land)) equal(isLand(at), true, `${style}: ${what} is land`);
      for (const [what, at] of Object.entries(water)) equal(isLand(at), false, `${style}: ${what} is land`);
      if (!Object.keys({ ...flat, ...sunk }).length) return;
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: data.width, height: data.height });
      canvas.getContext("2d")!.putImageData(data, 0, 0);
      const relief = await estimate(canvas, data, [], [], { width: data.width, height: data.height, kinds });
      const part = relief.width / data.width;
      const top = ([x, y]: [number, number]) => {
        let most = -1;
        for (let v = -15; v <= 15; v++) for (let u = -15; u <= 15; u++) most = Math.max(most, relief.heights[Math.round((y + v) * part) * relief.width + Math.round((x + u) * part)]);
        return most;
      };
      for (const [what, at] of Object.entries(flat)) equal(top(at) < 0.2, true, `${style}: ${what} at ${top(at).toFixed(2)}`);
      const height = ([x, y]: [number, number]) => relief.heights[Math.round(y * part) * relief.width + Math.round(x * part)];
      for (const [what, at] of Object.entries(sunk)) equal(height(at) < 0, true, `${style}: ${what} at ${height(at).toFixed(2)}`);
      for (const [what, at] of Object.entries(high)) equal(top(at) > 0.3, true, `${style}: ${what} at ${top(at).toFixed(2)}`);
    }, 60);
  }

  await check("a river that was missed settles on the one in the picture", async () => {
    const kinds = () => state().coast!.now.kinds;
    const at = (u: number, v: number) => kinds().kinds[Math.floor(v * kinds().height) * kinds().width + Math.floor(u * kinds().width)];
    otherDrawing();
    await until("the clean map", () => document.querySelector(".clean-map"));
    useTool("shape");
    const first = kinds().kinds.slice();
    const same = () => kinds().kinds.every((k, i) => k === first[i]);
    const draw = (from: [number, number], to: [number, number]) => {
      const pointer = (kind: string, part: number) => {
        const on = document.querySelector(".clean-map")!.getBoundingClientRect();
        const [u, v] = [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
        flat()!.map.getContainer().dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, clientX: on.left + u * on.width, clientY: on.top + v * on.height }));
      };
      pointer("pointerdown", 0);
      for (let i = 1; i <= 10; i++) pointer("pointermove", i / 10);
      pointer("pointerup", 1);
    };
    const [spring, mouth]: [number, number][] = [[1500 / 6000, 2150 / 4000], [2500 / 6000, 2350 / 4000]];
    const middle = () => at((spring[0] + mouth[0]) / 2 + 0.03, (spring[1] + mouth[1]) / 2 + 0.009);
    draw(spring, mouth);
    equal(middle(), LAND, "the river is gone");
    click("#shaping button", texts.waterTools.river[0]);
    draw([spring[0], spring[1] + 0.012], [mouth[0], mouth[1] + 0.012]);
    await until("the river of the picture", () => !document.querySelector(".busy") && middle() === FRESH, 10);
    click("#shaping button", texts.undoStroke);
    await until("one step back", () => middle() === LAND);
    const through = document.querySelectorAll<HTMLInputElement>("#shaping .check input")[1];
    through.click();
    equal(!!document.querySelector("img.through"), true, "the picture through the map");
    click("#shaping button", texts.findWaterAgain);
    await until("found again", () => !document.querySelector(".busy") && middle() === FRESH, 15);
    click("#shaping button", texts.undoStroke);
    await until("the corrections again", () => middle() === LAND);
    click("#shaping button", texts.undoStroke);
    await until("as it was", same);
    click("#shaping button", texts.shapeDone);
    equal(document.querySelector("img.through"), null, "only the clean map");
    otherDrawing();
    await until("the picture", () => document.querySelector("img.leaflet-image-layer"));
  });

  await check("a political map is painted over the clean map, and only on land", async () => {
    const map = () => state().overview.maps[0];
    const now = () => state().political!.now;
    /** The color that a place has, as its number in the palette. */
    const at = (u: number, v: number) => {
      const { width, height, points } = now().colors;
      return points[Math.floor(v * height) * width + Math.floor(u * width)];
    };
    const painted = () => now().colors.points.reduce((sum, p) => sum + Number(p > 0), 0);
    const strength = (u: number, v: number) => {
      const { canvas } = now();
      return canvas.getContext("2d")!.getImageData(Math.floor(u * canvas.width), Math.floor(v * canvas.height), 1, 1).data[3];
    };
    const color = (name: string) => click(`#shaping .colors [aria-label="${name}"]`);
    const way = (of: keyof typeof texts.paintWays) => click("#shaping .ways button", texts.paintWays[of][0]);
    const [red, blue] = [texts.realmColors["#b5483a"], texts.realmColors["#3f63a8"]];

    otherDrawing();
    await until("the clean map", () => document.querySelector(".clean-map") && !document.querySelector("#paint-map:disabled"));
    useTool("paint-map");
    submit("#ask form");
    await until("the tools", () => document.querySelector("#shaping .colors"));
    equal(map().political.map((p) => [p.name, p.open]), [[texts.newPoliticalName, false]], "the new political map");
    const box = flat()!.surface;
    const pointer = (kind: string, u: number, v: number) => {
      const on = document.querySelector(".political-map")!.getBoundingClientRect();
      const spot = { clientX: on.left + u * on.width, clientY: on.top + v * on.height };
      box.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, ...spot }));
    };
    color(red);
    const started = performance.now();
    pointer("pointerdown", 0.02, 0.5);
    for (let i = 1; i <= 20; i++) pointer("pointermove", 0.02 + i / 22, 0.5);
    pointer("pointerup", 0.93, 0.5);
    note("a step of a stroke on the political map", (performance.now() - started) / 21, 120);
    equal([at(0.03, 0.5), at(0.4, 0.5), at(0.4, 0.6)], [0, 1, 0], "painted");
    equal([strength(0.03, 0.5) > 0, strength(0.4, 0.5) > 0], [false, true], "drawn");
    // The line divides the land, so only one side is filled.
    way("area");
    color(blue);
    pointer("pointerdown", 0.47, 0.65);
    await until("the south is filled", () => at(0.47, 0.65) === 2 && !document.querySelector(".busy"));
    equal([at(0.4, 0.5), at(0.47, 0.35), at(0.03, 0.03)], [1, 0, 0], "beside it");
    click("#shaping button", texts.undoStroke);
    click("#shaping button", texts.undoStroke);
    equal(painted(), 0, "points with a color after undoing");
    way("picture");
    pointer("pointerdown", 0.47, 0.65);
    await until("the realm", () => at(0.47, 0.65) === 2 && !document.querySelector(".busy"));
    equal([at(0.47, 0.6), at(0.57, 0.43), at(0.03, 0.03)], [2, 2, 0], "under a name, under a town, on the sea");
    way("brush");
    click("#shaping .colors .eraser");
    pointer("pointerdown", 0.47, 0.65);
    pointer("pointerup", 0.47, 0.65);
    equal(at(0.47, 0.65), 0, "without color again");
    click("#shaping button", texts.shapeDone);
    await until("it is kept", () => map().political[0].colors);
    const kept = now().colors;
    const read = await colorsFromFile(await backend.mapFile(map().political[0].colors!));
    equal([read.palette, read.points.every((p, i) => p === kept.points[i])], [kept.palette, true], "read from its file");

    if (has3d) {
      turnMap();
      await until("the map in 3D", () => document.querySelector(".relief .pin"), 20);
      await until("the colors in 3D", () => state().political && !document.querySelector("#paint-map:disabled"));
      useTool("paint-map");
      await until("the tools", () => document.querySelector("#shaping .colors"));
      color(red);
      const area = relief()!.surface.getBoundingClientRect();
      const middle = { clientX: area.left + area.width / 2, clientY: area.top + area.height / 2 };
      await wait(1000);
      const spot = relief()!.under(middle)!;
      const before = at(spot.u, spot.v);
      for (const kind of ["pointerdown", "pointerup"]) relief()!.surface.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, ...middle }));
      equal([before, at(spot.u, spot.v)], [2, 1], "painted in 3D");
      click("#shaping button", texts.undoStroke);
      equal(at(spot.u, spot.v), 2, "undone in 3D");
      click("#shaping button", texts.shapeDone);
      turnMap();
      await until("the flat map", () => document.querySelector(".political-map"));
    }

    useTool("paint-map");
    await until("the tools", () => document.querySelector("#shaping .colors"));
    click("#shaping button", texts.delete);
    await until("no political map", () => !map().political.length && !document.querySelector(".political-map"));
    click("#map-foot button", texts.undo);
    await until("it is back", () => document.querySelector(".political-map"));
    otherDrawing();
    await until("the picture", () => document.querySelector("img.leaflet-image-layer"));
    click("#layers");
    equal(document.querySelector("#layers + div")!.textContent!.includes(texts.political), false, "no political map over the picture");
    click("#layers");
  });

  await check("a political map kept by version 0.16.0 is read unchanged", async () => {
    const file = Uint8Array.from(atob(FIRST_COLORS), (c) => c.charCodeAt(0)).buffer;
    const { width, height, palette, points } = await colorsFromFile(file);
    equal([width, height, palette], [7, 5, [[181, 72, 58], [1, 2, 255]]], "size and colors");
    equal([...points], Array.from({ length: 35 }, (_, i) => (i * i) % 3), "points");
  });

  await check("a road goes around mountains and lakes, over a river, and never over the sea", async () => {
    const [width, height] = [201, 121];
    const ground = (at: (x: number, y: number) => number, wet: (x: number, y: number) => boolean = () => false): Relief => {
      const each = <T>(of: (x: number, y: number) => T) => Array.from({ length: width * height }, (_, i) => of(i % width, Math.floor(i / width)));
      const { across, down } = cellsOf({ width, height });
      return {
        width,
        height,
        strength: 60,
        heights: Float32Array.from(each(at)),
        lakes: Uint8Array.from(each((x, y) => Number(wet(x, y)))),
        forest: new Uint8Array(across * down),
        trees: new Uint8Array(width * height),
      };
    };
    const [from, to]: [number, number][] = [[0.1, 0.5], [0.9, 0.5]];
    const way = async (relief: Relief, roads: [number, number][][] = [], use = true) => {
      const points = await findWay({ relief, from, to, roads, use });
      return points?.map(([x, y]) => [(x / 1e6) * (width - 1), (y / 1e6) * (height - 1)]);
    };
    /** Where it passes the middle of the map. */
    const middle = (points: number[][]) => {
      const i = points.findIndex(([x]) => x >= 100);
      const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
      return ay + ((by - ay) * (100 - ax)) / (bx - ax || 1);
    };
    const flat = (await way(ground(() => 0.1)))!;
    equal([flat[0], flat.at(-1)], [[20, 60], [180, 60]], "ends");
    if (Math.abs(middle(flat) - 60) > 15) throw new Error("a long way over flat land");
    // A ridge with one pass, a lake, a river from edge to edge, and a sea with one bridge of land.
    const ridge = (await way(ground((x, y) => 0.1 + Math.max(0, 1 - Math.abs(x - 100) / 15) * (Math.abs(y - 95) < 6 ? 0.1 : 0.9))))!;
    if (Math.abs(middle(ridge) - 95) > 8) throw new Error(`the pass is at 95, the road at ${middle(ridge)}`);
    const lake = (x: number, y: number) => Math.hypot(x - 100, (y - 55) * 1.5) < 35;
    const around = (await way(ground(() => 0.1, lake)))!;
    if (Math.abs(middle(around) - 55) < 23) throw new Error("it goes through the lake");
    if (Math.abs(middle((await way(ground(() => 0.1, (x) => Math.abs(x - 100) < 2)))!) - 60) > 25) throw new Error("no bridge");
    const sea = (await way(ground((x, y) => (Math.abs(x - 100) < 20 && Math.abs(y - 20) > 5 ? -0.05 : 0.1))))!;
    for (let i = 1; i < sea.length; i++) {
      for (let part = 0; part <= 1; part += 0.05) {
        const [x, y] = [0, 1].map((n) => sea[i - 1][n] + (sea[i][n] - sea[i - 1][n]) * part);
        if (Math.abs(x - 100) < 19 && Math.abs(y - 20) > 6) throw new Error(`in the sea at ${x}, ${y}`);
      }
    }
    equal(await way(ground((x) => (Math.abs(x - 100) < 20 ? -0.05 : 0.1))), undefined, "a way over the sea");
    // It joins one that is there, and then both are the same line.
    const there: [number, number][] = [[0.1, 0.62], [0.9, 0.62]];
    if (Math.abs(middle((await way(ground(() => 0.1), [there]))!) - 0.62 * 120) > 0.01) throw new Error("it does not use the other road");
    // Unless the user wants that, it goes its own way, also over a river beside a bridge.
    const river = ground(() => 0.1, (x) => Math.abs(x - 100) < 3);
    const bypass: [number, number][] = [[0.1, 0.5], [0.12, 0.8], [0.88, 0.8], [0.9, 0.5]];
    const own = (await way(river, [bypass], false))!;
    const long = own.reduce((sum, [x, y], i) => sum + (i ? Math.hypot(x - own[i - 1][0], y - own[i - 1][1]) : 0), 0);
    if (long > 1.1 * 160) throw new Error(`it goes out of its way: ${long} in place of 160`);
  });

  await check("a road that is bent goes smoothly through its joints", async () => {
    type Spot = [number, number];
    const [a, b]: Spot[] = [[0.1, 0.5], [0.9, 0.5]];
    equal(curve([a, b]), [a, b], "without joints it is straight");
    const joints: Spot[] = [[0.3, 0.2], [0.32, 0.25], [0.7, 0.9]];
    const line = curve([a, ...joints, b]);
    for (const at of [a, ...joints, b]) if (nearest(line, at).away > 1e-9) throw new Error(`it misses ${at}`);
    if (line.some((at) => at.some((n) => !(n > -0.1 && n < 1.1)))) throw new Error("it makes a loop");
    // A way that was found keeps its shape when it gets joints.
    const found: Spot[] = [[0.1, 0.1], [0.3, 0.12], [0.35, 0.3], [0.36, 0.5], [0.6, 0.55], [0.9, 0.2]];
    const now = curve([found[0], ...jointsOf(found), found.at(-1)!]);
    for (const at of now) if (nearest(found, at).away > 0.012) throw new Error(`${at} is ${nearest(found, at).away} away`);
    // Bridges over a river, none over a wide lake or the sea.
    const [width, height] = [200, 100];
    const kinds = Uint8Array.from({ length: width * height }, (_, i) => (Math.abs((i % width) - 50) < 2 ? 2 : Math.abs((i % width) - 100) < 20 ? 2 : Math.abs((i % width) - 150) < 10 ? 1 : 0));
    const { bridges, over } = crossings([a, b], { width, height, kinds });
    equal([bridges.length, [...over]], [1, ["lake", "sea"]], "bridges and water");
    if (Math.abs(bridges[0][0][0] - 0.24) > 0.02) throw new Error(`the bridge begins at ${bridges[0][0][0]}`);
  });

  await check("a road joins two pins that are clicked, and moves, hides and returns with them", async () => {
    const roads = () => state().overview.maps[0].roads;
    const foot = () => document.getElementById("map-foot")!.textContent!;
    const lines = () => document.querySelectorAll(".road-top").length;
    await addPin(0.42, 0.62, "North Gate");
    await addPin(0.6, 0.66, "South Gate");
    await addPin(0.03, 0.05, "Lone Rock");
    const join = (a: string, b: string) => {
      useTool("add-road");
      equal(foot().startsWith(texts.roadFrom), true, "what to click first");
      marker(a).click();
      equal(foot().startsWith(texts.roadTo(a)), true, "what to click next");
      marker(b).click();
    };
    join("North Gate", "South Gate");
    await until("the road", () => roads().length === 1 && lines() === 1 && foot().includes("North Gate – South Gate"), 20);
    equal([roads()[0].from, roads()[0].to], [pinNamed("North Gate")!.id, pinNamed("South Gate")!.id], "its pins");
    if (!document.querySelector(".road-top.marked")) throw new Error("it is not marked");
    equal(dialog("ask").open, false, "no question about a record");
    useTool("add-road");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    equal(document.getElementById("add-road")!.getAttribute("aria-pressed"), "false", "given up");
    // One set of tools at a time.
    useTool("add-road");
    useTool("pin-icons");
    equal(document.getElementById("add-road")!.getAttribute("aria-pressed"), "false", "given up for the icons");
    equal(document.getElementById("shaping")!.hidden, false, "the list of icons");
    useTool("add-road");
    equal(document.getElementById("shaping")!.hidden, true, "the list put away for the road");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));

    join("North Gate", "Lone Rock");
    await until("no way", () => foot() === texts.noWay("North Gate", "Lone Rock") + texts.straightInstead, 20);
    equal(roads().length, 1, "roads");

    document.querySelector(".road-area")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    equal(foot().includes("North Gate – South Gate"), true, "a clicked road");
    click("#map-foot button", texts.rename);
    fill("#ask form input", "The Salt Road");
    submit("#ask form");
    await until("the name", () => roads()[0].label === "The Salt Road" && foot().includes("The Salt Road"));

    const icon = marker("South Gate");
    const spot = icon.getBoundingClientRect();
    const before = roads()[0].points;
    const pointer = (target: EventTarget, kind: string, dx: number) =>
      target.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: spot.left + 8 + dx, clientY: spot.top + 8 }));
    pointer(icon, "mousedown", 0);
    for (const dx of [-5, -20, -30]) {
      pointer(icon, "mousemove", dx);
      await wait(30);
    }
    pointer(icon, "mouseup", -30);
    await until("the road at the new place", () => {
      const [x, y] = roads()[0].points.at(-1)!;
      const pin = pinNamed("South Gate")!;
      return before.at(-1)![0] !== x && pin.x === x && pin.y === y;
    }, 20);

    if (has3d) {
      turnMap();
      await until("the map in 3D", () => document.querySelector(".relief .pin"), 20);
      if (pageShown()) click("#close-page");
      await wait(1200);
      const box = document.querySelector(".relief")!;
      const [a, b] = ["North Gate", "South Gate"].map((name) => relief()!.markers.get(pinNamed(name)!.id)!.element.getBoundingClientRect());
      const clientX = (a.left + b.left) / 2;
      const [high, low] = [Math.min(a.top, b.top) - 60, Math.max(a.bottom, b.bottom) + 140];
      for (let clientY = high; clientY < low && !foot().includes("The Salt Road"); clientY += 5) {
        box.dispatchEvent(new PointerEvent("pointerdown", { button: 2, clientX, clientY }));
        box.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY }));
      }
      equal(foot().includes("The Salt Road"), true, "a click on the road in 3D");
      turnMap();
      await until("the flat map", () => lines() === 1);
    }

    document.querySelector(".road-area")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    click("#map-foot button", texts.removeRoad);
    await until("no road", () => !roads().length && !lines());
    click("#map-foot button", texts.undo);
    await until("it is back", () => roads().length === 1 && lines() === 1);
    for (const name of ["North Gate", "South Gate", "Lone Rock"]) await backend.removePin(pinNamed(name)!.id);
    await openWorld(state().worlds.find((w) => w.name === "Sample World")!.id);
    await until("the road has gone with its pins", () => !pinNamed("North Gate") && !roads().length && !lines());
  });

  await check("a road is made straight and bent by hand, and keeps its shape", async () => {
    const roads = () => state().overview.maps[0].roads;
    const foot = () => document.getElementById("map-foot")!;
    const has = (text: string) => [...foot().querySelectorAll("button")].some((b) => b.textContent === text);
    const handles = (kind: string) => [...document.querySelectorAll<HTMLElement>(`.road-joint${kind}`)];
    const [joints, betweens] = [() => handles(":not(.between)"), () => handles(".between")];
    await addPin(0.3, 0.4, "West Tower");
    await addPin(0.6, 0.4, "East Tower");
    useTool("add-road");
    click(".road-kind button", texts.straightRoad);
    equal(document.querySelector<HTMLElement>(".road-use")!.hidden, true, "a straight road uses no other");
    marker("West Tower").click();
    equal(document.querySelector(".road-kind [aria-pressed=true]")!.textContent, texts.straightRoad, "still straight");
    marker("East Tower").click();
    await until("the straight road", () => roads().length === 1 && betweens().length === 1, 20);
    equal([roads()[0].points.length, roads()[0].joints, joints().length], [2, [], 0], "a straight line");
    equal(has(texts.undo) || has(texts.straighten), false, "nothing to undo yet");

    const drag = async (handle: HTMLElement, dx: number, dy: number, in3d = false) => {
      const box = handle.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const point = (kind: string, part: number) => {
        const where = { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x + dx * part, clientY: y + dy * part };
        handle.dispatchEvent(in3d ? new PointerEvent(kind.replace("mouse", "pointer"), { ...where, pointerId: 1 }) : new MouseEvent(kind, where));
      };
      point("mousedown", 0);
      for (const part of [0.2, 0.6, 1]) {
        point("mousemove", part);
        await wait(30);
      }
      point("mouseup", 1);
    };
    await drag(betweens()[0], 0, 60);
    await until("the first joint", () => roads()[0].joints?.length === 1 && joints().length === 1 && betweens().length === 2);
    const [x, y] = roads()[0].joints![0];
    const at = pinNamed("West Tower")!;
    if (!(y > at.y + 10_000)) throw new Error("it was not bent downwards");
    if (!roads()[0].points.some((p) => p[0] === x && p[1] === y) || roads()[0].points.length < 10) throw new Error("no curve through the joint");

    // A click on the open road adds one, and the road keeps its shape.
    const area = document.querySelector(".road-area")!;
    const spot = betweens()[0].getBoundingClientRect();
    area.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: spot.left + 13, clientY: spot.top + 13 }));
    await until("the second joint", () => roads()[0].joints?.length === 2 && joints().length === 2);
    joints()[0].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    await until("one is removed", () => roads()[0].joints?.length === 1 && joints().length === 1);
    click("#map-foot button", texts.undo);
    await until("it is back", () => roads()[0].joints?.length === 2);
    joints()[1].click();
    click("#map-foot button", texts.removeJoint);
    await until("the chosen one is removed", () => roads()[0].joints?.length === 1 && joints().length === 1);
    click("#map-foot button", texts.straighten);
    await until("it is straight", () => roads()[0].joints?.length === 0 && !joints().length);
    click("#map-foot button", texts.undo);
    await until("it is bent again", () => roads()[0].joints?.length === 1 && joints().length === 1);

    // A pin that moves takes only its end along.
    const kept = roads()[0].joints;
    await drag(marker("East Tower"), 0, -30);
    await until("the pin at its new place", () => pinNamed("East Tower")!.y < at.y - 5_000);
    await wait(300);
    equal(roads()[0].joints, kept, "the joints");

    if (has3d) {
      turnMap();
      await until("the map in 3D", () => document.querySelector(".relief .pin"), 20);
      if (pageShown()) click("#close-page");
      await wait(1200);
      equal(handles("").length, 0, "handles of a road that is not open");
      const box = document.querySelector(".relief")!;
      const [a, b] = ["West Tower", "East Tower"].map((name) => relief()!.markers.get(pinNamed(name)!.id)!.element.getBoundingClientRect());
      const clientX = (a.left + b.left) / 2;
      const [high, low] = [Math.min(a.top, b.top) - 60, Math.max(a.bottom, b.bottom) + 240];
      for (let clientY = high; clientY < low && !joints().length; clientY += 5) {
        box.dispatchEvent(new PointerEvent("pointerdown", { button: 2, clientX, clientY }));
        box.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX, clientY }));
      }
      await until("its joints in 3D", () => joints().length === 1 && betweens().length === 2 && joints()[0].style.transform);
      const before = roads()[0].joints![0];
      await drag(joints()[0], 30, -20, true);
      await until("it is bent in 3D", () => roads()[0].joints![0][0] > before[0] && roads()[0].joints!.length === 1);
      click("#map-foot button", texts.undo);
      await until("undone in 3D", () => String(roads()[0].joints![0]) === String(before));
      turnMap();
      await until("the flat map", () => document.querySelector(".road-area"));
    }
    document.querySelector(".road-area")!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    click("#map-foot button", texts.findWayAgain);
    await until("the way over the land", () => roads()[0].joints === null && has(texts.undo), 20);
    for (const name of ["West Tower", "East Tower"]) await backend.removePin(pinNamed(name)!.id);
    await openWorld(state().worlds.find((w) => w.name === "Sample World")!.id);
    await until("the road has gone with its pins", () => !pinNamed("West Tower") && !roads().length);
  });

  await check("a network does not go far around over hills", async () => {
    type Spot = [number, number];
    // Hills and lakes everywhere: a road that is there is easier ground, but no reason to go far around.
    let seed = 1013616960;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const [wide, deep] = [561, 361];
    const hills = Array.from({ length: 26 }, () => [random() * wide, random() * deep, 12 + random() * 45, random() < 0.65 ? 0.3 + random() * 1.1 : -0.35 - random() * 0.3]);
    const cells = cellsOf({ width: wide, height: deep });
    const rough: Relief = { width: wide, height: deep, strength: 60, heights: new Float32Array(wide * deep), lakes: new Uint8Array(wide * deep), forest: new Uint8Array(cells.across * cells.down), trees: new Uint8Array(wide * deep) };
    for (const i of rough.forest.keys()) rough.forest[i] = random() < 0.2 ? 1 : 0;
    for (const i of rough.heights.keys()) rough.heights[i] = hills.reduce((sum, [x, y, size, high]) => sum + high * Math.exp(-(((i % wide) - x) ** 2 + (Math.floor(i / wide) - y) ** 2) / size ** 2), 0.15);
    for (let n = 0; n < 6; n++) {
      const [x, y, size] = [random() * wide, random() * deep, 5 + random() * 9];
      for (const i of rough.lakes.keys()) if (Math.hypot((i % wide) - x, Math.floor(i / wide) - y) < size) rough.lakes[i] = 1;
    }
    const homes: Spot[] = [];
    while (homes.length < 26) {
      const [x, y] = [random() * (wide - 1), random() * (deep - 1)];
      const i = Math.round(y) * wide + Math.round(x);
      if (rough.heights[i] > 0.05 && rough.heights[i] < 0.8 && !rough.lakes[i] && homes.every(([u, v]) => Math.hypot(u - x, v - y) > 18)) homes.push([x, y]);
    }
    const bare = new Land(rough);
    for (const [much, most] of [["many", 1.7], ["normal", 2.2]] as const) {
      const found = await findNet({ relief: rough, places: homes.map(([x, y]) => ({ at: [x / (wide - 1), y / (deep - 1)], country: 0 })), roads: [], much }, () => {}).net;
      const paved = pavedBy(found.found.map(({ way }) => way.map(([x, y]): Spot => [(x / 1e6) * (wide - 1), (y / 1e6) * (deep - 1)])), wide, deep);
      const along = new Along(paved, wide);
      const on = homes.map((p) => nearestPoint(p, 2, wide, deep, (i) => !!paved[i]));
      homes.forEach((one, a) =>
        homes.slice(0, a).forEach((other, b) => {
          if (Math.hypot(one[0] - other[0], one[1] - other[1]) > 190) return;
          const way = bare.way(one, other);
          const times = way ? along.length(on[a], on[b]) / lengthOf(way, 1) : 0;
          if (times > most) throw new Error(`over hills the way is ${times.toFixed(2)} times as long with ${much} roads`);
        }),
      );
    }
  });

  await check("a network joins all places that can be reached, and nothing twice", async () => {
    const [width, height] = [401, 241];
    type Spot = [number, number];
    const ground = (at: (x: number, y: number) => number): Relief => {
      const { across, down } = cellsOf({ width, height });
      const heights = Float32Array.from({ length: width * height }, (_, i) => at(i % width, Math.floor(i / width)));
      return { width, height, strength: 60, heights, lakes: new Uint8Array(width * height), forest: new Uint8Array(across * down), trees: new Uint8Array(width * height) };
    };
    const land = ground(() => 0.1);
    const spots = (columns: number, rows: number) =>
      Array.from({ length: columns * rows }, (_, i): Spot => [0.06 + (0.88 * (i % columns)) / (columns - 1) + 0.013 * ((i * 7) % 3), 0.08 + (0.8 * Math.floor(i / columns)) / (rows - 1) + 0.011 * ((i * 5) % 4)]);
    const places = (at: Spot[], country = (_: Spot) => 0) => at.map((p) => ({ at: p, country: country(p) }));
    const net = (asked: Partial<Parameters<typeof findNet>[0]> & Pick<Parameters<typeof findNet>[0], "places">) =>
      findNet({ relief: land, roads: [], much: "normal", ...asked }, () => {}).net;
    const lines = (found: Net) => found.found.map(({ way }) => way.map(([x, y]): Spot => [x / 1e6, y / 1e6]));

    const twelve = spots(4, 3);
    const few = await net({ places: places(twelve), much: "few" });
    equal([few.found.length, few.groups.map((g) => g.length)], [11, [12]], "the least that joins them");
    for (const { from, to, way } of few.found) {
      equal([way[0], way.at(-1)], [twelve[from], twelve[to]].map((p) => p.map((n) => Math.round(n * 1e6))), "the ends of a road");
    }
    const many = await net({ places: places(twelve), much: "many" });
    if (many.found.length <= few.found.length) throw new Error("many roads are not more than few");
    // Nobody has to go far around, also between two that are no neighbors.
    const around = (found: Net, at: Spot[]) => {
      const points = at.map(([x, y]): Spot => [x * (width - 1), y * (height - 1)]);
      const paved = pavedBy(lines(found).map((line) => line.map(([x, y]): Spot => [x * (width - 1), y * (height - 1)])), width, height);
      const on = points.map((p) => nearestPoint(p, 2, width, height, (i) => !!paved[i]));
      const along = new Along(paved, width);
      return Math.max(...points.flatMap(([ax, ay], a) => along.lengths(on[a], on.slice(0, a)).map((long, b) => long / Math.hypot(ax - points[b][0], ay - points[b][1]))));
    };
    const bay: Spot[] = [[0.2, 0.3], [0.2, 0.45], [0.27, 0.62], [0.4, 0.7], [0.53, 0.62], [0.6, 0.45], [0.6, 0.28], [0.32, 0.22], [0.75, 0.2], [0.8, 0.5]];
    for (const at of [twelve, bay]) {
      const [most, usual] = [around(await net({ places: places(at), much: "many" }), at), around(await net({ places: places(at) }), at)];
      if (most > 1.7 || usual > 2.4) throw new Error(`the way around is ${most.toFixed(2)} times as long with many roads, ${usual.toFixed(2)} times usually`);
    }
    // What is there is used: the same again needs nothing, and a gap is closed.
    for (const much of ["few", "many"] as const) {
      const before = much === "few" ? few : many;
      equal((await net({ places: places(twelve), much, roads: lines(before) })).found.length, 0, `again, with ${much}`);
    }
    const gap = await net({ places: places(twelve), much: "few", roads: lines(few).slice(1) });
    equal([gap.found.length, gap.groups.length], [1, 1], "one road is missing");
    // A place between two others that a road passes already.
    const passed = await net({ places: places([[0.2, 0.5], [0.5, 0.5], [0.8, 0.5]]), roads: [[[0.2, 0.5], [0.8, 0.5]]] });
    equal([passed.found.length, passed.groups.length], [0, 1], "a place on a road");

    // Two islands and a rock.
    const sea = ground((x, y) => (Math.abs(x - 200) < 12 || (x > 378 && y > 226) ? (x > 392 && y > 234 ? 0.1 : -0.05) : 0.1));
    const islands = await net({ relief: sea, places: places([...twelve, [0.99, 0.99]]) });
    equal(islands.groups.map((g) => g.length), [6, 6, 1], "networks on two islands");
    equal(islands.groups[2], [12], "the place on the rock");
    // Near by the straight line, but behind mountains.
    const wall = ground((x, y) => (Math.abs(y - 120) < 9 && x > 30 ? 1.4 : 0.1));
    const behind = await net({ relief: wall, much: "few", places: places([[0.5, 0.42], [0.5, 0.58], [0.3, 0.42], [0.1, 0.42], [0.3, 0.58], [0.1, 0.58]]) });
    equal(behind.found.some(({ from, to }) => from + to === 1), false, "a road over the mountains");
    equal(behind.groups.length, 1, "networks around the mountains");

    // Two countries, with a gap in the paint that a river left.
    const points = Uint8Array.from({ length: 200 * 120 }, (_, i) => (Math.abs((i % 200) - 60) < 2 ? 0 : i % 200 < 100 ? 1 : 2));
    const colors = { width: 200, height: 120, points };
    const country = ([u]: Spot) => (u < 0.5 ? 1 : 2);
    const closed = await net({ places: places(twelve, country), colors });
    equal(closed.groups.map((g) => g.length), [6, 6], "networks in two countries");
    for (const line of lines(closed)) equal(new Set(line.map(country)).size, 1, "countries of a road");

    // On a map of the usual size it takes a moment.
    const [large, wide] = [769, 513];
    const { across, down } = cellsOf({ width: large, height: wide });
    const hills = Float32Array.from({ length: large * wide }, (_, i) => 0.3 + 0.28 * Math.sin((i % large) / 23) * Math.cos(Math.floor(i / large) / 19));
    const relief = { width: large, height: wide, strength: 60, heights: hills, lakes: new Uint8Array(large * wide), forest: new Uint8Array(across * down), trees: new Uint8Array(large * wide) };
    const started = performance.now();
    let steps = 0;
    const hundred = await findNet({ relief, places: places(spots(12, 10)), roads: [], much: "many" }, () => steps++).net;
    note("a network of roads between 120 places", performance.now() - started, 15_000);
    equal([hundred.groups.length, steps > 100], [1, true], "networks, and progress");
  });

  await check("a network of roads is drafted, changed, added and undone, by kind and by color", async () => {
    const map = () => state().overview.maps[0];
    const lines = () => document.querySelectorAll(".road-top:not(.draft)").length;
    const drafts = () => document.querySelectorAll(".road-top.draft").length;
    const panel = () => document.getElementById("shaping")!;
    const chosen = () => panel().querySelector("[role=status]")!.textContent!;
    const tick = (text: string) => click("#shaping .check", text);
    const open = async () => {
      useTool("automize");
      await until("the panel", () => panel().querySelector(".kinds-of-pins"));
    };
    const automize = async () => {
      click("#shaping button", texts.automize);
      await until("the draft", () => panel().textContent!.includes(texts.draftHelp) || panel().textContent!.includes(texts.noRoadsNeeded), 25);
    };
    const add = async () => {
      panel().querySelector<HTMLElement>(".actions .main")!.click();
      await until("the panel is put away", () => panel().hidden);
    };
    const undo = () => click("#map-foot button", texts.undo);
    const known = new Set(pins().map((p) => p.id));
    const places: [string, number, number][] = [["Ashford", 0.36, 0.62], ["Birchford", 0.44, 0.7], ["Coldford", 0.56, 0.68], ["Dunford", 0.62, 0.55]];
    for (const [name, u, v] of places) await addPin(u, v, name);
    await addPin(0.03, 0.05, "Far Rock");
    for (const p of pins().filter((p) => !known.has(p.id))) await backend.changePin(p.id, { title: null, note: "", icon: "oasis", color: "", from_zoom: 0, size: 100 });
    const world = state().worlds.find((w) => w.name === "Sample World")!.id;
    const again = () => openWorld(world);
    await again();
    const before = lines();

    await open();
    equal(document.getElementById("automize")!.getAttribute("aria-pressed"), "true", "the button");
    tick(texts.signs.oasis);
    equal(chosen(), texts.automizePlaces(5), "chosen by their kind");
    // A single pin is taken away, and comes back.
    marker("Far Rock").click();
    equal([chosen(), dialog("ask").open], [texts.automizePlaces(4), false], "without one");
    marker("Far Rock").click();
    equal([chosen(), document.querySelectorAll(".pin.marked").length], [texts.automizePlaces(5), 5], "with it again");
    click("#shaping button", texts.howManyRoads.few);
    await automize();
    equal([drafts(), lines(), map().roads.length], [3, before, before], "only a draft");
    equal(panel().textContent!.includes(texts.notReached(["Far Rock"], false)), true, "the place that no road reaches");
    // One is left out by a click on the map.
    const areas = document.querySelectorAll(".road-area");
    areas[areas.length - 1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    equal([document.querySelectorAll(".road-top.draft.left").length, panel().querySelectorAll(".drafted input:checked").length], [1, 2], "left out");
    await add();
    await until("two roads", () => map().roads.length === before + 2 && lines() === before + 2 && !drafts());
    equal(map().roads.filter((r) => r.automatic).length, 2, "automatic roads");
    undo();
    await until("undone", () => map().roads.length === before && lines() === before);

    // The next time only what is missing comes, and nothing is asked for what is there.
    await open();
    await automize();
    await add();
    await until("three roads", () => map().roads.length === before + 3);
    await open();
    await automize();
    equal([drafts(), panel().textContent!.includes(texts.noRoadsNeeded)], [0, true], "nothing twice");
    click("#shaping button", texts.cancel);
    equal(panel().hidden, true, "put away");

    // A road with a name is the user's own. Of the others, the same ones take a new way.
    const [named, ...others] = map().roads.filter((r) => r.automatic);
    await backend.renameRoad(named.id, "The Old Way");
    await backend.setOpen(others[0].id, true);
    await again();
    equal(map().roads.filter((r) => r.automatic).length, 2, "without the named one");
    await open();
    click("#shaping button", texts.redrawRoads);
    await automize();
    equal(panel().textContent!.includes(texts.roadsReplaced(2)), true, "what it replaces");
    equal([lines(), drafts()], [before + 1, 2], "the named one stays");
    await add();
    await until("drawn again", () => map().roads.length === before + 3 && !drafts());
    equal(map().roads.some((r) => r.id === others[0].id && r.open), true, "the same road, still open to players");

    // By color: blue in the west, red in the east.
    const [file, id] = [map().political[0].colors!, map().political[0].id];
    const painted = await colorsFromFile(await backend.mapFile(file));
    const middle = 0.5 * painted.width;
    const halves = { ...painted, palette: [[63, 99, 168], [181, 72, 58]] as Color[], points: painted.points.map((_, i) => (i % painted.width < middle ? 1 : 2)) };
    await backend.saveColors(id, await colorsToFile(halves));
    await backend.changeRoads(map().id, { remove: map().roads.map((r) => r.id) });
    await again();
    await until("no roads", () => !lines());
    await open();
    const where = panel().querySelector("select")!;
    where.value = id;
    where.dispatchEvent(new Event("change"));
    await until("the colors", () => panel().querySelectorAll(".colors button").length === 2);
    click(`#shaping .colors [aria-label="${texts.realmColors["#3f63a8"]}"]`);
    equal(chosen(), texts.automizePlaces(3), "on blue land, and the rock beside it");
    marker("Far Rock").click();
    await automize();
    equal(panel().querySelector(".drafted")!.textContent, "Ashford – Birchford", "the road in the west");
    click("#shaping button", texts.changeChoice);
    equal(drafts(), 0, "no draft while choosing");
    click(`#shaping .colors [aria-label="${texts.realmColors["#b5483a"]}"]`);
    await automize();
    equal([drafts(), panel().textContent!.includes(texts.severalNets(2, true))], [2, true], "one in each country");
    click("#shaping button", texts.changeChoice);
    tick(texts.crossBorders);
    await automize();
    equal(drafts(), 3, "over the border");

    if (has3d) {
      // It works in 3D too.
      click("#shaping button", texts.cancel);
      turnMap();
      await until("the map in 3D", () => document.querySelector(".relief .pin"), 20);
      await open();
      equal(chosen(), texts.automizePlaces(5), "still the same kind");
      await automize();
      await add();
      await until("the roads", () => map().roads.length === 3);
      undo();
      await until("undone in 3D", () => !map().roads.length);
      turnMap();
      await until("the flat map", () => document.querySelector("img.leaflet-image-layer"));
    } else click("#shaping button", texts.cancel);

    // Everything as it was for what comes next.
    await backend.saveColors(id, await colorsToFile(painted));
    for (const p of pins().filter((p) => !known.has(p.id))) await backend.removePin(p.id);
    await again();
    await until("the pins are gone", () => !pinNamed("Far Rock") && !lines());
  });

  await check("ways are measured in the air, on roads, over land and by sea, and take their time", async () => {
    const [width, height] = [201, 101];
    const ground = (at: (x: number, y: number) => number, wet: (x: number, y: number) => boolean = () => false): Relief => {
      const each = <T>(of: (x: number, y: number) => T) => Array.from({ length: width * height }, (_, i) => of(i % width, Math.floor(i / width)));
      const { across, down } = cellsOf({ width, height });
      const [heights, lakes] = [Float32Array.from(each(at)), Uint8Array.from(each((x, y) => Number(wet(x, y))))];
      return { width, height, strength: 60, heights, lakes, forest: new Uint8Array(across * down), trees: new Uint8Array(width * height) };
    };
    const size: [number, number] = [400, 200];
    const [from, to]: [number, number][] = [[0.1, 0.3], [0.9, 0.7]];
    const miles = (found: Measured) => Object.fromEntries(Object.entries(found).map(([way, there]) => [way, there && milesOf(there)]));
    const near = (what: string, actual: number | undefined, expected: number, part = 0.01) => {
      if (!(Math.abs((actual ?? NaN) - expected) <= expected * part)) throw new Error(`${what}: expected ${expected} miles, got ${actual}`);
    };
    const straight = Math.hypot(320, 80);

    // Over an empty plain it is as far as through the air, in every direction.
    const plain = await measure({ relief: ground(() => 0.1), from, to, roads: [], size });
    near("flying", miles(plain).air, straight, 1e-6);
    near("over the plain", miles(plain).land, straight);
    equal([plain.roads, plain.sea], [undefined, undefined], "without roads and sea");
    // A map that is drawn narrower than the land is.
    near("wide land", miles(await measure({ relief: ground(() => 0.1), from, to, roads: [], size: [4000, 200] })).land, Math.hypot(3200, 80));

    // One road goes a long way around, and another begins in the middle of it.
    const bend: [number, number][] = [from, [0.1, 0.9], [0.9, 0.9], to];
    const branch: [number, number][] = [[0.5, 0.9], [0.5, 0.5]];
    const paved = await measure({ relief: ground(() => 0.1), from, to, roads: [bend, branch], size });
    near("the road", miles(paved).roads, 120 + 320 + 40);
    equal(paved.roads!.miles.road, milesOf(paved.roads!), "only road");
    near("beside the road", miles(paved).land, straight);
    if (milesOf(paved.both!) > milesOf(paved.roads!)) throw new Error("with open land it is longer than on roads alone");
    const turn = await measure({ relief: ground(() => 0.1), from, to: [0.5, 0.5], roads: [bend, branch], size });
    near("the road that branches off", miles(turn).roads, 120 + 160 + 80);
    equal((await measure({ relief: ground(() => 0.1), from, to: [0.5, 0.2], roads: [bend, branch], size })).roads, undefined, "a place without a road");
    // A straight road through mountains is better than none.
    const pass = await measure({ relief: ground(() => 0.8), from, to, roads: [[from, to]], size });
    near("the road through the mountains", pass.both!.miles.road, straight, 0.02);
    near("mountains beside it", pass.land!.miles.mountain, straight, 0.02);
    equal(daysOf(pass.land!, "foot") > daysOf(pass.both!, "foot") * 1.25, true, "mountains take longer");

    // A road that slants over the water to a harbour.
    const shore = ground((x) => (x < 100 ? 0.1 : -0.05));
    const pier = await measure({ relief: shore, from: [0.3, 0.2], to: [0.7, 0.9], roads: [[[0.3, 0.2], [0.7, 0.9]]], size });
    near("only on the slanting road", miles(pier).roads, Math.hypot(160, 140));
    near("on the slanting road and over land", miles(pier).both, Math.hypot(160, 140));
    // Without it nobody walks there.
    equal((await measure({ relief: shore, from: [0.3, 0.2], to: [0.7, 0.9], roads: [], size })).both, undefined, "no road over the water");

    // An island in the west and one in the east, and a peninsula between them.
    const islands = ground((x, y) => (x < 40 || x > 160 || (Math.abs(x - 100) < 10 && y < 80) ? 0.1 : -0.05));
    const crossing = await measure({ relief: islands, from: [0.18, 0.5], to: [0.82, 0.5], roads: [], size });
    equal([crossing.land, crossing.both, crossing.roads], [undefined, undefined, undefined], "over the sea on foot");
    // Around the peninsula: 32 miles wide, and its end is 60 miles further south.
    near("around the peninsula", miles(crossing).sea, 2 * Math.hypot(108, 60) + 40, 0.03);
    equal((await measure({ relief: islands, from: [0.02, 0.5], to: [0.82, 0.5], roads: [], size })).sea, undefined, "a ship from inland");

    equal([1, 12.34, 1234.4].map(distanceInWords), ["1 mile (1.6 km)", "12.3 miles (19.9 km)", "1,234 miles (1,987 km)"], "miles and kilometres");
    await withSetting("distances", "miles", async () => equal([distanceInWords(1), sizeInWords([10, 20])], ["1 mile", "10 × 20 miles"], "only miles"));
    await withSetting("distances", "km", async () => equal([distanceInWords(1), sizeInWords([10, 20])], ["1.6 km", "16.1 × 32.2 km"], "only kilometres"));
    equal(sizeInWords([1200, 800.5]), "1,200 × 801 miles (1,931 × 1,288 km)", "the size");
    const foot = paceOf("foot");
    equal([0.01, 0.05, 0.14, 0.5, 1, 2.4, 12.3, 435.2, 1234.5].map((days) => timeInWords(days, foot)), ["5 minutes", "25 minutes", "1 hour", "4 hours", "1 day", "2½ days", "12 days", "435 days (14½ months)", "1,235 days (3½ years)"], "times");
    // A road of 24 miles is a day, and the mountains behind it take their time.
    const mixed: Found = {
      line: [[0, 0], [1, 1]],
      miles: { road: 24, open: 0, forest: 0, mountain: 24, water: 0 },
      legs: [{ to: [0.5, 0], ground: "road", miles: 24 }, { to: [0.5, 1], ground: "mountain", miles: 24 }],
    };
    equal([0, 0.5, 1, 2, 99].map((days) => placeAfter(mixed, "foot", days)), [[0, 0], [0.25, 0], [0.5, 0], [0.5, 0.5], [0.5, 1]], "how far some days lead");
    for (const [way, there] of Object.entries(paved)) {
      if (there) near(`the pieces of the way: ${way}`, there.legs.reduce((sum, leg) => sum + leg.miles, 0), milesOf(there), 1e-6);
    }
    near("a day on foot", 24 / daysOf({ miles: { road: 24, open: 0, forest: 0, mountain: 0, water: 0 } }, "foot"), 24);
  });

  await check("two places on the map are measured, after its size was told", async () => {
    const panel = () => document.getElementById("measured")!;
    const text = () => panel().textContent!;
    const row = (way: string) => panel().querySelector<HTMLButtonElement>(`[data-way="${way}"]`)!;
    const pressed = () => document.getElementById("measure")!.getAttribute("aria-pressed");
    const line = () => document.querySelector(".measured-line")?.getAttribute("d") ?? "";
    await addPin(0.4, 0.6, "West Mill");
    await addPin(0.6, 0.6, "East Mill");
    const [west, east] = ["West Mill", "East Mill"].map((name) => pinNamed(name)!);
    await backend.addRoad(state().overview.maps[0].id, west.id, east.id, [[west.x, west.y], [500_000, 500_000], [east.x, east.y]]);
    await openWorld(state().worlds.find((w) => w.name === "Sample World")!.id);
    await until("the road", () => document.querySelector(".road-top"));
    if (pageShown()) click("#close-page");

    click("#measure");
    equal(dialog("ask").open, true, "asks for the size first");
    const [wide, high] = document.querySelectorAll<HTMLInputElement>(".map-size input");
    wide.value = "1200";
    wide.dispatchEvent(new Event("input", { bubbles: true }));
    equal(high.value, "800", "the height follows from the picture");
    high.value = "900.5";
    high.dispatchEvent(new Event("input", { bubbles: true }));
    equal([wide.value, high.value], ["1200", "900.5"], "both can be written");
    submit("#ask form");
    await until("what to click", () => text().includes(texts.measureFrom));
    equal(state().overview.maps[0].size, [1_200_000, 900_500], "the size is kept");
    marker("West Mill").click();
    equal([text().includes(texts.measureTo), pageShown()], [true, false], "the first place, and no page");
    marker("East Mill").click();
    await until("the ways", () => row("air") && line(), 20);
    equal(text().includes("West Mill → East Mill"), true, "both names");
    // A pin stands on a whole point of the window, so it is not exactly where it was put.
    const isAbout = (way: string, miles: number) => {
      const told = Number(row(way).textContent!.match(/(\d+) miles \(\d+ km\)/)?.[1]);
      equal(Math.abs(told - miles) <= 3, true, `${way}: ${row(way).textContent}`);
    };
    isAbout("air", 240);
    // Half of it is 120 miles east and 90 north.
    isAbout("roads", 300);
    equal(row("sea").disabled && row("sea").textContent!.includes(texts.noSeaBetween), true, "no ship");
    const before = line();
    row("roads").click();
    equal([row("roads").getAttribute("aria-pressed"), text().includes(texts.travellers.caravan)], ["true", true], "the chosen way");
    await until("its line", () => line() !== before);
    row("air").click();
    equal([text().includes(texts.travellers.mount), text().includes(texts.travellers.caravan)], [true, false], "who flies");

    // Any place will do, and one that is no pin asks for no name.
    const box = document.querySelector(".leaflet-image-layer")!.getBoundingClientRect();
    const at = (x: number, y: number) => ({ clientX: box.left + box.width * x, clientY: box.top + box.height * y, bubbles: true, cancelable: true });
    const press = (x: number, y: number) => {
      const target = document.getElementById("map")!;
      for (const kind of ["mousedown", "mouseup", "click"]) target.dispatchEvent(new MouseEvent(kind, at(x, y)));
    };
    press(0.5, 0.4);
    await until("it begins anew", () => text().includes(texts.measureTo) && text().includes(texts.somewhere));
    document.getElementById("map")!.dispatchEvent(new MouseEvent("dblclick", at(0.5, 0.4)));
    equal(dialog("ask").open, false, "no new pin meanwhile");
    marker("West Mill").click();
    await until("the ways again", () => row("air"), 20);
    if (has3d) {
      turnMap();
      await until("both places in 3D", () => document.querySelectorAll(".relief .measured-end").length === 2 && row("air"), 20);
      turnMap();
      await until("the flat map", () => document.querySelectorAll(".leaflet-marker-icon.measured-end").length === 2 && row("air"), 20);
    }

    // One set of tools at a time.
    useTool("pin-icons");
    equal([panel().hidden, pressed(), line()], [true, "false", ""], "put away for the icons");
    click("#measure");
    equal([document.getElementById("shaping")!.hidden, panel().hidden], [true, false], "the icons put away");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    equal([panel().hidden, pressed()], [true, "false"], "ended with Escape");
    for (const name of ["West Mill", "East Mill"]) await backend.removePin(pinNamed(name)!.id);
    await openWorld(state().worlds.find((w) => w.name === "Sample World")!.id);
  });

  const button3d = () => turnMap();
  const isClean = () => !!relief()?.clean;
  /** The panel "Environment", which shows the map in 3D first. */
  const openEnvironment = async (tab: string) => {
    if (!document.querySelector("#shaping .looks")) useTool("environment");
    await until("the panel Environment", () => document.querySelector("#shaping .looks"), 20);
    click(`#shaping [data-tab="${tab}"]`);
  };
  const pinIn3d = (label: string) => relief()!.markers.get(pinNamed(label)!.id)!.element;
  await check("without 3D graphics a map stays flat, and says so", async () => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, more?: unknown) {
      return kind.startsWith("webgl") ? null : Reflect.apply(getContext, this, [kind, more]);
    } as typeof getContext;
    try {
      button3d();
      await until("the message", () => document.getElementById("map-foot")!.textContent === texts.no3d);
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
    }
    await until("the flat map", () => document.querySelector(".leaflet-image-layer"));
    equal(document.querySelector('#map-3d [aria-pressed="true"]')!.textContent, texts.show2d, "what is shown");
  });

  await check("heights kept by version 0.12.0 are read unchanged, and new ones with lakes and forest", async () => {
    const [width, height] = [17, 9];
    const known: Relief = {
      width,
      height,
      strength: 60,
      heights: new Float32Array(width * height),
      lakes: Uint8Array.from({ length: width * height }, (_, i) => Number(i % 5 === 0)),
      forest: Uint8Array.from({ length: cellsOf({ width, height }).across * cellsOf({ width, height }).down }, (_, i) => i % 2),
      trees: new Uint8Array(width * height),
    };
    const file = Uint8Array.from(atob(FIRST_RELIEF), (c) => c.charCodeAt(0)).buffer;
    const same = (a: Relief, what: string) => {
      equal([a.width, a.height, a.strength], [width, height, 85], what);
      a.heights.forEach((h, i) => {
        if (Math.abs(h - (((i * i * 7) % 60) / 40 - 0.1)) > 0.0002) throw new Error(`${what}: point ${i} is ${h}`);
      });
      equal([...a.lakes, ...a.forest, ...a.trees], [...known.lakes, ...known.forest, ...known.trees], `${what}: lakes and forest`);
    };
    const old = await fromFile(file, async () => known);
    same(old, "from 0.12.0");
    const never = () => Promise.reject(new Error("nothing should be estimated"));
    same(await fromFile(await toFile(old), never), "kept again");
    const second = Uint8Array.from(atob(SECOND_RELIEF), (c) => c.charCodeAt(0)).buffer;
    same(await fromFile(second, never), "from 0.13.0 to 0.49.0");
    // What was planted automatically and what stays free are told apart since 0.50.0.
    const forest = known.forest.map((_, i) => [BARE, WOODS, PLANTED, SPARED, PARTLY][i % 5]);
    const third = await fromFile(Uint8Array.from(atob(THIRD_RELIEF), (c) => c.charCodeAt(0)).buffer, never);
    equal([...third.forest], [WOODS, PLANTED], "the cells from 0.50.0 to 0.62.0");
    same({ ...third, forest: known.forest }, "from 0.50.0 to 0.62.0");
    // Since 0.63.0 trees are planted and cleared inside of cells.
    const trees = known.trees.map((_, i) => [AS_CELL, CLEARED, GROWN][i % 3]);
    const now = await fromFile(await toFile({ ...old, forest, trees }), never);
    equal([[...now.forest], [...now.trees]], [[...forest], [...trees]], "every kind of cell and point");
    const newer = new Uint8Array(await toFile(old));
    newer[3]++;
    const refused = await fromFile(newer.buffer, never).then(() => false, () => true);
    equal(refused, true, "a file of a later version is not misread");
  });

  await check("the forest brush changes the points in its circle and nothing else", async () => {
    const [width, height] = [81, 65];
    const { across, down } = cellsOf({ width, height });
    const heights = Float32Array.from({ length: width * height }, (_, i) => (i % width < 16 ? -0.1 : 0.1));
    const relief: Relief = { width, height, strength: 60, heights, lakes: new Uint8Array(width * height), forest: new Uint8Array(across * down), trees: new Uint8Array(width * height) };
    const wood = () => Array.from(heights, (_, i) => woodAt(relief, i));
    const at = (x: number, y: number) => ({ u: x / (width - 1), v: y / (height - 1) });
    const inside = (i: number, x: number, y: number, radius: number) => Math.hypot((i % width) - x, Math.floor(i / width) - y) <= radius;
    const brush = (x: number, y: number, radius: number, plant: boolean) => {
      const before = wood();
      brushForest(relief, at(x, y), at(x, y), radius, plant);
      const wrong = wood().findIndex((has, i) => has !== (inside(i, x, y, radius) && (!plant || i % width >= 16) ? plant : before[i]));
      equal(wrong, -1, `a point after ${plant ? "planting" : "clearing"} at ${x}, ${y}`);
    };
    brush(40, 32, 2, true);
    equal(relief.forest.filter((c) => c === PARTLY).length > 0, true, "cells that are partly forest");
    brush(40, 32, 1, false);
    brush(20, 30, 14, true);
    equal(relief.forest.includes(WOODS), true, "whole cells become usual forest");
    relief.forest.fill(PLANTED, 0, across);
    relief.trees.fill(AS_CELL, 0, width * CELL);
    brush(45, 4, 2.5, false);
    brush(45, 4, 1, true);
    brush(30, 20, 20, false);
    equal(relief.forest.includes(SPARED), true, "whole cells are kept free");
    brush(40, 32, 200, false);
    equal([...new Set(relief.forest)], [SPARED], "all cells are kept free");
    // From one place to another there is no gap.
    brushForest(relief, at(20, 10), at(76, 50), 1.5, true);
    for (let n = 0; n <= 56; n++) equal(woodAt(relief, Math.round(10 + (40 * n) / 56) * width + 20 + n), true, `the line at ${n}`);
  });

  await check("forests cover the chosen part of the land, and leave settlements, roads, water and summits free", async () => {
    const [width, height] = [401, 321];
    const { across, down } = cellsOf({ width, height });
    const [heights, lakes] = [new Float32Array(width * height), new Uint8Array(width * height)];
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        heights[i] = x < 80 ? -0.1 : 0.1 + Math.exp(-(((x - 320) / 40) ** 2) - ((y - 80) / 40) ** 2);
        if (Math.abs(x - 180) < 2) lakes[i] = 1;
      }
    }
    const forest = new Uint8Array(across * down);
    const cellAt = (x: number, y: number) => Math.floor(y / CELL) * across + Math.floor(x / CELL);
    const [own, spared, road] = [cellAt(240, 240), cellAt(260, 240), cellAt(300, 240)];
    forest[own] = WOODS;
    forest[spared] = SPARED;
    const relief: Relief = { width, height, strength: 60, heights, lakes, forest, trees: new Uint8Array(width * height) };
    const wanted: Wanted = {
      relief, share: 0.4, patches: "medium", seed: 5, distance: 0.05, grows: (cell) => cell !== road,
      places: [{ at: [120 / 400, 160 / 320], room: 1 }, { at: [240 / 400, 80 / 320], room: 2 }],
    };
    const count = (cells: Uint8Array, kind: number) => cells.reduce((n, c) => n + Number(c === kind), 0);
    const land = Array.from(forest, (_, c) => c).filter((c) => (c % across) * CELL >= 80);
    const some = plantForests(wanted);
    equal(Math.abs(some.share - 0.4) < 0.002 && Math.abs(count(some.forest, PLANTED) + 1 - 0.4 * land.length) <= 1, true, `the share, which is ${some.share}`);
    equal([...plantForests(wanted).forest], [...some.forest], "the same again with the same number");
    const other = plantForests({ ...wanted, seed: 6 });
    equal([other.share === some.share, other.forest.some((c, i) => c !== some.forest[i])], [true, true], "another one");

    const most = plantForests({ ...wanted, share: 1 });
    equal([most.share, most.most > 0.7 && most.most < 0.95], [most.most, true], `as much as possible, which is ${most.most}`);
    equal(some.most, most.most, "the most is known before");
    for (const all of [some, most]) {
      equal([all.forest[own], all.forest[spared], all.forest[road]], [WOODS, SPARED, BARE], "the user's forest, the free place and the road");
      all.forest.forEach((kind, cell) => {
        if (kind !== PLANTED) return;
        const [u, v] = middleOf(relief, cell);
        const [x, y] = [u * 400, v * 320];
        if (x < 80 || Math.abs(x - 180) < 4) throw new Error(`trees in the water at ${x}, ${y}`);
        if (heights[Math.round(y) * width + Math.round(x)] > 0.7) throw new Error(`trees on a summit at ${x}, ${y}`);
        if (Math.hypot(x - 120, y - 160) < 20 || Math.hypot(x - 240, y - 80) < 40) throw new Error(`trees in a settlement at ${x}, ${y}`);
      });
    }
    // Neighbors of trees are trees more often in large forests than in small ones.
    const together = (patches: Wanted["patches"]) => {
      const cells = plantForests({ ...wanted, share: 0.25, patches }).forest;
      return cells.reduce((n, c, i) => n + Number(c === PLANTED && cells[i + 1] === PLANTED) + Number(c === PLANTED && cells[i + across] === PLANTED), 0);
    };
    const [large, medium, small] = (["large", "medium", "small"] as const).map(together);
    if (!(large > medium && medium > small)) throw new Error(`neighbors: ${large}, ${medium}, ${small}`);
    const near = (cells: Uint8Array) => land.filter((c) => Math.abs((c % across) - 22) === 1 && isWood(cells[c])).length / land.filter((c) => Math.abs((c % across) - 22) === 1).length;
    const often = [1, 2, 3, 4, 5, 6, 7, 8].reduce((sum, seed) => sum + near(plantForests({ ...wanted, seed }).forest), 0) / 8;
    if (often < 0.48) throw new Error(`beside the river only ${often} is forest`);

    // Another part of the map keeps its forests, and the next planting replaces the last.
    const isNorth = (cell: number) => cell < across * 20;
    const again = plantForests({ ...wanted, relief: { ...relief, forest: some.forest }, share: 0.1, within: isNorth });
    equal([...again.forest.slice(across * 20)], [...some.forest.slice(across * 20)], "the south");
    equal(Math.abs(again.share - 0.1) < 0.005, true, `less than before in the north: ${again.share}`);
    equal(count(plantForests({ ...wanted, relief: { ...relief, forest: some.forest }, share: 0 }).forest, PLANTED), 0, "none any more");
    const later = some.forest.slice();
    const [mine] = land.filter((c) => some.forest[c] === PLANTED);
    later[mine] = SPARED;
    const back = takenBack(later, forest, some.forest);
    equal([back[mine], count(back, PLANTED), back[own]], [SPARED, 0, WOODS], "undone, but not what came after it");
  });

  if (!has3d) times.push("   no 3D graphics here, so 3D is not tested");
  else {
    await check("a map in 3D has the same pins", async () => {
      const all = pins().length;
      const pause = await longestPause(async () => {
        button3d();
        await until("the map in 3D", () => document.querySelectorAll(".relief .pin").length === all);
      });
      note("longest pause while the heights are estimated", pause, 3000);
      equal(document.querySelector(".leaflet-image-layer"), null, "flat map");
      equal(relief()!.heightAt(0.02, 0.02) < relief()!.heightAt(0.47, 0.5), true, "the land is above the sea");
      equal(relief()!.standing > 0, true, "a building at a pin with a sign");
      equal(pins()[0] && state().overview.maps[0].relief, null, "nothing is kept that was not changed");
      const box = document.getElementById("map")!.getBoundingClientRect();
      const before = { sign: pinNamed("Akçakale")!.icon, standing: relief()!.standing };
      const wear = async (sign: string, standing: number) => {
        fromMenu(pinIn3d("Akçakale"), texts.changePin);
        click(`#pin-sign input[value="${sign}"]`);
        submit("#ask form");
        await until(`the sign “${sign}” in 3D`, () => pinNamed("Akçakale")!.icon === sign && relief()!.standing === standing);
      };
      await wear("dot", before.standing - 1);
      await wear("lighthouse", before.standing);
      await wear(before.sign, before.standing);
      // The same from the list above the map.
      useTool("pin-icons");
      if (!pinIn3d("Akçakale").classList.contains("marked")) pinIn3d("Akçakale").click();
      click('#shaping [value="dot"]');
      await until("no building", () => pinNamed("Akçakale")!.icon === "dot" && relief()!.standing === before.standing - 1);
      click("#shaping button", texts.undo);
      await until("the building again", () => pinNamed("Akçakale")!.icon === before.sign && relief()!.standing === before.standing);
      // The slider shows a size at once, and keeps it when it is let go.
      const akcakale = pinNamed("Akçakale")!;
      const others = () => pins().filter((p) => p.id !== akcakale.id && p.size !== 100).length;
      const slide = (percent: number, last = true) => {
        const slider = document.querySelector<HTMLInputElement>("#shaping .pin-size:not(.all-pins) input")!;
        slider.value = String(percent);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
        if (last) slider.dispatchEvent(new Event("change", { bubbles: true }));
      };
      slide(180, false);
      equal([relief()!.percentAt(akcakale.id), pinNamed("Akçakale")!.size], [180, 100], "the size while the slider moves");
      slide(200);
      await until("the size", () => pinNamed("Akçakale")!.size === 200 && relief()!.percentAt(akcakale.id) === 200);
      equal(others(), 0, "other pins with another size");
      click("#shaping .pin-size:not(.all-pins) button");
      await until("the usual size", () => pinNamed("Akçakale")!.size === 100);
      click("#shaping button", texts.undo);
      await until("the size again", () => pinNamed("Akçakale")!.size === 200);
      click("#shaping button", texts.undo);
      await until("the usual size again", () => pinNamed("Akçakale")!.size === 100 && relief()!.percentAt(akcakale.id) === 100);
      // All pins of the map together, and the bar for the zoom.
      const every = document.querySelector<HTMLInputElement>("#shaping .all-pins input")!;
      const sign = () => parseFloat(getComputedStyle(pinIn3d("Akçakale")).width);
      every.value = "50";
      every.dispatchEvent(new Event("input", { bubbles: true }));
      equal([sign(), relief()!.percentAt(akcakale.id)], [12, 100], "half as large, and the size of one pin as it was");
      every.dispatchEvent(new Event("change", { bubbles: true }));
      await until("the size of all pins", () => state().overview.maps[0].pin_size === 50);
      click("#shaping button", texts.undo);
      await until("the usual size of all pins", () => state().overview.maps[0].pin_size === 100 && sign() === 24);
      const bar = document.querySelector<HTMLInputElement>("#map .zoom-bar input")!;
      const seenFrom = relief()!.viewNow()!;
      for (const [place, percent] of [[Number(bar.max), 500], [0, 25]]) {
        bar.value = String(place);
        bar.dispatchEvent(new Event("input", { bubbles: true }));
        await until(`${percent}% in 3D`, () => Math.abs(relief()!.percent - percent) < 1 && document.querySelector("#map .zoom-bar")!.textContent!.includes(`${percent}%`));
      }
      relief()!.showView(seenFrom);
      click("#shaping button", texts.sameIcon);
      equal(document.querySelectorAll(".relief .pin.marked").length >= 1, true, "pins with the same icon");
      click("#shaping button", texts.shapeDone);
      // The same slider in the look of one pin.
      const look = async (size: number, zoom: number) => {
        fromMenu(pinIn3d("Akçakale"), texts.changePin);
        document.querySelector<HTMLInputElement>("#ask .pin-size input")!.value = String(size);
        document.querySelector<HTMLSelectElement>("#pin-zoom")!.value = String(zoom);
        submit("#ask form");
        await until(`the size ${size}`, () => relief()!.percentAt(akcakale.id) === size && pinNamed("Akçakale")!.from_zoom === zoom);
      };
      // What waits for a closer look is not there from afar, and neither is its building.
      await look(100, 0);
      const seen = await until("all buildings that are always shown", () => relief()!.seen);
      await look(60, 400);
      await until("one building less", () => relief()!.seen === seen - 1);
      equal(relief()!.standing, before.standing, "buildings of the map");
      await look(100, akcakale.from_zoom);
      if (pageShown()) click("#close-page");
      await wait(1000);
      for (const pin of document.querySelectorAll(".relief .pin:not([hidden])")) {
        const at = pin.getBoundingClientRect();
        if (at.right < box.left || at.left > box.right || at.bottom < box.top || at.top > box.bottom) {
          throw new Error(`the pin ${pin.textContent} is outside`);
        }
      }
      pinIn3d("Akçakale").click();
      await opened("Akçakale");
      equal(pinIn3d("Akçakale").classList.contains("marked"), true, "marked pin");
    });

    await check("going back shows a map in 3D as it was seen", async () => {
      await wait(800);
      const { at, target } = relief()!.viewNow() as { at: number[]; target: number[] };
      const near = { at: at.map((n, i) => (n + target[i]) / 2), target };
      relief()!.showView(near);
      await wait(300);
      const seen = () => JSON.stringify(Object.values(relief()!.viewNow()!).flat().map((n: number) => Math.round(n * 100)));
      const before = seen();
      await openRecord("Karanlık Koru");
      await wait(800);
      if (seen() === before) throw new Error("the map did not move to the other pin");
      document.querySelector<HTMLButtonElement>("#steps button")!.click();
      await opened("Akçakale");
      await until("the map as it was", () => seen() === before);
      equal(pinIn3d("Akçakale").classList.contains("marked"), true, "marked pin");
    });

    await check("the camera of a map in 3D goes back to where it was at first", async () => {
      const before = relief()!.viewNow()!;
      relief()!.showView({ at: [3, 1, -2], target: [2, 0, -3] });
      await wait(200);
      click("#map .zoom-bar .reset");
      await until("the whole map", () => Math.abs(relief()!.percent - 100) < 1);
      await wait(900);
      const { target } = relief()!.viewNow() as { target: number[] };
      if (Math.abs(target[0]) > 0.01) throw new Error(`it looks at ${target}`);
      relief()!.showView(before);
      await wait(200);
    });

    await check("in 3D a name lies over the land, and opens its record", async () => {
      const name = "Akçakale";
      const now = () => pinNamed(name)!.lettering;
      const written = () => relief()!.written.find((w) => w.pin === pinNamed(name)!.id);
      // Seeing the name from near moves the map.
      const seen = relief()!.viewNow()!;
      if (pageShown()) click("#close-page");
      fromMenu(pinIn3d(name), texts.lettering.write);
      // The name is on the map a moment before the panel opens.
      await until("the name and its panel", () => now() && written()?.visible && document.querySelector("#shaping.lettering"));
      const standing = relief()!.standing;
      document.querySelector<HTMLInputElement>('#shaping input[type="checkbox"]')!.click();
      await until("only the name, without the building", () => now()!.alone && relief()!.standing === standing - 1 && pinIn3d(name).hidden);
      click("#shaping button", texts.shapeDone);
      await until("no panel", () => document.getElementById("shaping")!.hidden);
      relief()!.reveal(pinNamed(name)!.id, true);
      await wait(1000);
      const { clientX, clientY } = written()!;
      const canvas = document.querySelector("#map canvas")!;
      const send = (type: string) => canvas.dispatchEvent(new PointerEvent(type, { clientX, clientY, detail: 1, button: 0, pointerId: 78, pointerType: "mouse", bubbles: true, cancelable: true }));
      send("pointerdown");
      send("pointerup");
      send("click");
      await opened(name);
      await backend.setLettering(pinNamed(name)!.id, null);
      click("#close-page");
      await openRecord("The Grey Heron");
      await until("the building again", () => !now() && !written() && relief()!.standing === standing);
      await wait(700);
      relief()!.showView(seen);
      await wait(200);
    });

    await check("in 3D the menu of the right button opens too, unless the map was moved, and a record is carried there", async () => {
      // The page covers a part of the map, and how much depends on the window.
      const { left, top, right, bottom } = document.getElementById("map")!.getBoundingClientRect();
      const free = [0.75, 0.7, 0.8, 0.65, 0.85].flatMap((x) => [0.5, 0.6, 0.4].map((y) => ({ clientX: left + (right - left) * x, clientY: top + (bottom - top) * y })));
      const at = free.find((spot) => document.elementFromPoint(spot.clientX, spot.clientY)?.tagName === "CANVAS" && relief()!.under(spot));
      if (!at) throw new Error("no free ground is seen");
      const target = document.elementFromPoint(at.clientX, at.clientY)!;
      const send = (type: string, x: number, buttons: number) =>
        target.dispatchEvent(new PointerEvent(type, { clientX: at.clientX + x, clientY: at.clientY, button: 2, buttons, pointerId: 78, pointerType: "mouse", bubbles: true, cancelable: true }));
      const seen = JSON.stringify(relief()!.viewNow());
      send("pointerdown", 0, 2);
      send("pointermove", 30, 2);
      send("pointerup", 30, 0);
      equal(menuLines().length, 0, "no menu after moving the map");
      send("pointerdown", 0, 2);
      send("pointerup", 0, 0);
      equal(menuLines().includes(texts.addPinHere), true, `a menu after a click: ${menuLines()}`);
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      relief()!.showView(JSON.parse(seen));
      const all = pins().length;
      click("#all-records");
      const row = [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === "Yelda")!;
      row.scrollIntoView({ block: "nearest" });
      await carry(row, at);
      await until("the pin in 3D", () => pinNamed("Yelda") && pinIn3d("Yelda"));
      click(".undone button");
      await until("no pin", () => pins().length === all);
    });
    await check("in 3D a pin can be dragged and added", async () => {
      click("#close-page");
      await wait(1000);
      const before = pinNamed("Karanlık Koru")!;
      const icon = pinIn3d("Karanlık Koru");
      const spot = icon.getBoundingClientRect();
      // Browsers let nobody hold a pointer that does not exist.
      icon.setPointerCapture = () => {};
      const pointer = (target: Element, kind: string, x: number, y: number) =>
        target.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, clientX: x, clientY: y }));
      const [x, y] = [spot.left + spot.width / 2, spot.top + spot.height / 2];
      pointer(icon, "pointerdown", x, y);
      for (const dx of [5, 20, 40]) pointer(icon, "pointermove", x + dx, y);
      pointer(icon, "pointerup", x + 40, y);
      icon.click();
      await until("moved pin", () => pinNamed("Karanlık Koru")!.x > before.x);
      const off = Math.abs(pinNamed("Karanlık Koru")!.y - before.y);
      if (off > 20_000) throw new Error(`the pin went ${off} up or down`);
      equal(pageShown(), false, "dragging opens no page");
      const count = pins().length;
      const box = document.querySelector(".relief")!;
      const area = box.getBoundingClientRect();
      const middle = { clientX: area.left + area.width / 2, clientY: area.top + area.height / 2 };
      box.dispatchEvent(new MouseEvent("dblclick", { ...middle, bubbles: true }));
      await until("name of the pin", () => dialog("ask").open && document.querySelector("#ask input"));
      fill("#ask input", "Kum Geçidi");
      submit("#ask form");
      await until("the pin in 3D", () => document.querySelectorAll(".relief .pin").length === count + 1);
    });

    await check("the brush corrects the heights, and they are kept", async () => {
      const box = document.querySelector<HTMLElement>(".relief")!;
      const area = box.getBoundingClientRect();
      const x = area.left + area.width / 2;
      const y = area.top + area.height / 2;
      // Pins were moved and added since the heights were estimated, and the estimate goes around
      // pins. So it begins with the one that "Estimate again" has to come back to.
      await relief()!.estimateAgain();
      // Measured where the brush goes: how much a slow computer raises may stay under a mountain elsewhere.
      const { u, v } = relief()!.under({ clientX: x + 30, clientY: y })!;
      const height = () => relief()!.heightAt(u, v);
      const paint = async (dx: number) => {
        box.setPointerCapture = () => {};
        const pointer = (kind: string, to: number) =>
          box.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, clientX: to, clientY: y }));
        pointer("pointerdown", x);
        for (let i = 0; i <= 10; i++) {
          pointer("pointermove", x + (dx * i) / 10);
          await wait(60);
        }
        pointer("pointerup", x + dx);
      };
      const at = height();
      const brush = (name: string) => click("#shaping .brushes button", name);
      const trees = () => relief()!.groves;
      const before = trees();
      await openEnvironment("forest");
      brush(texts.brushes.plant);
      await paint(60);
      if (trees() <= before) throw new Error("no trees were planted");
      const planted = trees();
      brush(texts.brushes.clear);
      await paint(60);
      if (trees() >= planted) throw new Error("no trees were cleared");
      click("#shaping button", texts.undoStroke);
      equal(trees(), planted, "trees after undoing");
      // A second click lets go of it, and the pointer turns the map again.
      brush(texts.brushes.clear);
      equal(relief()!.brush, undefined, "no brush");
      useTool("shape");
      equal(document.querySelector("#shaping .looks"), null, "one set of tools at a time");
      brush(texts.brushes.raise);
      // A smaller brush stays over a place for a shorter time.
      relief()!.brushSize = 0.04;
      await paint(60);
      const raised = height();
      if (raised < at + 0.03) throw new Error(`raised only from ${at} to ${raised}`);
      click("#shaping button", texts.undoStroke);
      equal(height(), at, "height after undoing");
      await paint(60);
      const kept = height();
      click("#shaping button", texts.shapeDone);
      await until("the saved heights", () => state().overview.maps[0].relief);
      equal(document.getElementById("shaping")!.hidden, true, "tools closed");
      // Flat and back, so they come from the file.
      button3d();
      await until("the flat map", () => flat() && document.querySelector(".leaflet-image-layer"));
      button3d();
      await until("the map in 3D", () => document.querySelector(".relief .pin"));
      equal(trees(), planted, "trees read from the file");
      if (Math.abs(height() - kept) > 0.001) throw new Error(`kept ${kept}, read ${height()}`);
      useTool("shape");
      click("#shaping button", texts.estimateAgain);
      await until("the estimate", () => height() === at, 40);
      click("#shaping button", texts.shapeDone);
      await until("no saved heights", () => state().overview.maps[0].relief === null);
    });

    await check("the brushes in 3D go by the same scale as Land and Sea, down to single trees", async () => {
      const slider = () => [...document.querySelectorAll<HTMLInputElement>('#shaping input[type="range"]')].find((e) => e.checkVisibility() && e.closest("label")?.textContent?.includes(texts.brushSize))!;
      const scale = () => [slider().max, slider().value, Number(slider().min) <= 5];
      if (!document.querySelector("#shaping .brushes")) useTool("shape");
      const map = relief()!;
      map.brushSize = USUAL_RADIUS;
      click("#shaping button", texts.shapeDone);
      useTool("shape");
      const heights = scale();
      equal(heights, ["28", "12", true], "Raise, Lower and Smooth");
      if (map.clean) {
        click("#shaping .brushes button", texts.waterTools.land[0]);
        equal(scale(), heights, "Land");
      }
      slider().value = slider().min;
      click("#shaping .brushes button", texts.brushes.raise);
      slider().value = slider().min;
      slider().dispatchEvent(new Event("input", { bubbles: true }));
      equal(Math.abs(map.brushSize - FINEST) < 1e-9, true, "the smallest brush");
      await openEnvironment("forest");
      click("#shaping .brushes button", texts.brushes.plant);
      equal(slider().value, "5", "the forest brush has the same size");

      const { relief: ground, grows } = map.soil;
      // Few enough cells that a slow computer does not leave any out.
      const within = (cell: number) => middleOf(ground, cell).every((part) => Math.abs(part - 0.5) < 0.08);
      const back = map.forest(plantForests({ relief: ground, grows, share: 1, patches: "medium", seed: 1, places: [], distance: 0, within }).forest);
      const box = document.querySelector<HTMLElement>(".relief")!;
      box.setPointerCapture = () => {};
      const area = box.getBoundingClientRect();
      const press = async (x: number, y: number) => {
        for (const kind of ["pointerdown", "pointerup"]) box.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, clientX: x, clientY: y }));
        await wait(30);
      };
      const all = () => map.treesNear(0.5, 0.5, 100);
      const REACH = FINEST * 16;
      // The map may still be coming nearer, and then other places are under the pointer.
      const middle = () => JSON.stringify(map.under({ clientX: area.left + area.width / 2, clientY: area.top + area.height / 2 }));
      let seen = "";
      await until("a map that stands still", () => seen === (seen = middle()), 20);
      const spots = Array.from({ length: 900 }, (_, n) => [area.left + area.width * (0.2 + 0.02 * (n % 30)), area.top + area.height * (0.2 + 0.02 * Math.floor(n / 30))])
        .map(([x, y]) => ({ x, y, at: map.under({ clientX: x, clientY: y })! }))
        .filter(({ at }) => at && map.treesNear(at.u, at.v, 2 * REACH) > 5)
        .filter((_, n, { length }) => n % Math.ceil(length / 14) === 0);
      if (spots.length < 5) throw new Error(`only ${spots.length} places in the forest`);
      const cleared: number[] = [];
      click("#shaping .brushes button", texts.brushes.clear);
      for (const { x, y, at } of spots) {
        const [had, near] = [all(), map.treesNear(at.u, at.v, 1.5 * REACH)];
        await press(x, y);
        const gone = had - all();
        // A tree belongs to the nearest point of the heights, so near the edge it may go either way.
        equal(map.treesNear(at.u, at.v, 0.6 * REACH), 0, "trees left in the circle");
        equal(near - map.treesNear(at.u, at.v, 1.5 * REACH), gone, "trees cleared elsewhere");
        cleared.push(gone);
      }
      for (const _ of spots) if (map.canUndoLook) await map.undo();
      back();
      const planted: number[] = [];
      for (const cell of ground.forest.keys()) if (isWood(map.soil.relief.forest[cell])) throw new Error("forest is left");
      click("#shaping .brushes button", texts.brushes.plant);
      for (const { x, y, at } of spots) {
        const had = all();
        await press(x, y);
        planted.push(all() - had);
        equal(map.treesNear(at.u, at.v, 1.5 * REACH) >= all() - had, true, "trees planted elsewhere");
      }
      times.push(`   3D: trees cleared by the smallest brush ${cleared.join(" ")}, planted ${planted.join(" ")}`);
      map.brushSize = USUAL_RADIUS;
      useTool("shape");
      click("#shaping button", texts.estimateAgain);
      await until("the estimate", () => !map.wooded, 40);
      click("#shaping button", texts.shapeDone);
      await until("no saved heights", () => state().overview.maps[0].relief === null);
    });

    await check("forests are planted over a part of the land, tried again, kept and undone", async () => {
      const panel = document.getElementById("shaping")!;
      const says = () => panel.querySelector("[role=status]")!.textContent!;
      const trees = () => relief()!.wooded;
      const slide = async (n: number, value: number) => {
        const input = panel.querySelectorAll<HTMLInputElement>('input[type="range"]')[n];
        input.value = String(value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(200);
      };
      const cells = () => JSON.stringify([...relief()!.soil.relief.forest]);
      const kept = () => state().overview.maps[0].relief;
      // It opens the map in 3D when it is asked for on the flat one.
      button3d();
      await until("the flat map", () => document.querySelector(".leaflet-image-layer"));
      const automizer = async () => {
        await openEnvironment("forest");
        click("#shaping button", `${texts.forester}…`);
        await until("the panel over the map in 3D", () => document.querySelector(".relief .pin") && panel.textContent!.includes(texts.forestSlow));
      };
      await automizer();
      const before = cells();
      await slide(0, 0);
      const none = trees();
      await slide(0, 20);
      const [few, first] = [trees(), says()];
      await slide(0, 50);
      if (!(none < few && few < trees())) throw new Error(`cells with forest: ${none}, ${few}, ${trees()}`);
      equal([first.includes("20%"), says().includes("50%"), cells(), kept()], [true, true, before, null], "only a draft");
      click("#shaping button", texts.anotherForest);
      equal(says().includes("50%"), true, "as much in the next draft");
      await slide(0, 100);
      equal(panel.textContent!.includes("Only "), true, "the most that is possible");
      click("#shaping button", texts.cancel);
      await until("the panel before it", () => panel.querySelector(".looks"));
      equal([trees(), cells()], [none, before], "nothing after cancelling");
      click("#shaping button", texts.shapeDone);
      equal([panel.hidden, document.getElementById("environment")!.getAttribute("aria-pressed")], [true, "false"], "all put away");

      await automizer();
      await slide(0, 40);
      const planted = trees();
      click("#shaping button", texts.addForests);
      await until("the forests are kept", () => kept() && panel.hidden && document.getElementById("map-foot")!.textContent!.includes(texts.forestsMade(40, false)), 20);
      equal(trees(), planted, "the trees of the draft");
      const added = cells();
      const file = await fromFile(await backend.mapFile(kept()!), () => Promise.reject(new Error("nothing should be estimated")));
      equal(JSON.stringify([...file.forest]), added, "what the file keeps");

      // More of them replaces the last ones, and one click takes that back.
      await automizer();
      await slide(0, 60);
      click("#shaping button", texts.addForests);
      await until("more trees", () => panel.hidden && document.querySelector("#map-foot button"), 20);
      equal([trees() > planted, cells() !== added], [true, true], "more than before");
      const now = kept();
      click("#map-foot button", texts.undo);
      await until("undone", () => kept() !== now && cells() === added, 20);
      equal(trees(), planted, "trees after undoing");
      useTool("shape");
      click("#shaping button", texts.estimateAgain);
      await until("the estimate", () => trees() !== planted || cells() === before, 40);
      click("#shaping button", texts.shapeDone);
      await until("no saved heights", () => kept() === null);
    });

    await check("the finest and the coarser pictures in 3D can be drawn", async () => {
      const map = relief()!;
      const usual = map.detail;
      const { slowdowns } = await import("./relief");
      times.push(`   3D: the picture that finds out what draws: ${map.speed.toFixed(1)} ms`);
      times.push(`   3D: detail that the computer has until now: ${usual}${slowdowns.map((s) => `; ${s}`).join("")}`);
      for (const detail of [0, 2, 3]) {
        const before = map.drawings;
        const from = performance.now();
        map.setQuality(detail);
        await until("the picture", () => map.drawings > before, 40);
        // It waits for the graphics card.
        equal(map.sound, true, `drawn without errors, detail ${detail}`);
        const first = Math.round(performance.now() - from);
        const next: number[] = [];
        for (let last = performance.now(); next.length < 12 && last - from < 6000 && map.detail === detail; ) {
          map.surface.dispatchEvent(new WheelEvent("wheel", { deltaY: next.length < 6 ? -60 : 60, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          next.push(Math.round(now - last));
          last = now;
        }
        times.push(`   3D: pictures with detail ${detail}: ${[first, ...next].join(" ")} ms`);
      }
      // The same with as much forest as the land can have.
      const { relief: ground, grows } = map.soil;
      for (const detail of [0, 1, 2, 3]) {
        const full = plantForests({ relief: ground, grows, share: 1, patches: "medium", seed: 1, places: [], distance: 0 });
        map.setQuality(detail);
        const from = performance.now();
        map.sketch(full.forest);
        const planted = Math.round(performance.now() - from);
        const next: number[] = [];
        for (let last = performance.now(); next.length < 24 && last - from < 3000 && map.detail === detail; ) {
          map.surface.dispatchEvent(new WheelEvent("wheel", { deltaY: next.length < 12 ? -60 : 60, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          next.push(Math.round(now - last));
          last = now;
        }
        equal(map.sound, true, `full of forest, drawn without errors, detail ${detail}`);
        times.push(`   3D: full of forest (${map.groves} groups of trees, placed in ${planted} ms), detail ${detail}: ${next.join(" ")} ms`);
      }
      map.sketch(undefined);
      map.setQuality(usual);
      await wait(300);
      // Without a graphics card each of its finest pictures takes 4 to 6 seconds.
    }, 60);

    const choosePolitical = (id: string) => {
      const chosen = state().overview.maps.flatMap((m) => m.political).find((p) => p.id === id);
      fromList("layers", chosen?.name ?? texts.noPolitical);
    };
    await check("the look of a map in 3D is chosen for all maps, or for this one alone", async () => {
      const own = () => state().overview.maps[0].styles;
      const pressed = () => document.querySelector<HTMLElement>('#shaping .looks [aria-pressed="true"]')?.dataset.style;
      const look = (name: string) => click(`#shaping .looks [data-style="${name}"]`);
      const sides = () => {
        const panel = document.getElementById("shaping")!;
        if (panel.scrollWidth > panel.clientWidth) throw new Error("the panel is wider than its place");
      };
      if (isClean()) otherDrawing();
      await until("the picture", () => relief() && !relief()!.clean);
      await openEnvironment("everything");
      equal(pressed(), "realistic", "at first");
      sides();
      // The user's own picture keeps its colors.
      equal(relief()!.canPaintGround, false, "the ground of a picture");
      click("#shaping button", texts.toCleanMap);
      await until("the clean map with the panel", () => relief()?.clean && document.querySelector("#shaping .looks"), 20);
      // The colors of a political map stay as they are, until it is taken away.
      const kept = () => document.querySelector("#shaping .warning:not([hidden])")?.textContent;
      await until("the political map", () => state().political && kept() === texts.politicalKeepsGround);
      equal(relief()!.canPaintGround, false, "the ground of a political map");
      choosePolitical("");
      await until("the clean map alone", () => !state().political && !kept());
      equal(relief()!.canPaintGround, true, "the ground of a clean map");
      look("winter");
      equal([pressed(), setting("forest"), setting("water"), setting("light"), own()], ["winter", "snow", "frozen", "day", null], "winter on all maps");
      click('#shaping [data-tab="water"]');
      equal(pressed(), "frozen", "the water of it");
      look("cartoon");
      click('#shaping [data-tab="everything"]');
      equal(pressed(), undefined, "a mixture is none of the ready ones");

      click("#shaping button", texts.onlyThisMap);
      await until("a look of its own", () => own());
      equal([own()!.forest, own()!.water], ["snow", "cartoon"], "it begins with what was shown");
      look("old");
      await until("another one", () => own()!.forest === "old");
      equal([setting("forest"), pressed()], ["snow", "old"], "the others keep theirs");
      for (const part of PARTS) reset(part);
      equal(pressed(), "old", "this one keeps its own");
      click("#shaping button", texts.allMaps);
      await until("none of its own", () => own() === null);
      equal(pressed(), "realistic", "the look of all maps");
      click("#shaping button", texts.onlyThisMap);
      await until("its own again", () => own()?.forest === "old");
      click("#shaping button", texts.allMaps);
      await until("none in the end", () => own() === null);
      for (const tab of PARTS) {
        click(`#shaping [data-tab="${tab}"]`);
        equal([pressed(), document.querySelectorAll("#shaping .looks button").length], [usualOf(tab), valuesOf(tab).length], tab);
        sides();
      }
      click("#shaping button", texts.shapeDone);
      equal(relief()!.sound, true, "the graphics card takes it");
    });

    // Without a graphics card a fine picture takes seconds, so each has its own check, and slow computers draw only some.
    const usualDetail = relief()!.detail;
    const costs = new Map<string, number>();
    const styled: [string, Partial<Styles>][] = [...SET_NAMES.map((name): [string, Partial<Styles>] => [name, SETS[name]]), ["wooden at night", { ...SETS.realistic, buildings: "wooden", light: "night" }]];
    const beganStyles = performance.now();
    for (const detail of [3, 0]) {
      for (const [name, styles] of styled) {
        const what = `${name}, detail ${detail}`;
        if (performance.now() - beganStyles > 60_000) {
          times.push(`   3D: ${what}: not drawn, because this computer is too slow`);
          continue;
        }
        await check(`a map in 3D is drawn in the style ${what}`, async () => {
          const map = relief()!;
          equal(map.canPaintGround, true, "on the clean map");
          if (name === "realistic") {
            const { relief: ground, grows } = map.soil;
            map.sketch(plantForests({ relief: ground, grows, share: 0.6, patches: "medium", seed: 1, places: [], distance: 0 }).forest);
            map.setQuality(detail);
          }
          wearEverywhere(styles);
          const measured = () => map.cost(usualDetail === 3 ? 1 : 10);
          let cost = measured();
          equal(map.sound, true, "drawn without errors");
          costs.set(what, cost);
          times.push(`   3D: ${what}: ${cost.toFixed(1)} ms`);
          const realistic = costs.get("realistic, detail 0");
          const isSlow = () => !detail && !!realistic && cost > 2 * realistic + 5;
          // The test computers are shared, so one slow measure says little. Two do.
          if (isSlow()) {
            cost = Math.min(cost, measured());
            times.push(`   3D: ${what}, again: ${cost.toFixed(1)} ms`);
          }
          if (isSlow()) throw new Error(`it takes ${cost.toFixed(1)} ms, and realistic ${realistic!.toFixed(1)}`);
        });
      }
    }
    await check("the sky around a map in 3D changes with the light and can be switched off", async () => {
      const map = relief()!;
      map.setQuality(usualDetail);
      for (const part of PARTS) reset(part);
      const before = map.viewNow()!;
      // Low over the land, to the north.
      // Where the pointer is on the land is known only after the next picture.
      const goTo = async (view: typeof before) => {
        const { drawings } = map;
        map.showView(view);
        await until("the other view", () => map.drawings > drawings, 20);
      };
      await goTo({ at: [0, 1, 5], target: [0, 0.5, 0] });
      await openEnvironment("light");
      const seen = new Map<string, number[]>();
      for (const light of ["sunrise", "day", "night", "dusk", "day"] as const) {
        click(`#shaping .looks [data-style="${light}"]`);
        equal(setting("light"), light, "the light that is chosen");
        const color = map.above;
        // The clouds stand still, so the same light has the same sky.
        if (seen.has(light)) equal(color, seen.get(light), "the sky by day again");
        seen.set(light, color);
        times.push(`   3D: sky, ${light}: ${map.cost(usualDetail === 3 ? 1 : 10).toFixed(1)} ms`);
      }
      const [sunrise, day, night, sunset] = seen.values();
      equal(new Set([...seen.values()].map(String)).size, 4, "each light has a sky of its own");
      equal([day[2] > day[0], Math.max(...night.slice(0, 3)) < Math.min(day[2], sunrise[2], sunset[0])], [true, true], `blue by day and dark at night: ${[...seen.values()].join("; ")}`);
      click(`#shaping [aria-label="${texts.settings.sky.name}"] button`, texts.off);
      equal([setting("sky"), map.above[3]], ["off", 0], "no sky");
      times.push(`   3D: no sky, day: ${map.cost(usualDetail === 3 ? 1 : 10).toFixed(1)} ms`);
      reset("sky");
      equal(map.above, day, "the sky again");
      equal(map.sound, true, "drawn without errors");
      click("#shaping button", texts.shapeDone);
      await goTo(before);
    }, 60);
    await check("parts of a map in 3D, a road and a pin look different from the rest", async () => {
      const map = relief()!;
      // The checks before this one left the finest, and each picture of it can take seconds.
      map.setQuality(usualDetail);
      for (const part of PARTS) reset(part);
      const view = () => state().overview.maps[0];
      const styles = ({ u, v }: { u: number; v: number }) => PAINTABLE.map((part) => map.styleAt(part, { u, v }));
      const usual = PAINTABLE.map((part) => usualOf(part));
      const place = (name: keyof typeof texts.lookPlaces) => click("#shaping button", texts.lookPlaces[name]);
      const look = (name: string) => click(`#shaping .looks [data-style="${name}"]`);
      const undo = () => click("#shaping button", texts.undoStroke);
      const { relief: ground } = map.soil;
      const spotOf = (i: number) => ({ u: ((i % ground.width) + 0.5) / ground.width, v: (Math.floor(i / ground.width) + 0.5) / ground.height });
      const box = document.querySelector<HTMLElement>(".relief")!.getBoundingClientRect();
      // Somewhere in the middle of the window is land.
      const seen = Array.from({ length: 400 }, (_, i) => ({ clientX: box.left + box.width * (0.2 + 0.02 * (i % 20)), clientY: box.top + box.height * (0.3 + 0.02 * Math.floor(i / 20)) }));
      const heightAt = ({ u, v }: { u: number; v: number }) => ground.heights[Math.floor(v * ground.height) * ground.width + Math.floor(u * ground.width)];
      const at = seen.find((point) => {
        const spot = map.under(point);
        return spot && heightAt(spot) > 0.03;
      })!;
      const land = map.under(at)!;
      const point = (type: string) => map.surface.dispatchEvent(new PointerEvent(type, { ...at, button: 0, pointerId: 1, bubbles: true }));
      const press = () => {
        point("pointerdown");
        point("pointerup");
      };
      await openEnvironment("everything");
      place("brush");
      look("winter");
      press();
      const winter = PAINTABLE.map((part) => SETS.winter[part]);
      equal(styles(land), winter, "under the brush");
      const far = spotOf(ground.heights.findIndex((_, i) => Math.hypot(spotOf(i).u - land.u, spotOf(i).v - land.v) > 0.3));
      equal(styles(far), usual, "far from it");
      equal(map.sound, true, "the graphics card takes it");

      // In the tab of a part only that changes, also under a political map.
      choosePolitical(view().political[0].id);
      await until("the political map", () => state().political);
      click('#shaping [data-tab="forest"]');
      look("autumn");
      press();
      equal(styles(land)[0], "autumn", "the forest under a political map");
      choosePolitical("");
      await until("the clean map alone", () => !state().political);
      equal(styles(land), ["autumn", ...winter.slice(1)], "only the forest");
      undo();
      await until("the winter forest again", () => map.styleAt("forest", land) === "snow");
      // On: the others get what fits.
      click("#shaping .joined button", texts.on);
      look("dead");
      press();
      equal(styles(land), PAINTABLE.map((part) => SETS.dark[part]), "all together");
      undo();
      await until("winter again", () => styles(land).join() === winter.join());
      click("#shaping .joined button", texts.off);

      // The land up to the water, and then like the rest again.
      click('#shaping [data-tab="everything"]');
      look("desert");
      place("area");
      press();
      await until("the area", () => map.styleAt("ground", land) === "desert");
      look("");
      press();
      await until("like the rest", () => styles(land).join() === usual.join());
      undo();
      await until("the desert again", () => map.styleAt("ground", land) === "desert");

      // All land that has one of the colors of the political map.
      place("color");
      const swatch = await until("the colors", () => document.querySelector<HTMLElement>("#shaping .colors button"));
      equal(document.querySelector<HTMLButtonElement>('#shaping .looks [data-style="old"]')!.disabled, true, "no color is chosen yet");
      swatch.click();
      look("old");
      const isOld = () => ground.heights.some((h, i) => h > 0.03 && map.styleAt("ground", spotOf(i)) === "old");
      await until("the land with that color", isOld, 20);

      click("#shaping button", texts.shapeDone);
      // It is also saved from time to time, so there can be an earlier one.
      const keepsOld = async () => {
        const { painted } = view();
        return !!painted && (await regionsOf(await backend.mapFile(painted))).mixes.some((mix) => mix.ground === "old");
      };
      for (let i = 0; !(await keepsOld()); i++) {
        if (i === 100) throw new Error("the file does not keep what was painted");
        await wait(100);
      }

      // A look of the whole map leaves it, and one click takes all of it away.
      await openEnvironment("everything");
      place("whole");
      look("meadow");
      equal(isOld(), true, "painted land stays");
      click("#shaping button", texts.clearLooks);
      await until("nothing painted", () => !map.hasLooks);
      equal(map.styleAt("ground", land), "meadow", "the look of the whole map");
      for (const part of PARTS) reset(part);
      click("#shaping button", texts.shapeDone);
      await until("no file", () => view().painted === null, 20);

    });

    await check("painted looks are read as the first version kept them, and nothing in them is lost", async () => {
      const bytes = Uint8Array.from(atob(FIRST_LOOKS), (c) => c.charCodeAt(0));
      const looks = await regionsOf(bytes.buffer);
      const points = [0, 1, 1, 0, 2, 2, 0, 0, 1, 0, 0, 2];
      const mixes = [{ forest: "autumn", ground: "snow" }, { water: "from a later version", mountains: "red" }];
      equal([looks.width, looks.height, [...looks.points], looks.mixes], [4, 3, points, mixes], "the first format");
      const again = await regionsOf(await regionsToFile(looks));
      equal([[...again.points], again.mixes], [points, mixes], "written and read again");
      const damaged = await regionsOf(bytes.slice(0, 40).buffer).then(() => false, () => true);
      equal(damaged, true, "a damaged file is refused");
    });

    await check("a single road and a single pin have a look of their own in 3D", async () => {
      const map = relief()!;
      const view = () => state().overview.maps[0];
      const undo = () => click("#shaping button", texts.undoStroke);
      const place = (name: keyof typeof texts.lookPlaces) => click("#shaping button", texts.lookPlaces[name]);
      const look = (name: string) => click(`#shaping .looks [data-style="${name}"]`);
      const pin = view().pins.find((p) => buildingOf(signOf(p)));
      if (!pin) throw new Error(`the map needs a building: ${view().pins.map(signOf)}`);
      const [from, to] = view().pins;
      const line: [number, number][] = [[from.x, from.y], [to.x, to.y]];
      const had = view().roads.map(({ id }) => id);
      await backend.changeRoads(view().id, { add: [{ from: from.id, to: to.id, points: line }] });
      await openEnvironment("buildings");
      place("pin");
      look("wooden");
      document.querySelectorAll<HTMLElement>(".relief .pin")[view().pins.indexOf(pin)].click();
      const pinNow = () => view().pins.find(({ id }) => id === pin.id)!.style;
      await until("the pin", () => pinNow() === "wooden");
      const road = await until("the road on the map", () => view().roads.find(({ id }) => !had.includes(id)));
      click('#shaping [data-tab="roads"]');
      place("road");
      look("paved");
      equal(state().environment!.pickRoad(road.id), true, "a click on the road is for the panel");
      const roadNow = () => view().roads.find(({ id }) => id === road.id)!.style;
      await until("the road", () => roadNow() === "paved");
      await wait(300);
      equal(map.sound, true, "drawn without errors");
      undo();
      await until("the road as before", () => !roadNow());
      await wait(300);
      undo();
      await until("the pin as before", () => !pinNow());
      place("whole");
      click("#shaping button", texts.shapeDone);
      await backend.changeRoads(view().id, { remove: [road.id] });
    });

    await check("a map in 3D with five looks at once is fast enough", async () => {
      const map = relief()!;
      const all = ["winter", "desert", "cartoon", "dark", "old"] as const;
      map.setQuality(usualDetail === 3 ? 3 : 0);
      const once = map.cost(usualDetail === 3 ? 1 : 10);
      map.brushSize = 0.08;
      for (const [n, name] of all.entries()) {
        const { forest, ground, mountains, water } = SETS[name];
        const u = 0.1 + 0.2 * n;
        map.paintLook({ u, v: 0 }, { u, v: 1 }, { forest, ground, mountains, water });
        map.endLook();
      }
      const most = 2 * once + 8;
      let several = Infinity;
      // Other work of the computer can only make a picture slower. If all are slow, it is the looks.
      for (let i = 0; i < 3 && several > most; i++) several = Math.min(several, map.cost(usualDetail === 3 ? 1 : 10));
      equal(map.sound, true, "drawn without errors");
      times.push(`   3D: five looks on one map, detail ${map.detail}: ${several.toFixed(1)} ms, one look ${once.toFixed(1)} ms`);
      for (const _ of all) await map.undo();
      equal(map.hasLooks, false, "all undone");
      map.brushSize = USUAL_RADIUS;
      map.setQuality(usualDetail);
      if (several > most) throw new Error(`it takes ${several.toFixed(1)} ms, and one look ${once.toFixed(1)}`);
    });

    await check("after all styles a map in 3D is as before", async () => {
      for (const part of PARTS) reset(part);
      relief()!.sketch(undefined);
      relief()!.setQuality(usualDetail);
      choosePolitical(state().overview.maps[0].political[0].id);
      await until("the political map again", () => state().political);
      otherDrawing();
      await until("the picture again", () => relief() && !relief()!.clean, 20);
      await wait(300);
    });

    await check("a map in 3D moves smoothly enough, and stands still without work", async () => {
      const box = document.querySelector<HTMLElement>(".relief")!;
      const took: number[] = [];
      let last = performance.now();
      const from = last;
      for (let i = 0; i < 90 && last - from < 8000; i++) {
        box.dispatchEvent(new WheelEvent("wheel", { deltaY: i % 30 < 15 ? -60 : 60, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        took.push(now - last);
        last = now;
      }
      took.sort((a, b) => a - b);
      times.push(`   3D: usual picture ${Math.round(took[took.length >> 1])} ms, slow ones ${Math.round(took[Math.floor(took.length * 0.95)])} ms, detail ${relief()!.detail}`);
      setSetting("moves", "off");
      await wait(1500);
      const before = relief()!.drawings;
      await wait(500);
      equal(relief()!.drawings, before, "pictures drawn while nothing moves");
      setSetting("moves", "on");
    });

    await check("a road takes away only the trees that stand on it", async () => {
      const map = relief()!;
      const usual = map.detail;
      map.setQuality(0);
      const { relief: ground, grows } = map.soil;
      const full = plantForests({ relief: ground, grows, share: 1, patches: "medium", seed: 1, places: [], distance: 0 }).forest;
      map.sketch(full);
      const { groves } = map;
      const near = (points: [number, number][], reach: number) => points.reduce((n, [u, v]) => n + map.treesNear(u, v, reach), 0);
      // A straight road through the thickest forest.
      const lines = [0.3, 0.4, 0.5, 0.6, 0.7].map((v) => Array.from({ length: 41 }, (_, i): [number, number] => [0.3 + i * 0.01, v]));
      const line = lines.reduce((best, now) => (near(now, 0.15) > near(best, 0.15) ? now : best));
      const [on, beside] = [near(line, 0.05), near(line, 0.2)];
      if (on < 20) throw new Error(`only ${on} trees where the road goes`);
      const { roads } = state().overview.maps[0];
      try {
        // It ends at no pin, so it is only as long as its inner points.
        map.pave([{ id: "test", label: "", from: "", to: "", points: asPoints([line[0], ...line, line[40]]), automatic: false, open: true }]);
        const left = near(line, 0.2);
        equal([map.groves, near(line, 0.05)], [groves, 0], "groups of trees, and trees on the road");
        if (left < beside * 0.5) throw new Error(`${left} of ${beside} trees are left beside the road`);
        const { grows: still } = map.soil;
        equal(full.some((has, cell) => isWood(has) && !still(cell)), false, "new trees can stand beside it");
        await wait(100);
        equal(map.sound, true, "drawn without errors");
        map.pave(roads);
        equal(near(line, 0.05), on, "the trees are back without the road");
      } finally {
        map.pave(roads);
        map.sketch(undefined);
        map.setQuality(usual);
      }
    });

    await check("trees on a map in 3D are as fine as the user wants", async () => {
      const map = relief()!;
      const usual = map.detail;
      map.setQuality(usual === 3 ? 3 : 0);
      const { relief: ground, grows } = map.soil;
      map.sketch(plantForests({ relief: ground, grows, share: 1, patches: "medium", seed: 1, places: [], distance: 0 }).forest);
      try {
        const triangles = (["low", "near", "high"] as const).map((name) => {
          setSetting("treeDetail", name);
          const cost = map.cost(usual === 3 ? 1 : 10);
          times.push(`   3D: full of forest, trees “${name}”, detail ${map.detail}: ${cost.toFixed(1)} ms, ${Math.round(map.triangles / 1000)} thousand triangles`);
          return map.triangles;
        });
        equal(map.sound, true, "drawn without errors");
        // A small or coarse picture may have no tree that is large enough for more.
        if (!(triangles[0] <= triangles[1] && triangles[1] <= triangles[2] && triangles[0] < triangles[2])) throw new Error(`triangles: ${triangles.join(", ")}`);
      } finally {
        reset("treeDetail");
        map.sketch(undefined);
        map.setQuality(usual);
      }
    });

    await check("the options change a map in 3D while it is open", async () => {
      const usual = relief()!.detail;
      const { groves } = relief()!;
      const level = async (quality: Value<"quality">) => {
        setSetting("quality", quality);
        await wait(100);
        return relief()!.detail;
      };
      try {
        equal([await level("medium"), await level("high")], [1, 0], "levels");
        const { relief: ground, grows } = relief()!.soil;
        relief()!.sketch(plantForests({ relief: ground, grows, share: 1, patches: "medium", seed: 1, places: [], distance: 0 }).forest);
        const all = relief()!.groves;
        setSetting("trees", "fewer");
        if (all < 5 || relief()!.groves > all / 2) throw new Error(`${relief()!.groves} of ${all} trees`);
        setSetting("shadows", "off");
        setSetting("fps", "on");
        const box = document.querySelector<HTMLElement>(".relief")!;
        for (let i = 0; i < 3; i++) {
          box.dispatchEvent(new WheelEvent("wheel", { deltaY: i % 2 ? 60 : -60, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
          await wait(100);
        }
        const shown = await until("the pictures a second", () => document.querySelector(".fps")?.textContent);
        if (!shown.endsWith(texts.levels[0])) throw new Error(`the display says ${shown}`);
        equal(relief()!.sound, true, "the graphics card takes it");
        setSetting("fps", "off");
        await until("no display", () => !document.querySelector(".fps"));
      } finally {
        for (const name of SETTING_NAMES) reset(name);
        relief()!.sketch(undefined);
      }
      // Without a graphics card it starts from the lowest again.
      relief()!.setQuality(usual);
      equal(relief()!.groves, groves, "trees as before");
    });
  }
  // The next steps are about the flat map.
  if (relief() && "strength" in relief()!) button3d();
  await until("the flat map", () => document.querySelector(".leaflet-image-layer"));

  const field = (name: string) =>
    [...document.querySelectorAll<HTMLElement>("#page .field")].find((f) => f.querySelector("h2")!.textContent === name)!;
  const change = (control: HTMLInputElement | HTMLSelectElement, value: string) => {
    control.value = value;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const choose = (selector: string, text: string) => {
    const select = document.querySelector<HTMLSelectElement>(selector)!;
    change(select, [...select.options].find((o) => o.text.trim() === text)!.value);
  };

  await check("a template gives a page fields, and they keep what is written", async () => {
    await openRecord("Akçakale");
    choose("#template", "Settlement");
    await until("fields", () => field("Population"));
    const kind = field("Type").querySelector<HTMLElement>(".tiptap")!;
    kind.focus();
    await type("Harbour town");
    // Before the first save has ended.
    await wait(520);
    await type(" and market");
    change(field("Population").querySelector("input")!, "1200");
    await saved();
    field("Ruler").querySelector("input")!.value = "yelda";
    field("Ruler").querySelector("form")!.requestSubmit();
    await until("ruler", () => field("Ruler").querySelector(".chip")?.textContent?.includes("Yelda"));
    field("Residents").querySelector("input")!.value = "Orhun";
    field("Residents").querySelector("form")!.requestSubmit();
    await until("offer", () => dialog("ask").open);
    click("#ask button", texts.createRecord);
    await until("resident", () => field("Residents").querySelector(".chip")?.textContent?.includes("Orhun"));
    await openRecord("Akçakale");
    equal(field("Type").querySelectorAll(".tiptap").length, 1, "values of a field");
    equal(field("Type").querySelector(".tiptap")!.textContent, "Harbour town and market", "text");
    equal(field("Population").querySelector("input")!.value, "1200", "number");
    await openRecord("Yelda");
    equal(field(texts.links).textContent, `LinksgovernsAkçakale⋯×${texts.addLink}`, "link on the other page");
  });

  await check("without its template a page still shows what was written", async () => {
    await openRecord("Akçakale");
    choose("#template", texts.noTemplate);
    await until("no fields", () => !field("Ruler"));
    equal(titled("Type")?.textContent, "Harbour town and market", "text");
    equal(field("Population").textContent, `Population1200?⋯${texts.edit}`, "number");
    choose("#template", "Settlement");
    await until("fields", () => field("Ruler"));
    equal(field("Population").querySelector("input")!.value, "1200", "number again");
  });

  await check("choices and dates", async () => {
    await openRecord("Orhun");
    choose("#template", "Character");
    await until("fields", () => field("Status"));
    change(field("Status").querySelector("select")!, "Missing");
    choose("#template", "Organization");
    await until("other fields", () => field("Founded"));
    equal(titled("Status")?.textContent, "Missing", "earlier choice");
    const [year, day] = field("Founded").querySelectorAll("input");
    year.value = "256";
    change(year, "256");
    change(field("Founded").querySelector("select")!, "3");
    change(day, "14");
    await openRecord("Akçakale");
    await openRecord("Orhun");
    const shown = [...field("Founded").querySelectorAll<HTMLInputElement>("input, select")].map((i) => i.value);
    equal(shown, ["256", "3", "14"], "date");
    choose("#template", "Character");
    await until("fields", () => field("Status"));
    equal(field("Status").querySelector("select")!.value, "Missing", "choice");
    equal(field("Founded").textContent, `Founded14 Month 3 256?⋯${texts.edit}`, "earlier date");
  });

  const headings = () => [...document.querySelectorAll("article h2")].map((h) => h.textContent);
  const editSection = (title: string, what: string) => {
    const article = [...document.querySelectorAll("article")].find((a) => a.querySelector("h2")?.textContent === title)!;
    article.querySelector<HTMLElement>(".aside > button")!.click();
    click("#ask button", what);
  };
  await check("sections can be added, renamed, moved, deleted and brought back", async () => {
    await openRecord("İnci Koyu");
    for (const title of ["History", "Secrets"]) {
      click("#add-section");
      fill("#ask input", title);
      submit("#ask form");
      await until(title, () => titled(title));
    }
    titled("History")!.focus();
    await type("Older than the harbour.");
    editSection("Secrets", texts.moveUp);
    await until("moved up", () => headings().join() === "Description,Secrets,History");
    editSection("Description", texts.moveDown);
    await until("moved down", () => headings().join() === "Secrets,Description,History");
    editSection("History", texts.rename);
    fill("#ask input", "Tarih");
    submit("#ask form");
    await until("new heading", () => titled("Tarih")?.textContent === "Older than the harbour.");
    const gone = () => until("deleted", () => headings().join() === "Secrets,Description");
    deleteThis("#page", "Tarih");
    await gone();
    click(".undone button", texts.undo);
    await until("undone", () => headings().join() === "Secrets,Description,Tarih");
    editSection("Tarih", texts.delete);
    await gone();
    click("#trash");
    await until("trash", () => dialog("ask").textContent!.includes("İnci Koyu, Tarih"));
    click("#ask button", texts.bringBack);
    await until("back", () => titled("Tarih")?.textContent === "Older than the harbour.");
    equal(headings(), ["Secrets", "Description", "Tarih"], "order");
    click("#ask button", texts.close);
  });

  await check("a link of any kind is shown on both pages, once", async () => {
    await openRecord("İnci Koyu");
    for (let i = 0; i < 2; i++) {
      click("#add-link");
      choose('[data-field="links"] select', "home of");
      field(texts.links).querySelector("input")!.value = "Yelda";
      const before = state().editors;
      field(texts.links).querySelector("form")!.requestSubmit();
      await until("page", () => state().editors !== before && state().editors.length);
      // Somebody lives here, so it is a place now, with a tab for people.
      equal([...document.querySelectorAll("#tab-people .chip")].map((c) => c.textContent), ["home ofYelda⋯×"], "links");
    }
    await openRecord("Yelda");
    equal(field(texts.links).textContent!.includes("lives inİnci Koyu"), true, "from the other side");
    const chip = [...document.querySelectorAll('[data-field="links"] .chip')].find((c) => c.textContent!.includes("İnci"))!;
    [...chip.querySelectorAll("button")].at(-1)!.click();
    await until("removed", () => !field(texts.links)?.textContent!.includes("İnci"));
  });

  const count = (name: string) => Number(category(name).querySelector("small")?.textContent ?? 0);
  await check("categories list records, and a record is in several", async () => {
    await openRecord("Akçakale");
    click("#by-category");
    equal(listed(".category").length, 16 + 1, "main categories");
    equal(count(texts.withoutCategory), state().overview.records.length, "without a category");
    // The list opens where the open record is.
    equal(listed(".record").length, state().overview.records.length, "records without a category");
    toggle(texts.withoutCategory);
    choose("#add-category", "Settlements & Locations");
    await until("first", () => document.querySelectorAll(".about .chip").length === 1);
    choose("#add-category", "Economy & Technology");
    await until("second", () => document.querySelectorAll(".about .chip").length === 2);
    equal(count("World Atlas"), 1, "count");
    toggle("World Atlas");
    toggle("Settlements & Locations");
    equal(listed(".record"), ["Akçakale"], "records");
    // A new record goes where the user is.
    await addRecord("Eski Liman");
    equal(listed(".record"), ["Akçakale", "Eski Liman"], "records with the new one");
    const color = () => getComputedStyle(document.querySelector("#page h1")!).color;
    const ofPlaces = color();
    click(".about .chip button");
    await until("taken out", () => listed(".record").length === 1);
    if (color() === ofPlaces) throw new Error("the page keeps the color of a place");
  });

  await check("own categories: adding, renaming, moving, deleting and bringing back", async () => {
    editCategory("Settlements & Locations", texts.newSubcategory);
    fill("#ask input", "Harbours");
    submit("#ask form");
    await until("subcategory", () => listed(".category").includes("Harbours"));
    toggle("Harbours");
    choose("#add-category", "Harbours");
    await until("record", () => listed(".record").includes("Eski Liman"));
    equal(document.getElementById("new-name")!.getAttribute("placeholder"), texts.newRecordIn("Harbours"), "where new ones go");
    editCategory("Harbours", texts.rename);
    fill("#ask input", "Limanlar");
    submit("#ask form");
    await until("new name", () => listed(".category").includes("Limanlar"));
    equal(document.querySelector(".about .chip span")!.textContent, "Settlements & Locations › Limanlar", "on the page");
    const gone = () => until("deleted", () => !listed(".category").includes("Limanlar"));
    point("Limanlar");
    click("#records .pointed .bin");
    await gone();
    click(".undone button", texts.undo);
    await until("undone", () => listed(".category").includes("Limanlar"));
    editCategory("Limanlar", texts.delete);
    await gone();
    recordId("Eski Liman");
    click("#trash");
    await until("trash", () => dialog("ask").open);
    click("#ask button", texts.bringBack);
    await until("back", () => listed(".category").includes("Limanlar") && count("Limanlar") === 1);
    click("#ask button", texts.close);
    toggle("Regional Maps");
    editCategory("Regional Maps", texts.moveUp);
    const atlas = () => listed(".category").indexOf("World Atlas");
    await until("moved", () => listed(".category")[atlas() + 1] === "Regional Maps");
    // Another name does not take its color away.
    const color = () => getComputedStyle(category("Atlas")).getPropertyValue("--topic");
    const before = getComputedStyle(category("World Atlas")).getPropertyValue("--topic");
    editCategory("World Atlas", texts.rename);
    fill("#ask input", "Atlas");
    submit("#ask form");
    await until("the new name", () => listed(".category").includes("Atlas"));
    equal(color(), before, "color");
    click("#all-records");
    equal(listed(".record").length, state().overview.records.length, "all records");
  });

  await check("the key takes back the last change, whatever it was, and does it again", async () => {
    await openRecord("Akçakale");
    (document.activeElement as HTMLElement | null)?.blur();
    const said = (did: string) => until(did, () => document.querySelector(".undone")?.textContent?.startsWith(did));
    const pinAt = () => pinNamed("Akçakale")!.x;
    const chips = () => document.querySelectorAll(".about .chip").length;
    const linked = () => [...document.querySelectorAll('#page .chip')].some((c) => c.textContent!.includes("Eski Liman"));
    const [at, had] = [pinAt(), chips()];
    const other = [...document.querySelector<HTMLSelectElement>("#add-category")!.options].at(-1)!.text.trim();

    await dragPin(marker("Akçakale"), 40);
    await until("the pin elsewhere", () => pinAt() > at);
    const moved = pinAt();
    await until("its page again", () => heading() === "Akçakale");
    choose("#add-category", other);
    await until("the category", () => chips() === had + 1);
    click("#add-link");
    choose('[data-field="links"] select', "home of");
    field(texts.links).querySelector("input")!.value = "Eski Liman";
    field(texts.links).querySelector("form")!.requestSubmit();
    await until("the link", linked);

    (document.activeElement as HTMLElement | null)?.blur();
    keyBack();
    await until("no link", () => !linked());
    await said("Undone");
    equal(chips(), had + 1, "the category before it");
    keyBack();
    await until("no category", () => chips() === had);
    keyBack();
    await until("the pin where it was", () => pinAt() === at);
    keyBack(true);
    await until("the pin moved again", () => pinAt() === moved);
    await said("Done again");
    keyBack(true);
    await until("the category again", () => chips() === had + 1);
    keyBack(true);
    await until("the link again", linked);
    keyBack(true);
    await said(texts.steps.nothingAgain);
    for (const gone of [() => !linked(), () => chips() === had, () => pinAt() === at]) {
      keyBack();
      await until("all as before", gone);
    }

    // What is taken back with a button is not taken back once more with the key.
    choose("#add-category", other);
    await until("the category", () => chips() === had + 1);
    const records = state().overview.records.length;
    point("Eski Liman");
    click("#records .pointed .bin");
    await until("deleted", () => state().overview.records.length === records - 1);
    click(".undone button", texts.undo);
    await until("back", () => state().overview.records.length === records);
    await openRecord("Akçakale");
    keyBack();
    await until("the step before that", () => chips() === had);
    equal(state().overview.records.length, records, "records");

    // A field keeps the key for its own words.
    const search = document.querySelector<HTMLInputElement>("#search")!;
    search.focus();
    search.value = "Ak";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    equal(keyBack(), false, "taken from the field");
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    press("Escape", search);
    search.blur();
    await wait(200);
    equal([chips(), pinAt()], [had, at], "the world while a field is used");
  });

  await check("a second world is apart from the first, and the first is as it was", async () => {
    const [records, first] = [state().overview.records.length, world()];
    click("#world");
    fill("#ask form input", "sample world");
    submit("#ask form");
    equal(dialog("ask").querySelector(".message")!.textContent, texts.worldExists("sample world"), "refusal");
    fill("#ask form input", "Trial");
    submit("#ask form");
    await until("second world", () => world() === "Trial" && !dialog("ask").open);
    await until("hint", () => document.getElementById("map-foot")!.textContent === texts.firstRecord);
    equal(pageShown(), false, "page shown");
    equal([state().overview.records.length, state().overview.maps.length], [0, 0], "records and maps");
    equal(document.querySelectorAll(".pin").length, 0, "pins shown");
    await addRecord("Trial Keep");
    atEnd();
    await type("Another one.");
    click("#world");
    click("#ask .row button", first);
    await until("first world", () => world() === first && state().overview.records.length === records);
    await until("its map", () => document.querySelectorAll(".pin").length === pins().length && pins().length > 0);
  });

  await check("a world can be deleted and brought back with what was written in it", async () => {
    const first = world();
    click("#world");
    click("#ask .row button", "Trial");
    await until("second world", () => world() === "Trial");
    equal(pageShown(), false, "page shown");
    equal(await stored("Trial Keep"), "Another one.", "text");
    click("#world");
    const row = () => [...document.querySelectorAll<HTMLElement>("#ask .row")].find((r) => r.textContent!.includes("Trial"))!;
    row().querySelector<HTMLElement>(".bin")!.click();
    await until("question", () => dialog("ask").querySelector("h2")!.textContent === texts.deleteWorldTitle("Trial"));
    click("#ask button", texts.delete);
    await until("first world", () => world() === first && !dialog("ask").open);
    click("#world");
    equal(row().querySelectorAll("button").length, 1, "ways to use a deleted world");
    click("#ask .row button", texts.bringBack);
    await until("second world", () => world() === "Trial");
    equal(await stored("Trial Keep"), "Another one.", "text");
    click("#world");
    click("#ask .row button", first);
    await until("first world", () => world() === first);
    await wait(300);
  });

  await check("the other computer receives without a button", async () => {
    const upToDate = () => document.getElementById("status")!.textContent!.includes(texts.bothUpToDate);
    let text = "";
    for (let i = 0; i < 40 && !(text.includes("şimşek") && upToDate()); i++) {
      text = await backend.otherComputer("The Grey Heron");
      await wait(300);
    }
    if (!text.includes("şimşek")) throw new Error(`it has "${text}"`);
    equal(upToDate(), true, "shown as up to date");
  });

  await check("what it writes appears in the open page, and the cursor stays", async () => {
    await openRecord("Akçakale");
    const editor = atEnd();
    await type("Written here.");
    await saved();
    await otherHas("Akçakale", "Written here.");
    editor.commands.setTextSelection(4);
    await until("quiet", () => state().overview.others_have_everything && state().sync.phase === "done");
    await backend.otherComputer("Akçakale", "Written here. And there.");
    await until("new text", () => titled("Description")?.textContent === "Written here. And there.");
    equal(editor.state.selection.from, 4, "cursor");
    equal(await stored("Akçakale"), "Written here. And there.", "stored text");
  });

  await check("an earlier text of a page can be taken back, and that too", async () => {
    const goBackTo = async (text: string) => {
      click(".head button", texts.history);
      const row = await until(`version "${text}"`, () =>
        [...document.querySelectorAll<HTMLElement>("#ask .version")].find((r) => r.querySelector("p")!.textContent === text),
      );
      row.querySelector("button")!.click();
      await until("the text on the page", () => titled("Description")?.textContent === text);
    };
    await goBackTo("Written here.");
    equal(await stored("Akçakale"), "Written here.", "stored text");
    await otherHas("Akçakale", "Written here.");
    await goBackTo("Written here. And there.");
    equal(await stored("Akçakale"), "Written here. And there.", "stored text");
    await otherHas("Akçakale", "Written here. And there.");
  });

  await check("the open world is deleted on the other computer", async () => {
    const first = world();
    click("#world");
    click("#ask .row button", "Trial");
    await until("second world", () => world() === "Trial");
    equal(pageShown(), false, "page shown");
    await otherHas("Trial Keep", "Another one.");
    await until("quiet", () => state().overview.others_have_everything && state().sync.phase === "done");
    await backend.otherComputer("Trial Keep", undefined, "Trial");
    await until("another world", () => world() === first);
    equal(document.getElementById("status")!.classList.contains("error"), false, "error shown");
    await openRecord("Akçakale");
    await until("quiet", () => state().overview.others_have_everything && state().sync.phase === "done");
  });

  await check("choice screen when both changed", async () => {
    await until("quiet", () => state().overview.others_have_everything && state().sync.phase === "done");
    // Changes here wait a moment before they are sent; the other is faster. Right after
    // a synchronization, so that the next one does not bring its text before this is saved.
    const before = state().sync.last_done;
    await until("a synchronization", () => state().sync.last_done !== before && state().sync.phase === "done");
    atEnd();
    await type(" Mine.");
    await backend.otherComputer("Akçakale", "Theirs.");
    const wanted = await until("question", () => state().sync.question);
    equal(wanted.changed_on_both, ["Akçakale, Description"], "changed on both");
    if (!dialog("choice").open) click("#attention");
    const shown = dialog("choice").textContent ?? "";
    for (const part of [texts.continueWith("Other computer"), "Last update", "Akçakale, Description"]) {
      if (!shown.includes(part)) throw new Error(`"${part}" is missing`);
    }
    const box = dialog("choice").getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) throw new Error("the choice screen does not fit");
    click('#choice [data-choice="other"]');
    await until("their text", () => titled("Description")?.textContent === "Theirs.");
    await until("no question", () => !state().sync.question && !dialog("choice").open);
  });

  await check("everything goes back to a backup, and that too", async () => {
    const backups = async () => {
      click("#world");
      click("#ask button", texts.backups);
      await until("backups", () => dialog("ask").textContent?.includes(texts.backUpNow));
    };
    const goBackTo = async (kind: string) => {
      const row = await until(kind, () =>
        [...document.querySelectorAll<HTMLElement>("#ask .row")].find((r) => r.textContent?.includes(kind)),
      );
      row.querySelector("button")!.click();
      click("#ask button", texts.goBack);
      await until("the world after going back", () => !dialog("ask").open && !pageShown());
      await openRecord("Akçakale");
    };
    await backups();
    const before = document.querySelector("#ask .row");
    click("#ask button", texts.backUpNow);
    await until("a new backup", () => document.querySelector("#ask .row") !== before);
    click("#ask button", texts.close);
    atEnd();
    await type(" After the backup.");
    await saved();
    await backups();
    await goBackTo(texts.backupKinds.full);
    equal(titled("Description")?.textContent, "Theirs.", "text of the backup");
    await backups();
    await goBackTo(texts.backupKinds.before_return);
    equal(titled("Description")?.textContent, "Theirs. After the backup.", "text from before going back");
    await until("quiet", () => state().sync.phase === "done");
    equal(state().sync.question, null, "question");
    await backups();
    click("#ask button", texts.exportNow);
    await until("the files", () => dialog("ask").textContent?.includes(texts.exported));
    click("#ask button", texts.close);
  });

  await check("a world from a file stands beside the others", async () => {
    const item = (id: string, body: object) => ({ id, at: 1798804800000, deleted: false, body });
    const file = {
      format: "world-builder",
      data_version: 10,
      items: [
        // A record may come before its world.
        item("file-record", {
          kind: "record", world: "file-world", name: "Çınar Köprüsü", template: null,
          home: { in: "world" }, copy_of: null, created: 1798804800000,
        }),
        item("file-world", { kind: "world", name: "World of a File" }),
      ],
      images: {},
    };
    const choose = async (text: string) => {
      click("#world");
      click("#ask button", texts.addWorld);
      const files = new DataTransfer();
      files.items.add(new File([text], "World.json", { type: "application/json" }));
      document.querySelector<HTMLInputElement>("#ask input[type=file]")!.files = files.files;
      click("#ask button", texts.add);
    };
    const refused = async () => {
      const message = () => document.querySelector("#ask .message")?.textContent;
      await until("the reason", () => message() && message() !== texts.adding);
      click("#ask button", texts.cancel);
    };
    const { name } = state().overview;
    await choose("not a world");
    await refused();
    equal(state().overview.name, name, "world after a file that is refused");
    await choose(JSON.stringify(file));
    await until("the world of the file", () => document.getElementById("world")!.textContent === "World of a File");
    await until("its record", () => state().overview.records.some((r) => r.name === "Çınar Köprüsü"));
    await choose(JSON.stringify(file));
    await refused();
    click("#world");
    click("#ask button", name);
    await until("the world from before", () => document.getElementById("world")!.textContent === name);
  });

  const giveFiles = async (...files: File[]) => {
    const given = new DataTransfer();
    for (const file of files) given.items.add(file);
    const input = document.querySelector<HTMLInputElement>("#import input[type=file]")!;
    input.files = given.files;
    input.dispatchEvent(new Event("change"));
  };
  const counts = () => document.querySelector("#import .counts")?.textContent;
  /** The box that ticks many at once, by its text. */
  const tick = (text: string) => click(`#import .all input[data-key="${text}"]`);

  await check("a PDF of a world becomes records and links, but only after a yes", async () => {
    const before = world();
    click("#world");
    click("#ask button", texts.importing.open);
    equal([dialog("ask").open, dialog("import").open], [false, true], "windows");
    // What cannot be read is refused with its reason, and the next file can be chosen.
    const reason = () => document.querySelector("#import .message:not(.calm)")?.textContent;
    await giveFiles(new File(["nothing"], "Notes.xyz"));
    await until("the reason", () => reason() === texts.importing.trouble.unknown);
    await giveFiles(pdfOf([[]]));
    await until("the reason", () => reason() === texts.importing.trouble.scanned);
    await giveFiles(
      pdfOf([
        [["The Vale of Orrin", 24, true], ["Characters", 18, true], ["Ada Fenn", 14, true], ["Home: Saltmoor", 10],
          ["Ada keeps the light over the harbour and writes down every ship that goes by, also the", 10], ["ones that nobody else has seen. She was born in Çığ Köprüsü.", 10],
          ["Secrets", 12, true], ["Afraid of the dark.", 10], ["Berric Stone", 14, true], ["A smith with one eye.", 10]],
        [["Places", 18, true], ["Saltmoor", 14, true], ["Ruler: Berric Stone", 10], ["A small harbour town.", 10],
          ["Çığ Köprüsü", 14, true], ["Şehrin ışığı İnce Göl'e vurur.", 10]],
      ]),
    );
    await until("what was found", () => counts(), 20);
    const names = () => [...document.querySelectorAll("#import .rows .name > span")].map((e) => e.textContent);
    equal(names(), ["Ada Fenn", "Berric Stone", "Saltmoor", "Çığ Köprüsü"], "records");
    // One link is only guessed from a sentence.
    equal(counts(), texts.importing.counts([4, 4], [2, 3], 0), "selected");
    tick(texts.importing.selectAll);
    equal(counts(), texts.importing.counts([4, 4], [3, 3], 0), "after select all");
    tick(texts.importing.selectAll);
    equal(document.querySelector<HTMLButtonElement>("#import footer .main")!.disabled, true, "nothing to add");
    tick(texts.importing.selectAll);
    // A record can be corrected before it is added.
    click("#import .rows .name", "Berric Stone");
    const name = document.querySelector<HTMLInputElement>("#import .first input")!;
    name.value = "Berric Stein";
    name.dispatchEvent(new Event("change"));
    equal(names()[1], "Berric Stein", "corrected name");
    equal(counts(), texts.importing.counts([4, 4], [3, 3], 0), "after correcting a name that a link needs");
    equal(world(), before, "world before the yes");
    equal(document.querySelector<HTMLInputElement>("#import footer > input")!.value, "The Vale of Orrin", "name of the world");
    click("#import footer .main");
    await until("the new world", () => world() === "The Vale of Orrin" && state().overview.records.length === 4);
    equal(dialog("import").open, false, "window after adding");
    const ada = await backend.page(state().overview.records.find((r) => r.name === "Ada Fenn")!.id);
    equal(ada.sections.map((s) => s.title), ["Description", "Secrets"], "sections");
    equal((await stored("Ada Fenn"))?.includes("goes by, also the ones that nobody"), true, "lines of a paragraph joined");
    equal(ada.links.map((l) => l.name), ["Çığ Köprüsü"], "links of a record");
    equal(ada.fields.flatMap((f) => f.links.map((l) => l.name)), ["Saltmoor"], "links in its fields");
    // All of it goes with one click.
    click(".undone button", texts.undo);
    await until("the world from before", () => world() === before);
  });

  await check("a Word file is added to the open world, and taken back", async () => {
    const [before, had] = [world(), state().overview.records.length];
    click("#world");
    click("#ask button", texts.importing.open);
    const old = state().overview.records[0].name;
    await giveFiles(await wordOf([["Places", "Heading1"], [old, "Heading2"], ["This one is there already."], ["Lantern Hill", "Heading2"], ["A hill with a light."]]));
    await until("what was found", () => counts());
    equal(counts(), texts.importing.counts([2, 2], [0, 0], 0), "selected for a new world");
    const into = document.querySelector<HTMLSelectElement>("#import footer select")!;
    into.value = "open";
    into.dispatchEvent(new Event("change"));
    equal(counts(), texts.importing.counts([1, 2], [0, 0], 1), "selected for this world");
    click("#import footer .main");
    const now = () => state().overview.records.length;
    await until("the record", () => now() === had + 1 && !dialog("import").open);
    equal([world(), state().overview.records.some((r) => r.name === "Lantern Hill")], [before, true], "world and record");
    click(".undone button", texts.undo);
    await until("the records from before", () => now() === had);
  });

  await check("another AI sorts notes without headings, and the text stays that of the file", async () => {
    click("#world");
    click("#ask button", texts.importing.open);
    await giveFiles(new File(["Mira Holt guards the north gate.\n\nThe north gate stands in Tarn.\n\nBuy bread."], "Notes.txt"));
    await until("what was found", () => counts());
    click("#import .ai");
    const prompt = document.querySelector<HTMLTextAreaElement>("#ai-prompt")!.value;
    equal(["1| Mira Holt guards the north gate.", "3| Buy bread."].filter((line) => !prompt.includes(line)), [], "lines missing in the prompt");
    const answer = document.querySelector<HTMLTextAreaElement>("#ai-answer")!;
    const message = () => document.querySelector("#import .ai-steps .message")!.textContent;
    answer.value = "I am sorry, I cannot do that.";
    click("#import button", texts.importing.readAnswer);
    equal(message(), texts.importing.noAnswer, "answer without a form");
    answer.value = "```\nRECORD | Mira Holt | person\nTEXT | Mira Holt | Description | 1\nRECORD | Tarn | place\nTEXT | Tarn | Description | 2\nLINK | Mira Holt | lives in | Tarn\n```";
    click("#import button", texts.importing.readAnswer);
    equal(message(), texts.importing.answerRead(2, 1), "answer");
    click("#import button", texts.importing.backToList);
    equal(counts(), texts.importing.counts([2, 2], [1, 1], 1), "selected");
    // Leaving asks first.
    click("#import footer button", texts.cancel);
    equal([dialog("ask").open, dialog("import").open], [true, true], "windows");
    click("#ask button", texts.importing.leaveNow);
    equal([dialog("ask").open, dialog("import").open], [false, false], "windows after leaving");
  });

  /** A map with names, as a drawing program would write them. */
  const mapWithNames = async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1200, 800];
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#d9cfa8";
    c.fillRect(0, 0, 1200, 800);
    c.fillStyle = "#2b2118";
    c.textAlign = "center";
    c.font = "34px serif";
    c.fillText("SALTMOOR", 300, 200);
    c.fillText("Çığ Köprüsü", 800, 250);
    c.fillText("Graywater", 350, 600);
    c.save();
    c.translate(850, 560);
    c.rotate(-0.5);
    c.fillText("Whispering Hills", 0, 0);
    c.restore();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    return new File([blob!], "Vale.png", { type: "image/png" });
  };

  await check("the names on a map become pins, sure ones at once and doubtful ones when they are taken", async () => {
    const before = world();
    click("#world");
    click("#ask button", texts.importing.open);
    const names = ["Saltmoor", "Çığ Köprüsü", "Greywater", "Lantern Hill"];
    const notes = ["# Vale", "## Places", ...names.flatMap((name) => [`### ${name}`, "A place."])].join("\n\n");
    await giveFiles(new File([notes], "Vale.md"), await mapWithNames());
    await until("what was found", () => counts());
    const into = document.querySelector<HTMLSelectElement>("#import footer select")!;
    equal(into.value, "new", "where it goes");
    click("#import footer .main");
    await until("the new world", () => world() === "Vale" && state().overview.maps.length === 1);
    const rows = (kind: string) => [...document.querySelectorAll(`#shaping .${kind}`)].map((e) => e.querySelector("span")!.firstChild!.textContent);
    await until("the draft", () => rows("check:not(.all)").length > 1, 60);
    equal(rows("sure").sort(), ["Saltmoor", "Çığ Köprüsü"], "sure pins");
    equal(rows("doubtful").sort(), ["Greywater", "Whispering Hills"], "doubtful pins");
    equal([...document.querySelectorAll("#shaping .put")].map((e) => e.textContent), ["Lantern Hill"], "not on the map");
    equal(state().overview.maps[0].pins.length, 0, "pins before the yes");
    // The same names are taken out of the picture before it is made to land and mountains.
    const written = await backend.mapWriting(state().overview.maps[0].image);
    equal(written.length >= document.querySelectorAll("#shaping .check:not(.all)").length, true, `${written.length} places with writing`);
    await until("the drafted pins", () => document.querySelectorAll(".pin").length === 4);
    const add = () => document.querySelector<HTMLButtonElement>("#shaping .actions .main")!;
    equal(add().textContent, texts.namePins.add(2), "what is taken at first");
    // What is not written there is put by hand.
    click("#shaping .put");
    const box = document.querySelector(".leaflet-image-layer")!.getBoundingClientRect();
    const at = { clientX: box.left + box.width * 0.5, clientY: box.top + box.height * 0.5, bubbles: true };
    document.querySelector(".leaflet-image-layer")!.dispatchEvent(new MouseEvent("click", at));
    await until("the pin by hand", () => add().textContent === texts.namePins.add(3));
    click("#shaping .all input");
    equal(add().textContent, texts.namePins.add(5), "after select all");
    add().click();
    await until("the pins", () => pins().length === 5 && document.getElementById("shaping")!.hidden);
    const { overview } = state();
    equal(pins().filter((p) => !overview.records.some((r) => r.id === p.record && r.name === p.label)), [], "pins without their records");
    // It points at what is just above the name.
    const salt = pinNamed("Saltmoor")!;
    equal([Math.abs(salt.x / 1e6 - 0.25) < 0.02, salt.y < 235000 && salt.y > 120000], [true, true], "place of a pin");
    click("#map-foot button", texts.undo);
    await until("no pins", () => pins().length === 0 && !state().overview.records.some((r) => r.name === "Whispering Hills"));
    click("#world");
    click("#ask button", before);
    await until("the world from before", () => world() === before);
  }, 90);

  // Apart from the others, because it adds to pages.
  await check("a quick note is kept and becomes part of a record", async () => {
    await openWorld(await backend.createWorld("Table"));
    await addRecord("Grey Inn");
    atEnd();
    await type("Everybody knows this inn.");
    await saved();
    await addRecord("The Hooded Guest");
    document.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyN", ctrlKey: true, shiftKey: true }));
    await until("a place to write", () => document.activeElement?.closest("#note"));
    writeIn("#note", "The cellar has a second door.");
    submit("#ask form");
    await until("the note in the list", () => dialog("ask").textContent?.includes("second door"));
    await until("the number of notes", () => document.getElementById("notes")!.textContent === texts.quickNotes(1));
    // A note that is deleted takes nothing away that is being written.
    writeIn("#note", "Half a thought");
    click("#ask .row .bin");
    await until("no note", () => dialog("ask").open && !document.querySelector("#ask .row"));
    equal(linesIn("#note"), "Half a thought", "what was being written");
    await until("the way back", () => document.querySelector("#ask .undone"));
    click(".undone button", texts.undo);
    await until("the note again", () => document.querySelector("#ask .row"));
    click("#ask button", texts.file);
    fill("#ask form input", "Grey Inn");
    submit("#ask form");
    await opened("Grey Inn");
    equal(titled(texts.noteTitle)?.textContent, "The cellar has a second door.", "section");
    equal(document.getElementById("notes")!.textContent, texts.quickNotes(0), "notes that wait");
  });

  await check("a table in a note, a card of a creature and the search", async () => {
    const note = "Prices\n| Ware | Price |\n| --- | --- |\n| Oil \\| lamp | 2 silver<br>or a favor |\nAsk again.";
    await backend.addNote(note);
    click("#notes");
    const row = await until("the note", () => document.querySelector("#ask .row .what"));
    equal([...row.querySelectorAll("th, td")].map((c) => c.textContent), ["Ware", "Price", "Oil | lamp", "2 silver\nor a favor"], "cells");
    equal([...row.querySelectorAll("p")].map((p) => p.textContent), ["Prices", "Ask again."], "lines");
    const area = areaIn("#note");
    area.view.focus();
    (await until("the button in a window", () => document.querySelector<HTMLElement>("#ask .add-table"))).click();
    await type("Hour");
    equal(area.view.dom.querySelector("th")!.textContent, "Hour", "a table in a note");
    submit("#ask form");
    await until("both", () => document.querySelectorAll("#ask .row").length === 2);
    const all = (await backend.notes()).map((n) => n.text);
    equal(all.includes("| Hour | | |\n| --- | --- | --- |\n| | | |\n| | | |"), true, `stored: ${JSON.stringify(all)}`);
    for (const { id } of await backend.notes()) await backend.deleteNote(id);
    dialog("ask").close();
    equal(statBlock(note).map((e) => e.localName), ["p", "div", "p"], "the text of a creature");
    equal(excerpt(note, []), "Prices Ware · Price Oil | lamp · 2 silver or a favor Ask again.", "as the search shows it");
    const [, table] = readMarkdown("Text\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\nEnd");
    equal([table.text, table.markdown], ["A · B\n1 · 2", "| A | B |\n|---|---|\n| 1 | 2 |"], "from a file");
  });

  await check("a page shows its description to players, or only some words of it", async () => {
    const name = "Salt Market";
    await addRecord(name);
    atEnd();
    await type("A market with a hidden gate.");
    await saved();
    const id = recordId(name);
    const inn = recordId("Grey Inn");
    const row = () => [...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.querySelector("span")!.textContent === name)!;
    const extra = await backend.addSection(id, "Rumors");
    await backend.saveText(extra, `The owner is at the [Grey Inn](record:${inn}). Nobody knows.`);
    const seen = async () => ((await backend.forPlayers()).records.some((r) => r.id === id) ? (await backend.page(id, true)).sections.map((s) => [s.title, asText(s.content)]) : []);
    const asText = (c: Content) => (c.type === "text" ? c.value : "");
    await openRecord("Grey Inn");
    await openRecord(name);
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>("#ask[open] .showing input")];

    click(".head .menu button", texts.showing.open);
    await until("the question", () => boxes().length === 2);
    equal(boxes().map((b) => b.checked), [true, false], "only the description at first");
    equal(document.querySelector("#ask .named")?.textContent, texts.showing.names("Grey Inn"), "a name whose page is hidden");
    submit("#ask form");
    await until("the open eye", () => document.querySelector(`#page [aria-label="${texts.playersSee("Description")}"]`));
    equal(await seen(), [["Description", "A market with a hidden gate."]], "for players");
    await undoChange();
    await until("the closed eye", () => document.querySelector(`#page [aria-label="${texts.playersDoNotSee("Description")}"]`));
    equal(await seen(), [], "after undoing");

    // The same from the list, and nothing chosen hides it again.
    fromMenu(row(), texts.showing.open);
    await until("the question again", () => boxes().length === 2);
    submit("#ask form");
    await until("shown from the list", () => document.querySelector(`#page [aria-label="${texts.playersSee("Description")}"]`));
    fromMenu(row(), texts.showing.open);
    await until("the question once more", () => boxes()[0]?.checked);
    boxes()[0].click();
    equal(document.querySelector("#ask form .main")!.textContent, texts.showing.hide, "what the button says");
    submit("#ask form");
    await until("hidden", () => document.querySelector(`#page [aria-label="${texts.playersDoNotSee("Description")}"]`));

    // Some words alone, with their link.
    const { editor } = state().editors.at(-1)!;
    editor.view.focus();
    editor.commands.setTextSelection({ from: 1, to: editor.state.doc.textContent.indexOf(" Nobody") + 1 });
    (await until("the bar", () => document.querySelector<HTMLElement>(".format-bar [data-format=tell]"))).click();
    await until("the tab", () => document.querySelector("#page [data-tab='own players']"));
    equal(await seen(), [[texts.showing.known, `The owner is at the [Grey Inn](record:${inn}).`]], "only these words");
    await undoChange();
    await until("no tab", () => !document.querySelector("#page [data-tab='own players']"));
    equal(await seen(), [], "after undoing that");

    // Everyday pages are not asked about. That somebody is a god could be a secret.
    const heading = async () => (await backend.page(id)).heading.now;
    const choice = () => document.querySelector<HTMLSelectElement>("#ask[open] .found-under select");
    click(".head .menu button", texts.showing.open);
    await until("the question without a heading", () => boxes().length === 2);
    equal(!!choice(), false, "nothing to choose");
    click("#ask button", texts.cancel);
    const beliefs = state().overview.categories.find((c) => c.key === "beliefs_mythology")!;
    await backend.setCategory(id, beliefs.id, true);
    await openRecord("Grey Inn");
    await openRecord(name);
    equal(await heading(), "others", "not told by itself");
    click(".head .menu button", texts.showing.open);
    const list = await until("the headings", choice);
    equal(list.value, "beliefs", "what is offered");
    list.value = "characters";
    list.dispatchEvent(new Event("change"));
    submit("#ask form");
    await until("the open eye with a heading", () => document.querySelector(`#page [aria-label="${texts.playersSee("Description")}"]`));
    equal(await heading(), "characters", "the chosen heading");
    await undoChange();
    await until("the closed eye after the heading", () => document.querySelector(`#page [aria-label="${texts.playersDoNotSee("Description")}"]`));
    equal(await heading(), "others", "after undoing the heading");
    await backend.removeRecords([id]);
    await openRecord("Grey Inn");
  });

  await check("gaps list what is not decided first, then what is empty", async () => {
    click(`[aria-label="${texts.markUndecided(texts.noteTitle)}"]`);
    await until("the mark", () => document.querySelector(`[aria-label="${texts.undecided(texts.noteTitle)}"]`));
    click("#gaps");
    await until("the list", () => heading() === texts.gaps);
    const rows = [...document.querySelectorAll(".results button")].map((b) => b.textContent);
    equal(
      rows,
      [
        `Grey Inn${texts.gapUndecided(texts.noteTitle)}`,
        `The Hooded Guest${texts.gapEmpty("Description")}`,
      ],
      "gaps",
    );
    click(".results button", "Grey Inn");
    await opened("Grey Inn");
  });

  await check("every kind that is made by chance has a whole page", async () => {
    for (const kind of KINDS) {
      for (const sub of kind.subs) {
        for (let i = 0; i < 20; i++) {
          const made = make(kind.id, sub.id, { taken: (name) => name.startsWith("The ") && name.length < 9 });
          if (made.person) made.person.save = i % 2 === 0;
          for (const part of made.parts.filter(canChange)) makePart(made, part.title);
          const { records, links } = asDraft(made, { inCampaign: i % 3 === 0, has: () => true });
          equal(records.length, made.person?.save ? 2 : 1, `records of ${sub.id}`);
          if (made.person?.save && !links.length) throw new Error(`${made.person.title} has no link`);
          const texts = [...made.parts.map((p) => readable(p.text, made)), ...records.flatMap((r) => [r.name, r.category!, ...r.sections.flat(), ...r.fields.map(([, c]) => String(c.value))])];
          const odd = texts.find((t) => !t.trim() || /[{}]|undefined|\.\./.test(t));
          if (odd !== undefined) throw new Error(`${sub.id}: “${odd}”`);
        }
      }
    }
  });

  await check("pages made by chance do not repeat, also after a restart, and have the tone that was chosen", async () => {
    let all = "";
    const pages = Array.from({ length: 24 }, (_, i) => {
      // As if the window was closed after each page.
      const memory = new Memory(all, (now) => (all = now));
      const made = make("character", KINDS[0].subs[i % 15].id, { memory });
      memory.keep();
      return made;
    });
    for (const title of ["Personality", "Goals", "Secret", "At the table"]) {
      const told = pages.map((p) => readable(p.parts.find((part) => part.title === title)!.text, p));
      equal(new Set(told).size, told.length, `different texts for ${title}`);
    }
    const seen = new Set<string>();
    for (const tone of Object.keys(TONES) as Tone[]) {
      const writer = new Writer(LISTS, Math.random, new Memory(), { wanted: tone, of: toneOf });
      for (let i = 0; i < 40; i++) {
        const its = toneOf(writer.from("secret"));
        if (its && its !== tone) throw new Error(`a secret that is ${TONES[its]} instead of ${TONES[tone]}`);
        if (its) seen.add(its);
      }
    }
    equal(seen.size, 4, "tones that came");
  });

  await check("pages made by chance take names, peoples and places from the world", async () => {
    const given = ["Torvald", "Torbrand", "Valgard", "Brandolf", "Halvard", "Hallbrand", "Sigvald", "Sigbrand", "Garvald", "Harbrand", "Ormvald", "Orgard"];
    const family = ["Stonehelm", "Ironhelm", "Stonefell", "Ironfell", "Greyhelm", "Greyfell", "Stoneford", "Ironford", "Greyford", "Oakhelm", "Oakfell", "Oakford"];
    const records = [
      { id: "land", name: "Skarland", template: null },
      ...["Odvik", "Ranvik", "Skarholm"].map((name) => ({ id: name, name, template: "s" })),
      ...given.map((name, i) => ({ id: name, name: `${name} ${family[i]}`, template: "c" })),
    ];
    const overview = {
      records,
      templates: [{ id: "c", key: "character" }, { id: "s", key: "settlement" }],
      categories: [{ key: "nations_politics/nations_sovereignties", records: ["land"] }],
    } as unknown as Overview;
    const ties = records.slice(1).map((r) => ({ from: r.id, to: "land", key: "located_in" })) as unknown as Tie[];
    const world = new FromWorld(overview, ties, { species: given.map((name) => [name, "Skarling"]), women: [], men: given, dead: [], known: [] });
    equal(world.countries.map((c) => c.name), ["Skarland"], "countries");
    equal(world.peoples, ["Skarling"], "peoples");
    const memory = new Memory();
    const links: string[] = [];
    for (let i = 0; i < 60; i++) {
      const made = make("character", KINDS[0].subs[i % 15].id, { world, country: "land", sex: "man", memory });
      equal(made.now.people, "Skarling", "the people of the country");
      if (records.some((r) => r.name === made.name)) throw new Error(`${made.name} lives there already`);
      if (!/^(To|Va|Br|Ha|Si|Ga|Or)\S+ (St|Ir|Gr|Oa)\S+$/.test(made.name)) throw new Error(`${made.name} is not a name of that country`);
      const { records: saved } = asDraft(made, { inCampaign: false, has: () => true });
      links.push(...[...JSON.stringify(saved).matchAll(/\]\(record:(\w+)\)/g)].map(([, id]) => id).filter((id) => records.some((r) => r.id === id)));
    }
    if (!["Odvik", "Ranvik", "Skarholm"].some((place) => links.includes(place))) throw new Error("no place of the world is mentioned");
  });

  await check("a page made by chance becomes a record with its person, and can be undone", async () => {
    const before = state().overview.records.length;
    const t = texts.random;
    click("#random");
    await until("the kinds", () => heading() === texts.randomGenerator);
    equal(document.querySelectorAll("#random .tiles:not(.tables) button").length, KINDS.length, "kinds");
    const { known } = await backend.randomWorld(["a few words that no text has", "short"]);
    equal(known, [false, false], "texts of the world");
    click("#random .tiles button", "Settlement");
    equal(heading(), "Settlement", "the chosen kind");
    const ground = document.querySelector<HTMLSelectElement>("#random .options select")!;
    ground.value = "marsh";
    ground.dispatchEvent(new Event("change"));
    click("#random .tiles button", "Village");
    const named = () => document.querySelector<HTMLInputElement>("#random .name")!;
    const field = (title: string) => document.querySelector<HTMLTextAreaElement>(`#random dl [aria-label="${title}"]`)!;
    const lines = () => [...document.querySelectorAll<HTMLElement>("#random dd, #random .title + *")].map((e) => e.dataset.value ?? e.textContent);
    const people = Number(field("Population").value.replace(/,/g, ""));
    if (!(people >= 50 && people <= 1000)) throw new Error(`${people} people in a village`);
    const first = lines();
    click(`#random [aria-label="${t.another("Trouble")}"]`);
    equal(lines().filter((l, i) => l !== first[i]).length, 1, "parts that are new");
    equal(state().overview.records.length, before, "nothing is added yet");
    named().value = "Lower [Mirefold]";
    named().dispatchEvent(new Event("change"));
    // Everything can be typed over as well.
    const typeIn = (e: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      e.focus();
      e.value = value;
      e.dispatchEvent(new Event("input", { bubbles: true }));
      e.dispatchEvent(new Event("change", { bubbles: true }));
    };
    typeIn(field("Population"), "1119");
    equal(field("Population").value, "1,119", "a number that was typed");
    typeIn(field("Population"), "many");
    equal(field("Population").value, "1,119", "what is no number");
    typeIn(field("Defenses"), "A hedge");
    typeIn(field("Trade and resources"), "");
    const ruler = "Odda Fenwick";
    typeIn(document.querySelector<HTMLInputElement>("#random .person .name")!, ruler);
    if (!lines().some((l) => l!.includes(ruler))) throw new Error("the texts do not have the new name of the ruler");
    typeIn(document.querySelector<HTMLInputElement>(`#random [aria-label="${t.office}"]`)!, "Hedge warden");
    const rewrite = (title: string, change: (text: string) => string, key?: string) => {
      click(`#random [aria-label="${t.write(title)}"]`);
      const text = document.querySelector<HTMLTextAreaElement>("#random .text textarea")!;
      text.value = change(text.value);
      if (key) text.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      else text.dispatchEvent(new FocusEvent("blur"));
    };
    rewrite("Rule and law", (text) => `${text} Nobody minds.`);
    rewrite("People", () => "- Shy\n- Kind\nAnd late.");
    equal([...document.querySelectorAll("#random .text")].filter((e) => e.textContent === "ShyKindAnd late.").length, 1, "a list that was typed");
    rewrite("Places of note", (text) => {
      if (/^- |\*/m.test(text)) throw new Error(`signs to write in: ${text}`);
      return `${text}\nA new well`;
    });
    equal([...document.querySelectorAll("#random .text li")].some((e) => e.textContent === "A new well"), true, "one more point");
    rewrite("People", () => "Nobody", "Escape");
    equal(lines().includes("Nobody"), false, "after Esc");
    click('#random .person input[type="checkbox"]');
    const where = document.querySelector<HTMLInputElement>('#random .foot input')!;
    where.value = "Nowhere at all";
    where.dispatchEvent(new Event("input"));
    click("#random .main");
    equal(document.querySelector("#random .message")!.textContent, t.noSuchRecord("Nowhere at all"), "a place that is not there");
    where.value = "grey inn";
    where.dispatchEvent(new Event("input"));
    click("#random .main");
    await opened("Lower [Mirefold]");
    const { records, categories } = state().overview;
    equal(records.length, before + 2, "records");
    const [town, person] = ["Lower [Mirefold]", ruler].map((name) => records.find((r) => r.name === name)!);
    const keys = (id: string) => categories.filter((c) => c.records.includes(id)).map((c) => c.key);
    equal([keys(town.id), keys(person.id)], [["world_atlas/settlements_locations"], ["characters/character_directory"]], "categories");
    const page = (await backend.page(town.id))!;
    if (!JSON.stringify(await backend.page(person.id)).includes("Hedge warden")) throw new Error("the office is not on the record");
    equal(page.fields.find((f) => f.name === "Ruler")!.links.map((l) => l.name), [ruler], "ruler");
    equal(page.fields.find((f) => f.name === "Region")!.links.map((l) => l.name), ["Grey Inn"], "where it lies");
    const kept = JSON.stringify(page);
    for (const typed of ["1119", "A hedge", "Nobody minds.", "- Shy\\n- Kind"]) if (!kept.includes(typed)) throw new Error(`“${typed}” is not on the record`);
    click(".undone button", texts.undo);
    await until("the page that was made", () => document.querySelector("#random .name"));
    equal([named().value, state().overview.records.length], ["Lower [Mirefold]", before], "after undoing");
    click("#random .back button", t.start);
    await openRecord("Grey Inn");
  });

  await check("a random table of one's own is written, rolled, found, kept as records and brought back", async () => {
    const t = texts.random;
    const before = state().overview.records.length;
    const write = (key: string, value: string) => {
      const field = document.querySelector<HTMLInputElement>(`#random form [data-key="${key}"]`)!;
      field.value = value;
      field.dispatchEvent(new Event("input"));
    };
    const message = () => document.querySelector("#random .message")!.textContent;
    const gives = (what: string) => {
      const list = document.querySelector<HTMLSelectElement>("#random form select")!;
      list.value = what;
      list.dispatchEvent(new Event("change"));
    };
    const results = () => [...document.querySelectorAll("#random .rolled li > div")].map((e) => e.textContent!);

    click("#random");
    await until("the kinds", () => heading() === texts.randomGenerator);
    for (const { name } of READY) {
      click("#random .tables button", name);
      equal(heading(), name, "a ready table");
      click("#random .main");
      click("#random .main");
      equal(results().length, 2, `results of ${name}`);
      click("#random .back button", t.start);
    }

    click("#random .new");
    submit("#random form");
    equal(message(), t.needsName, "without a name");
    write("name", "Finds of the moor");
    submit("#random form");
    equal(message(), t.needsEntries, "without entries");
    gives("loot");
    write("entries", "A zinc thimble, {1d1+4} of them\n\nA {blue|blue} zinc cup");
    submit("#random form");
    await until("the new table", () => heading() === "Finds of the moor");
    equal(document.querySelectorAll("#random .entries li").length, 2, "entries");
    click("#random .main");
    click("#random .main");
    equal(results().sort(), ["A blue zinc cup", "A zinc thimble, 5 of them"], "what was rolled");

    fill("#search", "thimble");
    await until("the table among the results", () => document.querySelector(".results button")?.textContent?.includes("Finds of the moor"));
    click(".results button", "Finds of the moor");
    await until("the table", () => heading() === "Finds of the moor");
    const wanted = [...document.querySelectorAll("#random .rolled li")].find((e) => e.textContent!.includes("cup"))!;
    wanted.querySelector("button")!.click();
    await opened("A blue zinc cup");
    const record = state().overview.records.find((r) => r.name === "A blue zinc cup")!;
    equal(state().overview.categories.filter((c) => c.records.includes(record.id)).map((c) => c.key), ["world_systems_phenomena/special_materials_artifacts"], "where it went");
    click(".undone button", texts.undo);
    await until("the table again", () => heading() === "Finds of the moor");
    equal(state().overview.records.length, before, "after undoing");

    // Names of a people of one's own are used for the pages too.
    click("#random button", t.edit);
    gives("people");
    write("people", "Moorfolk");
    write("entries", "Pell Underreed");
    submit("#random form");
    await until("the names", () => document.querySelector("#random .entries")?.textContent === "Pell Underreed");
    click("#random .back button", t.start);
    click("#random .tiles button", "Character");
    const people = document.querySelector<HTMLSelectElement>("#random .options select")!;
    people.value = "Moorfolk";
    people.dispatchEvent(new Event("change"));
    click("#random .tiles button", "Mage");
    equal(document.querySelector<HTMLInputElement>("#random .name")!.value, "Pell Underreed", "a name of one's own");
    click("#random .back button", t.start);

    click("#random .tables button", "Finds of the moor");
    click(`#random [aria-label="${t.deleteTable("Finds of the moor")}"]`);
    await until("the kinds", () => heading() === texts.randomGenerator);
    equal((await backend.randomTables()).length, 0, "tables");
    click(".undone button", texts.undo);
    await until("the table that came back", () => heading() === "Finds of the moor");
    await backend.deleteRandomTable((await backend.randomTables())[0].id);
    await openRecord("Grey Inn");
  });

  await check("the player view shows only what was opened", async () => {
    const players = document.getElementById("players")!;
    const seen = () => players.innerText;
    click("#player-view");
    await until("nothing open", () => seen().includes(texts.nothingOpen));
    if (seen().includes("Grey Inn")) throw new Error("a private record is named");
    click("#players button", texts.leavePlayerView);
    click(`[aria-label="${texts.playersDoNotSee("Description")}"]`);
    await until("the open eye", () => document.querySelector(`[aria-label="${texts.playersSee("Description")}"]`));
    click("#player-view");
    await until("the open text", () => seen().includes("Everybody knows this inn."));
    for (const secret of ["second door", "Hooded", texts.noteTitle]) {
      if (seen().includes(secret)) throw new Error(`players see "${secret}"`);
    }
    fill("#players input", "cellar");
    await until("no result", () => seen().includes(texts.nothingFound));
    fill("#players input", "everybody");
    await until("a result", () => document.querySelector("#players .results button"));
    if (document.querySelector("#players [contenteditable=true]")) throw new Error("it can be written in");
    click("#players button", texts.leavePlayerView);
    equal(players.childElementCount, 0, "left behind");
    equal(heading(), "Grey Inn", "page");
  });

  await check("a page has pictures, and players see the open ones", async () => {
    await openRecord("Grey Inn");
    const captions = () => [...document.querySelectorAll("#page figcaption span")].map((e) => e.textContent);
    const add = async (caption: string) => {
      const before = captions().length;
      click("#add-picture");
      const files = new DataTransfer();
      files.items.add(await drawing(caption === "The sign" ? "#a83c32" : "#d9cfa8"));
      document.querySelector<HTMLInputElement>("#ask input[type=file]")!.files = files.files;
      fill("#ask label input", caption);
      submit("#ask form");
      await until(`the picture ${caption}`, () => captions().length === before + 1);
    };
    await add("The front");
    await add("The sign");
    equal(captions(), ["The front", "The sign"], "pictures");
    const edit = (name: string) => click(`#page [aria-label="${texts.edit}: ${name}"]`);
    edit("The sign");
    click("#ask button", texts.moveEarlier);
    await until("the new order", () => captions()[0] === "The sign");
    const shown = document.querySelector<HTMLImageElement>("#page figure img")!;
    await until("the small picture", () => shown.complete && shown.naturalWidth);
    click("#page figure > button");
    const large = await until("the large picture", () => document.querySelector<HTMLImageElement>("#picture img"));
    await until("its drawing", () => large.complete && large.naturalWidth);
    if (large.getBoundingClientRect().bottom > innerHeight) throw new Error("the large picture does not fit");
    click("#picture button", texts.close);

    deleteThis("#page figure", "The front");
    await until("one picture", () => captions().length === 1);
    click("#trash");
    await until("trash", () => dialog("ask").open);
    const row = [...document.querySelectorAll("#ask .row")].find((r) => r.textContent!.includes("Grey Inn, The front"))!;
    row.querySelector("button")!.click();
    await until("both pictures", () => captions().length === 2);
    click("#ask button", texts.close);

    click(`#page [aria-label="${texts.playersDoNotSee("The sign")}"]`);
    await until("the open eye", () => document.querySelector(`#page [aria-label="${texts.playersSee("The sign")}"]`));
    click("#player-view");
    await until("the player view", () => document.querySelector("#players figure"));
    const seen = [...document.querySelectorAll("#players figcaption")].map((e) => e.textContent);
    equal(seen, ["The sign"], "pictures for players");
    click("#players button", texts.leavePlayerView);
  });

  await check("other names, and what is only believed", async () => {
    await openRecord("Grey Inn");
    const field = (label: string) =>
      [...document.querySelectorAll("#ask label")]
        .find((l) => l.textContent?.startsWith(label))!
        .querySelector("input")!;
    click("#add-name");
    field(texts.otherName).value = "The Drowned Rat";
    field(texts.validTo).value = "240";
    submit("#ask form");
    await until("the name", () => document.querySelector(".names")?.textContent?.includes("until 240"));
    fill("#search", "drowned");
    const hit = await until("the result", () => document.querySelector(".results strong"));
    equal(hit.textContent, "Grey Inn", "found by its other name");
    fill("#search", "");
    await until("the page", () => document.querySelector(".names"));

    click(`#page [aria-label="${texts.details("Description")}"]`);
    const truth = document.querySelector<HTMLSelectElement>("#truth")!;
    truth.value = "false";
    fill("#believed-by", "the miller");
    field(texts.remark).value = "since the fire";
    submit("#ask form");
    const said = await until("the remark", () => document.querySelector("#page article .details"));
    equal(said.textContent, "Not true, believed by the miller, since the fire", "what is said");
    // The text is open, but not that it is false, nor who believes it.
    click("#player-view");
    const line = await until("it for players", () => document.querySelector("#players article .details"));
    equal(line.textContent, "Rumor, since the fire", "for players");
    if (document.getElementById("players")!.textContent!.includes("Drowned")) throw new Error("a private name is seen");
    click("#players button", texts.leavePlayerView);
    click(`#page [aria-label="${texts.details("Description")}"]`);
    document.querySelector<HTMLSelectElement>("#truth")!.value = "true";
    fill("#believed-by", "");
    field(texts.remark).value = "";
    submit("#ask form");
    await until("nothing said", () => !document.querySelector("#page article .details"));
  });

  await check("what a page is stands in one line, and opens for changing", async () => {
    await openRecord("Grey Inn");
    const line = () => document.getElementById("about-line")!;
    const shown = () => !!document.getElementById("template")!.getClientRects().length;
    equal([shown(), line().getAttribute("aria-expanded")], [false, "false"], "open at first");
    if (!line().textContent!.includes("The Drowned Rat")) throw new Error(`the line says ${line().textContent}`);
    if (line().getBoundingClientRect().height > 40) throw new Error("more than one line");
    line().click();
    equal(shown(), true, "after a click");
    // It stays so on the next page.
    await openRecord("The Hooded Guest");
    equal(shown(), true, "on another page");
    line().click();
    equal(shown(), false, "closed again");
  });

  await check("sections fold, stay folded, and open for what is found", async () => {
    await openRecord("Grey Inn");
    click("#add-section");
    fill("#ask input", "Kilerler");
    submit("#ask form");
    await until("the section", () => titled("Kilerler"));
    atEnd();
    await type("Zeytinyağı küpleri.");
    await saved();
    const seen = (title: string) => !!titled(title)!.getClientRects().length;
    const arrow = () => titled("Kilerler")!.closest("article")!.querySelector<HTMLElement>(".fold")!;
    arrow().click();
    equal([seen("Kilerler"), arrow().getAttribute("aria-expanded")], [false, "false"], "folded");
    await openRecord("The Hooded Guest");
    await openRecord("Grey Inn");
    equal(seen("Kilerler"), false, "still folded");
    fill("#search", "zeytinyağı");
    (await until("the result", () => document.querySelector<HTMLElement>(".results button"))).click();
    await until("the page", () => titled("Kilerler") && seen("Kilerler"));
    click("#page .menu button", texts.foldAll);
    const all = document.querySelectorAll("#page article[data-section]").length;
    const closed = () => document.querySelectorAll("#page article[data-folded]").length;
    equal(closed(), all, "folded together");
    click("#page .menu button", texts.unfoldAll);
    equal([closed(), seen("Kilerler")], [0, true], "unfolded together");
    click(`#page [aria-label="${texts.deleteThis("Kilerler")}"]`);
    await until("deleted", () => !titled("Kilerler"));
  });

  await check("a template gets new fields, and what was written in a deleted one stays", async () => {
    const card = () => [...document.querySelectorAll(".template")].find((c) => c.textContent?.includes("Inn sign"));
    const names = () => [...(card()?.querySelectorAll("li > span") ?? [])].map((e) => e.firstChild!.textContent);
    const has = (...expected: string[]) =>
      until(`the fields ${expected}`, () => JSON.stringify(names()) === JSON.stringify(expected));
    const inCard = (text: string, row?: string) => {
      const rows = [...card()!.querySelectorAll("li")];
      const area = row ? rows.find((r) => r.textContent?.includes(row))! : card()!.querySelector(".buttons")!;
      [...area.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent)?.includes(text))!.click();
    };
    const select = (label: string, value: string) => {
      const field = [...document.querySelectorAll("#ask label")].find((l) => l.textContent?.startsWith(label))!;
      const input = field.querySelector("select")!;
      input.value = value;
      input.dispatchEvent(new Event("change"));
    };
    click("#templates");
    await until("the templates", () => heading() === texts.templates);
    click("#page > button", texts.newTemplate);
    fill("#ask form input", "Inn sign");
    submit("#ask form");
    await until("the new template", card);
    inCard(texts.newField);
    fill("#ask form input", "Motto");
    submit("#ask form");
    await has("Motto");
    inCard(texts.newField);
    fill("#ask form input", "Shape");
    select(texts.fieldHolds, "choice");
    document.querySelector<HTMLTextAreaElement>("#ask textarea")!.value = "Round\n\nSquare\nRound";
    submit("#ask form");
    await has("Motto", "Shape");
    inCard(texts.moveUp, "Shape");
    await has("Shape", "Motto");

    const template = state().overview.templates.find((t) => t.name === "Inn sign")!.id;
    await openRecord("Grey Inn");
    await backend.setTemplate(recordId("Grey Inn"), template);
    await openRecord("The Hooded Guest");
    await openRecord("Grey Inn");
    const shape = document.querySelector<HTMLSelectElement>('#page select[aria-label="Shape"]')!;
    equal([...shape.options].map((o) => o.text), [texts.notChosen, "Round", "Square"], "choices");
    shape.value = "Square";
    shape.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(300);

    click("#templates");
    await until("the templates", () => heading() === texts.templates);
    deleteThis("#page", "Shape");
    await has("Motto");
    await openRecord("Grey Inn");
    if (!document.getElementById("page")!.innerText.includes("Square")) throw new Error("the value is gone");
    // The trash of this world has the field.
    click("#trash");
    await until("the field in the trash", () => document.body.innerText.includes("Inn sign, Shape"));
  });

  const table = state().worlds.find((w) => w.name === "Table")!.id;
  const inn = recordId("Grey Inn");
  const described = async () => (await backend.page(inn)).sections.find((s) => s.title === "Description")!;
  const says = (text: string) => ({ type: "text", value: text });

  await check("a campaign asks how it deals with its world, and opens", async () => {
    click("#world");
    click("#ask button", texts.newCampaign);
    fill("#ask form input", "The Long Road");
    submit("#ask form");
    equal(document.querySelector("#ask .message")?.textContent, texts.chooseMode, "without a mode");
    document.querySelector<HTMLInputElement>("#ask input[value=keep_differences]")!.checked = true;
    submit("#ask form");
    await until("the campaign", () => world() === "Table › The Long Road");
    await openRecord("Grey Inn");
  });

  await check("what is written in a campaign stays there until it is approved", async () => {
    const before = (await described()).content;
    const { editor } = state().editors.find((e) => e.id !== null && titled("Description")!.contains(e.editor.view.dom))!;
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type(" It burned down.");
    await saved();
    const button = `[aria-label="${texts.differsHere("Description")}"]`;
    await until("the mark", () => document.querySelector(button));
    if (!document.querySelector(`[aria-label="${texts.playersDoNotSee("Description")}"]`)) {
      throw new Error("the campaign's own words are open");
    }
    if (document.activeElement !== editor.view.dom) throw new Error("the cursor is gone");
    await openWorld(table);
    equal((await described()).content, before, "the world");

    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns[0].id);
    // What is of the world goes in categories of the campaign only.
    click("#select-records");
    const row = [...document.querySelectorAll<HTMLElement>("#records .record")].find((e) => e.textContent!.includes("Grey Inn"));
    if (!row) throw new Error("the inn is not in the list");
    row.click();
    click("#chosen button", texts.addTo);
    const offered = document.querySelectorAll("#ask .pick button").length;
    dialog("ask").close();
    click("#select-records");
    equal(offered, state().overview.categories.filter((c) => c.own).length, "categories for it");
    await addRecord("Mira the Smith");
    click("#for-the-world");
    await until("the proposals", () => document.querySelectorAll(".proposals > li").length === 2);
    if (!document.querySelector(".proposals ins")?.textContent?.includes("It burned down.")) throw new Error("no text");
    if (!document.querySelector<HTMLButtonElement>("#approve")!.disabled) throw new Error("nothing is chosen yet");
    const box = document.querySelector<HTMLInputElement>(".proposals input")!;
    box.click();
    click("#approve");
    await until("the approval", () => document.querySelectorAll(".proposals > li").length === 1);
    await openWorld(table);
    equal((await described()).content, says("Everybody knows this inn. It burned down."), "the world after it");
    equal(state().overview.records.find((r) => r.name === "Mira the Smith")?.standing, "not_yet", "new record");
  });

  await check("a session shows its cast beside the plan, and a page taken out comes back", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns[0].id);
    click("#sessions");
    await until("the sessions", () => heading() === texts.sessions);
    click("#page > button", texts.newSession);
    fill("#ask form input", "Smoke on the hill");
    submit("#ask form");
    await opened("Smoke on the hill");
    equal([...document.querySelectorAll("article h2")].map((h) => h.textContent), ["Preparation", "What happened"], "parts");
    fill("#cast form input", "Grey Inn");
    submit("#cast form");
    await until("the inn beside it", () => document.querySelector("#cast .card")?.textContent?.includes("It burned down."));
    const played = document.querySelector<HTMLInputElement>(".session input")!;
    played.value = "2026-05-02";
    played.dispatchEvent(new Event("change"));
    await until("the day", () => state().overview.campaign?.sessions[0].played_on === "2026-05-02");

    click("#sessions");
    await until("the sessions", () => heading() === texts.sessions);
    click("#page .results .bin");
    await until("no session", () => !document.querySelector("#page .results li"));
    equal(heading(), texts.sessions, "the list stays");
    click(".undone button", texts.undo);
    await until("the session again", () => document.querySelector("#page .results li"));

    await openRecord("Grey Inn");
    equal(document.getElementById("cast")!.hidden, true, "the panel");
    click(".head button", texts.delete);
    await until("the inn is out", () => !state().overview.records.some((r) => r.id === inn));
    click("#page > button", texts.undo);
    await opened("Grey Inn");
    await openWorld(table);
    if (state().overview.records.some((r) => r.name === "Smoke on the hill")) throw new Error("a session is in the world");
    if (document.body.hasAttribute("data-campaign")) throw new Error("it still looks like a campaign");
  });

  await check("the lists of a world and of its campaigns change places like two sheets", async () => {
    const nav = document.querySelector("nav")!;
    const still = () => until("the sheets to lie still", () => !nav.classList.contains("changing"));
    const sheets = () => document.querySelectorAll(".sheet").length;
    const road = "Table › The Long Road";
    click("#by-category");
    toggle("World Atlas");
    const ofWorld = listed(".category");
    click("#campaign-side");
    await until("the only campaign", () => world() === road);
    const moves = nav.classList.contains("changing");
    equal(sheets(), moves ? 2 : 1, "sheets on the way");
    equal(document.querySelector("nav")!.querySelectorAll("#records").length, 1, "lists that can be used");
    await still();
    equal(sheets(), 1, "sheets");
    const own = listed(".category");
    // Mira the Smith is of the campaign and in no category.
    equal(own.length, 14 + 2, "the campaign's categories, those without one, and its world");
    equal(own.includes("World Atlas"), false, "a category of the world");
    toggle(texts.fromWorld("Table"));
    equal(listed(".category").includes("World Atlas"), true, "the world's categories below");
    toggle(texts.fromWorld("Table"));

    // A new record goes where the user is.
    toggle("Factions & Reputation");
    toggle("Allies");
    await addRecord("The Ferrymen");
    equal(category("Allies").querySelector("small")?.textContent, "1", "records in it");

    click("#campaign-name");
    equal(listed(".record"), ["The Long Road"], "campaigns to choose from");
    click("#records .add button");
    fill("#ask form input", "The Short Road");
    document.querySelector<HTMLInputElement>("#ask input[value=keep_differences]")!.checked = true;
    submit("#ask form");
    await until("the second campaign", () => world() === "Table › The Short Road");
    equal(category("Factions & Reputation").querySelector("small"), null, "records of the other campaign");
    click("#campaign-name");
    click("#records .record", "The Long Road");
    await until("the first campaign", () => world() === road);

    // Two quick clicks leave nothing half way.
    click("#world-side");
    await until("the world", () => world() === "Table");
    click("#campaign-side");
    await until("the campaign that was open last", () => world() === road);
    click("#world-side");
    await until("the world again", () => world() === "Table");
    await still();
    equal(sheets(), 1, "sheets at the end");
    equal(listed(".category").slice(0, ofWorld.length), ofWorld, "the world's list as it was left");
  });

  await check("a campaign can be deleted and brought back, and its world stays", async () => {
    const [road, long] = ["Table › The Short Road", "Table › The Long Road"];
    const { campaigns } = state().worlds.find((w) => w.id === table)!;
    const short = campaigns.find((c) => c.name === "The Short Road")!;
    const names = () => state().overview.records.map((r) => r.name);
    const before = names();
    await openWorld(short.id);
    await addRecord("The Lamplighter");
    atEnd();
    await type("Knows every street.");
    await saved();
    await openWorld(table);
    equal(names().includes("The Lamplighter"), true, "what the campaign proposes is in the world");
    await openRecord("The Lamplighter");
    const question = texts.deleteCampaignTitle("The Short Road");
    const asked = () => until("the question", () => dialog("ask").open && dialog("ask").querySelector("h2")!.textContent === question);

    // From the list of campaigns, while it is open.
    await openWorld(short.id);
    click("#campaign-name");
    const row = [...document.querySelectorAll("#records li")].find((r) => r.textContent!.includes("The Short Road"))!;
    row.querySelector<HTMLElement>(".edit")!.click();
    click("#ask button", texts.deleteCampaign);
    await asked();
    if (!dialog("ask").textContent!.includes("1 record")) throw new Error("it does not say what goes with it");
    click("#ask button", texts.cancel);
    equal([dialog("ask").open, world()], [false, road], "after thinking again");
    row.querySelector<HTMLElement>(".edit")!.click();
    click("#ask button", texts.deleteCampaign);
    await asked();
    click("#ask button", texts.delete);
    await until("its world", () => world() === "Table" && !dialog("ask").open);
    equal(names(), before, "records of the world");
    click("#campaign-side");
    await until("the campaign that is left", () => world() === long);

    click("#world");
    click("#ask .row.inside button", texts.bringBack);
    await until("the campaign again", () => world() === road);
    equal(await stored("The Lamplighter"), "Knows every street.", "text");

    // From the list of worlds, while its world and a page of it are open.
    await openWorld(table);
    await openRecord("The Lamplighter");
    click("#world");
    const inList = [...document.querySelectorAll("#ask .row.inside")].find((r) => r.textContent!.includes("The Short Road"))!;
    inList.querySelector<HTMLElement>(".bin")!.click();
    await asked();
    click("#ask button", texts.delete);
    await until("the list of worlds", () => document.querySelector("#ask .row.inside > span")?.textContent?.includes("The Short Road"));
    click("#ask button", texts.close);
    equal(names(), before, "records of the world");
    equal(document.getElementById("page")!.textContent!.includes(texts.recordGone), true, "the open page");
    click("#trash");
    const deleted = await until("it in the trash", () =>
      [...document.querySelectorAll<HTMLElement>("#ask .row")].find((r) => r.textContent!.includes("The Short Road")),
    );
    deleted.querySelector("button")!.click();
    await until("the world with it", () => names().includes("The Lamplighter"));
    click("#ask button", texts.close);

    // On the other computer, while it is open here.
    await openWorld(short.id);
    // It has the text from before, so that does not tell when it has all the rest.
    const quiet = () => state().overview.others_have_everything && state().sync.phase === "done";
    for (let i = 0; i < 40 && !quiet(); i++) {
      await wait(250);
      await backend.otherComputer("The Lamplighter");
    }
    await until("quiet", quiet);
    await backend.otherComputer("The Lamplighter", undefined, "The Short Road");
    await until("its world", () => world() === "Table");
    equal(names(), before, "records of the world");
    equal(document.getElementById("status")!.classList.contains("error"), false, "error shown");
    await backend.bringBack(short.id);
    await openWorld(table);
    equal(names().includes("The Lamplighter"), true, "back again");
  });

  await check("a campaign from a file is linked to the world that is here", async () => {
    const harbor = await backend.createWorld("Harbor");
    await openWorld(harbor);
    await addRecord("Kestrel Inn");
    const kestrel = recordId("Kestrel Inn");
    const relation = state().overview.relations.find((r) => r.name === "lives in")!.id;
    const item = (id: string, body: object) => ({ id, at: 1798804800000, deleted: false, body });
    const home = { in: "campaign", campaign: "file-campaign", standing: "own" };
    const file = (world: string) => ({
      format: "world-builder",
      data_version: 10,
      items: [
        item("file-campaign", { kind: "campaign", world, name: "The Road of a File", mode: "keep_differences" }),
        item("file-guest", { kind: "record", world, name: "Işıl", template: null, home, copy_of: null, created: 1798804800000 }),
        item("file-text", {
          kind: "section", record: "file-guest", field: null, tab: "", title: "", content: { type: "text", value: "Asks for a room." },
          position: 1024, visibility: "private", truth: "true", believed_by: "", writing: "draft", home,
          period: { from: null, to: null, note: "" },
        }),
        item("file-link", {
          kind: "link", from: "file-guest", to: kestrel, relation, note: "", home, visibility: "private", truth: "true",
          period: { from: null, to: null, note: "" },
        }),
      ],
      images: {},
    });
    const choose = async (data: object) => {
      click("#records .add button", texts.addCampaign);
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify(data)], "Campaign.json", { type: "application/json" }));
      document.querySelector<HTMLInputElement>("#ask input[type=file]")!.files = files.files;
      click("#ask button", texts.add);
    };
    const refused = async () => {
      const message = () => document.querySelector("#ask .message")?.textContent;
      await until("the reason", () => message() && message() !== texts.adding);
      click("#ask button", texts.cancel);
    };
    click("#campaign-side");
    await choose(file("a world that is not here"));
    await refused();
    await choose(file(harbor));
    await until("the campaign of the file", () => world() === "Harbor › The Road of a File");
    await openRecord("Işıl");
    equal(await stored("Işıl"), "Asks for a room.", "text of the file");
    equal((await backend.page(kestrel)).links.map((l) => l.name), ["Işıl"], "who lives at the inn");
    click("#campaign-name");
    await choose(file(harbor));
    await refused();
    await openWorld(harbor);
    equal(state().overview.records.map((r) => r.name), ["Kestrel Inn"], "records of the world");
    await openWorld(table);
  });

  await check("maps from a file are added with their pins", async () => {
    const quay = await backend.createWorld("Quay");
    await openWorld(quay);
    await addRecord("Tern Rock");
    const image = new Uint8Array(await (await drawing()).arrayBuffer());
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", image));
    const name = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    let binary = "";
    for (const byte of image) binary += String.fromCharCode(byte);
    const item = (id: string, body: object) => ({ id, at: 1798804800000, deleted: false, body });
    const home = { in: "world" };
    const pin = (record: string, x: number) => ({
      kind: "pin", map: "file-map", record, title: "", note: "", x, y: 500_000, icon: "", color: "", from_zoom: 0,
      visibility: "private", home,
    });
    const file = JSON.stringify({
      format: "world-builder",
      data_version: 10,
      items: [
        item("file-map-pin", pin(recordId("Tern Rock"), 400_000)),
        item("file-map-pin-2", pin("file-shoal", 600_000)),
        item("file-map", {
          kind: "map", record: "file-shoal", name: "Shoals", image: name, relief: null, coast: null, size: [900_000, 600_000],
          position: 0, visibility: "private", home,
        }),
        item("file-shoal", {
          kind: "record", world: quay, name: "Şafak Shoal", template: null, home, copy_of: null, created: 1798804800000,
        }),
      ],
      images: { [name]: btoa(binary) },
    });
    const choose = () => {
      click("#add-map");
      click("#ask button", texts.addMaps);
      const files = new DataTransfer();
      files.items.add(new File([file], "Maps.json", { type: "application/json" }));
      document.querySelector<HTMLInputElement>("#ask input[type=file]")!.files = files.files;
      click("#ask button", texts.add);
    };
    choose();
    await until("the map of the file", () => state().map && pinNamed("Tern Rock"));
    await state().map!.ready;
    equal(state().overview.records.map((r) => r.name).sort(), ["Tern Rock", "Şafak Shoal"], "records");
    marker("Tern Rock").click();
    await opened("Tern Rock");
    choose();
    const message = () => document.querySelector("#ask .message")?.textContent;
    await until("the reason", () => message() && message() !== texts.adding);
    click("#ask button", texts.cancel);
    equal(state().overview.maps.length, 1, "maps");
    // Another map behind the same page, and back to the first.
    const inland = await backend.addMap("Inland", await (await drawing()).arrayBuffer());
    await openWorld(quay);
    await openRecord("Tern Rock");
    await until("both maps", () => state().overview.maps.length === 2);
    const chosen = () => document.getElementById("maps")!.dataset.map;
    equal(chosen(), "file-map", "the map of its pin");
    fromList("maps", "Inland");
    await until("the other map", () => state().map && !flat()!.markers.size);
    document.querySelector<HTMLButtonElement>("#steps button")!.click();
    await until("the first map again", () => chosen() === "file-map" && flat()?.markers.size === 2);
    equal(heading(), "Tern Rock", "page");
    // With a pin on both, its page leads to each.
    const { pin: another } = await backend.addPin(inland, "Tern Rock", 500_000, 500_000);
    await openWorld(quay);
    await openRecord("Tern Rock");
    const leads = () => [...document.querySelectorAll<HTMLElement>("#page .on-maps button")];
    equal(leads().map((b) => b.textContent), state().overview.maps.map((m) => m.name), "its maps");
    // A second page beside it would hide the map.
    click("#read-beside");
    equal(document.getElementById("second")!.hidden, false, "a second page");
    leads()[state().overview.maps.findIndex((m) => m.id === inland)].click();
    await until("its pin on the other map", () => chosen() === inland && flat()?.markers.get(another)?.getElement()?.classList.contains("marked"));
    equal(document.getElementById("second")!.hidden, true, "the second page made room");
    await openWorld(table);
  });

  await check("the party's way leads over the map, session by session", async () => {
    const campaign = state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id;
    await openWorld(campaign);
    click("#add-map");
    const files = new DataTransfer();
    files.items.add(await drawing());
    const input = document.querySelector<HTMLInputElement>("#ask input[type=file]")!;
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
    submit("#ask form");
    await until("the map", () => document.querySelector<HTMLImageElement>(".leaflet-image-layer")?.naturalWidth, 20);
    if (pageShown()) click("#close-page");
    await addPin(0.3, 0.5, "Old Ferry");
    await addPin(0.45, 0.35, "High Bridge");
    await addPin(0.62, 0.6, "Salt Cave");
    const [ferry, bridge] = ["Old Ferry", "High Bridge"].map((name) => pinNamed(name)!);
    const bend: [number, number] = [340_000, 380_000];
    await backend.addRoad(state().overview.maps[0].id, ferry.id, bridge.id, [[ferry.x, ferry.y], bend, [bridge.x, bridge.y]]);
    await openWorld(campaign);
    await until("the road", () => document.querySelector(".road-top"));

    const foot = () => document.getElementById("map-foot")!.textContent!;
    const session = () => state().overview.campaign!.sessions[0];
    const stops = () => session().stops.map((s) => s.name).join(", ");
    const lines = () => document.querySelectorAll(".way-line").length;
    click("#journey");
    await until("the session under the map", () => foot().includes("Smoke on the hill") && foot().includes(texts.noStops));
    click("#map-foot button", texts.addStops);
    // Its pins have no pages yet, and get them.
    for (const name of ["Old Ferry", "High Bridge", "Salt Cave"]) {
      marker(name).click();
      await until(`the stop ${name}`, () => stops().endsWith(name) && foot().includes(name));
    }
    equal(dialog("ask").open, false, "no question about a record");
    click("#map-foot button", texts.undoStop);
    await until("the last one is gone", () => stops() === "Old Ferry, High Bridge" && !foot().includes("Salt Cave"));
    marker("Salt Cave").click();
    await until("it is there again", () => stops() === "Old Ferry, High Bridge, Salt Cave" && lines() === 1);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    equal(foot().includes(texts.clickStops), false, "ended with Escape");

    const [way] = waysOf(state().overview.campaign!.sessions, state().overview.maps[0], 1.5);
    equal(way.line[1], bend.map((n) => n / 1e6), "along the road");
    equal(way.line.length > 10, true, "a bow where there is no road");
    equal(way.line.at(-1), way.party, "where it ends");
    const party = document.querySelector(".party-token")!.getBoundingClientRect();
    const cave = marker("Salt Cave").getBoundingClientRect();
    equal(Math.abs(party.left + party.width / 2 - cave.left - cave.width / 2) < 3 && party.bottom <= cave.top + 4, true, "the party above its pin");
    click("#play-journey");
    await until("it walks", () => foot().includes(texts.stopPlaying));
    click("#play-journey");
    await until("it stands", () => foot().includes(texts.play));

    click("#map-foot button", texts.openPage);
    await opened("Smoke on the hill");
    const listedStops = () => [...document.querySelectorAll(".journey li > button:first-child")].map((b) => b.textContent);
    equal(listedStops(), ["Old Ferry", "High Bridge", "Salt Cave"], "on the page of the session");
    click(`.journey li:last-child [aria-label="${texts.stopEarlier}"]`);
    await until("the new order", () => stops() === "Old Ferry, Salt Cave, High Bridge" && listedStops()[1] === "Salt Cave");
    click(`.journey [aria-label="${texts.removeStop("Salt Cave")}"]`);
    await until("one stop less", () => stops() === "Old Ferry, High Bridge" && listedStops().length === 2);
    await openRecord("Old Ferry");
    equal(document.querySelector("#page .visits")?.textContent?.includes(texts.session(session().number)), true, "the sessions of a place");
    click("#close-page");
    await until("the whole map", () => !pageShown());

    if (has3d) {
      turnMap();
      await until("the party in 3D", () => document.querySelector(".relief .party:not([hidden])"), 20);
      turnMap();
      await until("the flat map", () => lines() === 1);
    }
    click("#journey");
    equal(lines(), 0, "put away");
    await openWorld(table);
    equal(document.getElementById("journey")!.hidden, true, "in the world");
  });

  await check("the party stands on each map where the user puts it, and travels along a measured way", async () => {
    const campaign = state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id;
    await openWorld(table);
    equal(document.getElementById("party")!.hidden, true, "none in the world");
    await openWorld(campaign);
    await until("the map", () => flat()?.markers.size && document.querySelector<HTMLImageElement>(".leaflet-image-layer")?.naturalWidth, 20);
    if (pageShown()) click("#close-page");
    await showsAll("campaign", "differences");
    const now = () => state().overview.maps[0].party;
    const sign = () => document.querySelector<HTMLElement>("#map .party-sign");
    const foot = () => document.getElementById("map-foot")!.textContent!;
    const panel = () => document.getElementById("measured")!;
    const stopsNow = () => state().overview.campaign!.sessions[0].stops.map((s) => s.name).join(", ");
    const isAt = (x: number, y: number) => {
      const party = now();
      return !!party && Math.hypot(party.x / 1e6 - x, party.y / 1e6 - y) < 0.01;
    };
    const press = (x: number, y: number) => {
      const box = document.querySelector(".leaflet-image-layer")!.getBoundingClientRect();
      const at = { clientX: box.left + box.width * x, clientY: box.top + box.height * y, bubbles: true, cancelable: true };
      for (const kind of ["mousedown", "mouseup", "click", "dblclick"]) document.getElementById("map")!.dispatchEvent(new MouseEvent(kind, at));
    };

    // The second click of a double-click makes no pin there.
    const before = pins().length;
    click("#party button");
    await until("what to click", () => foot().includes(texts.clickParty));
    press(0.2, 0.3);
    await until("the party", () => isAt(0.2, 0.3) && sign() && foot().includes("Put here on"));
    equal([dialog("ask").open, pins().length], [false, before], "no pin");
    // On a pin it only stands at the same place.
    click("#map-foot button", texts.putElsewhere);
    marker("Old Ferry").click();
    const ferry = pinNamed("Old Ferry")!;
    await until("it is at the pin", () => now()?.x === ferry.x && now()?.y === ferry.y);
    equal([pageShown(), stopsNow()], [false, "Old Ferry, High Bridge"], "no page, and the journey stays");
    await undoChange();
    await until("it is back", () => isAt(0.2, 0.3));

    // It is seen with every zoom and without pins, until it is hidden.
    click("#party button:last-child");
    await until("it is hidden", () => now()?.hidden && !sign());
    click("#party button:last-child");
    await until("it is seen again", () => !now()?.hidden && sign());

    // Players see it where they see the map.
    const map = state().overview.maps[0].id;
    await backend.setOpen(map, true);
    const forPlayers = async () => (await backend.forPlayers()).maps.find((m) => m.id === map)!.party;
    equal(!!(await forPlayers()), true, "players see it");
    await backend.setParty(map, { ...now()!, hidden: true });
    equal(await forPlayers(), null, "nor do players see a hidden one");
    await backend.setParty(map, { ...now()!, hidden: false });

    // It is measured from where it stands, and travels as far as the days allow.
    await backend.setMapSize(map, [400_000, 400_000]);
    await openWorld(campaign);
    await until("the party again", () => sign() && !document.getElementById("party")!.hidden);
    if (pageShown()) click("#close-page");
    sign()!.click();
    click("#map-foot button", texts.measureFromHere);
    press(0.7, 0.3);
    const air = () => panel().querySelector<HTMLButtonElement>('[data-way="air"]');
    await until("the ways", air, 20);
    air()!.click();
    const days = () => panel().querySelector<HTMLInputElement>(".for-party input")!;
    // 200 miles, of which a mount flies 64 in a day.
    const travel = (count: string) => {
      days().value = count;
      days().dispatchEvent(new Event("input", { bubbles: true }));
      click("#measured .for-party button", texts.travel);
    };
    const dayNow = () => state().overview.today?.date.day;
    await backend.setToday({ date: { year: 256, month: 3, day: 10 }, hour: null });
    travel("1");
    await until("a day later", () => isAt(0.2 + 64 / 400, 0.3) && dayNow() === 11);
    await until("the rest of the way", () => air()?.textContent?.match(/13[5-7]/), 20);
    await undoChange();
    await until("a day earlier", () => isAt(0.2, 0.3) && dayNow() === 10);
    await until("the whole way", () => air()?.textContent?.match(/(199|20[01])/), 20);
    travel("9");
    // The whole way takes 3 days and some hours.
    await until("it arrived", () => isAt(0.7, 0.3) && dayNow() === 13 && panel().textContent!.includes(texts.measureTo));
    // A place without a name is not worth a line, a pin is.
    const told = async () => (await backend.timeline()).events.filter((e) => e.source?.by === "party").map((e) => e.name);
    equal(await told(), [], "no event yet");
    marker("Old Ferry").click();
    await until("the way to the pin", air, 20);
    air()!.click();
    travel("9");
    const arrived = texts.partyReaches("Old Ferry");
    await until("the line that tells of it", () => document.querySelector(".undone")?.textContent?.includes(texts.nowOnTimeline(arrived)));
    equal(await told(), [arrived], "on the timeline");
    await undoChange();
    await until("it is back again", () => isAt(0.7, 0.3) && dayNow() === 13);
    equal(await told(), [], "and off the timeline");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    equal(stopsNow(), "Old Ferry, High Bridge", "the journey is left alone");

    if (has3d) {
      turnMap();
      const inside = await until("the party in 3D", () => document.querySelector<HTMLElement>(".relief .party-now:not([hidden])"), 20);
      await until("where it stands", () => inside.style.transform);
      const { left, top } = inside.getBoundingClientRect();
      const drag = (kind: string, x: number) => inside.dispatchEvent(new PointerEvent(kind, { bubbles: true, button: 0, pointerId: 1, clientX: left + x, clientY: top - 30 }));
      // Without a real mouse nothing can be captured.
      inside.setPointerCapture = () => {};
      drag("pointerdown", 0);
      drag("pointermove", -60);
      drag("pointerup", -60);
      await until("it was dragged in 3D", () => now()!.x < 690_000);
      equal(dayNow(), 13, "no day passes when it is only put elsewhere");
      await undoChange();
      await until("undone in 3D", () => isAt(0.7, 0.3));
      // A page that takes the whole window also covers the party.
      const party = () => document.querySelector<HTMLElement>(".relief .party-now:not([hidden])")!;
      // It is held in the middle, where no bar of the map lies over it.
      const onTop = () => {
        const map = document.getElementById("map")!.getBoundingClientRect();
        const [x, y] = [map.left + map.width / 2, map.top + map.height / 2];
        party().style.translate = "none";
        const sign = party().querySelector(".party-sign")!.getBoundingClientRect();
        party().style.translate = `${x - sign.left - sign.width / 2}px ${y - sign.top - sign.height / 2}px`;
        return !!document.elementFromPoint(x, y)?.closest(".party-now");
      };
      await until("the party in sight", onTop);
      await openRecord("Old Ferry");
      click("#focus");
      equal([document.body.dataset.focus, onTop()], ["page", false], "the party over a page in focus");
      click("#leave-focus");
      click("#close-page");
      await until("the party in sight again", onTop);
      party().style.translate = "";
      turnMap();
      await until("the flat map", () => flat()?.markers.size && sign());
    }
    if (!foot().includes("Put here on")) sign()!.click();
    click("#map-foot button", texts.removeParty);
    await until("it is gone", () => !now() && !sign());
    await undoChange();
    await until("it is there again", () => isAt(0.7, 0.3) && sign());
    await backend.setToday(null);
    await backend.setOpen(map, false);
    await openWorld(table);
  });

  await check("the date is always seen, goes on by days, and leads to the month", async () => {
    const campaign = state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id;
    await openWorld(campaign);
    if (pageShown()) click("#close-page");
    const box = () => document.getElementById("today")!;
    const now = () => state().overview.today;
    const at = () => now() && [now()!.date.year, now()!.date.month, now()!.date.day].join("/");
    // What was asked before stays in the closed dialog.
    const days = () => [...document.querySelectorAll<HTMLElement>("#ask[open] .days button")];
    await backend.addEvent("The lantern feast", { from: { year: 256, month: 4, day: 2 }, to: null, certainty: "exact", order: 0, words: "", elsewhere: "" });
    click("#today button", texts.setToday);
    await until("the month", () => days().length);
    const [month, year] = [document.querySelector<HTMLSelectElement>(".month select")!, document.querySelector<HTMLInputElement>(".month input")!];
    month.value = "3";
    month.dispatchEvent(new Event("change"));
    year.value = "256";
    year.dispatchEvent(new Event("change"));
    const last = days().length;
    days()[last - 1].click();
    click("#ask .actions .main");
    await until("the date", () => at() === `256/3/${last}` && box().querySelector(".day-now"));
    const { calendar, week } = state().overview;
    equal(box().querySelector(".day-now strong")!.textContent, `${last} ${calendar[2].name} 256`, "in words");
    equal(week.days.length, 7, "weekdays");
    const weekday = () => box().querySelector(".day-now span")!.textContent!;
    const before = weekday();
    await until("the feast", () => box().textContent!.includes(`${texts.inDays(2)}The lantern feast`));

    // Over the end of the month.
    click(".today .step:last-child");
    await until("the next day", () => at() === "256/4/1");
    equal(weekday(), week.days[(week.days.indexOf(before) + 1) % 7], "the next weekday");
    await undoChange();
    await until("the day before", () => at() === `256/3/${last}`);

    // What is marked in the month leads to its page.
    click(".today .day-now");
    await until("the month again", () => days().length);
    click(`[aria-label="${texts.nextMonth}"]`);
    equal(days().map((d) => d.classList.contains("has-events")).indexOf(true), 1, "the day of the feast");
    days()[1].click();
    click("#ask .of-day button", "The lantern feast");
    await opened("The lantern feast");
    equal([dialog("ask").open, at()], [false, `256/3/${last}`], "only looked at");

    // On a wide page the small one is seen instead.
    const small = document.getElementById("small-today")!;
    equal([small.offsetWidth > 0, getComputedStyle(box()).visibility], [false, "visible"], "beside a page");
    click("#widen-page");
    equal([small.offsetWidth > 0, getComputedStyle(box()).visibility], [true, "hidden"], "beside a wide page");
    click("#widen-page");
    click("#close-page");

    // The weekday belongs to the world, and is the same everywhere.
    click(".today .day-now");
    await until("the month once more", () => days().length);
    click("#ask .actions button", texts.monthsAndWeekdays);
    const falls = await until("the weekdays", () => document.querySelector<HTMLSelectElement>("#ask[open] .calendar label select"));
    equal(falls.selectedOptions[0].textContent, before, "which weekday it is");
    const other = week.days[(week.days.indexOf(before) + 3) % 7];
    falls.value = String(week.days.indexOf(other));
    submit("#ask form");
    await until("another weekday", () => weekday() === other);
    equal((await backend.forPlayers()).week, state().overview.week, "for players too");

    // Players see the date, and only what is open to them.
    const seen = await backend.forPlayers();
    equal([seen.today, seen.near], [now(), []], "the feast is a secret");

    // The time of day is the light of maps in 3D.
    click('.today [data-hour="evening"]');
    await until("the evening", () => now()?.hour === "evening");
    equal(daylight(), "dusk", "its light");
    if (has3d) {
      const own = state().overview.maps[0].styles;
      turnMap();
      // The flat map is there until the other takes its place.
      const shown = await until("the 3D map", () => document.querySelector(".relief") && relief(), 20);
      await shown.ready;
      equal(shown.light, "dusk", "the light of the map");
      click('.today [data-hour="night"]');
      await until("the night", () => shown.light === "night");
      setSetting("hourLight", "off");
      equal(shown.light, stylesOf(own).light, "the user does not want that");
      reset("hourLight");
      equal(shown.light, "night", "wanted again");
      equal(state().overview.maps[0].styles, own, "what is kept with the map");
      turnMap();
      await until("the flat map", () => !document.querySelector(".relief") && flat()?.markers.size);
    }
    click(`.today [aria-pressed="true"]`);
    await until("no time of day", () => now() && !now()!.hour);
    equal(daylight(), undefined, "the light of the map itself");

    // The world has a date of its own.
    await openWorld(table);
    equal([now(), box().hidden], [null, false], "none in the world");
    await openWorld(campaign);
    click(".today .day-now");
    await until("the month at last", () => days().length);
    click("#ask .actions button", texts.noToday);
    await until("no date", () => !now());
    await backend.setCalendar(table, calendar, week);
    await backend.deleteRecord(state().overview.records.find((r) => r.name === "The lantern feast")!.id);
    await openWorld(table);
  }, 60);

  await check("a campaign keeps what its players know, and since which session", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    const secrets = () => state().overview.campaign!.secrets;
    const session = state().overview.campaign!.sessions[0].record;
    await openRecord("Grey Inn");
    const key = () => document.querySelector<HTMLElement>("article .mark.secret")!;
    equal(key().getAttribute("aria-pressed"), "false", "not marked yet");
    key().click();
    await until("the secret", () => secrets().length === 1 && key().getAttribute("aria-pressed") === "true");
    equal([secrets()[0].record.name, secrets()[0].learned_in], ["Grey Inn", null], "what is secret");
    const inView = async () => (await backend.page(recordId("Grey Inn"), true).catch(() => undefined))?.sections.some((s) => s.id === secrets()[0].section) ?? false;
    equal(await inView(), false, "players see it");

    click("#knowledge");
    await until("the list", () => heading() === texts.playersKnow);
    equal(document.querySelector("#page > h2")!.textContent, texts.notYetLearned(1), "its first part");
    equal(document.querySelector(".secrets")!.textContent!.includes("It burned down."), true, "what it says");
    click(".secrets button", "Grey Inn");
    await opened("Grey Inn");

    // The inn is in this session.
    await openRecord("Smoke on the hill");
    equal(document.querySelector(".knowledge h3")!.textContent, texts.couldLearn, "what could be learned");
    click(".knowledge button", texts.learnedHere);
    await until("learned here", () => secrets()[0].learned_in === session && document.querySelector(".knowledge h3")!.textContent === texts.learnedNow);
    equal(await inView(), true, "players see what they learned");
    click("#knowledge");
    await until("the list again", () => document.querySelector("#page > h2")?.textContent?.includes("Smoke on the hill"));
    click(".secrets button", texts.change);
    click("#ask button", texts.notLearned);
    const waits = () => secrets()[0].learned_in === null && !secrets()[0].open && document.querySelector("#page > h2")?.textContent === texts.notYetLearned(1);
    await until("not known again", waits);
    equal(await inView(), false, "players still see it");

    // They can know it without a session too. The choice that holds can be read.
    click(".secrets button", texts.learnedWhen);
    const pressed = document.querySelector<HTMLElement>("#ask .learned-in [aria-pressed=true]")!;
    equal(pressed.textContent, texts.notLearned, "what holds now");
    const { color, backgroundColor } = getComputedStyle(pressed);
    if (color === backgroundColor) throw new Error("its words have the color of the button");
    click("#ask button", texts.known);
    await until("known", () => secrets()[0].open && document.querySelector("#page > h2")?.textContent === texts.knownAnyway);
    equal(await inView(), true, "players see what they know");
    await undoChange();
    await until("undone", waits);

    // Only one of two players learns it, and the other does not hear of it.
    const [mira, toren] = [await backend.addRecord("Mira"), await backend.addRecord("Toren")];
    click("#timeline");
    await until("another page", () => heading() !== texts.playersKnow);
    click("#knowledge");
    await until("the list", () => heading() === texts.playersKnow && state().overview.records.some((r) => r.id === toren));
    const before = state().overview.campaign!.players.length;
    const who = (name: string) => [...document.querySelectorAll<HTMLElement>("#ask[open] .who label")].find((l) => l.textContent === name)!.querySelector("input")!;
    click(".secrets button", texts.learnedWhen);
    await until("who they are", () => document.querySelector("#ask[open] .who"));
    // They are no players yet, and become some right here.
    for (const name of ["Mira", "Toren"]) {
      fill("#ask .add-player input", name);
      click("#ask .add-player button", texts.add);
      await until(name, () => [...document.querySelectorAll("#ask[open] .who .one")].some((l) => l.textContent === name));
    }
    await until("the players", () => state().overview.campaign!.players.length === before + 2);
    equal([who(texts.who.all).checked, who("Mira").checked], [true, true], "all of them at first");
    for (const { name } of state().overview.campaign!.players) if (name !== "Mira") who(name).click();
    equal([who(texts.who.all).checked, who("Mira").checked, who("Toren").checked], [false, true, false], "only one");
    click("#ask button", texts.known);
    await until("known to one", () => secrets()[0].players.length === 1);
    const { section, record } = secrets()[0];
    const sees = async (player?: string) => (await backend.page(record.id, true, player).catch(() => undefined))?.sections.some((s) => s.id === section) ?? false;
    equal([await sees(mira), await sees(toren), await sees()], [true, false, false], "who sees it");
    equal(document.querySelector(".secrets .mark.some")?.getAttribute("aria-label"), texts.who.someSee("Description", "Mira"), "what the eye says");

    // The player view looks through the eyes of one of them.
    click("#player-view");
    const eyes = () => document.querySelector<HTMLSelectElement>("#players .here select");
    const look = async (player: string) => {
      const before = await until("whose eyes", eyes);
      before.value = player;
      before.dispatchEvent(new Event("change"));
      await until("their view", () => eyes() && eyes() !== before);
      click("#players .lists button", texts.allRecordsShort);
      // The rest of the page may be open to all.
      const inn = [...document.querySelectorAll<HTMLElement>("#players nav .record")].find((r) => r.textContent === "Grey Inn");
      if (!inn) return false;
      inn.click();
      await until("the page", () => document.querySelector("#players .page h1")?.textContent === "Grey Inn");
      return document.getElementById("players")!.innerText.includes("It burned down.");
    };
    equal([await look(mira), await look(toren), await look("")], [true, false, false], "on their screen");

    // Each of them gets a page of their own. The core of the test reads it instead of a browser.
    click("#players button", texts.playerPages.button);
    const pageOf = (name: string) => [...document.querySelectorAll<HTMLElement>("#ask[open] .player-page")].find((p) => p.querySelector("strong")!.textContent === name)!;
    const press = (name: string, what: string) => [...pageOf(name).querySelectorAll<HTMLButtonElement>(":scope > button")].find((b) => b.textContent === what)!.click();
    const said = (name: string) => pageOf(name).querySelector<HTMLElement>(".said")!;
    press("Mira", texts.playerPages.open);
    await until("the page of Mira", () => said("Mira").textContent!.includes(texts.playerPages.opened) || said("Mira").querySelector(".warning"));
    equal(said("Mira").querySelector(".warning")?.textContent, undefined, "what Eä warns of before the page is given away");
    press("Toren", texts.playerPages.save);
    await until("the file of Toren", () => said("Toren").querySelector(".code input") || said("Toren").querySelector(".warning"));
    equal(said("Toren").querySelector<HTMLInputElement>(".code input")?.value.length, 43, "the code of the file");
    equal(/Toren [\d .-]+\.ea/.test(said("Toren").textContent!), true, "the name of the file");
    const [hers, his] = [await backend.openPlayerPage(mira), await backend.openPlayerPage(toren)];
    equal(hers!.records > 0 && his!.records > 0 && hers!.key !== his!.key, true, "a copy for each");
    click("#ask button", texts.playerPages.openSaved);
    click("#ask button", texts.close);
    click("#players button", texts.leavePlayerView);
    await backend.setSecret(section, { open: false, players: [] }, null);
    await backend.removeRecords([mira, toren]);
    click("#timeline");
    await until("another page", () => heading() !== texts.playersKnow);
    click("#knowledge");
    await until("not known once more", () => heading() === texts.playersKnow && waits());

    // What else is open to them stands below, and is changed from there.
    const inn = (await backend.page(recordId("The Hooded Guest"))).sections[0].id;
    await backend.saveText(inn, "He pays in old coins.");
    await backend.showParts([[inn, { open: true, players: [] }]]);
    click("#timeline");
    await until("another page", () => heading() !== texts.playersKnow);
    click("#knowledge");
    const line = () => [...document.querySelectorAll<HTMLElement>("#page .secrets li")].find((r) => r.textContent!.includes("old coins"));
    (await until("the open page", line))!.querySelector<HTMLElement>(".head > button:last-child")!.click();
    await until("the question", () => document.querySelector("#ask[open] .showing input:checked"));
    document.querySelectorAll<HTMLInputElement>("#ask[open] .showing input:checked").forEach((b) => b.click());
    submit("#ask form");
    await until("hidden", () => heading() === texts.playersKnow && !line());
    await backend.followWorld(inn);

    await openRecord("Grey Inn");
    key().click();
    click("#ask button", texts.noSecret);
    await until("no secret", () => !secrets().length && key().getAttribute("aria-pressed") === "false");
    await openWorld(table);
    equal(document.getElementById("knowledge")!.hidden, true, "in the world");
    await openRecord("Grey Inn");
    equal(document.querySelector(".mark.secret"), null, "a key in the world");
  });

  await check("a campaign keeps its combats, and plays them turn by turn", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    for (const [name, text] of [["Ulla", "AC 18, Max HP: 45"], ["Çınar", "A baker."]]) {
      await addRecord(name);
      choose("#add-category", "Player Characters");
      atEnd();
      await type(text);
      await saved();
    }
    const list = async () => {
      click("#combats");
      await until("the combats", () => heading() === texts.combats);
    };
    const rows = () => [...document.querySelectorAll<HTMLElement>(".fighters li")];
    const cell = (row: number, column: string) => rows()[row].querySelector<HTMLInputElement>(`[data-cell="${column}"]`)!;
    const column = (name: string) => rows().map((_, i) => cell(i, name)?.value ?? "");
    const write = (row: number, name: string, text: string) => {
      const input = cell(row, name);
      input.focus();
      input.value = text;
      input.blur();
    };
    const acts = () => rows().findIndex((row) => row.classList.contains("acts"));
    const round = () => document.querySelector(".tracker .round")!.textContent;
    const next = async (row: number, inRound: number) => {
      click("#next-turn");
      await until(`turn ${row}`, () => acts() === row && round() === texts.roundNow(inRound));
    };

    await list();
    click("#page > button", texts.addCombat);
    fill("#ask form input", "At the ford");
    submit("#ask form");
    await until("the combat", () => heading() === "At the ford" && document.querySelector(".tracker"));
    click(".tracker .bar button", texts.addAllPlayers);
    await until("the players", () => rows().length === 2);
    equal(column("name"), ["Çınar", "Ulla"], "by name");
    equal([cell(1, "armor").value, cell(1, "hp").value, cell(1, "max_hp").value], ["18", "45", "45"], "from the page");

    click(".tracker .add");
    fill(".tracker .enemies input", "3");
    submit(".tracker .enemies");
    await until("the enemies", () => rows().length === 5);
    equal([cell(2, "name").value, cell(2, "name").placeholder], ["", "Monster1.1"], "an example, not a name");
    write(2, "name", "Marsh Rat");
    write(2, "max_hp", "7");
    write(2, "initiative", "15");
    await until("all three", () => column("max_hp").filter((hp) => hp === "7").length === 3);
    await until("their places", () => column("name")[0] === "Marsh Rat 1");
    write(column("name").indexOf("Ulla"), "initiative", "21");
    await until("the first", () => column("name")[0] === "Ulla");
    equal(column("name"), ["Ulla", "Marsh Rat 1", "Marsh Rat 2", "Marsh Rat 3", "Çınar"], "by initiative");
    write(4, "initiative", "9");

    await next(0, 1);
    await next(1, 1);
    const count = (row: number, by: string, what: string) => {
      rows()[row].querySelector<HTMLInputElement>(".amount")!.value = by;
      rows()[row].querySelector<HTMLElement>(what)!.click();
    };
    write(0, "temp_hp", "5");
    count(0, "8", ".hurt");
    await until("the damage", () => cell(0, "hp").value === "42" && cell(0, "temp_hp").value === "");
    count(0, "", ".heal");
    await until("one more", () => cell(0, "hp").value === "43");
    (document.activeElement as HTMLElement | null)?.blur();
    keyBack();
    await until("the one is taken back", () => cell(0, "hp").value === "42");
    keyBack(true);
    await until("and given again", () => cell(0, "hp").value === "43");
    count(2, "9", ".hurt");
    await until("it falls", () => cell(2, "hp").value === "0" && rows()[2].classList.contains("fallen"));
    await next(3, 1);
    await next(4, 1);
    await next(0, 2);

    rows()[0].querySelector<HTMLElement>(".conditions .add")!.click();
    click(".all-conditions button", "Prone");
    click(".all-conditions button", "Exhaustion");
    click("#ask button", texts.done);
    const conditions = () => [...rows()[0].querySelectorAll(".condition > span")].map((c) => c.textContent);
    await until("two conditions", () => conditions().length === 2);
    equal(conditions(), [`Prone${texts.sinceRound(2)}`, `Exhaustion${texts.sinceRound(2)}`], "since when");
    rows()[0].querySelector<HTMLElement>(`[aria-label="${texts.removeCondition("Prone")}"]`)!.click();
    await until("one condition", () => conditions().length === 1);

    const press = (key: string) => {
      const handle = rows()[4].querySelector(".handle")!;
      handle.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    };
    press("ArrowUp");
    await until("moved by hand", () => column("name")[3] === "Çınar");
    const out = rows()[1].querySelector<HTMLElement>(".bin")!;
    equal(getComputedStyle(out).opacity, "1", "seen without pointing at it");
    if (out.getBoundingClientRect().right > rows()[1].getBoundingClientRect().right) throw new Error("the trash can leaves its row");
    out.click();
    await until("out", () => rows().length === 4);
    click(".undone button", texts.undo);
    await until("back", () => rows().length === 5 && column("name")[1] === "Marsh Rat 1");

    // It stays as it was left, also when something is still being written.
    cell(0, "armor").focus();
    cell(0, "armor").value = "19";
    await openRecord("Ulla");
    equal(document.body.hasAttribute("data-tracker"), false, "the wide page is gone");
    await list();
    const about = document.querySelector(".combats .name small")!.textContent;
    equal(about, `${texts.combatHas(2, 3)} · ${texts.roundNow(2)}`, "what the list says");
    click(".combats .name", "At the ford");
    await until("the combat again", () => rows().length === 5);
    equal([cell(0, "armor").value, acts(), round()], ["19", 0, texts.roundNow(2)], "as it was left");

    await list();
    click(".combats .bin");
    await until("deleted", () => !document.querySelector(".combats li"));
    click(".undone button", texts.undo);
    await until("here again", () => document.querySelector(".combats li"));
    // Many fighters stay quick.
    click(".combats .name", "At the ford");
    await until("the combat", () => rows().length === 5);
    click(".tracker .add");
    fill(".tracker .enemies input", "20");
    submit(".tracker .enemies");
    await until("a crowd", () => rows().length === 25);
    await timed("the next turn among 25 fighters", 1000, async () => {
      click("#next-turn");
      await until("the turn", () => acts() === 1);
      await drawn();
    });
    await openWorld(table);
    equal(document.getElementById("combats")!.hidden, true, "in the world");
  });

  await check("the timeline of a campaign fills itself", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    const on = (day: number) => ({ date: { year: 259, month: 7, day }, hour: null });
    const rows = () => [...document.querySelectorAll<HTMLElement>(".timeline li")];
    const says = (name: string) => rows().find((r) => r.querySelector(".name")?.textContent === name)?.querySelector("small")?.textContent ?? "";
    const show = async () => {
      click("#timeline");
      await until("the timeline", () => heading() === texts.timeline && document.querySelector(".by-itself"));
    };
    const [party, , day] = [texts.sources.party[0], 0, texts.sources.day[0]];
    await show();
    equal(!!document.querySelector(".by-itself .needs-day"), true, "it asks for the day");
    await backend.setToday(on(3));
    await backend.addEvent("The lantern feast", { from: on(5).date, to: null, certainty: "exact", order: 0, words: "", elsewhere: "" });
    const feast = (await backend.timeline()).events.find((e) => e.name === "The lantern feast")!;
    await backend.saveEvent(feast.record, feast.id, feast.when, "planned");
    await openWorld(state().overview.campaign!.world.id);
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);

    // The day comes with the arrows of the box on the map, and goes back with one Undo.
    const forward = () => click("#today .step:last-child");
    forward();
    await until("a day later", () => state().overview.today?.date.day === 4);
    forward();
    await until("the feast", () => document.querySelector(".undone")?.textContent?.includes(texts.haveHappened(1)));
    await show();
    await until("what it came from", () => says("The lantern feast").includes(day));
    equal([says("The lantern feast").includes(texts.progress.planned), says("The lantern feast").includes(party)], [false, false], "its state");
    await undoChange();
    await until("planned again", () => state().overview.today?.date.day === 4);
    await show();
    await until("planned on the timeline", () => says("The lantern feast").includes(texts.progress.planned));

    // Many days at once, which tell before where they lead, over the end of the month.
    const { calendar } = state().overview;
    const advance = () => document.querySelector<HTMLFormElement>("#ask[open] .advance");
    click("#today .day-now");
    const count = (await until("the days to advance", advance)).querySelector("input")!;
    const type = (value: string) => {
      count.value = value;
      count.dispatchEvent(new Event("input", { bubbles: true }));
      return advance()!.textContent!;
    };
    equal(type("1").includes("The lantern feast"), true, "its day comes");
    for (const wrong of ["0", "", "1.5"]) {
      type(wrong);
      equal(advance()!.querySelector("button")!.disabled, true, `not ${wrong || "nothing"}`);
    }
    const all = calendar.reduce((sum, m) => sum + m.days, 0);
    equal(type(String(all)).includes(dayText({ year: 260, month: 7, day: 4 }, calendar)), true, "a year later");
    const over = calendar[6].days;
    equal(type(String(over)).includes(dayText({ year: 259, month: 8, day: 4 }, calendar)), true, "the date it will be");
    submit("#ask .advance");
    await until("a month later", () => {
      const date = state().overview.today?.date;
      return date?.month === 8 && date.day === 4 && document.querySelector(".undone")?.textContent?.includes(texts.haveHappened(1));
    });
    equal(dialog("ask").open, false, "the month is closed");
    await undoChange();
    await until("back in one step", () => state().overview.today?.date.month === 7 && state().overview.today?.date.day === 4);
    await show();
    await until("planned once more", () => says("The lantern feast").includes(texts.progress.planned));

    // A combat, when the last enemy falls.
    const combat = await backend.addCombat("The bridge in fog");
    click("#combats");
    await until("the combats", () => heading() === texts.combats);
    click(".combats .name", "The bridge in fog");
    await until("the combat", () => heading() === "The bridge in fog" && document.querySelector(".tracker"));
    click(".tracker .add");
    fill(".tracker .enemies input", "1");
    submit(".tracker .enemies");
    const hp = () => document.querySelector<HTMLInputElement>('.fighters [data-cell="hp"]');
    await until("the enemy", hp);
    for (const [cell, value] of [["max_hp", "9"], ["hp", "0"]]) {
      const input = document.querySelector<HTMLInputElement>(`.fighters [data-cell="${cell}"]`)!;
      input.focus();
      input.value = value;
      input.blur();
      await until("it is kept", async () => input.value === value);
    }
    await until("the combat is told", () => document.querySelector(".undone")?.textContent?.includes(texts.nowOnTimeline("The bridge in fog")));
    equal(document.querySelector(".tracker .told")!.textContent, texts.combatOnTimeline, "the button");
    await undoChange();
    await until("it is not there", () => document.querySelector(".tracker .told")!.textContent === texts.combatToTimeline);
    click(".tracker .told");
    await until("put there by hand", () => document.querySelector(".tracker .told")!.textContent === texts.combatOnTimeline);
    await show();
    equal(says("The bridge in fog").includes(texts.sources.combat[0]), true, "the combat on the timeline");

    // Lines of a session wait.
    const session = await backend.addSession("Fog on the river");
    for (const text of ["They crossed the river at night", "Somebody told a joke"]) await backend.actInSession(session, { do: "add_happening", step: null, text });
    const waiting = () => document.querySelector(".by-itself .waiting")?.textContent;
    await show();
    await until("two lines", async () => (await backend.timeline()).waiting.length === 2);
    await show();
    await until("that they wait", () => waiting() === texts.linesWait(2));
    click(".by-itself .waiting");
    const lines = () => [...document.querySelectorAll<HTMLElement>(".take-lines .line")];
    equal(lines().length, 2, "lines");
    const [tick, words] = lines()[0].querySelectorAll("input");
    words.value = "Across the river";
    words.dispatchEvent(new Event("input", { bubbles: true }));
    equal(tick.checked, true, "it is ticked");
    submit(".take-lines");
    await until("the line on the timeline", () => says("Across the river").includes(texts.sources.line[0]));
    equal(waiting(), texts.linesWait(1), "one is left");
    click(".by-itself .waiting");
    lines()[0].querySelector("input")!.click();
    click(".take-lines button", texts.leaveLines);
    await until("nothing waits", () => !waiting());
    await undoChange();
    await until("it waits again", () => waiting() === texts.linesWait(1));

    await backend.deleteCombat(combat);
    await backend.setToday(null);
    await openWorld(table);
    await backend.deleteRecord(feast.record);
  });

  await check("what depends on a record is listed, and Back returns to the list", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    const { overview } = state();
    const marshal = await backend.addRecord("Old Marshal", overview.templates.find((t) => t.key === "character")!.id, null);
    const watch = await backend.addRecord("Night Watch", overview.templates.find((t) => t.key === "organization")!.id, null);
    const leader = (await backend.page(watch)).fields.find((f) => f.name === "Leader")!;
    await backend.linkInField(watch, leader.id, marshal);
    await openWorld(backend.openPlace()!);
    const page = () => document.querySelector<HTMLElement>("#page .depends");
    const line = () => page()?.querySelector<HTMLElement>('[data-group="heads"] li button');

    await openRecord("Old Marshal");
    const status = [...document.querySelectorAll<HTMLSelectElement>("#page .field select")].find((s) => s.getAttribute("aria-label") === "Status")!;
    status.value = "Dead";
    status.dispatchEvent(new Event("change"));
    await until("the offer", () => undoLine() === texts.depends.died("Old Marshal"));
    click(".undone button", texts.depends.title);
    await until("the list", line);
    equal(line()!.textContent, `Night Watch${texts.depends.lost.leader}`, "who is left without a leader");
    equal(page()!.querySelectorAll("section, details").length, 1, "groups");
    line()!.click();
    await opened("Night Watch");
    click("#steps .step");
    await until("the list again", line);

    click("#page .depends h1 button");
    await opened("Old Marshal");
    equal((await backend.page(marshal)).fields.find((f) => f.name === "Status")!.values.map((v) => v.content), [{ type: "text", value: "Dead" }], "it was saved");
    click("#page .menu button", texts.depends.title);
    await until("the list from the page", line);
    fromMenu([...document.querySelectorAll<HTMLElement>("#records .record")].find((r) => r.textContent!.includes("Night Watch"))!, texts.depends.title);
    await until("what depends on the watch", () => heading() === "Night Watch" && page());
    equal(page()!.querySelector("details summary")?.textContent, texts.depends.others(1), "only linked");
    await openRecord("Ulla");
    for (const id of [marshal, watch]) await backend.deleteRecord(id);
    await openWorld(table);
  });

  await check("a pasted plan becomes steps, whatever its headings and bullets look like", async () => {
    const plan = "I — The harbour\r\n• Arrive late\n○ The light is out\nand nobody knows why\n• Talk to the keeper\n\nII — The way up";
    equal(
      stepsIn(plan),
      [["The harbour", 0], ["Arrive late", 1], ["The light is out and nobody knows why", 2], ["Talk to the keeper", 1], ["The way up", 0]],
      "headings and bullets",
    );
    equal(stepsIn("- One\n- Two\n    - Three"), [["One", 0], ["Two", 0], ["Three", 1]], "bullets alone");
    equal(stepsIn("One\n\tTwo\n\t\tThree\n\t\t\tFour\nI go home"), [["One", 0], ["Two", 1], ["Three", 2], ["Four", 2], ["I go home", 0]], "tabs");
    equal(stepsIn(" \n "), [], "nothing");
    equal([1, 4, 9, 14, 40].map(roman), ["I", "IV", "IX", "XIV", "XL"], "numbers");
  });

  await check("a session is planned in steps and played, and nothing else changes by it", async () => {
    const { id } = state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!;
    await openWorld(table);
    const known = state().overview.records.length;
    const steps = () => [...document.querySelectorAll<HTMLElement>(".steps-of-plan li")];
    const depths = () => steps().map((s) => s.style.getPropertyValue("--depth") + s.querySelector(".name")!.textContent);
    const stepOf = (name: string) => steps().find((s) => s.querySelector(".name")!.textContent!.includes(name))!;
    const openStep = async (name: string) => {
      stepOf(name).querySelector<HTMLElement>(".name")!.click();
      await until(`step ${name}`, () => heading() === name && state().editors.length === 1);
    };
    const key = (name: string, press: string) =>
      stepOf(name).querySelector(".handle")!.dispatchEvent(new KeyboardEvent("keydown", { key: press, bubbles: true, cancelable: true }));
    const card = (name: string) => [...document.querySelectorAll<HTMLElement>(".plan-card")].find((c) => c.querySelector(".name")!.textContent!.startsWith(name));
    const addCard = async (name: string) => {
      fill(".add-card input", name);
      submit(".add-card");
      await until(`card ${name}`, () => card(name));
    };
    const lines = () => [...document.querySelectorAll("#cast .lines li:not(.day)")];

    await openWorld(id);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [900, 1200];
    canvas.getContext("2d")!.fillRect(0, 0, 900, 1200);
    const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg"));
    const picture = await backend.addPicture(recordId("Grey Inn"), "", await photo!.arrayBuffer());
    // The inn has one already. The card shows the one that stands first.
    await backend.movePart(picture, null);
    await openWorld(id);
    click("#session-side");
    await until("the plan", () => !document.getElementById("plan")!.hidden && document.querySelector(".plan select"));
    const select = document.querySelector<HTMLSelectElement>(".plan select")!;
    select.value = "";
    select.dispatchEvent(new Event("change"));
    fill("#ask form input", "The harbour lights");
    submit("#ask form");
    await until("the new session", () => heading() === "The harbour lights");
    const records = state().overview.records.length;

    const pasted = new DataTransfer();
    pasted.setData("text/plain", "I — Downtime\nII — The dark lighthouse\n• Arrive\n• Talk");
    const field = document.querySelector(".add-step")!;
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: pasted });
    field.dispatchEvent(paste);
    await until("the steps", () => steps().length === 4);
    equal(depths(), ["0I. Downtime", "0II. The dark lighthouse", "1Arrive", "1Talk"], "steps");
    key("Talk", "ArrowUp");
    await until("another order", () => depths()[2] === "1Talk");
    key("Arrive", "ArrowRight");
    await until("one level deeper", () => depths()[3] === "2Arrive");
    stepOf("Downtime").querySelector<HTMLElement>(".tick")!.click();
    await until("a played step", () => stepOf("Downtime").classList.contains("played"));

    await openStep("The dark lighthouse");
    atEnd();
    await type("The light is out.");
    await saved();
    await addCard("Grey Inn");
    await addCard("At the ford");
    await addCard("Old Kerem");
    equal(card("Old Kerem")!.classList.contains("light"), true, "a card of its own");
    equal(card("Grey Inn")!.classList.contains("light"), false, "a linked one");
    equal([...document.querySelectorAll(".step-page .groups h2")].map((h) => h.textContent)[0], texts.cardGroups.people, "groups");
    // The picture of a page is a portrait at the left of its card, and opens large.
    equal(card("Old Kerem")!.querySelector(".portrait"), null, "a portrait without a picture");
    const portrait = card("Grey Inn")!.querySelector<HTMLElement>(".portrait")!;
    const face = portrait.querySelector("img")!;
    face.scrollIntoView({ block: "nearest" });
    await until("the portrait", () => face.complete && face.naturalWidth);
    equal([face.naturalWidth, face.naturalHeight], [360, 480], "the size of the portrait");
    const beside = card("Grey Inn")!.querySelector(".name")!.getBoundingClientRect().left - portrait.getBoundingClientRect().right;
    if (beside < 4) throw new Error(`the name is ${beside} points from the portrait`);
    portrait.click();
    const large = document.querySelector<HTMLDialogElement>("#picture")!;
    equal(large.open && large.querySelector("p")?.textContent, "Grey Inn", "the large picture");
    large.close();

    const note = areaIn(card("Old Kerem")!);
    note.view.focus();
    writeIn(card("Old Kerem")!, "Half blind");
    note.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    fill("#cast form input", "They drank with Old Kerem at the Grey Inn");
    submit("#cast form");
    await until("the line", () => lines().length === 1);
    equal(lines()[0].querySelector(".light")?.textContent, "Old Kerem", "a name that is only here");
    equal(lines()[0].querySelector(".leads")?.textContent, "Grey Inn", "a name with a page");
    equal(state().overview.records.length, records, "records");

    // Another step and back again: all is there.
    await openStep("Talk");
    equal(!!card("Old Kerem"), false, "a card of another step");
    await openStep("The dark lighthouse");
    equal(document.querySelector("#page .tiptap")!.textContent, "The light is out.", "the text");
    equal(linesIn(card("Old Kerem")!), "Half blind", "the note");
    lines()[0].querySelector<HTMLElement>(".leads")!.click();
    await opened("Grey Inn");
    equal(document.getElementById("plan")!.hidden, false, "the plan stays beside a page");
    click("#steps button");
    await until("the step again", () => heading() === "The dark lighthouse");

    // A name after an @ leads to its page, from the list and from the heading.
    const adding = document.querySelector<HTMLInputElement>(".add-step")!;
    const offered = () => [...document.querySelectorAll(".suggestions li")].map((li) => li.textContent);
    const press = (key: string) => adding.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    fill(".add-step", "Rest at the @grey in");
    equal(offered()[0], "Grey Inn", "the records that are offered");
    equal(press("Enter"), false, "Enter takes the name");
    equal([adding.value, offered().length], ["Rest at the @Grey Inn ", 0], "the name that was taken");
    submit(".plan form");
    await until("the step with a link", () => steps().length === 5);
    const resting = () => stepOf("Rest at the").querySelector<HTMLElement>(".name")!;
    equal(resting().textContent, "III. Rest at the Grey Inn", "a step without the @");
    resting().querySelector<HTMLElement>(".link")!.click();
    await opened("Grey Inn");
    resting().click();
    await until("the step itself", () => heading() === "Rest at the Grey Inn");
    click("#page .step-page h1 .leads");
    await opened("Grey Inn");
    resting().click();
    await until("the step once more", () => heading() === "Rest at the Grey Inn");
    // It is renamed with the @, and a name that is typed whole becomes a link too.
    click("#page .step-page .head .menu > button");
    click("#page .step-page .head .menu button", texts.rename);
    equal(document.querySelector<HTMLInputElement>("#ask form input")!.value, "Rest at the @Grey Inn", "the name to change");
    fill("#ask form input", "Leave the @grey inn's yard, write to a@b");
    submit("#ask form");
    await until("another name", () => heading() === "Leave the Grey Inn's yard, write to a@b");
    equal(document.querySelectorAll(".steps-of-plan .link").length, 1, "links in the list");
    fill(".add-step", "@Nobody of that name");
    equal(offered(), [texts.create("Nobody of that name")], "a new page is only offered");
    press("Escape");
    equal(offered().length, 0, "the list is closed");
    fill(".add-step", "");
    equal(state().overview.records.length, records, "records after the links");
    click("#page .step-page .head > .bin");
    await until("the step is gone", () => steps().length === 4);
    await openStep("The dark lighthouse");

    stepOf("The dark lighthouse").querySelector<HTMLElement>(".bin")!.click();
    await until("one step", () => steps().length === 1 && heading() === "Downtime");
    equal(lines().length, 1, "what happened stays");
    click(".undone button", texts.undo);
    await until("all steps again", () => steps().length === 4 && heading() === "The dark lighthouse" && card("Old Kerem"));

    fill("#search", "Kerem");
    await until("the step that has the word", () => document.querySelector("#page .results button")?.textContent?.includes("The dark lighthouse"));
    click("#page .results button");
    await until("the step that was found", () => heading() === "The dark lighthouse" && card("Old Kerem"));

    click("#campaign-side");
    equal(document.getElementById("plan")!.hidden, true, "the campaign's own list");
    click("#world-side");
    await until("the world", () => !state().overview.campaign);
    equal(state().overview.records.length, known, "records of the world");
    // From the world it leads to the campaign that was open last.
    click("#session-side");
    await until("the session from the world", () => state().overview.campaign && heading() === "The dark lighthouse");
    const session = state().overview.campaign!.sessions.find((s) => s.name === "The harbour lights")!;
    await backend.deleteRecord(session.record);
    await backend.deletePart(picture);
    await openWorld(id);
  }, 60);

  await check("enemies come from the ready creatures and from the user's own", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    const rows = () => [...document.querySelectorAll<HTMLElement>(".fighters li")];
    const cell = (row: number, column: string) => rows()[row].querySelector<HTMLInputElement>(`[data-cell="${column}"]`)!;
    const column = (name: string) => rows().map((_, i) => cell(i, name)?.value ?? "");
    const found = () => [...document.querySelectorAll(".found .pick strong")].map((e) => e.textContent);
    const find = async (words: string, first: string) => {
      fill(".find input", words);
      document.querySelector(".find input")!.dispatchEvent(new Event("input"));
      await until(`“${words}”`, () => found()[0] === first);
    };
    const beside = () => document.getElementById("beside")!;
    const open = () => (beside().hidden ? null : beside().querySelector("h2")!.textContent);
    click("#combats");
    await until("the combats", () => heading() === texts.combats);
    click("#page > button", texts.addCombat);
    fill("#ask form input", "In the crypt");
    submit("#ask form");
    await until("the combat", () => heading() === "In the crypt" && document.querySelector(".tracker"));

    click(".tracker .add");
    await until("nothing to choose yet", () => document.querySelector(".creatures > p")?.textContent === texts.creatureHint);
    await until("the creatures", () => {
      const input = document.querySelector<HTMLInputElement>(".find input")!;
      input.value = "zombie";
      input.dispatchEvent(new Event("input"));
      return found().length > 1;
    });
    equal(found(), ["Zombie", "Ogre Zombie"], "by name");
    await find("undead cr 21", "Lich");
    await timed("finding a creature", 1000, async () => {
      await find("gob", "Goblin Boss");
      await drawn();
    });
    await find("skeleton", "Skeleton");
    click(".found .look");
    await until("its details", () => open() === "Skeleton");
    equal(beside().querySelectorAll(".abilities > div").length, 6, "abilities");
    const heads = [...beside().querySelectorAll("h3")].map((e) => e.textContent);
    equal(heads, ["Actions"], "parts");
    const says = beside().querySelector(".source")!.textContent!;
    equal([says.includes("SRD 5.2.1"), says.includes("Creative Commons Attribution 4.0")], [true, true], "the license");
    fill('.find input[type="number"]', "2");
    submit(".find");
    await until("two of them", () => rows().length === 2);
    equal(column("name"), ["Skeleton 1", "Skeleton 2"], "names");
    equal([cell(1, "armor").value, cell(1, "hp").value, cell(1, "max_hp").value], ["14", "13", "13"], "its numbers");
    equal(cell(0, "initiative").placeholder, "+3", "what to add to the die");

    // One that is not in the list is typed in the fight and then kept.
    click(".tracker .enemies button");
    await until("an empty row", () => rows().length === 3);
    const write = (row: number, name: string, text: string) => {
      cell(row, name).focus();
      cell(row, name).value = text;
      cell(row, name).blur();
    };
    write(2, "name", "Lantern Wight");
    write(2, "max_hp", "40");
    await until("typed", () => column("max_hp")[2] === "40" && column("name")[2] === "Lantern Wight");
    rows()[2].querySelector<HTMLElement>(".kind")!.click();
    await until("a form for it", () => document.querySelector("form.creature"));
    const fields = () => [...document.querySelectorAll<HTMLInputElement>("form.creature input")];
    equal(fields().map((f) => f.value), ["Lantern Wight", "", "", "40", "", ""], "what is known already");
    equal(linesIn("form.creature"), "", "nothing written");
    writeIn("form.creature", "Lantern Wight\nMedium Undead, Neutral\nAC 15 Initiative +4 (14)\nHP 44 (8d8 + 8)\nCR 3 (XP 700)\nActions\nCold Light. It shines.");
    document.querySelector("form.creature .plain-area")!.dispatchEvent(new Event("paste"));
    await until("read from the text", () => fields()[2].value === "15");
    equal(fields().map((f) => f.value), ["Lantern Wight", "Medium Undead, Neutral", "15", "40", "+4", "3"], "only what was empty");
    submit("form.creature");
    await until("it is kept", () => open() === "Lantern Wight" && cell(2, "armor").value === "15");
    equal(cell(2, "initiative").placeholder, "+4", "it knows what it is");
    await find("lantern", "Lantern Wight");
    equal(document.querySelector(".found .own")?.textContent, texts.ownCreature, "marked");

    // What is open follows the turn.
    write(0, "initiative", "9");
    write(2, "initiative", "15");
    await until("the first", () => column("name")[0] === "Lantern Wight");
    click("#next-turn");
    await until("its turn", () => rows()[0].classList.contains("acts"));
    equal(open(), "Lantern Wight", "the first");
    click("#next-turn");
    await until("the next one", () => open() === "Skeleton");

    rows()[0].querySelector<HTMLElement>(".kind")!.click();
    await until("open again", () => open() === "Lantern Wight");
    click("#beside .head .bin");
    await until("out of the list", () => open() === null && !document.querySelector(".found .own"));
    equal(rows().length, 3, "the fight stays");
    click(".undone button", texts.undo);
    await until("back", () => rows()[0].querySelector(".kind.known"));
    rows()[1].querySelector<HTMLElement>(".kind")!.click();
    await until("a ready one", () => open() === "Skeleton");
    await openWorld(table);
    equal([open(), document.body.hasAttribute("data-beside")], [null, false], "closed with the fight");
  });

  await check("a creature is read from the page of a link", async () => {
    await openWorld(state().worlds.find((w) => w.id === table)!.campaigns.find((c) => c.name === "The Long Road")!.id);
    click("#combats");
    await until("the combats", () => heading() === texts.combats);
    click("#page > button", texts.addCombat);
    fill("#ask form input", "By the web");
    submit("#ask form");
    await until("the combat", () => heading() === "By the web" && document.querySelector(".tracker"));
    click(".tracker .add");
    await until("the field", () => document.querySelector(".find input"));
    const fields = () => [...document.querySelectorAll<HTMLInputElement>("form.creature input")].map((f) => f.value);
    const told = () => document.querySelector("form.creature .told")?.textContent;
    const filled = (name: string) => until(name, () => fields().length === 6 && fields()[0] === name, 30000);

    // The rules of 2024. The page draws it only after a while, and has a list beside it.
    const table24 = ["Str 8 −1 −1", "Int 11 +0 +0", "Dex 18 +4 +6", "Wis 14 +2 +2", "Con 12 +1 +1", "Cha 15 +2 +4"];
    const cells = table24.map((row) => `<tr>${row.split(" ").map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("");
    const block = `<h2>Fog Warden</h2><p><i>Medium Undead, Neutral</i></p><p><b>AC</b> 15 <b>Initiative</b> +6 (16)</p><p><b>HP</b> 44 (8d8 + 8)</p><p><b>Speed</b> 30 ft.</p><table><tr><th></th><th></th><th>MOD</th><th>SAVE</th></tr>${cells}</table><p><b>Senses</b> Passive Perception 12</p><p><b>CR</b> 3 (XP 700; PB +2)</p><h3>Actions</h3><p><b>Cold Light.</b> It shines.</p>`;
    const late = `<title>Bestiary</title><nav>Moss Rat CR 1</nav><div id="list">Moss Rat<br>Fog Warden</div><main id="here"></main><script>setTimeout(() => { document.getElementById("here").innerHTML = ${JSON.stringify(block)}; }, 900);</script>`;
    click(".tracker .creatures > button", texts.creatureFromLink);
    await until("asked for a link", () => document.querySelector("form.creature .told"));
    fill("form.creature input", "https://www.dndbeyond.com/monsters/1-fog-warden");
    submit("form.creature");
    await until("not read", () => told() === texts.linkNotRead("dndbeyond.com"));
    fill("form.creature input", "https://localhost/fog");
    submit("form.creature");
    await until("not a page of the web", () => told() === texts.linkProblems.address);
    const first = await backend.pageForTest(late);
    fill("form.creature input", first);
    submit("form.creature");
    await filled("Fog Warden");
    equal(fields(), ["Fog Warden", "Medium Undead, Neutral", "15", "44", "+6", "3"], "its numbers");
    const words = linesIn("form.creature");
    equal(words.includes("STR 8 -1 -1 DEX 18 +4 +6 CON 12 +1 +1 INT 11 +0 +0 WIS 14 +2 +2 CHA 15 +2 +4"), true, `abilities in ${words}`);
    equal([words.includes("Cold Light. It shines."), words.includes(first), words.includes("Moss Rat")], [true, true, false], "its text");
    submit("form.creature");
    await until("it is kept", () => document.querySelector("#beside h2")?.textContent === "Fog Warden");
    equal(document.querySelectorAll("#beside .abilities > div").length, 6, "a table of abilities");

    // The rules of 2014, with a link typed where a creature is looked for.
    const heads = ["STR", "DEX", "CON", "INT", "WIS", "CHA"].map((name) => `<th>${name}</th>`).join("");
    const scores = ["21 (+5)", "9 (-1)", "15 (+2)", "18 (+4)", "15 (+2)", "8 (-1)"].map((score) => `<td>${score}</td>`).join("");
    const old = `<title>Bog Strider | Some monsters</title><h1>Bog Strider</h1><div><em>Large beast, unaligned</em><div><b>Armor Class</b> 17 (natural armor)</div><div><b>Hit Points</b> 135 (18d10 + 36)</div><div><b>Speed</b> 10 ft.</div><table><tr>${heads}</tr><tr>${scores}</tr></table><div><b>Saving Throws</b> Con +6, Int +8</div><div><b>Challenge</b> 10 (5,900 XP)</div><h3>Actions</h3><p><b>Slam.</b> It hits.</p></div>`;
    const second = await backend.pageForTest(old);
    fill(".find input", second);
    document.querySelector(".find input")!.dispatchEvent(new Event("input"));
    await until("seen as a link", () => document.querySelector(".creatures > p")?.textContent === texts.linkInSearch);
    submit(".find");
    await filled("Bog Strider");
    equal(fields(), ["Bog Strider", "Large beast, unaligned", "17", "135", "−1", "10"], "its numbers");
    const gone = () => document.querySelector<HTMLDialogElement>("#ask")!.close();
    equal(linesIn("form.creature").includes("STR 21 +5 +5 DEX 9 -1 -1 CON 15 +2 +6 INT 18 +4 +8 WIS 15 +2 +2 CHA 8 -1 -1"), true, `abilities in ${linesIn("form.creature")}`);
    gone();

    // Copied by hand, with labels and names alone in their lines.
    click(".tracker .creatures > button", texts.creatureFromLink);
    await until("asked again", () => document.querySelector("form.creature textarea"));
    document.querySelector<HTMLTextAreaElement>("form.creature textarea")!.value =
      "Reed Giant\nAdd to Encounter\nHuge Plant, chaotic good SRD-2024\nArmor Class\n16 (bark)\nInitiative Bonus\n+3\nHit Points\n138 (12d12 + 60)\nSpeed\n30 ft.\nPhysical Abilities\nAbility\n\t\nScore\n\tMOD\tSAVE\nSTR\t23\t+6\t+6\nDEX\t8\t-1\t-1\nCON\t21\t+5\t+5\nMental Abilities\nAbility\n\t\nScore\n\tMOD\tSAVE\nINT\t12\t+1\t+1\nWIS\t16\t+3\t+3\nCHA\t12\t+1\t+1\nSkills\nHistory +12Perception +10\nChallenge\n9 (5,000 XP)\nActions\nReed Slap (1/Day). \n\nIt hits twice.";
    submit("form.creature");
    await filled("Reed Giant");
    equal(fields(), ["Reed Giant", "Huge Plant, chaotic good", "16", "138", "+3", "9"], "its numbers");
    equal(
      linesIn("form.creature").split("\n").filter(Boolean),
      ["Armor Class 16 (bark)", "Initiative +3", "Hit Points 138 (12d12 + 60)", "Speed 30 ft.", "STR 23 +6 +6 DEX 8 -1 -1 CON 21 +5 +5 INT 12 +1 +1 WIS 16 +3 +3 CHA 12 +1 +1", "Skills History +12, Perception +10", "Challenge 9 (5,000 XP)", "Actions", "Reed Slap (1/Day). It hits twice."],
      "its text",
    );
    gone();
    await openWorld(table);
  });

  await check("the search finds what has no page, also in the campaigns of a world", async () => {
    const results = () => [...document.querySelectorAll<HTMLElement>(".results button")];
    const row = (name: string) => results().find((e) => e.querySelector("strong")!.textContent === name);
    const find = async (words: string, name: string) => {
      fill("#search", words);
      return until(`“${words}”`, () => row(name));
    };
    const tags = (entry: HTMLElement) => [...entry.querySelectorAll("small")].map((e) => e.textContent);
    const screens = () => [...document.querySelectorAll(".commands [data-command] strong")].map((e) => e.textContent);
    const { campaigns } = state().worlds.find((w) => w.id === table)!;
    const road = campaigns.find((c) => c.name === "The Long Road")!;

    // From the world: where it is, and there it opens.
    const crypt = await find("crypt", "In the crypt");
    equal(tags(crypt), [texts.foundKinds.combat, texts.inCampaign(road.name)], "what and where it is");
    crypt.click();
    await until("the combat", () => heading() === "In the crypt" && document.querySelector(".tracker"));
    // By who takes part in it.
    await find("wight", "In the crypt");
    equal(tags(row("In the crypt")!), [texts.foundKinds.combat], "here");
    (await find("wight", "Lantern Wight")).click();
    await until("the creature", () => document.querySelector<HTMLInputElement>("dialog[open] form.creature input")?.value === "Lantern Wight");
    document.querySelector<HTMLDialogElement>("#ask")!.close();
    // The word itself leads to the screen that is called so.
    fill("#search", "Combat");
    await until("the screen", () => screens().length);
    equal(screens(), [texts.combats, texts.settings.tellCombats.name], "screens");
    click(".commands [data-command]");
    await until("the combats", () => heading() === texts.combats);
    // A category opens in the list.
    (await find("world atlas", "World Atlas")).click();
    await until("the category", () => document.querySelector("#records .here span")?.textContent === "World Atlas");

    await openWorld(table);
    fill("#search", "Combat");
    await until("the screens of the campaigns", () => screens().includes(`${texts.combats} › ${road.name}`));
    click(".commands [data-command]", road.name);
    await until("the combats", () => state().overview.name === road.name && heading() === texts.combats);
    await openWorld(table);
  });

  await check("back leads to the world again from its campaign, and the player view has its own way", async () => {
    const [back, forward] = document.querySelectorAll<HTMLButtonElement>("#steps button");
    const { name, campaigns } = state().worlds.find((w) => w.id === table)!;
    const road = campaigns.find((c) => c.name === "The Long Road")!;
    fill("#search", "crypt");
    (await until("the combat", () => document.querySelector<HTMLElement>(".results button"))).click();
    await until("the combat in its campaign", () => state().overview.name === road.name && document.querySelector(".tracker"));
    back.click();
    await until("the search in the world", () => state().overview.name === name && document.querySelector(".results button"));
    forward.click();
    await until("the combat again", () => state().overview.name === road.name && document.querySelector(".tracker"));
    await openWorld(table);
    const inView = () => document.querySelector("#players .page h1")?.textContent;
    const before = back.title;
    // Two pages that players may see for a moment.
    const opened: string[] = [];
    for (const { id } of state().overview.records) {
      const section = (await backend.page(id)).sections.find((s) => !s.open && s.content.type === "text" && s.content.value);
      if (section) opened.push(section.id);
      if (opened.length === 2) break;
    }
    for (const id of opened) await backend.setOpen(id, true);
    click("#player-view");
    const ways = await until("its buttons", () => {
      const all = document.querySelectorAll<HTMLButtonElement>("#players .steps button");
      return all.length ? all : undefined;
    });
    click("#players .lists button", texts.allRecordsShort);
    const names = [...document.querySelectorAll<HTMLElement>("#players .record")];
    if (names.length > 1) {
      const [first, second] = names;
      first.click();
      await until("the first page", () => inView() === first.textContent);
      second.click();
      await until("the second page", () => inView() === second.textContent);
      ways[0].click();
      await until("the first page again", () => inView() === first.textContent);
      ways[1].click();
      await until("the second page again", () => inView() === second.textContent);
    } else throw new Error(`players see only ${names.length} pages`);
    click("#players button", texts.leavePlayerView);
    await until("the world again", () => document.getElementById("players")!.hidden);
    for (const id of opened) await backend.setOpen(id, false);
    equal(back.title, before, "the way outside");
  });

  await check("events stand in the order of the world's own calendar", async () => {
    click("#timeline");
    await until("the timeline", () => heading() === texts.timeline);
    const names = () => [...document.querySelectorAll(".timeline .name")].map((e) => e.textContent);
    const add = async (name: string, year: number, month?: number) => {
      click("#page .buttons button", texts.newEvent);
      fill("#ask form input", name);
      const from = document.querySelector("#ask .date")!;
      const [years, months] = [from.querySelector("input")!, from.querySelector("select")!];
      years.value = String(year);
      years.dispatchEvent(new Event("input", { bubbles: true }));
      equal(months.disabled, false, "a year opens the months");
      if (month) months.value = String(month);
      submit("#ask form");
      await until(name, () => names().includes(name));
    };
    await add("The flood", 256, 3);
    await add("The founding", -40);
    await add("The long winter", 256, 3);
    equal(names(), ["The founding", "The flood", "The long winter"], "order");
    click(`[aria-label="${texts.moveUp}: The long winter"]`);
    await until("the new order", () => names()[1] === "The long winter");

    click("#page .buttons button", texts.calendar);
    const months = [...document.querySelectorAll<HTMLInputElement>("#ask ol:not(.weekdays) li input:first-child")];
    equal(months.length, 12, "months");
    months[2].value = "Rainmoon";
    submit("#ask form");
    await until("the new name", () => document.querySelector(".timeline")!.textContent?.includes("Rainmoon 256"));

    await openRecord("The flood");
    const year = document.querySelector<HTMLInputElement>(".event .date input")!;
    if (year.value !== "256" || year.clientWidth < 60) throw new Error("the year cannot be read");
    const words = document.querySelector<HTMLInputElement>(`[placeholder="${texts.whenWordsExample}"]`)!;
    words.value = "after the thaw";
    words.dispatchEvent(new Event("change", { bubbles: true }));
    await until("the words", () => document.getElementById("status")!.textContent?.includes(texts.saved));
    click(".event .aside button", texts.removeDate);
    await until("no date", () => document.getElementById("add-date"));
    click("#timeline");
    await until("two events", () => names().length === 2);
    const all = names();
    click(".timeline .bin");
    await until("one event", () => names().length === 1);
    click(".undone button", texts.undo);
    await until("both again", () => names().join() === all.join());
    click("#trash");
    const row = await until("the date in the trash", () =>
      [...document.querySelectorAll<HTMLElement>("#ask .row")].find((r) => r.textContent?.includes(texts.kinds.event)),
    );
    row.querySelector("button")!.click();
    await until("it is back", () => state().overview && !row.isConnected);
    click("#ask button", texts.close);
    click("#timeline");
    await until("the words on it", () => document.querySelector(".timeline")?.textContent?.includes("(after the thaw)"));
  });

  await openWorld(state().worlds.find((w) => w.name === "Sample World")!.id);
  const tabsShown = () => [...document.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
  const panel = () => document.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!;
  const relation = (name: string) => state().overview.relations.find((r) => r.name === name)!.id;

  await check("a place has tabs that fill themselves, and the user adds others", async () => {
    await addRecord("Taşköprü");
    equal(tabsShown(), [], "tabs before anything is there");
    const town = recordId("Taşköprü");
    const mill = await backend.addRecord("Stone Mill");
    await backend.addLink(town, relation("located in"), true, mill);
    const miller = await backend.addRecord("Halim");
    await backend.addLink(town, relation("lives in"), true, miller);
    const fire = await backend.addRecord("The mill fire");
    await backend.addLink(town, relation("happened in"), true, fire);
    const from = { year: 256, month: null, day: null };
    const when = { from, to: null, certainty: "exact" as const, order: 0, words: "", elsewhere: "" };
    await backend.saveEvent(fire, null, when, "happened");
    await openRecord("Akçakale");
    await openRecord("Taşköprü");
    const { main, people, places, events, secrets } = texts.tabs;
    equal(tabsShown(), [main, `${people}1`, `${places}1`, `${events}1`], "tabs");
    click('[role="tab"]', places);
    equal(panel().textContent!.includes("Stone Mill"), true, "the mill");
    click('[role="tab"]', events);
    equal(panel().textContent, "The mill fire256", "the event");

    // A new section is private, and its tab opens.
    click('[role="tab"]', main);
    click("#add-section");
    fill("#ask input", "Cellar");
    submit("#ask form");
    await until("the secret", () => tabsShown().includes(secrets) && panel().id === "tab-secrets");
    titled("Cellar")!.focus();
    await type("Salt behind the wall.");
    const toTab = async (name: string) => {
      const article = [...document.querySelectorAll("article")].find((a) => a.querySelector("h2")?.textContent === "Cellar")!;
      article.querySelector<HTMLElement>(".aside > button")!.click();
      click("#ask button", texts.chooseTab);
      fill("#ask form input", name);
      submit("#ask form");
      await until(name, () => panel().getAttribute("aria-label") === (name || secrets));
      const text = titled("Cellar")!;
      equal(panel().contains(text) && text.textContent, "Salt behind the wall.", `text in ${name || secrets}`);
    };
    await toTab("Trade");
    equal(tabsShown().includes(secrets), false, "no empty tab");
    await toTab("");
    await toTab(main);

    // The page of a map leads to its picture.
    const shown = state().overview.maps[0];
    await openRecord(state().overview.records.find((r) => r.id === shown.record)!.name);
    click('[role="tab"]', texts.tabs.map);
    click('[role="tabpanel"] button', texts.showItsMap(shown.name));
    await until("the map", () => document.getElementById("maps")!.dataset.map === shown.id);
  });

  await check("players see the map first, and a page over it that tells no secret by its color", async () => {
    const map = state().overview.maps[0];
    await backend.setOpen(map.id, true, true);
    // Its template would give the page another color.
    await openRecord("Akçakale");
    const character = state().overview.templates.find((t) => t.key === "character")!.id;
    await backend.setTemplate(recordId("Akçakale"), character);
    const { sections } = await backend.page(recordId("Akçakale"));
    await backend.setOpen(sections[0].id, true);
    const atlas = state().overview.categories.find((c) => c.key === "world_atlas")!;
    await backend.setCategory(recordId("Akçakale"), atlas.id, true);
    await openRecord("Yelda");
    await openRecord("Akçakale");
    equal(ofTopic(document.getElementById("page")!), ofVariable("people"), "color for the owner");
    click("#player-view");
    const players = document.getElementById("players")!;
    const panel = await until("the player view", () => players.querySelector<HTMLElement>(".panel"));
    await until("the pin", () => [...players.querySelectorAll(".pin")].some((p) => p.textContent === "Akçakale"));
    equal(panel.hidden, true, "nothing is chosen yet");
    const middle = (e: Element) => {
      const { left, top, width, height } = e.getBoundingClientRect();
      return [left + width / 2, top + height / 2];
    };
    const [image, area] = [".leaflet-image-layer", ".drawing"].map((s) => middle(players.querySelector(s)!));
    if (Math.hypot(image[0] - area[0], image[1] - area[1]) > 5) throw new Error("the map is not in the middle");
    const rows = () => [...players.querySelectorAll<HTMLElement>(".category")].map((e) => e.textContent);
    const all = await backend.forPlayers();
    equal(rows(), all.headings.map((h) => `${texts.headings[h.key]}${h.records.length}`), "the headings");
    const places = all.headings.find((h) => h.key === "places")!;
    equal(places.records.includes(recordId("Akçakale")), true, "its heading");
    equal("categories" in all, false, "no category is told");
    equal((await backend.page(recordId("Akçakale"), true)).template, null, "nor its template");
    equal(!!players.querySelector(".record"), false, "they are closed at first");
    click("#players .category button", `${texts.headings.places}${places.records.length}`);
    click("#players .record", "Akçakale");
    await until("its page", () => !panel.hidden && panel.querySelector("h1")?.textContent === "Akçakale");
    equal(ofTopic(panel.querySelector(".page")!), ofVariable("place"), "color for players");
    const under = [...panel.querySelectorAll(".meta-line .in")].map((e) => e.textContent);
    equal(under, [texts.headings.places], "where it is");
    // The same as boxes, and back.
    click(`#players .views [aria-label="${texts.asBoxes}"]`);
    equal(players.querySelector(".path strong")?.textContent, texts.headings.places, "the open box");
    equal(players.querySelector(".boxes .record")?.getAttribute("aria-current"), "true", "its box is marked");
    click("#players .path .up");
    equal(!!players.querySelector(".boxes .folder"), true, "the headings as boxes");
    click(`#players .views [aria-label="${texts.asList}"]`);
    const pin = await until("the marked pin", () => players.querySelector(".pin.marked"));
    equal(pin.textContent, "Akçakale", "marked pin");
    await until("the pin beside the page", () => {
      const at = pin.getBoundingClientRect().left;
      return at > panel.getBoundingClientRect().right && at < innerWidth;
    });
    click("#players .close");
    equal(panel.hidden, true, "closed");
    if (has3d) {
      click("#players .map-3d button", texts.show3d);
      const pin3d = await until("the pin in 3D", () => players.querySelector<HTMLElement>(".relief .pin"));
      pin3d.click();
      await until("its page", () => !panel.hidden);
      click("#players .map-3d button", texts.show2d);
      await until("the flat map", () => players.querySelector(".leaflet-image-layer"));
    }
    click("#players button", texts.leavePlayerView);
    await backend.setTemplate(recordId("Akçakale"), null);
    await backend.setCategory(recordId("Akçakale"), atlas.id, false);
    await openRecord("Yelda");
    // The eye beside the map says and changes whether players see it.
    const id = document.getElementById("maps")!.dataset.map;
    const shown = () => state().overview.maps.find((m) => m.id === id)!.open;
    const before = shown();
    const hide = async () => {
      click("#map-seen button");
      await until("hidden from players", () => !shown());
    };
    if (before) await hide();
    click("#map-seen button");
    await until("the question", () => dialog("ask").open);
    const said = dialog("ask").textContent!;
    equal(said.includes(texts.openMapPicture) || said.includes(texts.openMapClean), true, "which names they see");
    click("#ask button", texts.openWithoutPins);
    await until("open to players", shown);
    if (!before) await hide();
  });

  await check("records with names that look alike can be joined, and separated again", async () => {
    await addRecord("Tasköprü");
    atEnd();
    await type("A bridge of stone.");
    click("#similar");
    await until("the pairs", () => heading() === texts.similar);
    const pair = () => [...document.querySelectorAll(".pairs li")].find((p) => p.textContent!.includes("Taşköprü"));
    equal(pair()?.textContent!.includes("Tasköprü"), true, "the pair");
    pair()!.querySelector<HTMLElement>(".main")!.click();
    const stays = await until("which one stays", () =>
      [...document.querySelectorAll<HTMLElement>("#ask .option")].find((o) => o.textContent!.startsWith("Taşköprü")),
    );
    stays.click();
    await until("joined", () => document.getElementById("joined"));
    equal(state().overview.records.some((r) => r.name === "Tasköprü"), false, "it is gone");
    click("#joined button", texts.openIt("Taşköprü"));
    await opened("Taşköprü");
    equal(document.querySelector("#page")!.textContent!.includes("A bridge of stone."), true, "its text");
    equal(document.querySelector("#page")!.textContent!.includes("Tasköprü"), true, "its name");
    click("#similar");
    await until("the page again", () => document.getElementById("joined"));
    click("#joined button", texts.undo);
    await until("two again", () => state().overview.records.some((r) => r.name === "Tasköprü"));
    await until("the pair again", pair);
    [...pair()!.querySelectorAll("button")].find((b) => b.textContent === texts.areDifferent)!.click();
    await until("no longer offered", () => document.getElementById("joined") === null && !pair());
    await openRecord("Tasköprü");
    equal(titled("Description")?.textContent, "A bridge of stone.", "its own text");
  });

  await check("dates and links that cannot all be true are listed, and can be called right", async () => {
    const character = (await backend.templates()).find((x) => x.name === "Character")!;
    const ghost = await backend.addRecord("Ghost of the Mill", character.id);
    const year = (y: number) => ({ from: { year: y, month: null, day: null }, to: null, certainty: "exact" as const, order: 0, words: "", elsewhere: "" });
    const feast = await backend.addEvent("Feast of Lamps", year(254));
    const tookPart = state().overview.relations.find((r) => r.name === "took part in")!.id;
    await backend.addLink(ghost, tookPart, false, feast);
    for (const [name, y] of [["Born", 200], ["Died", 250]] as const) {
      const field = character.fields.find((f) => f.name === name)!;
      await backend.saveValue(ghost, field.id, null, { type: "date", value: year(y) });
    }
    const card = () => [...document.querySelectorAll<HTMLElement>(".clashes > li")].find((c) => c.textContent!.includes("Ghost of the Mill"));
    const again = async () => {
      click("#contradictions");
      await until("the page", () => heading() === texts.contradictions);
    };
    await again();
    const line = (await until("the contradiction", card)).querySelector<HTMLElement>("li li")!;
    equal(line.querySelector("p")!.textContent, "Took part in Feast of Lamps (254) after dying (250).", "its words");
    equal(document.getElementById("date-fields"), null, "a new world has the fields");
    [...line.querySelectorAll("button")].find((b) => b.textContent === texts.contradicting.isRight)!.click();
    await until("off the list", () => !card() && document.getElementById("right-ones"));
    click("#right-ones");
    await until("shown again", () => card()?.querySelector(".right"));
    click("#right-ones");
    await until("hidden again", () => !card());
    // Another date is another question.
    await backend.saveValue(ghost, character.fields.find((f) => f.name === "Born")!.id, null, { type: "date", value: year(260) });
    await again();
    await until("something else is wrong", card);
    card()!.querySelector<HTMLElement>(".about-record")!.click();
    await opened("Ghost of the Mill");
    await backend.removeRecords([ghost, feast]);
    await again();
    await until("nothing of it", () => !card());
  });
  await check("dates in the texts are offered, and written once they are approved", async () => {
    const character = (await backend.templates()).find((x) => x.name === "Character")!;
    const people = ["Ivo of the Ferry", "Ana of the Ferry"];
    const ids: string[] = [];
    for (const [i, name] of people.entries()) {
      const id = await backend.addRecord(name, character.id);
      ids.push(id);
      const text = (await backend.page(id)).sections[0];
      await backend.saveText(text.id, `Age: ${i ? 60 : 30}`);
    }
    const t = texts.contradicting.told;
    const again = async () => {
      click("#contradictions");
      await until("the page", () => heading() === texts.contradictions);
    };
    const row = (name: string) => [...document.querySelectorAll<HTMLElement>(".told-dates li")].find((r) => r.textContent!.includes(name));
    await again();
    const year = await until("the year of the ages", () => document.querySelector<HTMLInputElement>("#year-of-ages"));
    year.value = "260";
    year.dispatchEvent(new Event("change"));
    await until("counted from it", () => row(people[0])?.textContent!.includes("Born about 230"));
    equal(row(people[1])!.querySelector("q")!.textContent, "Age: 60", "its words");
    // Only one of them is right.
    const all = document.querySelector<HTMLInputElement>(".told .replace-bar input")!;
    if (!all.checked) all.click();
    all.click();
    const write = () => document.querySelector<HTMLButtonElement>("#write-told")!;
    equal(write().disabled, true, "nothing is ticked");
    row(people[0])!.querySelector<HTMLInputElement>("input")!.click();
    equal(write().textContent, t.write(1), "one is ticked");
    [...row(people[1])!.querySelectorAll("button")].find((b) => b.textContent === t.wrong)!.click();
    await until("left out", () => !row(people[1]) && document.getElementById("left-out"));
    write().click();
    await until("written", () => document.querySelector(".undone")?.textContent!.includes(t.written(1)) && !row(people[0]));
    const born = async () => (await backend.page(ids[0])).fields.find((f) => f.name === "Born")!.values.length;
    equal(await born(), 1, "the field has it");
    document.querySelector<HTMLElement>(".undone button")!.click();
    await until("offered again", () => row(people[0]));
    equal(await born(), 0, "taken back");
    write().click();
    await until("written again", () => !row(people[0]));
    await openRecord(people[0]);
    equal(document.querySelector(".date .estimated")?.textContent, `about 230 (${t.oldIn([30, 30], 260)})`, "the page tells where it is from");
    await backend.removeRecords(ids);
    await again();
    await until("nothing of them", () => !people.some(row));
  });
  await check("the species of characters come from one list, and what was typed is sorted by hand", async () => {
    const t = { ...texts.wordLists, ...texts.wordLists.species };
    const character = (await backend.templates()).find((x) => x.name === "Character")!;
    const field = character.fields.find((f) => f.name === "Species")!;
    const ids: string[] = [];
    const said = async (id: string) => (await backend.page(id)).fields.find((f) => f.id === field.id)!.values[0]?.content.value;
    for (const [name, species] of [["Wren of the Reeds", "marshling"], ["Tam of the Reeds", "Marsh Giant"], ["Una of the Reeds", ""]]) {
      const id = await backend.addRecord(name, character.id);
      ids.push(id);
      if (species) await backend.saveValue(id, field.id, null, { type: "text", value: species });
    }
    click("#templates");
    await until("the templates", () => heading() === texts.templates);
    const card = [...document.querySelectorAll<HTMLDetailsElement>(".template")].find((c) => c.querySelector("summary")!.textContent!.startsWith("Character"))!;
    card.open = true;
    [...card.querySelectorAll("button")].find((b) => b.textContent === t.title)!.click();
    await until("the list", () => heading() === t.title);
    [...document.querySelectorAll<HTMLElement>(".add-word button")].find((b) => b.textContent === t.several)!.click();
    const area = await until("room for many", () => document.querySelector<HTMLTextAreaElement>("#ask textarea"));
    area.value = "- Marshling\n- Reedfolk\n\nMARSHLING";
    area.form!.requestSubmit();
    const row = (name: string) => document.querySelector<HTMLElement>(`[data-word="${name}"]`);
    await until("both are listed", () => row("Reedfolk") && row("Marshling"));
    equal(state().overview.species!.listed.filter((l) => l !== "Human"), ["Marshling", "Reedfolk"], "nothing twice");
    const what = (name: string) => row(name)!.querySelector("select")!;
    equal(what("marshling").value, "Marshling", "the other spelling is recognized");
    equal(await said(ids[0]), "marshling", "nothing was changed yet");
    for (const select of document.querySelectorAll<HTMLSelectElement>("#by-hand select")) {
      const name = select.closest<HTMLElement>("li")!.dataset.word!;
      if (name === "marshling" || name === "Marsh Giant") continue;
      select.value = select.options[1].value;
      select.dispatchEvent(new Event("change"));
    }
    const go = document.querySelector<HTMLButtonElement>("#apply-words")!;
    equal(go.textContent, t.apply(2), "how many");
    go.click();
    await until("applied", () => !row("marshling") && row("Marsh Giant") && !row("Marsh Giant")!.querySelector("select"));
    equal(await said(ids[0]), "Marshling", "the character has it");
    await until("the line that takes it back", () => document.querySelector(".undone button"));
    document.querySelector<HTMLElement>(".undone button")!.click();
    await until("taken back", () => row("marshling") && row("Marsh Giant")!.querySelector("select"));
    equal(await said(ids[0]), "marshling", "as it was typed");

    const before = state().overview.species!.listed.length;
    click("#ready-words");
    await until("the ready ones", () => row("Dragonborn") && !document.getElementById("ready-words"));
    equal(state().overview.species!.listed.length >= before + 49, true, "all of them");
    document.querySelector<HTMLElement>(".undone button")!.click();
    await until("without them", () => !row("Dragonborn") && document.getElementById("ready-words"));

    await openRecord("Una of the Reeds");
    const select = () => document.querySelector<HTMLSelectElement>(`[data-field="${field.id}"] select`)!;
    select().value = "Reedfolk";
    select().dispatchEvent(new Event("change"));
    await until("the lists know it", () => state().overview.records.find((r) => r.id === ids[2])?.species === "Reedfolk");
    equal(await said(ids[2]), "Reedfolk", "chosen");
    const fresh = [...select().options].find((o) => o.text === t.newOne)!;
    fresh.selected = true;
    select().dispatchEvent(new Event("change"));
    const name = await until("its name", () => document.querySelector<HTMLInputElement>("#ask input"));
    equal(select().value, "Reedfolk", "nothing is chosen yet");
    name.value = "Otterkin";
    name.form!.requestSubmit();
    await until("the new one", () => select()?.value === "Otterkin" && state().overview.species!.listed.includes("Otterkin"));
    equal(await said(ids[2]), "Otterkin", "saved");
    await backend.removeRecords(ids);
    await backend.changeWordList("species", [], ["Marshling", "Reedfolk", "Otterkin", "Marsh Giant"]);
  });
  await check("a character knows languages of the list, and new ones can be typed", async () => {
    const t = texts.wordLists.languages;
    const character = (await backend.templates()).find((x) => x.name === "Character")!;
    const field = character.fields.find((f) => f.name === "Known Languages")!.id;
    const id = await backend.addRecord("Ferrywoman Isk", character.id);
    // A page of the window knows what was written past it.
    click("#templates");
    await until("the templates", () => heading() === texts.templates);
    await openRecord("Ferrywoman Isk");
    const area = () => document.querySelector<HTMLElement>(`[data-field="${field}"]`)!;
    const chips = () => [...area().querySelectorAll(".chip > span:first-child")].map((c) => c.textContent);
    const choose = (text: string) => {
      const select = area().querySelector("select")!;
      [...select.options].find((o) => o.text === text)!.selected = true;
      select.dispatchEvent(new Event("change"));
    };
    equal([...area().querySelectorAll("option")].some((o) => o.text === t.ready(50)), true, "an empty list offers the ready one");
    choose(t.newOne);
    const name = await until("its name", () => document.querySelector<HTMLInputElement>("#ask input"));
    name.value = "Tidespeech, Old Reed";
    name.form!.requestSubmit();
    await until("both", () => chips().length === 2);
    equal(chips(), ["Tidespeech", "Old Reed"], "what she knows");
    equal(state().overview.languages!.listed, ["Old Reed", "Tidespeech"], "the list has them");
    area().querySelector<HTMLElement>(`[aria-label="${t.forget("Tidespeech")}"]`)!.click();
    await until("one is gone", () => chips().length === 1);
    choose("Tidespeech");
    await until("chosen from the list", () => chips().length === 2);
    choose(texts.wordLists.openList);
    await until("the list", () => heading() === t.title);
    equal(document.querySelector('[data-word="Old Reed"] summary')?.textContent, texts.wordLists.characters(1), "who knows it");
    click("#ready-words");
    await until("the ready ones", () => document.querySelector('[data-word="Undercommon"]'));
    document.querySelector<HTMLElement>(".undone button")!.click();
    await until("without them", () => !document.querySelector('[data-word="Undercommon"]'));
    await backend.removeRecords([id]);
    await backend.changeWordList("languages", [], ["Tidespeech", "Old Reed"]);
  });
  await check("species and languages that the texts tell are offered, and written when approved", async () => {
    const t = texts.wordLists.found;
    const character = (await backend.templates()).find((x) => x.name === "Character")!;
    const [isk, dol] = [await backend.addRecord("Ferrywoman Isk", character.id), await backend.addRecord("Dol the Quiet", character.id)];
    await backend.saveText(await backend.addSection(isk, "Notes"), "Halfling, 46. Speaks Draconic. Dol the Quiet is a goblin. Her brother is an orc.");
    const page = async (list: "species" | "languages") => {
      document.querySelector<HTMLElement>(`#found-words button:nth-of-type(${list === "species" ? 1 : 2})`)!.click();
      await until("the list", () => heading() === texts.wordLists[list].title);
    };
    const rows = () =>
      [...document.querySelectorAll(".found-words li:not(.right)")].map((li) => `${li.querySelector(".named")!.textContent}: ${li.querySelector("b")!.textContent}`);
    const value = async (id: string, name: string) => (await backend.page(id)).fields.find((f) => f.name === name)!.values.map((v) => v.content.value);
    click("#contradictions");
    await until("how many there are", () => document.getElementById("found-words"));
    await page("species");
    equal(rows(), ["Dol the Quiet: Goblin", "Ferrywoman Isk: Halfling"], "the species");
    document.querySelector<HTMLElement>(".found-words li .quiet")!.click();
    await until("one is left out", () => rows().length === 1);
    equal(await value(isk, "Species"), [], "nothing was written yet");
    click("#write-told");
    await until("written", () => !rows().length);
    equal([await value(isk, "Species"), await value(dol, "Species")], [["Halfling"], []], "only what was approved");
    equal(state().overview.species!.listed.includes("Halfling"), true, "the list has it");
    document.querySelector<HTMLElement>(".undone button")!.click();
    await until("taken back", () => rows().length === 1);
    equal(await value(isk, "Species"), [], "as before");
    click("#contradictions");
    await until("how many there are", () => document.getElementById("found-words"));
    await page("languages");
    equal(rows(), ["Ferrywoman Isk: Draconic"], "the language");
    equal(document.querySelector("#write-told")!.textContent, t.languages.write(1), "the button");
    click("#write-told");
    await until("written", () => !document.querySelector(".found-words"));
    equal(await value(isk, "Known Languages"), ["Draconic"], "she knows it");
    await backend.removeRecords([isk, dol]);
    await backend.changeWordList("languages", [], ["Draconic"]);
  });
  const sample = state().worlds.find((w) => w.name === "Sample World")!.id;
  await network();
  await charts();
  await linking();
  await onPaper();
  await openWorld(sample);
  await speed();
}

// ---- speed ---------------------------------------------------------------------

const RECORDS = 3000;
const times: string[] = [];

/** Notes how long something takes, and fails when it is clearly too slow. The
 * test computers are slower than a usual one, so the limits are generous. */
async function timed(what: string, limit: number, work: () => Promise<unknown>) {
  const from = performance.now();
  await work();
  note(what, performance.now() - from, limit);
}

function note(what: string, took: number, limit: number) {
  times.push(`   ${what}: ${Math.round(took)} ms`);
  if (took > limit) throw new Error(`${what} took ${Math.round(took)} ms, more than ${limit}`);
}

const drawn = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

/** The longest time in which the window could not draw while this went on. */
async function longestPause(work: () => Promise<unknown>): Promise<number> {
  let [longest, last, going] = [0, performance.now(), true];
  const watch = () => {
    const now = performance.now();
    longest = Math.max(longest, now - last);
    last = now;
    if (going) requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  await work();
  going = false;
  return longest;
}

/** The dots and lines of what is linked, in a small world of its own. */
async function network() {
  const area = document.getElementById("web")!;
  const canvas = area.querySelector("canvas")!;
  const net = () => state().network;
  /** Clicks a dot once it stands still. */
  const dot = async (name: string) => {
    await until("a network that stands still", () => net().state.still, 15);
    const { x, y } = net().dot(name)!;
    return { x, y };
  };
  const press = async (name: string) => {
    const { x, y } = await dot(name);
    const at = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true };
    canvas.dispatchEvent(new PointerEvent("pointerdown", at));
    canvas.dispatchEvent(new PointerEvent("pointerup", at));
  };
  /** Which color most of the strong points around a dot have. */
  const around = async (name: string) => {
    const { x, y } = await dot(name);
    const { left, top } = canvas.getBoundingClientRect();
    const [r, size] = [devicePixelRatio, 34];
    const { data } = canvas.getContext("2d")!.getImageData((x - left - size) * r, (y - top - size) * r, 2 * size * r, 2 * size * r);
    const count = { red: 0, green: 0, blue: 0 };
    for (let i = 0; i < data.length; i += 4) {
      const [red, green, blue] = data.subarray(i, i + 3);
      if (Math.max(red, green, blue) < 170) continue;
      if (red > green + 90 && red > blue + 90) count.red++;
      if (green > red + 90 && green > blue + 50) count.green++;
      if (blue > red + 90 && blue > green + 70) count.blue++;
    }
    return Object.entries(count).sort((a, b) => b[1] - a[1])[0][0];
  };
  const ids = new Map<string, string>();

  let realms = "";
  await check("a network shows what is linked, and is empty before", async () => {
    realms = await backend.createWorld("Realms");
    await openWorld(realms);
    for (const name of ["Red Realm", "Green Realm", "Blue League", "Grey Hill", "Lonely Rock", "Old Duke"]) {
      ids.set(name, await backend.addRecord(name));
    }
    // The window learns of what was not written in it when it opens a world.
    await openWorld(realms);
    click("#network");
    await until("the network", () => !area.hidden && document.getElementById("network")!.getAttribute("aria-current") === "true");
    await until("how to begin", () => !document.getElementById("web-empty")!.hidden);
    click("#close-web");
    equal(area.hidden, true, "closed");

    const relation = (name: string) => state().overview.relations.find((r) => r.name === name)!.id;
    const link = (from: string, what: string, to: string) => backend.addLink(ids.get(from)!, relation(what), false, ids.get(to)!);
    await link("Old Duke", "allied with", "Green Realm");
    await link("Red Realm", "enemy of", "Old Duke");
    await link("Old Duke", "member of", "Blue League");
    await link("Old Duke", "lives in", "Grey Hill");
    await openWorld(realms);
    click("#network");
    await until("the lines", () => net().state.kinds.length === 4);
    equal(net().state.kinds, ["ally", "enemy", "member", "other"], "kinds");
    equal(net().state.names.includes("Lonely Rock"), false, "one without links");
    const [web, whole] = [area, area.parentElement!].map((e) => e.getBoundingClientRect());
    if (Math.abs(web.right - whole.left - whole.width * 0.66) > 2) throw new Error("it does not leave a third to the map");
  });

  await check("a click on a dot opens its page, and the network moves beside it", async () => {
    await press("Old Duke");
    await opened("Old Duke");
    equal(net().state.chosen, ids.get("Old Duke"), "chosen");
    const page = () => document.getElementById("panel")!.getBoundingClientRect();
    await until("its place", () => Math.abs(area.getBoundingClientRect().left - page().right - 16) < 1);
    const edge = area.parentElement!.getBoundingClientRect().right - area.getBoundingClientRect().right;
    if (Math.abs(edge - 16) > 1) throw new Error("it does not reach the edge of the window");
    equal(await around("Green Realm"), "green", "color of an ally");
    equal(await around("Red Realm"), "red", "color of an enemy");
    equal(await around("Blue League"), "blue", "color of what it is a member of");
  });

  await check("a new link appears at once, and one without links stands alone", async () => {
    await openRecord("Lonely Rock");
    await until("it alone", () => net().state.names.includes("Lonely Rock"));
    click("#add-link");
    const kind = document.querySelector<HTMLSelectElement>('[data-field="links"] select')!;
    kind.value = [...kind.options].find((o) => o.text === "allied with")!.value;
    fill('[data-field="links"] form input', "Red Realm");
    submit('[data-field="links"] form');
    await until("the line", () => net().state.kinds.length === 5);
    click("#close-page");
    await until("the whole network", () => !pageShown() && !net().state.chosen);
    equal(net().state.names.length, 6, "dots");
    click('#web-kinds [data-kind="enemy"]');
    equal(net().state.kinds.includes("enemy"), false, "enemies are hidden");
    click('#web-kinds [data-kind="enemy"]');
    equal(net().state.kinds.length, 5, "all kinds again");
  });

  await check("the filter shows only the chosen headings in the network, and remembers them", async () => {
    const { overview } = state();
    const category = (key: string) => overview.categories.find((c) => c.key === key)!;
    const [atlas, people] = [category("world_atlas"), category("characters")];
    const inside = overview.categories.find((c) => c.parent === atlas.id)!;
    const filed = [["Red Realm", atlas], ["Grey Hill", inside], ["Old Duke", people], ["Green Realm", people], ["Green Realm", atlas]] as const;
    await backend.fileRecords(filed.map(([name, { id }]) => ({ record: ids.get(name)!, category: id, member: true })));
    await openWorld(realms);
    await until("the network", () => net().state.names.length === 6);
    const open = () => click("#web-head .filter");
    open();
    equal(filterRows(), ["x All headings 6", `x ${atlas.name} 3`, `x ${people.name} 2`, `x ${texts.withoutCategory} 2`], "the headings that have something here");
    onlyIn(people.name);
    equal(net().state.names, ["Green Realm", "Old Duke"], "only the people");
    equal(net().state.kinds, ["ally"], "their links");
    equal(filterRows()[0], "- All headings 6", "not all");
    // One inside, and not the others beside it.
    filterRow(atlas.name).querySelector<HTMLElement>(".unfold")!.click();
    tickIn(inside.name);
    equal(net().state.names, ["Green Realm", "Grey Hill", "Old Duke"], "with one of the atlas");
    equal(filterRow(atlas.name).querySelector("input")!.indeterminate, true, "a part of the atlas");
    document.querySelector(".filter-list")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    equal([document.querySelector(".filter-list"), area.hidden], [null, false], "only the list is closed");
    // It is the same after the world was opened again.
    await openWorld(realms);
    await until("the same", () => net().state.names.length === 3);
    // The open page is never left out.
    await openRecord("Red Realm");
    await until("the open page", () => net().state.names.includes("Red Realm"));
    click("#close-page");
    await until("gone with its page", () => !net().state.names.includes("Red Realm"));
    open();
    tickIn("All headings");
    equal(net().state.names.length, 6, "all again");
    tickIn("All headings");
    equal([net().state.names.length, document.getElementById("web-empty")!.hidden], [0, false], "nothing, and why");
    click(".filter-list .reset");
    equal(net().state.names.length, 6, "all at last");
    open();
  });

  await check("the same filter leaves things out of the lists", async () => {
    const people = state().overview.categories.find((c) => c.key === "characters")!.name;
    const names = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].map((e) => e.textContent);
    const counts = (selector: string) => document.querySelectorAll(selector).length;
    const close = () => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    click("#all-records");
    const all = counts("#records .record");
    click("#list-filter");
    onlyIn(people);
    equal(names("#records .record span"), ["Green Realm", "Old Duke"], "records in the list");
    close();
    click("#records .left-out button");
    equal(counts("#records .record"), all, "all records");
    click("#by-category");

    // What is linked to them is found too, after them.
    const found = () => names(".results .found-name strong");
    const isFound = () => heading() === texts.results("realm") && found().includes("Red Realm");
    fill("#search", "realm");
    await until("the results", isFound);
    const whole = found();
    click("#page .filter");
    onlyIn(people);
    equal(found(), whole.filter((name) => ["Green Realm", "Old Duke"].includes(name!)), "results");
    close();
    fill("#search", "");
    await until("no results", () => !counts(".results"));
    fill("#search", "realm");
    await until("all results of a new search", isFound);
    equal(found(), whole, "the same as at first");
    fill("#search", "");
    await until("no results again", () => !counts(".results"));

    click("#gaps");
    await until("the gaps", () => counts("#page .results li") >= 5);
    const gaps = counts("#page .results li");
    click("#page .filter");
    onlyIn(people);
    await until("their gaps", () => counts("#page .results li") === 2);
    click(".filter-list .reset");
    await until("all gaps", () => counts("#page .results li") === gaps);
    close();

    await backend.saveEvent(ids.get("Old Duke")!, null, { from: { year: 3, month: null, day: null }, to: null, certainty: "exact", order: 0, words: "", elsewhere: "" }, "planned");
    await backend.saveEvent(ids.get("Red Realm")!, null, { from: { year: 4, month: null, day: null }, to: null, certainty: "exact", order: 0, words: "", elsewhere: "" }, "happened");
    click("#timeline");
    await until("the timeline", () => counts(".timeline li") === 2);
    click("#page .filter");
    onlyIn(texts.progress.planned);
    await until("what is planned", () => names(".timeline .name").join() === "Old Duke");
    click(".filter-list .reset");
    await until("the whole timeline", () => counts(".timeline li") === 2);
    close();

    await backend.removeRecords([await backend.addRecord("Lost Mill")]);
    await backend.deleteCategory(await backend.addCategory(null, "Mills"));
    click("#trash");
    await until("the trash", () => counts("#ask[open] .row") === 2);
    click("#ask .filter");
    onlyIn(texts.kinds.category);
    await until("only the category", () => counts("#ask[open] > .row") === 1);
    if (!document.querySelector("#ask .filter-list")) throw new Error("the list is not above the dialog");
    click(".filter-list .reset");
    await until("the whole trash", () => counts("#ask[open] > .row") === 2);
    close();
    click("#ask[open] button", texts.close);
    click("#page-controls #close-page");
    // The network takes back its place, and its camera follows.
    const room = area.parentElement!.getBoundingClientRect();
    await until("the network in its place", () => !pageShown() && Math.abs(area.getBoundingClientRect().right - room.left - room.width * 0.66) < 1);
  });

  await check("nobody gets lost in the network, and its camera goes back", async () => {
    await until("a network that stands still", () => net().state.still, 15);
    const places = () => net().state.names.map((name) => net().dot(name)!);
    const before = places();
    const { left, top, height } = canvas.getBoundingClientRect();
    const wheel = (deltaY: number) =>
      canvas.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY, clientX: left + 5, clientY: top + height - 5 }));
    wheel(-400);
    const drag = (type: string, x: number, y: number) =>
      canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true }));
    drag("pointerdown", left + 3, top + height - 3);
    drag("pointermove", left + 9000, top - 9000);
    drag("pointerup", left + 9000, top - 9000);
    await until("still again", () => net().state.still, 15);
    const [web, moved] = [area.getBoundingClientRect(), places()];
    // The middle of the picture stays between the outermost ones.
    const middle = [(web.left + web.right) / 2, (web.top + web.bottom) / 2];
    const between = (at: number, all: number[]) => at >= Math.min(...all) - 2 && at <= Math.max(...all) + 2;
    equal([between(middle[0], moved.map((p) => p.x)), between(middle[1], moved.map((p) => p.y))], [true, true], "not beyond all of them");
    if (Math.hypot(moved[0].x - before[0].x, moved[0].y - before[0].y) < 50) throw new Error("it did not move");
    click("#web-all");
    await until("still at last", () => net().state.still, 15);
    places().forEach(({ x, y }, i) => {
      if (Math.hypot(x - before[i].x, y - before[i].y) > 3) throw new Error(`${net().state.names[i]} is elsewhere`);
    });
  });

  await check("without 3D graphics the network stays flat, and says so", async () => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, more?: unknown) {
      return kind.startsWith("webgl") ? null : Reflect.apply(getContext, this, [kind, more]);
    } as typeof getContext;
    try {
      click("#web-3d");
      await until("the message", () => document.getElementById("web-foot")!.textContent!.startsWith(texts.networkFoot(0, "no3d")));
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
    }
    equal([canvas.hidden, net().state.space, document.getElementById("web-3d")!.textContent], [false, undefined, texts.show3d], "the flat one");
  });

  if (has3d) await inSpace();
  click("#network");
  equal(area.hidden, true, "closed by its button");
}

/** The same small world in 3D. */
async function inSpace() {
  const net = () => state().network;
  const space = () => net().state.space!;
  const area = document.getElementById("web")!;
  const sheet = () => document.querySelector<HTMLCanvasElement>("#web-space canvas:last-child")!;
  const still = () => until("a network in 3D that stands still", () => space().still, 25);
  const pointer = (type: string, x: number, y: number) =>
    sheet().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true }));
  const far = (a: number[], b: number[]) => Math.hypot(...a.map((n, i) => n - b[i]));

  await check("the network in 3D shows the same, and takes all the room", async () => {
    const { names, kinds } = net().state;
    click("#web-3d");
    await until("the network in 3D", () => net().state.space);
    await still();
    equal([net().state.names, net().state.kinds], [names, kinds], "what is linked");
    // The coarsest has no arms, so each kind of it is drawn.
    const usual = space().detail;
    for (const detail of [0, 1, 2, 3, usual]) {
      net().detail = detail;
      await drawn();
      await still();
      equal([space().detail >= detail, space().sound], [true, true], `drawn without an error with detail ${detail}`);
    }
    equal(document.getElementById("web-3d")!.textContent, texts.show2d, "what the button offers");
    const [web, whole] = [area, area.parentElement!].map((e) => e.getBoundingClientRect());
    await until("its size", () => Math.abs(whole.right - area.getBoundingClientRect().right - 16) < 1);
    for (const name of names) {
      const spot = net().dot(name);
      if (!spot || spot.x < web.left || spot.x > whole.right || spot.y < web.top || spot.y > web.bottom) throw new Error(`${name} is not in the picture`);
    }
  });

  await check("one flies through it with the keys and the wheel, and turns it with the pointer", async () => {
    const begin = space().eye;
    const key = (type: string) => sheet().dispatchEvent(new KeyboardEvent(type, { code: "KeyW", key: "w", bubbles: true, cancelable: true }));
    key("keydown");
    await until("some way", () => far(space().eye, begin) > 60);
    key("keyup");
    await still();
    const flown = space().eye;
    const { left, top, width, height } = sheet().getBoundingClientRect();
    sheet().dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY: 300, clientX: left + width / 2, clientY: top + height / 2 }));
    await until("the way back", () => far(space().eye, flown) > 60);
    await still();
    // The one it turns around stays where it is.
    const places = () => net().state.names.map((name) => net().dot(name));
    const before = places();
    pointer("pointerdown", left + 200, top + 300);
    pointer("pointermove", left + 260, top + 300);
    pointer("pointerup", left + 260, top + 300);
    await still();
    const moved = places().map((to, i) => (to && before[i] ? Math.hypot(to.x - before[i].x, to.y - before[i].y) : 0));
    if (Math.max(...moved) < 5) throw new Error(`it did not turn: ${moved.map(Math.round)}`);
    equal(pageShown(), false, "no page opens from that");
    // Lost, and back to all of it with one key.
    const lost = space().eye;
    press("r");
    await until("the way back", () => far(space().eye, lost) > 20);
    await still();
    const box = sheet().getBoundingClientRect();
    for (const name of net().state.names) {
      const spot = net().dot(name);
      if (!spot || spot.x < box.left || spot.x > box.right || spot.y < box.top || spot.y > box.bottom) throw new Error(`${name} is not in the picture`);
    }
  });

  await check("a click on a cell opens its page, and it moves beside it", async () => {
    await still();
    // The form comes from the ids, so now and then another cell stands in front. Then it
    // is turned first, as one does by hand.
    const id = state().overview.records.find((r) => r.name === "Old Duke")!.id;
    const { left: edge, top: head } = sheet().getBoundingClientRect();
    const inFront = () => {
      const { x, y } = net().dot("Old Duke")!;
      pointer("pointermove", x, y);
      return space().over === id;
    };
    for (let turns = 0; !inFront() && turns < 10; turns++) {
      pointer("pointerdown", edge + 200, head + 300);
      pointer("pointermove", edge + 280, head + 300);
      pointer("pointerup", edge + 280, head + 300);
      await still();
    }
    const { x, y } = net().dot("Old Duke")!;
    pointer("pointerdown", x, y);
    pointer("pointerup", x, y);
    await opened("Old Duke");
    await still();
    equal(net().state.names.find((name) => state().overview.records.find((r) => r.name === name)!.id === net().state.chosen), "Old Duke", "chosen");
    const { left, right, top, bottom } = area.getBoundingClientRect();
    const spot = net().dot("Old Duke")!;
    if (Math.abs(spot.x - (left + right) / 2) > 40 || Math.abs(spot.y - (top + bottom) / 2) > 40) throw new Error("it is not in the middle");
    click("#close-page");
    await until("the whole network", () => !pageShown() && !net().state.chosen);
    click('#web-views [data-view="family"]');
    equal([net().state.space, document.getElementById("web-3d")!.hidden], [undefined, true], "the family tree is flat");
    click('#web-views [data-view="links"]');
    await until("3D again", () => net().state.space);
    click("#web-3d");
    equal([net().state.space, document.querySelector("#web-space"), document.body.hasAttribute("data-web-3d")], [undefined, null, false], "flat again");
    await until("the flat one", () => net().state.still, 15);
  });
}

/** The family tree and the organization chart, in a small world of its own. */
async function charts() {
  const net = () => state().network;
  const canvas = document.querySelector<HTMLCanvasElement>("#web canvas")!;
  const view = (name: "links" | "family" | "organizations") => click(`#web-views [data-view="${name}"]`);
  const cards = () => net().state.cards ?? [];
  const card = (name: string) => {
    const found = cards().find((c) => c.name === name);
    if (!found) throw new Error(`no card ${name}`);
    return found;
  };
  const foot = () => document.getElementById("web-foot")!.textContent!;
  const press = async (name: string) => {
    await until("a chart that stands still", () => net().state.still, 15);
    const { x, y } = net().dot(name)!;
    const at = { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true };
    canvas.dispatchEvent(new PointerEvent("pointerdown", at));
    canvas.dispatchEvent(new PointerEvent("pointerup", at));
  };
  const noneOverlap = () => {
    const all = cards();
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const apart = Math.abs(a.x - b.x) >= (a.width + b.width) / 2 - 0.5 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2 - 0.5;
        if (!apart) throw new Error(`${a.name} lies over ${b.name}`);
      }
    });
  };
  const ids = new Map<string, string>();
  let house = "";
  const link = async (from: string, what: string, to: string) => {
    const relation = state().overview.relations.find((r) => r.name === what)!.id;
    await backend.addLink(ids.get(from)!, relation, false, ids.get(to)!);
  };

  await check("a family tree draws itself from the links", async () => {
    house = await backend.createWorld("House");
    await openWorld(house);
    click("#network");
    view("family");
    equal(document.getElementById("web-empty")!.textContent, texts.networkView.family.empty, "how to begin");
    for (const name of ["Aldo", "Berta", "Carl", "Dora", "Nora", "Finn", "Sven", "Guild", "Office", "Lone Rock"]) {
      ids.set(name, await backend.addRecord(name));
    }
    await link("Aldo", "married to", "Berta");
    for (const child of ["Carl", "Dora"]) for (const parent of ["Aldo", "Berta"]) await link(parent, "parent of", child);
    await link("Carl", "married to", "Nora");
    for (const parent of ["Carl", "Nora"]) await link(parent, "parent of", "Finn");
    await link("Dora", "parent of", "Sven");
    await openWorld(house);
    await until("the cards", () => cards().length === 7);
    noneOverlap();
    const row = (name: string) => card(name).y;
    equal([row("Aldo") === row("Berta"), row("Carl") === row("Dora"), row("Carl") === row("Nora"), row("Finn") === row("Sven")], [true, true, true, true], "same generation");
    if (!(row("Aldo") < row("Carl") && row("Carl") < row("Finn"))) throw new Error("the parents are not above");
    equal(net().state.strokes!.filter((s) => s.kind === "couple").length, 2, "couples");
    equal(cards().some((c) => c.name === "Lone Rock"), false, "one without a family");
  });

  await check("a card opens its page, and the others say what they are to it", async () => {
    await press("Finn");
    await opened("Finn");
    const notes = cards().map((c) => `${c.name} ${c.note}`).sort();
    equal(notes, ["Aldo grandparent", "Berta grandparent", "Carl parent", "Dora aunt or uncle", "Finn ", "Nora parent", "Sven cousin"], "relatives");
    await openRecord("Lone Rock");
    equal(foot(), texts.networkView.family.without("Lone Rock"), "one without a family");
    // What contradicts itself still shows everyone.
    await link("Finn", "parent of", "Aldo");
    click("#close-page");
    await until("the page is closed", () => !pageShown());
    await openWorld(house);
    await until("the circle", () => net().state.strokes?.some((s) => s.of.includes(ids.get("Finn")!) && s.of.includes(ids.get("Aldo")!)));
    equal(cards().length, 7, "cards with a circle");
    noneOverlap();
  });

  await check("an organization chart draws itself from the links", async () => {
    view("organizations");
    equal(document.getElementById("web-empty")!.textContent, texts.networkView.organizations.empty, "how to begin");
    await link("Office", "part of", "Guild");
    await link("Aldo", "leads", "Guild");
    await link("Dora", "leads", "Office");
    for (const name of ["Dora", "Carl"]) await link(name, "member of", "Guild");
    for (const name of ["Finn", "Sven"]) await link(name, "member of", "Office");
    await link("Nora", "serves", "Dora");
    await openWorld(house);
    await until("the cards", () => cards().length === 8);
    noneOverlap();
    equal(cards().map((c) => c.name).sort(), ["Aldo", "Carl", "Dora", "Finn", "Guild", "Nora", "Office", "Sven"], "each of them once");
    equal([card("Aldo").note, card("Aldo").joined, card("Dora").joined], ["leads", true, true], "who leads");
    const order = ["Guild", "Aldo", "Office", "Dora", "Finn"].map((name) => card(name).y);
    equal(order, [...order].sort((a, b) => a - b), "from top to bottom");
    if (card("Nora").y < card("Dora").y) throw new Error("who serves the leader of the office is not below it");
    // A click on the member opens the page here too, and a new link appears at once.
    await press("Carl");
    await opened("Carl");
    click("#add-link");
    const kind = document.querySelector<HTMLSelectElement>('[data-field="links"] select')!;
    kind.value = [...kind.options].find((o) => o.text === "leads")!.value;
    fill('[data-field="links"] form input', "Guild");
    submit('[data-field="links"] form');
    await until("a second leader", () => cards().some((c) => c.name === "Carl" && c.joined));
    equal(cards().length, 8, "a leader is not named as a member again");
    click("#close-page");
    await until("the page is closed", () => !pageShown());
    view("links");
    equal([net().state.cards, net().state.names.length], [undefined, 9], "the links again");
    click("#network");
  });

  await check("a family of 1,000 is drawn quickly", async () => {
    const { familyTree } = await import("./family");
    const ties: Parameters<typeof familyTree>[0] = [];
    const tie = (from: number, key: string, to: number) => {
      const details = { truth: "true" as const, believed_by: "", from: null, to: null, note: "" };
      ties.push({ sure: true, said: "", tie: { id: `${from} ${key} ${to}`, from: `${from}`, to: `${to}`, key, name: key, inverse: key, details } });
    };
    // Each couple has three children, who marry someone from outside.
    let [couples, next] = [[[0, 1]], 2];
    while (next < 1000) {
      const younger: number[][] = [];
      for (const [a, b] of couples) {
        tie(a, "married_to", b);
        for (let i = 0; i < 3; i++, next += 2) {
          tie(a, "parent_of", next);
          tie(b, "parent_of", next);
          younger.push([next, next + 1]);
        }
      }
      couples = younger;
    }
    const from = performance.now();
    const chart = familyTree(ties, (id) => id);
    note("arranging a large family", performance.now() - from, 1500);
    const rows = new Map<number, number[]>();
    for (const { x, y } of chart.cards) rows.set(y, [...(rows.get(y) ?? []), x]);
    for (const row of rows.values()) {
      row.sort((a, b) => a - b).forEach((x, i) => {
        if (i && x - row[i - 1] < chart.cards[0].width) throw new Error("cards lie over each other");
      });
    }
  });
}

/** The same work with a world far larger than a notebook. */
async function speed() {
  let large = "";
  await check(`a world of ${RECORDS} records stays quick`, async () => {
    const image = state().overview.maps[0].image;
    await timed("making the world", 60_000, async () => {
      large = await backend.largeWorld("Large", RECORDS, image);
    });
    // In the background, so it may take longer than what the user waits for.
    await timed("sending all of it", 20_000, async () => {
      while (state().sync.phase !== "done" || (await backend.sent()).unsent) {
        if (state().sync.detail) throw new Error(state().sync.detail);
        await wait(50);
      }
    });
  });
  await check("opening it", async () => {
    await timed("opening the world", 4000, async () => {
      void openWorld(large);
      await until("the large world", () => world() === "Large" && document.querySelector("#records li"));
      await drawn();
    });
    await timed("showing its map after that", 6000, async () => {
      await until("the map", () => flat()?.markers.size === 300);
      await drawn();
    });
    equal(state().overview.records.length, RECORDS, "records");
    await timed("reading the overview", 1500, () => backend.overview());
  });
  await check("opening a record of it", async () => {
    await openRecord("First place");
    for (const name of [state().overview.records[1500].name, "First place"]) {
      await timed("opening a record", 1500, async () => {
        await openRecord(name);
        await drawn();
      });
    }
  });
  await check("names and words of it", async () => {
    await timed("finding the names in a page", 1500, async () => {
      click("#page .link-names");
      await until("the names", () => dialog("ask").open);
      await drawn();
    });
    dialog("ask").close();
    const { name } = state().overview.records[1500];
    await timed("finding words everywhere", 1500, () =>
      backend.findWords({ words: name, whole: true, any_case: false }));
    // More than are ever shown.
    await timed("finding a letter everywhere", 3000, () =>
      backend.findWords({ words: "e", whole: false, any_case: true }));
  });
  await check("its categories as boxes", async () => {
    click("#by-category");
    click(`#views [aria-label="${texts.asBoxes}"]`);
    const { name } = state().overview.categories[0];
    const open = async () => {
      const from = performance.now();
      [...document.querySelectorAll<HTMLElement>("#records .folder")].find((b) => b.textContent!.includes(name))!.querySelector("button")!.click();
      await drawn();
      return performance.now() - from;
    };
    // The stop of the web view of Linux, which a later step tells of, may come here
    // already. What opening itself costs comes again when it is opened again.
    let took = await open();
    if (took > 500) {
      click("#path .up");
      await wait(500);
      took = Math.min(took, await open());
    }
    note("opening a category", took, 500);
    click(`#views [aria-label="${texts.asList}"]`);
    click("#all-records");
  });
  await check("the network of it", async () => {
    await timed("showing the network", 2500, async () => {
      click("#network");
      await until("its dots", () => state().network.state.names.length === RECORDS, 20);
      await drawn();
    });
    // The stop of the web view of Linux, which the next step tells of, may come here
    // already. What the network itself costs comes again when it is opened again.
    let pause = await longestPause(() => wait(2500));
    if (pause > 700) {
      click("#network");
      await wait(500);
      click("#network");
      await until("its dots again", () => state().network.state.names.length === RECORDS, 20);
      await drawn();
      pause = Math.min(pause, await longestPause(() => wait(2500)));
    }
    note("longest pause while it finds its form", pause, 700);
    await until("the end of it", () => state().network.state.still, 25);
    if (has3d) {
      await timed("showing the network in 3D", 6000, async () => {
        click("#web-3d");
        await until("it in 3D", () => state().network.state.space, 20);
        await drawn();
      });
      note("longest pause while it finds its form in 3D", await longestPause(() => wait(2500)), 1500);
      const { sound, detail } = state().network.state.space!;
      equal(sound, true, "drawn without an error");
      times.push(`   3D network: detail ${detail}`);
      click("#web-3d");
    }
    click("#network");
  });
  await check("writing in it", async () => {
    atEnd();
    // The web view of Linux once stops for a second, some seconds after it showed so
    // much, while no code of the application runs. What writing itself costs comes
    // each time, so the better of two counts.
    const pauses: number[] = [];
    for (let round = 0; round < 2; round++) {
      const pause = await longestPause(async () => {
        for (let i = 0; i < 20; i++) await type("word ");
        await saved();
        await wait(1000);
      });
      pauses.push(pause);
    }
    note("longest pause while writing and saving", Math.min(...pauses), 700);
  });
  await check("looking for similar records in it", async () => {
    await timed("looking for similar records", 1500, () => backend.similar());
  });
  await check("looking for contradictions in it", async () => {
    await timed("looking for contradictions", 1500, () => backend.contradictions());
  });
  await check("looking for dates in its texts", async () => {
    await timed("looking for dates in the texts", 1500, () => backend.told(260));
  });
  await check("searching it", async () => {
    await timed("searching", 1500, async () => {
      fill("#search", "rare");
      await until("the result", () => document.querySelector(".results strong"));
    });
    fill("#search", "");
    await opened("First place");
  });
}

/** Documents of an invented world. The files stay beside the report, to be looked at. */
async function onPaper() {
  const sheet = () => document.querySelector<HTMLElement>("#print .doc")!;
  const save = () => document.querySelector<HTMLButtonElement>("#print .main")!;
  const said = () => document.querySelector("#print .said")?.textContent ?? "";
  const drawn = (what: string) => until(what, () => dialog("print").open && save() && !save().disabled, 20);
  const choose = async (id: string, value: string) => {
    const list = document.querySelector<HTMLSelectElement>(id)!;
    list.value = value;
    list.dispatchEvent(new Event("change"));
    await drawn(`for ${value}`);
  };
  const saves = async (file: string) => {
    save().click();
    await until(`the file ${file}`, () => said() && said() !== texts.printing.saving, 40);
    equal(said().endsWith(`${file}.pdf`), true, said());
  };
  const close = async () => {
    click("#print button", texts.close);
    await until("the window to be empty", () => !dialog("print").childElementCount);
  };
  const row = (name: string) => [...document.querySelectorAll<HTMLElement>("#records .category")].find((e) => e.textContent!.includes(name))!;
  const names = () => [...sheet().querySelectorAll(".doc-record h2:not(.doc-chapter)")].map((e) => e.textContent);

  await check("a page and a category become documents, and those for players tell no secret", async () => {
    await openWorld(await backend.createWorld("World on paper"));
    const towns = await backend.addCategory(null, "Towns");
    const sunken = await backend.addCategory(towns, "Secretly sunken");
    const ids: Record<string, string> = {};
    for (const [name, category] of [["Amber Mill", towns], ["Brine", sunken], ["Cold Ford", sunken]] as const) ids[name] = await backend.addRecord(name, null, category);
    // One that is in both comes once.
    await backend.setCategory(ids["Amber Mill"], sunken, true);
    const write = async (name: string, title: string, text: string, open: boolean) => {
      const section = await backend.addSection(ids[name], title);
      await backend.saveText(section, text);
      if (open) await backend.setOpen(section, true);
    };
    const long = "The wheel has turned since the first harvest, and the miller counts every sack that comes over the bridge. ".repeat(6);
    await write("Amber Mill", "What all know", `${long}\n\n- grain from [Brine](record:${ids.Brine})\n- flour\n\n> Nobody grinds at night.\n\n${long}`, true);
    await write("Amber Mill", "Cellar", "The key lies under the stone.\n\n| Shelf | Jars |\n| --- | --- |\n| Upper | 3 oil<br>1 salt |", false);
    await write("Brine", "Salt", long, false);
    await write("Cold Ford", "The water", long, true);
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [600, 800];
    const paint = canvas.getContext("2d")!;
    [["#9fc4d8", 0, 800], ["#c9a86a", 420, 380]].forEach(([color, top, height]) => ((paint.fillStyle = color as string), paint.fillRect(0, top as number, 600, height as number)));
    const photo = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg"));
    await backend.addPicture(ids["Amber Mill"], "The mill from the south", await photo!.arrayBuffer());
    await openWorld(state().worlds.find((w) => w.name === "World on paper")!.id);

    await openRecord("Amber Mill");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", bubbles: true, cancelable: true, ...(isMac ? { metaKey: true } : { ctrlKey: true }) }));
    await drawn("the page on paper");
    equal(sheet().querySelector("h1")?.textContent, "Amber Mill", "its name");
    equal(sheet().textContent!.includes("under the stone"), true, "what is hidden, for the owner");
    const cells = [...sheet().querySelectorAll<HTMLElement>(".tableWrapper :is(th, td)")];
    equal(cells.map((c) => c.innerText.trim()), ["Shelf", "Jars", "Upper", "3 oil\n1 salt"], "a table on paper");
    equal([sheet().querySelectorAll("img").length, sheet().querySelectorAll("a").length], [1, 0], "its picture, and links that lead nowhere");
    await saves("Amber Mill");
    // How large the window shows things does not change the paper.
    setSetting("size", "125");
    await wait(500);
    await saves("Amber Mill 2").finally(() => setSetting("size", "100"));
    await wait(500);
    await choose("#print-for", "all");
    equal([sheet().textContent!.includes("What all know"), sheet().textContent!.includes("under the stone")], [true, false], "for the players");
    await close();
    await until("nothing left behind", () => !document.getElementById("paper")!.childElementCount && document.title === "Eä the World Builder");

    click("#by-category");
    await until("the category", () => row("Towns"));
    fromMenu(row("Towns"), texts.printing.open);
    await drawn("the category on paper");
    equal(names(), ["Amber Mill", "Brine", "Cold Ford"], "each record once");
    equal([...sheet().querySelectorAll(".doc-chapter")].map((e) => e.textContent), ["Secretly sunken"], "the category below");
    equal(sheet().querySelector(`.doc-text a`)?.getAttribute("href"), `#${[...sheet().querySelectorAll(".doc-record")][1].id}`, "a link within it");
    await saves("Towns");
    await choose("#print-for", "all");
    equal(names(), ["Amber Mill", "Cold Ford"], "what players see");
    equal(/Brine.*Salt|under the stone|sunken|Towns/s.test(sheet().textContent!), false, "no secret, and no name of a category");
    equal(document.querySelector("#print .hint")?.textContent, texts.printing.left(1), "what is left out");
    await saves("World on paper");
    await close();
  }, 90);

  await check("the plan of a session becomes a document", async () => {
    const world = state().worlds.find((w) => w.name === "World on paper")!.id;
    await openWorld(await backend.createCampaign(world, "Paper Campaign", "keep_differences"));
    const session = await backend.addSession("The mill at night");
    const act = (act: Parameters<typeof backend.actInSession>[1]) => backend.actInSession(session, act);
    const mill = recordId("Amber Mill");
    const { ids } = await act({ do: "add_steps", after: null, steps: [["Over the bridge", 0], [`To [Amber Mill](record:${mill})`, 1], ["Home", 0]] });
    await act({ do: "change_step", step: ids[0], change: { what: "text", to: "It **rains**." } });
    await act({ do: "change_step", step: ids[0], change: { what: "progress", to: "happened" } });
    const combat = await backend.addCombat("Rats");
    await backend.stepCombat(combat, { do: "add_known", known: { creature: "", name: "Mill rat", armor: 11, hp: 7 }, count: 2 });
    await act({ do: "add_card", step: ids[1], card: { add: "combat", to: combat } });
    await act({ do: "add_happening", step: ids[0], text: "They lost the lamp.\n\n| Lost | Worth |\n| --- | --- |\n| Lamp | 5 gp |" });
    const before = (await act({ do: "add_card", step: ids[0], card: { add: "named", to: ["item", "Oil"] } })).ids;
    await act({ do: "change_card", card: before[0], change: { what: "about", to: "On the shelf:\n| Oil | Price |\n| --- | --- |\n| Fine | 2 gp<br>a jar |" } });
    await openWorld(state().worlds.find((w) => w.id === world)?.campaigns[0]?.id ?? backend.openPlace());
    click("#session-side");
    await until("the plan", () => document.querySelectorAll(".steps-of-plan li").length === 3);
    await until("the page of the session", () => [...document.querySelectorAll("#page .menu button")].some((b) => b.textContent === texts.printing.session));
    click("#page .menu button", texts.printing.session);
    await drawn("the plan on paper");
    equal([...sheet().querySelectorAll(".doc-step :is(h2, h3)")].map((e) => e.textContent), ["I. Over the bridge", "To Amber Mill", "II. Home"], "steps");
    equal(sheet().querySelectorAll(".doc-done").length, 1, "played steps");
    equal([...sheet().querySelectorAll(".doc-fight tbody tr")].map((r) => [...r.children].map((c) => c.textContent)), [["", "Mill rat 1", "11", "7", ""], ["", "Mill rat 2", "11", "7", ""]], "the fight");
    equal(sheet().textContent!.includes("They lost the lamp."), true, "what happened");
    const tables = [...sheet().querySelectorAll(".tableWrapper")].map((t) => [...t.querySelectorAll<HTMLElement>("th, td")].map((c) => c.innerText.trim()));
    equal(tables, [["Oil", "Price", "Fine", "2 gp\na jar"], ["Lost", "Worth", "Lamp", "5 gp"]], "tables in a card and in what happened");
    document.querySelector<HTMLInputElement>("#print [name=pages]")!.click();
    await drawn("with the linked page");
    equal(names(), ["Amber Mill"], "the linked page");
    await saves("The mill at night");
    document.querySelector<HTMLInputElement>("#print [name=pages]")!.click();
    await drawn("as before");
    await close();
  }, 60);
}

/** Links made from words that are written already, and words replaced everywhere. */
async function linking() {
  const press = (target: Element, key: string, how: KeyboardEventInit = {}) =>
    target.dispatchEvent(new KeyboardEvent("keydown", { key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true, ...how }));
  const mac = navigator.userAgent.includes("Mac");
  const main = mac ? { metaKey: true } : { ctrlKey: true };
  const text = async (record: string) => (await stored(record)) ?? "";
  const chooser = () => document.querySelector<HTMLElement>(".link-chooser");
  const field = () => chooser()!.querySelector("input")!;
  const select = (words: string) => {
    const { editor } = state().editors.at(-1)!;
    let from = -1;
    editor.state.doc.descendants((node, at) => {
      const found = node.isText ? node.text!.indexOf(words) : -1;
      if (found >= 0 && from < 0) from = at + found;
    });
    if (from < 0) throw new Error(`"${words}" is not in the text`);
    editor.commands.setTextSelection({ from, to: from + words.length });
    editor.view.focus();
    return editor;
  };
  const link = (name: string, words = name) => `[${words}](record:${recordId(name)}${words === name ? "" : "#written"})`;
  const row = (words: string) =>
    [...document.querySelectorAll<HTMLElement>(".names-found li")].find((r) => r.querySelector("strong")!.textContent === words);
  const ticked = (words: string) => row(words)!.querySelector<HTMLInputElement>("input")!.checked;

  await check("records for links", async () => {
    await openWorld(await backend.createWorld("World of names"));
    for (const name of ["Dorun Halvek", "Kelvar Empire", "The Harvest", "Işıklı Köy", "Old Harbor"]) await addRecord(name);
    const character = state().overview.templates.find((t) => t.key === "character")!.id;
    await backend.setTemplate(recordId("Dorun Halvek"), character);
    await backend.saveName(recordId("Kelvar Empire"), null, "Land of Silk", {
      truth: "true", believed_by: "", from: null, to: null, note: "",
    });
    await addRecord("Old Harbor");
    await addRecord("Stone Well");
    atEnd();
    await type("Stone Well lies in the Kelvar Empire. Dorun Halvek'in evi Işıklı Köy'de. Dorun came from the Land of Silk. The king of Kelvar Empire saw Old Harbor. Harvest is late, like every harvest.");
    await saved();
  });

  await check("the selected words become a link and stay as they are", async () => {
    const before = await text("Stone Well");
    const editor = select("The king");
    press(editor.view.dom, "l", main);
    await until("the chooser", chooser);
    equal(field().value, "The king", "what is looked for");
    field().value = "kelvar";
    field().dispatchEvent(new Event("input"));
    equal(chooser()!.querySelector("li")!.textContent, "Kelvar Empire", "the first");
    press(field(), "Enter");
    await until("no chooser", () => !chooser());
    await saved();
    equal(await text("Stone Well"), before.replace("The king", link("Kelvar Empire", "The king")), "the link");
    // The name of a record needs no more than Enter, and its ending stays outside.
    select("Dorun Halvek'in");
    press(editor.view.dom, "l", main);
    await until("the chooser", chooser);
    equal(field().value, "Dorun Halvek", "without its ending");
    press(field(), "Enter");
    await saved();
    equal((await text("Stone Well")).includes(`${link("Dorun Halvek")}'in evi`), true, "a link with an ending");
    // Reading it again changes nothing.
    await openRecord("Kelvar Empire");
    equal(document.querySelector(".backlinks button")?.textContent, "Stone Well", "linked from");
    await openRecord("Stone Well");
    const shown = () => [...document.querySelectorAll("#page .tiptap a")].map((a) => a.textContent);
    equal(shown(), ["Dorun Halvek", "The king"], "links of the page");
    document.querySelectorAll<HTMLElement>("#page .tiptap a")[1].dispatchEvent(new MouseEvent("pointerover"));
    // From the bar over the selected link it is taken out again.
    const again = state().editors.at(-1)!;
    let inside = 0;
    again.editor.state.doc.descendants((node, at) => {
      if (node.isText && node.text === "The king") inside = at;
    });
    again.editor.commands.setTextSelection({ from: inside, to: inside + "The king".length });
    again.editor.view.focus();
    (await until("the bar", () => document.querySelector<HTMLElement>(".format-bar [data-format=link]"))).click();
    await until("the chooser", chooser);
    const out = [...chooser()!.querySelectorAll("li")].find((l) => l.textContent === texts.removeFromText)!;
    out.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await saved();
    equal(shown(), ["Dorun Halvek"], "one link is left");
    press(again.editor.view.dom, "l", main);
    await until("the chooser", chooser);
    press(field(), "Escape");
    equal([!!chooser(), document.activeElement === again.editor.view.dom], [false, true], "back in the text");
  });

  await check("names in a text become links, after a look at them", async () => {
    const before = await text("Stone Well");
    click("#page .link-names");
    await until("the names", () => dialog("ask").open && document.querySelector(".names-found"));
    equal(
      [...document.querySelectorAll(".names-found strong")].map((s) => s.textContent),
      ["Kelvar Empire", "Işıklı Köy", "Land of Silk", "Dorun", "Old Harbor", "Harvest"],
      "the names",
    );
    equal(["Kelvar Empire", "Işıklı Köy", "Land of Silk", "Dorun", "Old Harbor", "Harvest"].map(ticked), [true, true, true, false, false, false], "sure ones");
    equal(row("Old Harbor")!.querySelectorAll("option").length, 2, "two records with this name");
    const count = () => document.querySelector("#ask .main")!.textContent;
    equal(count(), texts.makeLinks(4), "how many");
    click(".ticks .tick", texts.onlyFirst);
    equal(count(), texts.makeLinks(2), "only the first of each");
    click(".ticks .tick", texts.onlyFirst);
    row("Dorun")!.querySelector("input")!.click();
    click("#ask .main");
    await saved();
    const now = await text("Stone Well");
    const parts = [link("Kelvar Empire"), `${link("Işıklı Köy")}'de`, link("Kelvar Empire", "Land of Silk"), `${link("Dorun Halvek", "Dorun")} came`];
    for (const part of parts) if (!now.includes(part)) throw new Error(`no ${part} in ${now}`);
    equal(now.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"), before.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"), "the words");
    // Undone where they are, also after more was written.
    atEnd();
    await type(" More.");
    click(".undone button", texts.undo);
    await saved();
    equal(await text("Stone Well"), `${before} More.`, "undone");
  });

  await check("a corrected name is corrected in the whole world", async () => {
    await openRecord("Dorun Halvek");
    click("#page .menu button");
    click("#page .menu button", texts.rename);
    fill("#ask input", "Dorun Halvick");
    submit("#ask form");
    await opened("Dorun Halvick");
    // Its link follows by itself, so it is written nowhere.
    await wait(300);
    equal(document.querySelector(".undone"), null, "nothing to offer");
    await openRecord("Işıklı Köy");
    atEnd();
    await type("Kelvar Empire, **x** and the kelvar empire. Kelvar Empire'ın köyü.");
    await saved();
    await openRecord("Kelvar Empire");
    click("#page .menu button");
    click("#page .menu button", texts.rename);
    fill("#ask input", "Kelver Empire");
    submit("#ask form");
    await until("the offer", () => document.querySelector(".undone")?.textContent?.includes(texts.replacing.showThem));
    click(".undone button", texts.replacing.showThem);
    const list = () => [...document.querySelectorAll(".passages .passage")];
    await until("the places", () => heading() === texts.replace && list().length);
    equal([...document.querySelectorAll(".passages .name")].map((n) => n.textContent), ["Işıklı Köy", "Stone Well"], "the pages");
    equal(list().length, 4, "the places");
    // One stays as it is.
    list()[1].querySelector("input")!.click();
    equal(document.getElementById("replace-all")!.textContent, texts.replacing.replace(3), "how many");
    click("#replace-all");
    await until("only one is left", () => list().length === 1);
    const village = await text("Işıklı Köy");
    equal(village.startsWith("Kelver Empire, "), true, village);
    equal(village.endsWith("Kelvar Empire'ın köyü."), true, village);
    equal((await text("Stone Well")).split("Kelver Empire").length, 3, "both in the other text");
    click(".undone button", texts.undo);
    await until("all again", () => list().length === 4);
    // With small letters too, from the keys.
    press(document.body, "h", { ...main, shiftKey: true });
    await until("the field", () => document.activeElement?.id === "words");
    click(".replace-form .tick", texts.replacing.sameCase);
    await until("the small ones", () => list().length === 5);
    fill("#words", "zeppelin");
    submit(".replace-form");
    await until("nothing", () => document.querySelector("#page .calm")?.textContent === texts.replacing.nothing("zeppelin"));
  });

  await check("a map becomes the same in the world and in a campaign, after it was shown", async () => {
    const before = state().overview.campaign?.world.id ?? state().worlds.find((w) => w.name === state().overview.name)!.id;
    const own = await backend.createWorld("Two Maps");
    await openWorld(own);
    const id = await backend.addMap("Twin coast", await (await drawing()).arrayBuffer());
    const [width, height] = [97, 65];
    const { across, down } = cellsOf({ width, height });
    const land = (high: number, forest: number): Relief => ({
      width, height, strength: 60, heights: new Float32Array(width * height).fill(high), lakes: new Uint8Array(width * height),
      forest: new Uint8Array(across * down).fill(forest), trees: new Uint8Array(width * height),
    });
    const coast = (sea: number) => coastToFile({ width: 300, height: 200, kinds: Uint8Array.from({ length: 60_000 }, (_, i) => (i % 300 < sea ? SEA : LAND)) });
    const { pin } = await backend.addPin(id, "Old Mill", 500_000, 500_000);
    await backend.saveRelief(id, await toFile(land(0.1, BARE)));
    await backend.saveCoast(id, await coast(20));
    const campaign = await backend.createCampaign(own, "Two Paths", "keep_differences");
    await openWorld(campaign);
    await backend.saveRelief(id, await toFile(land(0.4, WOODS)));
    await backend.saveCoast(id, await coast(90));
    await backend.movePin(pin, 700_000, 300_000);

    const now = async () => {
      const [map] = state().overview.maps;
      const { heights, forest } = await fromFile(await backend.mapFile(map.relief!), () => Promise.reject(new Error("old")));
      const { kinds } = await coastFromFile(await backend.mapFile(map.coast!));
      return { high: Math.round(heights[0] * 10), forest: forest[0], sea: kinds.indexOf(LAND), pin: map.pins[0].x };
    };
    const inWorld = { high: 1, forest: BARE, sea: 20, pin: 500_000 };
    const inCampaign = { high: 4, forest: WOODS, sea: 90, pin: 700_000 };
    await openWorld(campaign);
    equal(await now(), inCampaign, "the campaign");

    const open = async () => {
      fromList("maps", texts.matching.open);
      await until("the window", () => dialog("match").open && !document.querySelector("#match-now:disabled"), 20);
    };
    const boxes = () => [...document.querySelectorAll<HTMLInputElement>("#match [type=checkbox]")];
    await open();
    equal(document.querySelector<HTMLInputElement>("#match [type=radio]:checked")!.value, "world", "what changes at first");
    equal(boxes().map((b) => b.value), ["heights", "forests", "water", "pins"], "what differs");
    boxes()[0].click();
    await until("another preview", () => document.querySelector("#match-now:disabled"));
    await until("its end", () => !document.querySelector("#match-now:disabled"), 20);
    const places = () => [...document.querySelectorAll<HTMLElement>("#match .pane")].map((p) => p.querySelector<HTMLElement>(".pin")?.style.transform);
    await until("both maps", () => places().every(Boolean) && !document.querySelector("#match .pane > p:not(:empty)"), 20);
    equal(places()[0] === places()[1], false, "the pin is elsewhere on the new map");
    equal(await now(), inCampaign, "nothing is changed yet");
    click("#match-now");
    await until("the end", () => !dialog("match").open);
    await until("the offer to undo", () => document.querySelector(".undone button"));
    equal(await now(), inCampaign, "the campaign stays");
    await openWorld(own);
    equal(await now(), { ...inCampaign, high: inWorld.high }, "the world has all but the heights");

    // Back to how the world was, from the keys as well.
    press(document.body, "z", main);
    await until("the world as before", () => state().overview.maps[0].pins[0].x === inWorld.pin);
    equal(await now(), inWorld, "undone in one step");

    // The other way round, from the world.
    await open();
    equal(document.querySelector<HTMLInputElement>("#match [type=radio]:checked")!.value, "campaign", "what changes from the world");
    click("#match-now");
    await until("the end", () => !dialog("match").open);
    await openWorld(campaign);
    equal(await now(), inWorld, "the campaign is like the world");
    fromList("maps", texts.matching.open);
    await until("nothing that differs", () => document.querySelector("#match .notes")?.textContent === texts.matching.same, 20);
    equal([boxes().length, !!document.querySelector("#match-now:disabled")], [0, true], "what can be chosen");
    dialog("match").close();
    await backend.deletePlace(own);
    await openWorld(before);
  }, 90);
}
