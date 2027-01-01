// The window in which a document is looked at, saved as a PDF or printed.
import { backend, type Named, type Overview } from "./backend";
import { $, button, labelled, make, withIcon } from "./dom";
import { paperOfRecords, paperOfSession, type Chapter, type Choices } from "./paper";
import "./print.css";
import { setting } from "./settings";
import { playersOf } from "./who";
import { texts } from "./texts";

const words = texts.printing;

/** What is printed: records, or the plan of a session. */
export type Printed = { title: string; chapters: Chapter[] } | { title: string; session: string };
export const oneRecord = (record: Named): Printed => ({ title: record.name, chapters: [{ name: "", depth: 0, records: [record] }] });

const SIZES = ["small", "normal", "large"] as const;
type Ticks = "pictures" | "facts" | "contents" | "newPages" | "happened" | "pages";
type Kept = Record<Ticks, boolean> & { size: (typeof SIZES)[number] };
const USUAL: Kept = { pictures: true, facts: true, contents: true, newPages: false, happened: true, pages: false, size: "normal" };
const KEY = "on paper";

/** For whom it is, is asked anew each time, since a mistake there could tell a secret. */
function kept(): Kept {
  try {
    return { ...USUAL, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...USUAL };
  }
}

/** Waits for the pictures. One that cannot be read does not hold up the rest. */
const drawn = (sheet: HTMLElement) =>
  Promise.all([document.fonts.ready, ...[...sheet.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))]);

export function askPrint(what: Printed, overview: Overview) {
  const dialog = $<HTMLDialogElement>("print");
  const now = kept();
  const isSession = "session" in what;
  const count = isSession ? 0 : what.chapters.reduce((sum, c) => sum + c.records.length, 0);
  const several = count > 1;
  let players: Choices["players"];
  /** Counts what was asked for, so that a slow answer does not replace a later one. */
  let turn = 0;
  const sheet = make("div", "", "doc");
  const preview = make("div", "", "beside-it");
  preview.tabIndex = 0;
  preview.setAttribute("aria-label", words.preview);
  preview.append(sheet);
  const said = make("p", "", "said");
  said.setAttribute("role", "status");
  const note = make("p", "", "hint");

  const title = make("input");
  title.value = what.title;
  let titled = false;
  title.oninput = () => {
    titled = true;
    const head = sheet.querySelector("h1");
    if (head) head.textContent = nameOf();
  };
  const nameOf = () => title.value.trim() || what.title;

  const draw = async () => {
    const mine = ++turn;
    localStorage.setItem(KEY, JSON.stringify(now));
    ready(false);
    const { size, ...ticks } = now;
    const choices: Choices = { ...ticks, players, title: nameOf() };
    try {
      const made = isSession
        ? await paperOfSession(overview, what.session, choices)
        : await paperOfRecords(overview, what.chapters, choices);
      if (mine !== turn) return;
      sheet.className = `doc doc-${size}${now.newPages ? " doc-new-pages" : ""}`;
      sheet.replaceChildren(...(made.parts.length ? made.parts : [make("p", several ? words.noneSeen : words.notSeen)]));
      note.textContent = made.left && made.parts.length ? words.left(made.left) : "";
      note.hidden = !note.textContent;
      if (isSession) {
        boxes.happened.hidden = !made.happened;
        boxes.pages.hidden = !made.linked;
        boxes.pictures.hidden = boxes.facts.hidden = !now.pages;
      }
      await drawn(sheet);
      if (mine === turn) ready(made.parts.length > 0);
    } catch (error) {
      if (mine === turn) said.textContent = String(error);
    }
  };
  const again = () => void draw();

  const tick = (name: Ticks) => {
    const line = make("label", "", "tick");
    const box = make("input");
    box.type = "checkbox";
    box.name = name;
    box.checked = now[name];
    box.onchange = () => ((now[name] = box.checked), again());
    line.append(box, make("span", words[name]));
    return line;
  };
  const boxes = { pictures: tick("pictures"), facts: tick("facts"), contents: tick("contents"), newPages: tick("newPages"), happened: tick("happened"), pages: tick("pages") };
  const ticks = isSession ? [boxes.happened, boxes.pages, boxes.pictures, boxes.facts] : [boxes.pictures, boxes.facts, ...(several ? [boxes.contents, boxes.newPages] : [])];
  const size = make("select");
  size.append(...SIZES.map((s) => new Option(words.sizes[s], s, false, s === now.size)));
  size.onchange = () => ((now.size = size.value as Kept["size"]), again());

  const who = make("select");
  who.id = "print-for";
  who.append(new Option(words.forMe, "me"), new Option(words.forPlayers, "all"), ...(playersOf(overview) ?? []).map((p) => new Option(words.forOne(p.name), p.id)));
  const whoSays = make("small", words.forMeText);
  who.onchange = () => {
    players = who.value === "me" ? undefined : who.value === "all" ? {} : { player: who.value };
    whoSays.textContent = players ? words.forPlayersText : words.forMeText;
    // The name of a category can be a secret.
    if (several && !titled) title.value = players ? overview.name : what.title;
    again();
  };

  // On some systems how large the window shows things would change the paper as well.
  const asUsual = () => backend.setZoom(Number(setting("size")));
  let changed = false;
  /** Lays the document out behind the window, where only the printed page sees it. */
  const lay = async () => {
    const paper = $("paper");
    paper.replaceChildren(sheet.cloneNode(true));
    await drawn(paper);
    // It names the file that a system offers, and stands in the PDF.
    document.title = nameOf();
    changed = setting("size") !== "100";
    if (changed) await backend.setZoom(100);
  };
  const work = (says: string, does: () => Promise<string>) => async () => {
    ready(false);
    said.textContent = says;
    try {
      await lay();
      said.textContent = await does();
    } catch (error) {
      said.textContent = words.failed(String(error));
    } finally {
      save.disabled = print.disabled = false;
    }
  };
  const save = withIcon(button("", work(words.saving, async () => words.saved(await backend.savePdf(nameOf()).finally(asUsual))), "main"), "page", words.save);
  const print = withIcon(button("", work("", async () => (await backend.printPaper(), ""))), "print", words.print);
  const ready = (is: boolean) => {
    save.disabled = print.disabled = !is;
    if (!is) said.textContent = "";
  };

  const side = make("form");
  side.onsubmit = (event) => event.preventDefault();
  const choices = make("div", "", "print-choices");
  choices.append(
    ...(several ? [labelled(words.titled, title)] : []),
    ...(isSession ? [] : [labelled(words.who, who), whoSays]),
    ...ticks,
    labelled(words.size, size),
    note,
  );
  const buttons = make("div", "", "buttons");
  buttons.append(save, print, button(texts.close, () => dialog.close()));
  side.append(make("h2", words.title), choices, said, buttons);
  // Links in it lead to other pages of the document, and nowhere else.
  sheet.onclick = (event) => {
    const link = (event.target as Element).closest("a");
    if (!link) return;
    event.preventDefault();
    const to = link.getAttribute("href")?.slice(1);
    if (to) sheet.querySelector(`#${CSS.escape(to)}`)?.scrollIntoView({ block: "start" });
  };
  const before = document.title;
  dialog.onclose = () => {
    turn++;
    // The window for printing may have needed it until now.
    if (changed) void asUsual();
    document.title = before;
    $("paper").replaceChildren();
    dialog.replaceChildren();
  };
  dialog.replaceChildren(side, preview);
  dialog.showModal();
  return draw();
}
