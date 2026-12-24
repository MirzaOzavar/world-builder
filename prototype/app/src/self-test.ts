// Runs inside the real window with `--self-test`, so the browser engines of
// Windows, macOS and Linux are compared with the same steps. It works through
// the page like a user where a script can: clicks, inserted text, drags.
import { backend } from "./backend";
import { state, switchTo } from "./main";
import { texts } from "./texts";

const results: { name: string; error?: string }[] = [];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function until<T>(what: string, find: () => T | undefined | null | false): Promise<T> {
  for (let i = 0; i < 100; i++) {
    const found = find();
    if (found) return found;
    await wait(50);
  }
  throw new Error(`waited in vain for ${what}`);
}

function equal(actual: unknown, expected: unknown, what: string) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${what}: expected ${e}, got ${a}`);
}

async function check(name: string, work: () => Promise<void>) {
  try {
    // A step that hangs must be named, not only stop the whole test.
    const late = wait(30_000).then(() => Promise.reject(new Error("no end after 30 seconds")));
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
const openRecord = async (name: string) => {
  click("nav li button", name);
  return until(`page ${name}`, () => state().editors.length && document.querySelector("#page h1")?.textContent === name && titled("Description"));
};
const editorOf = (title: string) => {
  const found = state().editors.find((e) => e.element.querySelector("h2")?.textContent === title);
  if (!found) throw new Error(`no editor ${title}`);
  return found;
};
const stored = async (record: string) => {
  const id = state().overview.records.find((r) => r.name === record)!.id;
  return (await backend.page(id)).sections[0].text;
};
const saved = async () => {
  await wait(100);
  await until("saving", () => document.getElementById("status")!.textContent !== texts.saving);
  await wait(100);
};
const status = () => document.getElementById("status")!.textContent;

export async function run() {
  await check("stored text opens and is written back unchanged", async () => {
    await openRecord("Akçakale");
    const before = await stored("Akçakale");
    equal(editorOf("Description").editor.getMarkdown(), before, "Markdown");
    equal(document.querySelectorAll("article li").length, 3, "list items");
  });

  await check("records are in Turkish alphabetical order", async () => {
    equal(state().overview.records.map((r) => r.name), ["Akçakale", "Işık Limanı", "The Grey Heron"], "order");
  });

  await check("typing Turkish letters", async () => {
    await openRecord("The Grey Heron");
    const { editor } = editorOf("Description");
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type("\nIŞIK, ışık, İğde, çöğür ve şimşek.");
    await saved();
    equal(await stored("The Grey Heron"), "A merchant ship with grey sails.\n\nIŞIK, ışık, İğde, çöğür ve şimşek.", "text");
  });

  await check("bold, heading and list buttons", async () => {
    await openRecord("Işık Limanı");
    const { editor, element } = editorOf("Description");
    const press = (label: string) =>
      [...element.querySelectorAll("button")].find((b) => b.textContent === label)!.click();
    editor.commands.setTextSelection({ from: 3, to: 10 });
    press(texts.bold);
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type("\nFener");
    press(texts.heading);
    await type("\nbirinci");
    press(texts.list);
    await type("\nikinci");
    await saved();
    equal(
      await stored("Işık Limanı"),
      "A **harbour** known for its lighthouse.\n\n### Fener\n\n- birinci\n- ikinci",
      "Markdown",
    );
  });

  await check("undo", async () => {
    await openRecord("The Grey Heron");
    const { editor } = editorOf("Description");
    const before = editor.getMarkdown();
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type(" Yanlış.");
    editor.commands.undo();
    equal(editor.getMarkdown(), before, "text");
    await saved();
  });

  await check("typing @ links to a record, and the page is linked back", async () => {
    await openRecord("The Grey Heron");
    const { editor } = editorOf("Description");
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type(" Home: @akca");
    const entry = await until("suggestion", () => document.querySelector<HTMLElement>(".suggestions li"));
    equal(entry.textContent, "Akçakale", "suggestion");
    entry.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await saved();
    const id = state().overview.records.find((r) => r.name === "Akçakale")!.id;
    const text = await stored("The Grey Heron");
    if (!text.includes(`[Akçakale](record:${id})`)) throw new Error(`no link in ${text}`);
    await openRecord("Akçakale");
    equal(document.querySelector(".backlinks button")?.textContent, "The Grey Heron", "linked from");
  });

  await check("typing @ creates a record that does not exist", async () => {
    await openRecord("The Grey Heron");
    const { editor } = editorOf("Description");
    editor.commands.setTextSelection(editor.state.doc.content.size);
    editor.view.focus();
    await type(" Captain: @Yelda");
    const entry = await until("create", () =>
      [...document.querySelectorAll<HTMLElement>(".suggestions li")].find((e) => e.textContent === texts.create("Yelda")),
    );
    entry.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    await until("new record", () => state().overview.records.some((r) => r.name === "Yelda"));
    await saved();
  });

  await check("search from the window", async () => {
    const input = document.getElementById("search") as HTMLInputElement;
    input.value = "sehir kale";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const hit = await until("result", () => document.querySelector(".results button strong"));
    equal(hit.textContent, "Akçakale", "found record");
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await until("page", () => document.querySelector("article"));
  });

  await check("map: image, zoom and pins", async () => {
    const world = await until("map", () => state().map);
    await world.ready;
    equal(world.markers.size, 2, "pins");
    const image = await until("image", () => document.querySelector<HTMLImageElement>(".leaflet-image-layer"));
    await until("drawn image", () => image.complete && image.naturalWidth);
    equal([image.naturalWidth, image.naturalHeight], [6000, 4000], "image size");
    const box = document.getElementById("map")!.getBoundingClientRect();
    const zoom = world.map.getZoom();
    document.getElementById("map")!.dispatchEvent(
      new WheelEvent("wheel", {
        deltaY: -240,
        clientX: box.left + box.width / 2,
        clientY: box.top + box.height / 2,
        bubbles: true,
        cancelable: true,
      }),
    );
    await until("zoom", () => world.map.getZoom() > zoom);
    await wait(400);
    // A pin must stay on its place of the image at every zoom.
    const [id, marker] = [...world.markers][0];
    const pin = state().overview.map!.pins.find((p) => p.id === id)!;
    const shown = image.getBoundingClientRect();
    const icon = marker.getElement()!.getBoundingClientRect();
    const off = Math.hypot(
      icon.left + icon.width / 2 - (shown.left + (shown.width * pin.x) / 10000),
      icon.top + icon.height / 2 - (shown.top + (shown.height * pin.y) / 10000),
    );
    if (off > 2) throw new Error(`pin is ${off.toFixed(1)} pixels off`);
  });

  await check("map: dragging a pin", async () => {
    const world = state().map!;
    const [id, marker] = [...world.markers][0];
    const before = state().overview.map!.pins.find((p) => p.id === id)!;
    const icon = marker.getElement()!;
    const box = icon.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    const pointer = (target: EventTarget, kind: string, dx: number) =>
      target.dispatchEvent(
        new MouseEvent(kind, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x + dx, clientY: y }),
      );
    pointer(icon, "mousedown", 0);
    for (const dx of [5, 20, 40]) {
      pointer(icon, "mousemove", dx);
      await wait(30);
    }
    pointer(icon, "mouseup", 40);
    await until("moved pin", () => state().overview.map!.pins.find((p) => p.id === id)!.x > before.x);
    await state().map!.ready;
  });

  await check("map: smooth movement", async () => {
    const world = state().map!;
    const times: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 90; i++) {
      world.map.panBy([i % 30 < 15 ? 12 : -12, 0], { animate: false });
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      times.push(now - last);
      last = now;
    }
    times.sort((a, b) => a - b);
    const typical = times[45];
    results.push({ name: `  frame time: typical ${typical.toFixed(1)} ms, slowest ${times[89].toFixed(1)} ms` });
    if (typical > 50) throw new Error("too slow");
  });

  await check("choice screen: both computers changed", async () => {
    const write = async (device: number, text: string) => {
      await switchTo(device);
      await openRecord("Akçakale");
      const { editor } = editorOf("History");
      editor.commands.selectAll();
      editor.view.focus();
      await type(text);
      await saved();
    };
    click("#sync");
    await until("sent", () => status() === texts.allSent);
    await switchTo(1);
    click("#sync");
    await until("received", () => state().overview.records.some((r) => r.name === "Yelda"));
    await write(1, "Written on the MacBook.");
    await write(0, "Written on the PC.");
    click("#sync");
    await until("sent", () => state().overview.unsent === 0);
    await switchTo(1);
    click("#sync");
    const dialog = document.getElementById("choice") as HTMLDialogElement;
    await until("choice screen", () => dialog.open);
    const shown = dialog.textContent ?? "";
    for (const part of [texts.continueWith("Windows PC"), texts.continueWith("MacBook"), "Last update", "Akçakale, History"]) {
      if (!shown.includes(part)) throw new Error(`"${part}" is missing`);
    }
    const box = dialog.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) throw new Error("the choice screen does not fit");
    click('#choice [data-choice="merge"]');
    await until("newest text", () => titled("History")?.textContent === "Written on the PC.");
    equal(dialog.open, false, "choice screen open");
  });

  const failed = results.filter((r) => r.error);
  const report = [
    navigator.userAgent,
    ...results.map((r) => (r.error ? `FAILED ${r.name}: ${r.error}` : r.name.startsWith("  ") ? r.name : `ok ${r.name}`)),
    `${failed.length} failed`,
  ].join("\n");
  await backend.finishSelfTest(report, failed.length === 0);
}
