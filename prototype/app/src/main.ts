import "./style.css";
import { actAs, backend, type Overview, type Question } from "./backend";
import { SectionEditor } from "./editor";
import { WorldMap } from "./map";
import { texts } from "./texts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", className = "") => {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
};

const byName = new Intl.Collator("tr");
let overview: Overview;
let openPage: string | undefined;
let editors: SectionEditor[] = [];
let map: WorldMap | undefined;
let shownImage: string | undefined;
let shownPins: string | undefined;
/** Counts openings, so that a slow one does not replace a later one. */
let opening = 0;

const showError = (error: unknown) => {
  $("status").textContent = String(error);
  $("status").classList.add("error");
};

function showStatus(state?: "saving" | "saved") {
  const status = $("status");
  status.classList.remove("error");
  if (state === "saving") {
    status.textContent = texts.saving;
    return;
  }
  const sending = overview.unsent
    ? texts.unsent(overview.unsent)
    : overview.others_have_everything
      ? texts.safeToSwitch
      : texts.allSent;
  status.textContent = state === "saved" ? `${texts.saved}. ${sending}` : sending;
}

async function refresh(state?: "saved") {
  overview = await backend.overview();
  // Turkish order: ı comes before i, not after z.
  overview.records.sort((a, b) => byName.compare(a.name, b.name));
  $("world").textContent = overview.world_name;
  $("records").replaceChildren(
    ...overview.records.map((record) => {
      const button = make("button", record.name);
      button.setAttribute("aria-current", String(record.id === openPage));
      button.onclick = () => void open(record.id);
      const item = make("li");
      item.append(button);
      return item;
    }),
  );
  showStatus(state);
  await showMap();
}

/** Keeps the zoom and position unless there is another image. */
async function showMap() {
  const view = overview.map;
  if (view?.image !== shownImage) {
    shownImage = view?.image;
    shownPins = JSON.stringify(view?.pins);
    map?.close();
    map = undefined;
    if (view) {
      map = new WorldMap($("map"), view, {
        openRecord: (record) => void open(record).catch(showError),
        movePin: (pin, x, y) => void backend.movePin(pin, x, y).then(() => refresh()).catch(showError),
        addPin: (x, y) => askName(view.id, x, y),
      });
    }
  }
  await map?.ready;
  const pins = JSON.stringify(overview.map?.pins);
  if (pins !== shownPins) {
    shownPins = pins;
    map?.show(overview.map?.pins ?? []);
  }
}

async function closeEditors() {
  const closing = editors;
  editors = [];
  await Promise.all(closing.map((editor) => editor.close()));
}

export async function open(record: string) {
  const turn = ++opening;
  await closeEditors();
  const page = await backend.page(record).catch(() => undefined);
  if (turn !== opening) return;
  openPage = page?.id;
  const area = $("page");
  if (!page) {
    area.replaceChildren();
    return refresh();
  }
  editors = page.sections.map(
    (section) =>
      new SectionEditor(section, {
        records: () => overview.records,
        openRecord: (id) => void open(id).catch(showError),
        recordAdded: () => void refresh().catch(showError),
        onState: (state) => (state === "saved" ? void refresh("saved").catch(showError) : showStatus(state)),
        onError: showError,
      }),
  );
  const heading = make("h1", page.name);
  heading.lang = "tr";
  area.replaceChildren(heading, ...editors.map((e) => e.element));
  if (page.linked_from.length) {
    const links = make("p", `${texts.linkedFrom}: `, "backlinks");
    for (const from of page.linked_from) {
      const button = make("button", from.name);
      button.onclick = () => void open(from.id);
      links.append(button);
    }
    area.append(links);
  }
  await refresh();
}

async function search(query: string) {
  if (!query.trim()) return openPage ? open(openPage) : undefined;
  const turn = ++opening;
  await closeEditors();
  const found = await backend.search(query);
  if (turn !== opening) return;
  const list = make("ul", "", "results");
  for (const hit of found) {
    const button = make("button");
    // Shown as text; the marks of the stored form are left out.
    const text = hit.text.replace(/\]\(record:[^)]*\)|[[*#]/g, "").slice(0, 160);
    button.append(make("strong", hit.record_name), make("span", text));
    button.onclick = () => {
      $<HTMLInputElement>("search").value = "";
      void open(hit.record).catch(showError);
    };
    const item = make("li");
    item.append(button);
    list.append(item);
  }
  $("page").replaceChildren(
    make("h1", texts.results(query)),
    found.length ? list : make("p", texts.nothingFound),
  );
}

export async function synchronize() {
  await Promise.all(editors.map((editor) => editor.save()));
  await afterSync(await backend.sync());
}

async function afterSync(question: Question | null) {
  if (question) return showChoice(question);
  $<HTMLDialogElement>("choice").close();
  if (openPage) await open(openPage);
  else await refresh();
}

function showChoice(question: Question) {
  const dialog = $<HTMLDialogElement>("choice");
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" });
  const option = (choice: "this" | "other" | "merge", title: string, text: string) => {
    const button = make("button", "", "option");
    button.dataset.choice = choice;
    button.append(make("strong", title), make("span", text));
    button.onclick = () => void backend.answer(choice).then(afterSync).catch(showError);
    return button;
  };
  const side = (choice: "this" | "other") => {
    const { device_name, last_update, changed_items } = question[choice];
    return option(
      choice,
      texts.continueWith(device_name),
      texts.lastUpdate(date.format(last_update), changed_items),
    );
  };
  const both = question.changed_on_both;
  const later = make("button", texts.later);
  later.onclick = () => dialog.close();
  dialog.replaceChildren(
    make("h2", texts.choiceTitle),
    make("p", texts.choiceText),
    ...(both.length ? [make("p", `${texts.changedOnBoth} ${both.join("; ")}`, "both")] : []),
    option("merge", texts.merge, texts.mergeText),
    side("this"),
    side("other"),
    later,
  );
  if (!dialog.open) dialog.showModal();
}

function askName(mapId: string, x: number, y: number) {
  const dialog = $<HTMLDialogElement>("ask-name");
  const form = make("form");
  const input = make("input");
  input.setAttribute("aria-label", texts.pinName);
  const cancel = make("button", texts.cancel);
  cancel.type = "button";
  cancel.onclick = () => dialog.close();
  form.append(make("h2", texts.pinName), input, make("button", texts.add), cancel);
  form.onsubmit = (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) return;
    dialog.close();
    void backend.addPin(mapId, title, x, y).then(() => refresh()).catch(showError);
  };
  dialog.replaceChildren(form);
  dialog.showModal();
  input.focus();
}

export async function switchTo(device: number) {
  await closeEditors();
  actAs(device);
  for (const [i, button] of [...$("devices").querySelectorAll("button")].entries()) {
    button.setAttribute("aria-pressed", String(i === device));
  }
  if (openPage) await open(openPage);
  else await refresh();
}

async function start() {
  $("search").setAttribute("placeholder", texts.search);
  $("search").setAttribute("aria-label", texts.search);
  $("sync").textContent = texts.sync;
  $("add-record").textContent = texts.add;
  $("new-name").setAttribute("placeholder", texts.newRecord);
  $("new-name").setAttribute("aria-label", texts.newRecord);
  $("map-help").textContent = texts.mapHelp;
  $("devices").append(make("span", texts.practice));
  for (const [i, name] of ["Windows PC", "MacBook"].entries()) {
    const button = make("button", name);
    button.onclick = () => void switchTo(i).catch(showError);
    $("devices").append(button);
  }
  let timer: number | undefined;
  $("search").oninput = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      void search($<HTMLInputElement>("search").value).catch(showError);
    }, 150);
  };
  $("sync").onclick = () => void synchronize().catch(showError);
  $("new-record").onsubmit = (event) => {
    event.preventDefault();
    const input = $<HTMLInputElement>("new-name");
    const name = input.value.trim();
    if (!name) return;
    input.value = "";
    void backend.addRecord(name).then(open).catch(showError);
  };
  await switchTo(0);
  if (overview.records[0]) await open(overview.records[0].id);
}

export const state = () => ({ overview, editors, map });

// Not awaited at the top level: the self-test imports this module, and would wait
// for it for ever in Chromium (WebView2 on Windows). WebKit does not mind.
void start()
  .catch(showError)
  .then(() => backend.isSelfTest())
  .then(async (wanted) => {
    if (wanted) await (await import("./self-test")).run();
  });
