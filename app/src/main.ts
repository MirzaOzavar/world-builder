import "./theme.css";
import "./style.css";
import "./second.css";
import {
  backend,
  inPlace,
  type Account,
  type Choice,
  type Content,
  type MapView,
  type Marks,
  type Found, Named,
  type Opens,
  type Overview,
  type Lettering,
  type Moved,
  type PinLook,
  type Page,
  type Question,
  type Sync,
  type World,
  type Category,
} from "./backend";
import { aboutLine } from "./about";
import { showNamePins, type NamePins } from "./name-pins";
import { showAutomizer, type Automizer } from "./automizer";
import { showEnvironment, type Environment } from "./environment";
import type { ReliefMap } from "./relief";
import { showForester, type Forester } from "./forester";
import { Coast, drawBridges } from "./coast-map";
import { setUpBeside } from "./beside";
import { contradictionsPage } from "./contradictions";
import { askCopy } from "./copy";
import { Second } from "./second";
import { showCorrecting } from "./coast-tools";
import { combatsPage, Tracker } from "./combats";
import { setUpCarrying, type Place as Letting } from "./carry";
import { closeMenu, offers, openMenu, setUpMenus, type Entry, type Menu } from "./context-menu";
import { newCampaign, proposalsPage, sessionLine, sessionsPage, showBeside, showCast, showMapBeside, standingLine } from "./campaigns";
import { $, ask, askName, bin, button, make, menu, nameForm, withIcon } from "./dom";
import { showDrive } from "./drive";
import type { SectionEditor } from "./editor";
import { dependsPage } from "./depends";
import { byKind, Filter, filterLine } from "./filter";
import { fold, foldAll } from "./fold";
import { askLink, fields, otherLinks, recordChoices, recordPicker, type FieldsOptions } from "./fields";
import { toFile } from "./heights";
import { firstTour, openGuide, setUpHelp } from "./help";
import { openImport } from "./import";
import type { Draft, WordList } from "./backend";
import { icon, lookOf, paint, readLooks, topic, type Sign } from "./look";
import { setUpAppearance } from "./appearance";
import type { Clicked, MapScreen } from "./map";
import { recordMenu } from "./menus";
import { PARTS, placeOf, type Place } from "./lines";
import { Measure } from "./measure";
import { Political } from "./political";
import { showPainting } from "./political-tools";
import { saveAsFiles, showBackups, showHistory, showRecovered } from "./history";
import { Party } from "./party";
import { Journey, stopsOf, visitsOf } from "./journey";
import { KEYS } from "./keys";
import { eye, marks, markState } from "./marks";
import { Navigation, starButton } from "./nav";
import { Network } from "./network";
import { newsAfterUpdate } from "./news";
import { gapsPage, showNotes } from "./notes";
import { addPictureButton, gallery } from "./pictures";
import { showPinIcons, type IconAndSize, type PinIcons } from "./pin-icons";
import { askPinLook } from "./pin-form";
import { pinGroups, signOf } from "./pins";
import { plainShown } from "./plain-tables";
import { buildingOf } from "./buildings";
import { firstLettering } from "./lettering";
import { isWater } from "./coast";
import { showNamesPanel, type NamesPanel } from "./names-panel";
import { askCreature } from "./creatures";
import { chooseByKeys, foundGroup, resultsPage } from "./results";
import { commandsFor, wantsCommands, type Command } from "./commands";
import { leads, linkedRecord, setUpPreviews } from "./preview";
import { rememberOpened, setUpRecent } from "./recent";
import { Roads } from "./roads";
import { setUpOptions } from "./options";
import { covered, narrowPage, setUpPanel, showPanel } from "./panel";
import { linkNames, linkNamesButton } from "./linking";
import { prepare, replacePage } from "./replace";
import { showPlayerPages } from "./player-pages";
import { chaptersOf } from "./paper";
import { askPrint, oneRecord, type Printed } from "./print";
import { showPlayerView, stepInPlayerView } from "./players";
import { askShow, tellPlayers } from "./show-players";
import { sections } from "./sections";
import { chooseSession, noSession, Table } from "./session";
import { askOther, similarPage } from "./similar";
import { tabOf, tabs } from "./tabs";
import { wordListPage } from "./word-lists";
import { templatesPage } from "./templates";
import { secretsOfSession, secretsPage } from "./secrets";
import { asRelief, isClean, isIn3d, load3d, politicalOf, setClean, setIn3d, setPolitical, showScreen } from "./screens";
import { focusNow, leaveFocus, setUpFocus } from "./focus";
import { onSetting, setSetting, setting, type Value } from "./settings";
import { stylesOf, wearEverywhere } from "./styles";
import { setUpResetCamera } from "./reset-camera";
import { setUpShortcuts, showShortcuts } from "./shortcuts";
import { setUpListEdge } from "./list-edge";
import { listenForSteps, lookAgain, onlyFolderDiffers, Steps, type Step } from "./steps";
import { endShaping, showShaping } from "./shape";
import { texts } from "./texts";
import { askMatching } from "./match-maps";
import { dropDown, flatOr3d, nameTool, pressTool, setUpMapBar, showEditing, type Entry as BarEntry } from "./map-bar";
import { asOne, dropUndo, offerUndo, sayMoved, setUpTakingBack, takingBack } from "./undo";
import { eventLine, timelinePage } from "./timeline";
import { setUpTips, withKeys } from "./tip";
import { TodayBox } from "./today";
import { daylight, setHour } from "./daylight";
import { fitTools, setUpTools, showTools, toolText, type ToolName } from "./tool-bar";
import { lookForUpdates, updateFirst } from "./updates";
import { EVERYONE, isSeen, NOBODY, playersOf, audienceOf, setUpPlayers, type Seen } from "./who";

/** The choice screen does not open over somebody who is writing. */
const STILL_WRITING = 5000;
/** How long a search waits for the last words to be saved. */
const SAVED_BY_THEN = 500;

const byName = new Intl.Collator("tr");
/** Capitals do not make another name. */
const sameName = new Intl.Collator("tr", { sensitivity: "accent" });
let worlds: World[] = [];
let deletedWorlds: Named[] = [];
/** The world or campaign that is open. */
let place: string | undefined;
let account: Account;
let sync: Sync;
let overview: Overview;
let openPage: string | undefined;
/** The page that is shown when none of a record is. */
let shownOwn = "";
/** The open page as this computer last knew it. */
let shownPage: Page | undefined;
let navigation: Navigation;
let steps: Steps;
let editors: SectionEditor[] = [];
let lastInput = 0;
let openLater: number | undefined;
/** Counts openings, so that a slow one does not replace a later one. */
let opening = 0;

/** The fight that is open. */
let tracker: Tracker | undefined;
/** The one that was made last, which may still be on its way to the page. */
let ready: Tracker | undefined;

/** The session whose plan stands on the left. */
let table: Table | undefined;

let map: MapScreen | undefined;
let chosenMap: string | undefined;
let shownMap: string | undefined;
/** The one that is drawn, while another may be on its way. */
let drawnMap: string | undefined;
let shownPins: string | undefined;
let shownRoads: string | undefined;
let roads: Roads;
/** While a network of roads is made. */
let automizer: Automizer | undefined;
let namePins: NamePins | undefined;
/** The panel for the name of one pin over the map. */
let naming: NamesPanel | undefined;
let forester: Forester | undefined;
let environment: Environment | undefined;
let journey: Journey;
let party: Party;
let today: TodayBox;
let measure: Measure;
let network: Network;
/** The page that is read beside the open one. */
let second: Second;
/** The clean map of the map that is shown, also while its picture is shown. */
let coast: { map: string; now: Coast } | undefined;
/** The political map that lies over it. */
let political: { id: string; now: Political } | undefined;
/** Whether the open tools paint that one, and do not correct the clean map. */
let painting = false;
/** Puts away the tools that correct it. */
let endCorrecting: (() => void) | undefined;
/** The list of icons, while it is open. */
let icons: PinIcons | undefined;
/** The pins that are marked on the map. */
let marked: string[] = [];

const showError = (error: unknown) => {
  $("status").textContent = String(error);
  $("status").classList.add("error");
};
/** Gives back when it is over, which only a few have to know. */
const run = (work: Promise<unknown>) => work.then(() => {}, showError);

// ---- status ------------------------------------------------------------------

function statusText(): string {
  const failed = sync.backup_failed && texts.backupFailed(sync.backup_failed);
  return [syncText(), failed].filter(Boolean).join(". ");
}

function syncText(): string {
  switch (sync.phase) {
    case "not_connected":
      return texts.notConnected;
    case "offline":
      return texts.offline;
    case "wait_for_others":
      return texts.waitForOthers;
    case "update_required":
      return texts.updateRequired;
    case "cloud_full":
      return texts.cloudFull;
    case "problem":
      return texts.problem(sync.detail);
    case "sign_in":
    case "ask":
      return "";
  }
  if (sync.last_done === null) return texts.working;
  const rest = overview?.unsent ? texts.toSend : overview?.others_have_everything ? texts.bothUpToDate : "";
  return [texts.doneAt(sync.last_done), rest].filter(Boolean).join(", ");
}

function showStatus(state?: "saving" | "saved") {
  const status = $("status");
  status.classList.toggle("error", ["update_required", "cloud_full", "problem"].includes(sync.phase) || !!sync.backup_failed);
  const text = statusText();
  if (state === "saving" || editors.some((e) => e.waiting)) status.textContent = texts.saving;
  else if (state === "saved") status.textContent = [texts.saved, text].filter(Boolean).join(". ");
  else status.textContent = text;

  $("sync").hidden = !account.signed_in && sync.phase === "not_connected";
  $("drive").classList.toggle("quiet", account.signed_in);
  withIcon($("drive"), "cloud", account.signed_in ? texts.drive : texts.connect);
  status.title = status.textContent;
  const attention = $<HTMLButtonElement>("attention");
  attention.hidden = !sync.question && sync.phase !== "sign_in";
  attention.textContent = sync.question ? texts.chooseVersion : texts.signInAgain;
  for (const part of [attention, $("drive")]) part.title = part.textContent;
  attention.onclick = () => (sync.question ? showChoice(sync.question) : openDrive());
  fitTools();
}

function openDrive() {
  // After a lost permission the user signs in anew.
  const shown = sync.phase === "sign_in" ? { ...account, signed_in: false } : account;
  showDrive(shown, (now) => {
    account = now;
    showStatus();
    if (!place) showWelcome();
  });
}

async function onSync(now: Sync) {
  const before = sync;
  sync = now;
  showStatus();
  if (now.received !== before.received) await showReceived();
  if (!place && now.phase !== before.phase) showWelcome();
  const choice = $<HTMLDialogElement>("choice");
  if (!now.question) {
    if (now.phase !== "working") choice.close();
  } else if (JSON.stringify(now.question) !== JSON.stringify(before.question)) {
    // Its names of records are not for players.
    const free = $("players").hidden && Date.now() - lastInput > STILL_WRITING;
    if (choice.open || free) showChoice(now.question);
  }
  if (now.phase === "done" && before.phase === "working" && place) await refreshStatus();
}

/** Shows what the other computer sent, without disturbing what is open. */
async function showReceived() {
  if (!place) {
    await findWorlds();
    return;
  }
  const world = worldHere();
  await readWorlds();
  // The open one may have been deleted on the other computer.
  if (!isThere(place)) return leaveDeleted(world);
  await refresh();
  if (tracker) return showCombat(tracker.id);
  // Its session may be gone. What else changed in it is shown already.
  if (inSession() && !overview.campaign?.sessions.some((s) => s.record === table?.id)) return showSession();
  if (!openPage || $<HTMLInputElement>("search").value) return;
  const before = saves;
  const page = await backend.page(openPage).catch(() => undefined);
  // It may be from before the user's own last words, which it must not undo.
  if (saves !== before) return showReceived();
  if (!page || !shownPage || parts(page) !== parts(shownPage)) {
    // Opening it anew takes the cursor away, so it waits for a pause.
    const pause = STILL_WRITING - (Date.now() - lastInput);
    clearTimeout(openLater);
    if (page && pause > 0 && $("page").contains(document.activeElement)) {
      openLater = window.setTimeout(() => run(showReceived()), pause);
      return;
    }
    return open(openPage);
  }
  $("page").querySelector("h1")!.textContent = page.name;
  const written = [...page.fields.flatMap((f) => f.values), ...page.sections];
  for (const editor of editors) {
    const content = written.find((w) => w.id === editor.id)?.content;
    if (content?.type === "text") editor.receive(content.value);
  }
}

/** What a page consists of, without the text that editors can take over. */
function parts({ template, categories, names, pictures, fields, sections, links, session, event, standing, place }: Page): string {
  const text = ({ id, content, ...now }: Marks & { id: string; content: Content }) =>
    [id, markState(now), content.type === "text" ? "" : content];
  return JSON.stringify([
    template,
    categories,
    names,
    pictures,
    fields.map((f) => [f.id, f.name, f.expects, f.links, f.expects.type === "text" ? f.values.map(text) : f.values]),
    sections.map((s) => [s.tab, s.title, text(s)]),
    links,
    session,
    event,
    standing,
    place,
  ]);
}

// ---- worlds --------------------------------------------------------------------

const LAST_PLACE = "last world";

const isThere = (id: string | null | undefined) =>
  worlds.some((w) => w.id === id || w.campaigns.some((c) => c.id === id));
/** The world that is open, or that of the open campaign. */
const worldHere = () => worlds.find((w) => w.id === place || w.campaigns.some((c) => c.id === place))?.id;

async function readWorlds() {
  const now = await backend.start();
  worlds = now.worlds.sort((a, b) => byName.compare(a.name, b.name));
  for (const { campaigns } of worlds) campaigns.sort((a, b) => byName.compare(a.name, b.name));
  deletedWorlds = now.deleted_worlds;
}

/** Opens the world or campaign that was open last, or asks for a world. */
async function findWorlds() {
  await readWorlds();
  const last = localStorage.getItem(LAST_PLACE);
  if (last && isThere(last)) return enter(last);
  if (worlds[0]) return enter(worlds[0].id);
  await closeEditors();
  place = undefined;
  showWelcome();
}

async function backups() {
  await saveAll();
  await showBackups(run, async () => {
    await closeEditors();
    await findWorlds();
  });
}

/** The worlds with their campaigns, and ways to open, add, delete and bring back. */
function showWorlds() {
  const dialog = $<HTMLDialogElement>("ask");
  const message = make("p", "", "message");
  const row = (item: Named, rename: (name: string) => Promise<void>) => {
    const row = make("div", "", "row");
    const here = item.id === place;
    const openIt = button(here ? `${item.name} (${texts.openNow})` : item.name, () => {
      dialog.close();
      if (!here) run(enter(item.id));
    });
    openIt.setAttribute("aria-current", String(here));
    const renamed = async (name: string) => {
      await rename(name);
      await readWorlds();
      await refresh();
    };
    const ask = () => askName(texts.newNameFor(item.name), texts.rename, item.name, (name) => run(renamed(name)));
    row.append(openIt, button(texts.rename, ask));
    return row;
  };
  const rows = worlds.flatMap((w) => {
    const ofWorld = row(w, (name) => backend.renameWorld(w.id, name));
    ofWorld.append(bin(texts.deleteThis(w.name), () => run(askToDelete(w, undefined, showWorlds))));
    const inside = w.campaigns.map((c) => {
      const ofCampaign = row(c, (name) => backend.renameCampaign(c.id, name));
      ofCampaign.append(bin(texts.deleteThis(c.name), () => run(askToDelete(c, w, showWorlds))));
      return ofCampaign;
    });
    const deleted = w.deleted_campaigns.map((c) => deletedRow(c, `${c.name} (${texts.deleted})`));
    for (const row of [...inside, ...deleted]) row.classList.add("inside");
    return [ofWorld, ...inside, ...deleted];
  });
  const { form } = nameForm(texts.newWorldName, texts.createWorld, (name) => {
    if (worlds.some((w) => sameName.compare(w.name, name) === 0)) {
      message.textContent = texts.worldExists(name);
      return;
    }
    dialog.close();
    run(createWorld(name));
  });
  ask(texts.worlds, "", [
    ...rows,
    ...(worlds.length ? [button(texts.newCampaign, addCampaign)] : []),
    form,
    message,
    ...deletedRows(),
    button(texts.importing.open, () => {
      dialog.close();
      importWorld();
    }),
    button(texts.addWorld, askWorldFile),
    button(texts.backups, () => run(backups())),
    button(texts.close, () => dialog.close()),
  ]);
}

const addCampaign = () => newCampaign(worlds, worldHere(), (id) => run(id.then(openWorld)));

const deletedRows = (): HTMLElement[] => {
  if (!deletedWorlds.length) return [];
  return [make("h3", texts.deletedWorlds), ...deletedWorlds.map((w) => deletedRow(w, w.name))];
};

/** A deleted world or campaign, which opens when it is brought back. */
function deletedRow({ id }: Named, text: string): HTMLElement {
  const row = make("div", "", "row");
  const back = async () => {
    $<HTMLDialogElement>("ask").close();
    await saveAll();
    await backend.bringBack(id);
    await openWorld(id);
  };
  row.append(make("span", text), button(texts.bringBack, () => run(back())));
  return row;
}

const askWorldFile = () => askFile(texts.addWorld, texts.addWorldText, texts.worldFile, backend.addWorldFromFile);
const askCampaignFile = () =>
  askFile(texts.addCampaign, texts.addCampaignText, texts.campaignFile, backend.addCampaignFromFile);
const askMapsFile = () =>
  askFile(
    texts.addMaps,
    texts.addMapsText,
    texts.mapsFile,
    (file) => backend.addMapsFromFile(worldHere()!, file),
    async (map) => {
      const before = new Set(overview.maps.map((m) => m.id));
      chosenMap = map;
      await refresh();
      if (setting("newMaps") === "2d") return;
      for (const { id } of overview.maps) if (!before.has(id)) setIn3d(id, true);
      await refresh();
    },
  );

/** Reads a world out of files that were not made for it, such as a PDF. */
function importWorld() {
  const before = place;
  const inside = worlds.flatMap((w) => [w, ...w.campaigns]).find((p) => p.id === place);
  openImport({
    open: inside && { id: inside.id, name: inside.name, campaign: inside.id !== worldHere(), records: overview.records },
    isTaken: (name) => worlds.some((w) => sameName.compare(w.name, name) === 0),
    save: saveAll,
    show: async (added, said, undo, maps) => {
      await openWorld(added);
      const pictures: string[] = [];
      for (const map of maps) pictures.push(await backend.addMap(map.name.replace(/\.[^.]*$/, ""), await map.arrayBuffer()));
      if (maps.length) {
        chosenMap = pictures[0];
        await refresh();
        startNamePins();
      }
      const pages = overview.maps.filter((m) => pictures.includes(m.id)).map((m) => m.record);
      offerUndo(said, () =>
        run(
          (async () => {
            closeTools();
            await closeEditors();
            await undo();
            if (added === before) await backend.deleteRecords(pages);
            if (added !== before) return leaveDeleted(before);
            await openWorld(added);
          })(),
        ),
      );
    },
  });
}

/** Adds something that was prepared elsewhere, such as from notes, and shows it. */
function askFile(
  title: string,
  text: string,
  label: string,
  addFile: (file: ArrayBuffer) => Promise<string>,
  show: (added: string) => Promise<void> = openWorld,
) {
  const dialog = $<HTMLDialogElement>("ask");
  const file = make("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.setAttribute("aria-label", label);
  const message = make("p", "", "message");
  const add = async () => {
    const chosen = file.files?.[0];
    if (!chosen) {
      message.textContent = texts.noFile;
      return;
    }
    message.textContent = texts.adding;
    addIt.disabled = true;
    try {
      await saveAll();
      const added = await addFile(await chosen.arrayBuffer());
      dialog.close();
      await show(added);
    } catch (error) {
      message.textContent = String(error);
    } finally {
      addIt.disabled = false;
    }
  };
  const addIt = button(texts.add, () => void add(), "main");
  ask(title, text, [file, message, addIt, button(texts.cancel, () => dialog.close())]);
}

async function createWorld(name: string) {
  const first = !worlds.length;
  await openWorld(await backend.createWorld(name));
  if (first) await firstTour();
}

/** Opens a world or campaign that is not in the list yet. */
export async function openWorld(id: string) {
  await readWorlds();
  await enter(id);
}

/** Asks before a world is deleted, or a campaign of `world`, and says what goes with
 * it. `back` shows what was there before the question. */
async function askToDelete(what: Named, world: Named | undefined, back: () => void) {
  // What is being written belongs to it and comes back with it.
  await saveAll();
  const goes = await backend.goesWith(what.id);
  const remove = async () => {
    await saveAll();
    const wasOpen = what.id === place || what.id === worldHere();
    await backend.deletePlace(what.id);
    $<HTMLDialogElement>("ask").close();
    if (wasOpen) return leaveDeleted(world?.id);
    await readWorlds();
    // The page may be of a record that the campaign had proposed.
    await (openPage ? open(openPage) : refresh());
    back();
  };
  const [title, text] = world
    ? [texts.deleteCampaignTitle(what.name), texts.deleteCampaignText(goes)]
    : [texts.deleteWorldTitle(what.name), texts.deleteWorldText(goes)];
  ask(title, text, [
    ...(world ? [make("p", texts.worldStays(world.name, goes.stay))] : []),
    button(texts.delete, () => run(remove())),
    button(texts.cancel, back),
  ]);
}

/** The open world or campaign is gone. After a campaign its world opens, if that is
 * still there. */
async function leaveDeleted(world: string | undefined) {
  await readWorlds();
  if (world && isThere(world)) return enter(world);
  await findWorlds();
}

/** Opens a world or campaign. `then` is what will be shown there at once, so that
 * entering it is no step of its own. */
async function enter(id: string, then?: { map?: string }) {
  const turn = ++opening;
  steps.leave();
  dropUndo();
  closeMenu();
  const before = worldHere();
  // The map is still that of the place before.
  await Promise.all([closeEditors(), saveMap()]);
  place = id;
  inPlace(id);
  navigation.enter(id);
  localStorage.setItem(LAST_PLACE, id);
  openPage = undefined;
  table = undefined;
  // A campaign is played on the maps of its world.
  if (worldHere() !== before) chosenMap = undefined;
  chosenMap = then?.map ?? chosenMap;
  journey.forget();
  $("welcome").hidden = true;
  $<HTMLInputElement>("search").value = "";
  hidePage();
  await showCast(undefined, undefined);
  await refresh();
  if (!then && turn === opening) steps.arrive("nothing", id, nameOfMap());
  showMapFoot();
}

function showWelcome() {
  const area = $("welcome");
  const looking = account.signed_in && (sync.phase === "working" || sync.phase === "not_connected");
  const typed = area.querySelector("input")?.value ?? "";
  const fresh = make("div", "", "card");
  const { form, input } = nameForm(texts.worldName, texts.createWorld, (name) =>
    run(createWorld(name)),
  );
  input.value = typed;
  fresh.append(make("h2", texts.newWorld), make("p", texts.newWorldText), form);
  const existing = make("div", "", "card");
  existing.append(make("h2", texts.existingWorld), make("p", texts.existingWorldText));
  if (!account.signed_in || sync.phase === "sign_in") existing.append(button(texts.connect, openDrive, "main"));
  else existing.append(make("p", looking ? texts.looking : statusOfSearch()));
  const files = make("div", "", "card");
  files.append(make("h2", texts.importing.open), make("p", texts.importing.help), button(texts.importing.choose, importWorld, "main"));
  const inside = make("div");
  const guide = withIcon(button("", () => run(openGuide("first-steps"))), "book", texts.helping.readGuide);
  guide.classList.add("read-guide");
  inside.append(make("h1", texts.welcome), guide, fresh, files, existing);
  if (deletedWorlds.length) {
    const deleted = make("div", "", "card");
    deleted.append(...deletedRows());
    inside.append(deleted);
  }
  area.replaceChildren(inside);
  area.hidden = false;
}

/** What this application is, and which version. */
async function showAbout() {
  const { version } = await backend.start();
  ask(texts.helping.about, texts.helping.aboutText, [
    make("p", texts.version(version)),
    button(texts.close, () => $<HTMLDialogElement>("ask").close(), "main"),
  ]);
}

const statusOfSearch = () => (sync.phase === "done" ? texts.noWorldYet : statusText());

// ---- the open page ---------------------------------------------------------------

async function readOverview() {
  let now = await backend.overview(overview?.revision);
  if (!now) return;
  if (now.misses_languages) {
    // Until this computer may write, the characters go without the field.
    await backend.addLanguagesField().then(async () => (now = (await backend.overview()) ?? now), () => undefined);
  }
  // Turkish order: ı comes before i, not after z.
  now.records.sort((a, b) => byName.compare(a.name, b.name));
  overview = now;
  // Players do not see the colors of what may be secret.
  if ($("players").hidden) readLooks(now);
}

async function refresh() {
  await readOverview();
  await showOverview();
}

/** What a saved text or a synchronization changes around the page. With a large
 * world this is much less work than showing everything anew. */
async function refreshStatus(state?: "saved") {
  Object.assign(overview, await backend.sent());
  showStatus(state);
}

/** Shows everything around the page. */
async function showOverview() {
  const { campaign } = overview;
  $("world").textContent = campaign ? `${campaign.world.name} › ${overview.name}` : overview.name;
  document.body.toggleAttribute("data-campaign", !!campaign);
  showToolsNow();
  navigation.show(overview, openPage);
  steps.show();
  const template = $<HTMLSelectElement>("new-template");
  const chosen = template.value;
  template.replaceChildren(
    new Option(texts.noTemplate, ""),
    ...overview.templates.map((t) => new Option(t.name, t.id, false, t.id === chosen)),
  );
  showStatus();
  today.draw();
  second.refresh();
  setHour(overview.today?.hour ?? null);
  await Promise.all([showMap(), network.refresh(), ...(table && (navigation.playing || inSession()) ? [table.receive()] : [])]);
}

/** The buttons at the top, with those marked that show something now. */
const showToolsNow = () => showTools(overview, [openTool(), network.isOpen ? "network" : undefined]);

/** Everything has its own colors again. */
function afterPlayerView() {
  readLooks(overview);
  run(refresh());
}

async function closeEditors() {
  const closing = editors;
  editors = [];
  await Promise.all([...closing.map((editor) => editor.close()), ...kept, tracker?.save(), table?.save()]);
}

/** Grows with everything saved on the open page. Reading does not wait for
 * writing, so what was read meanwhile can be older than what was saved. */
let saves = 0;

/** What is being saved from fields other than texts. */
const kept = new Set<Promise<void>>();

function keep(saving: Promise<unknown>, saved: () => void) {
  showStatus("saving");
  const done = saving.then(saved, showError).finally(() => kept.delete(done));
  kept.add(done);
}

/** The tab that is open, as long as the page is. */
let chosenTab = { page: "", tab: "main" };
/** A section that was just added or moved, whose tab opens with the page. */
let toFollow: string | undefined;

/** The part of a page that the search found, until the page is open. */
let toShow: string | undefined;

function showPart(parts: Map<string, HTMLElement>) {
  const part = parts.get(toShow ?? "");
  toShow = undefined;
  if (!part) return;
  fold(part, false);
  part.scrollIntoView({ block: "nearest" });
  part.classList.add("found-part");
}

/** Leaves the whole map to be seen. */
async function closePage() {
  opening++;
  steps.leave();
  await closeEditors();
  const back = steps.arrive("nothing", place!, nameOfMap());
  hidePage();
  $<HTMLInputElement>("search").value = "";
  chosenMap = back?.map ?? chosenMap;
  showMapFoot();
  await Promise.all([refresh(), showCast(undefined, undefined)]);
  lookAgain(back, map, drawnMap);
}

function hidePage() {
  second.close();
  showTracker(undefined);
  openPage = shownPage = undefined;
  shownOwn = "";
  document.body.removeAttribute("data-session");
  $("page").replaceChildren();
  showPanel(false);
  // Without its page there is nothing to focus on.
  if (focusNow() === "page") leaveFocus();
  network.choose(undefined);
  map?.cover(covered());
}

/** It needs more room than a page of text. */
function showTracker(now: Tracker | undefined) {
  if (tracker !== now) tracker?.leave();
  // A fight needs all the room.
  if (now) second.close();
  tracker = now;
  document.body.toggleAttribute("data-tracker", !!now);
}

/** The record whose page says that it is in the trash. */
let deletedPage: string | undefined;

/** Shows something in the panel over the map. */
function fillPage(...content: HTMLElement[]) {
  deletedPage = undefined;
  showTracker(ready && content.includes(ready.element) ? ready : undefined);
  $("page").replaceChildren(...content);
  document.body.toggleAttribute("data-session", inSession());
  showPanel(true);
  network.choose(openPage);
  map?.cover(covered());
}

/** The pin of a record on the map that is shown, or else on another one. */
function pinOfRecord(record: string) {
  const all = overview.maps.flatMap((m) => m.pins.filter((p) => p.record === record).map((pin) => ({ map: m.id, pin })));
  return all.find(({ pin }) => pin.id === clickedPin) ?? all.find(({ map }) => map === shownView()?.id) ?? all[0];
}

/** Says on which maps a record has a pin, and leads there. */
function mapsLine(record: string): HTMLElement[] {
  const found = overview.maps.flatMap((map) => map.pins.filter((p) => p.record === record).map((pin, n) => ({ map, pin, n })));
  if (!found.length) return [];
  const line = make("p", `${texts.hasPins}: `, "on-maps");
  line.append(
    ...found.map(({ map, pin, n }) => {
      const there = button("", () => run(showPinOn(map.id, pin.id)));
      there.title = texts.hasPinsHelp(map.name);
      return withIcon(there, "map", n ? `${map.name} (${n + 1})` : map.name);
    }),
  );
  return [line];
}

/** Which pins are shown, and what of the pages of the top bar. */
const pinFilter = new Filter(() => run(showMap()));
const gapFilter = new Filter(() => run(showGaps()));
const timelineFilter = new Filter(() => run(showTimeline()));
const knownFilter = new Filter(() => run(showKnowledge()));
const trashFilter = new Filter(() => run(showTrash()));

/** Shows a pin on its map, whatever is over the map now. */
async function showPinOn(id: string, pin: string) {
  network.close();
  second.close();
  showMapBeside();
  narrowPage();
  // One that is filtered out would not be seen.
  const now = pinOf(pin);
  if (now && !pinFilter.passes(now.id)) pinFilter.clear();
  await chooseMap(id);
  if (shownView()?.id !== id || !pinOf(pin)) return;
  markPins(pin);
  map?.reveal(pin, true);
  showPinFoot(pin);
}

/** Moves the map to the pin of the record that was just opened. */
function showItsPin(record: string, back?: Step) {
  const found = pinOfRecord(record);
  const clicked = !!found && found.pin.id === clickedPin;
  const asBefore = lookAgain(back, map, drawnMap);
  if (!found) return showMapFoot();
  markPins(found.pin.id);
  if (!asBefore) map?.reveal(found.pin.id, !clicked);
  showPinFoot(found.pin.id);
}

export async function open(record: string) {
  const turn = ++opening;
  await saveAll();
  const before = saves;
  const read = () => backend.page(record).catch(() => undefined);
  let [page] = await Promise.all([read(), readOverview()]);
  if (turn !== opening) return;
  // The page before it stays until this one is here, so that nothing flickers.
  const waiting = kept.size > 0 || editors.some((e) => e.waiting);
  steps.leave();
  await closeEditors();
  if (waiting || saves !== before) page = await read();
  if (turn !== opening) return;
  const back = page && steps.arrive({ record: page.id }, place!, page.name);
  const another = openPage !== page?.id || !!back;
  openPage = page?.id;
  shownPage = page;
  if (!page) {
    fillPage(make("p", texts.recordGone));
    await showCast(undefined, undefined);
    return showOverview();
  }
  if (another) rememberOpened(place!, page.id);
  const options: FieldsOptions = {
    overview: () => overview,
    records: () => overview.records,
    openRecord: (id) => run(open(id)),
    recordAdded: () => run(refresh()),
    own: page.id,
    tell: page.session ? undefined : (words) => tellPlayers(page, words, playersOf(overview), options.change),
    onState: (state) => {
      if (state === "saving") return showStatus(state);
      saves++;
      run(saved(page.id, options));
    },
    onError: showError,
    keep: (saving) => keep(saving, () => options.onState("saved")),
    change: (work) => run(changePage(page.id, work)),
    dated: () => run(readOverview().then(() => today.draw())),
    sorted: () => run(refresh()),
    openList: (list) => run(showWordList(list)),
    follow: (section) => (toFollow = section),
    died: () => offerUndo(texts.depends.died(page.name), () => run(showDepends(page.id)), texts.depends.title),
  };
  const ofTemplate = fields(page, options);
  const facts = make("div", "", "facts");
  facts.append(...ofTemplate.elements);
  const free = sections(page, options);
  editors = [...ofTemplate.editors, ...free.editors];
  if (back?.tab) chosenTab = { page: page.id, tab: back.tab };
  if (chosenTab.page !== page.id) chosenTab = { page: page.id, tab: "main" };
  const followed = page.sections.find((s) => s.id === toFollow);
  if (followed) chosenTab.tab = tabOf(followed, page.place);
  toFollow = undefined;
  const pictures = gallery(page, options);
  const showWay = () => {
    network.close();
    showMapBeside();
    journey.show(page.id);
  };
  const top = [
    ...sessionLine(page, options, () => run(showSession(page.id))),
    ...stopsOf(page.id, options, showWay),
    ...secretsOfSession(page.id, page.links.map((l) => l.record), options),
    aboutLine(page, options),
    ...mapsLine(page.id),
    ...visitsOf(page.id, options),
    ...pictures.rest,
    ...(page.event ? [eventLine(page, options)] : []),
    ...(ofTemplate.elements.length ? [facts] : []),
  ];
  const adds = make("div", "", "adds");
  adds.append(
    free.add,
    addPictureButton(page, options),
    otherLinks(page, options),
    linkNamesButton(() => findNames(editors, page.id)),
    ...(page.event || page.session ? [] : [eventLine(page, options)]),
  );
  const bottom = [adds];
  if (page.linked_from.length) {
    const links = make("p", `${texts.linkedFrom}: `, "backlinks");
    links.append(...page.linked_from.map((from) => paint(leads(from.id, button(from.name, () => run(open(from.id)))), lookOf(from.id))));
    bottom.push(links);
  }
  const showItsMap = (id: string) => {
    network.close();
    run(chooseMap(id));
  };
  $("page").style.setProperty("--topic", topic(lookOf(page.id)));
  // The map that has its pin is shown, if this one does not.
  const pin = pinOfRecord(page.id);
  if (another && pin) chosenMap = pin.map;
  chosenMap = back?.map ?? chosenMap;
  fillPage(
    ...pictures.banner,
    pageHead(page, free.elements.values()),
    ...standingLine(page, overview, options),
    ...tabs(page, { before: top, after: bottom }, free.elements, chosenTab, { ...options, showMap: showItsMap }),
  );
  if (another) $("page-area").scrollTop = back?.scroll ?? 0;
  showPart(free.elements);
  await Promise.all([showOverview(), showCast(page, options)]);
  if (!another || turn !== opening) return;
  showItsPin(page.id, back);
  if (!page.session) return;
  journey.follow(page.id);
  lookAgain(back, map, drawnMap);
}

/** Shows the names of records in some texts that could be links. */
const findNames = (some: SectionEditor[], own?: string) =>
  run(
    linkNames(some.map((e) => e.editor), {
      own,
      records: () => overview.records,
      people: () => {
        const ofPeople = overview.templates.filter((t) => t.key === "character" || t.key === "deity").map((t) => t.id);
        return new Set(overview.records.filter((r) => r.template && ofPeople.includes(r.template)).map((r) => r.id));
      },
      recordAdded: () => run(refresh()),
      onError: showError,
    }),
  );

/** A campaign's first own words make a text differ from the world, and private.
 * The marks beside it follow without taking the cursor away. */
async function saved(id: string, options: FieldsOptions) {
  await refreshStatus("saved");
  if (second.record === id) second.refresh();
  if (!overview.campaign || openPage !== id) return;
  const before = shownPage;
  const page = await backend.page(id);
  if (openPage !== id || shownPage !== before) return;
  shownPage = page;
  const written = [
    ...page.sections.map((s) => ({ name: s.title, now: s })),
    ...page.fields.flatMap((f) => f.values.map((v) => ({ name: f.name, now: v }))),
  ];
  for (const { name, now } of written) {
    const shown = document.querySelector<HTMLElement>(`[data-marks="${now.id}"]`);
    if (shown?.dataset.state === markState(now)) continue;
    shown?.replaceWith(marks(name, now, async () => now.id, options));
  }
}

/** Changes what the open page consists of. The cursor goes back to its field. */
async function changePage(id: string, work: () => Promise<unknown>) {
  const field = document.activeElement?.closest<HTMLElement>("[data-field]")?.dataset.field;
  await saveAll();
  try {
    await work();
  } finally {
    if (openPage === id) await open(id);
  }
  if (field) document.querySelector<HTMLElement>(`[data-field="${field}"] input`)?.focus();
}

/** The name of the open page, and what can be done with the record. */
function pageHead(page: Page, sections: Iterable<HTMLElement>) {
  const head = make("div", "", "head");
  const rename = async (name: string) => {
    await saveAll();
    await backend.renameRecord(page.id, name);
    await open(page.id);
    await offerToReplace(page.name, name);
  };
  const rare = [
    button(texts.rename, () => askName(texts.newNameFor(page.name), texts.rename, page.name, (name) => run(rename(name)))),
    ...(page.session
      ? []
      : [
          button(texts.makeCopyOf, () =>
            askCopy(page, overview, (work) => run(saveAll().then(work).then(open))),
          ),
        ]),
    button(texts.depends.title, () => run(showDepends(page.id))),
    button(texts.showing.open, () => showToPlayers(page.id)),
    button(texts.printing.open, () => print(printedOf(page))),
    button(texts.history, () =>
      run(saveAll().then(() => showHistory(page, overview, (work) => run(changePage(page.id, work))))),
    ),
    ...(overview.campaign
      ? []
      : [button(texts.joinOther, () => askOther(page, overview.records, (work) => run(join(work))))]),
    ...foldAll(sections),
    button(texts.delete, () => deleteRecord(page)),
  ];
  const star = starButton(page, overview.starred.includes(page.id), (work) => run(changePage(page.id, work)));
  head.append(offers(make("h1", page.name), () => menuOf(page)), star, bin(texts.deleteThis(page.name), () => deleteRecord(page)), menu(rare));
  return head;
}

/** Links show a new name by themselves. Where the former one was only written, it can be
 * replaced. */
async function offerToReplace(before: string, now: string) {
  // "Ada" in "Ada the Old" is still right.
  if (now.includes(before)) return;
  const { passages } = await backend.findWords({ words: before, whole: true, any_case: false });
  if (!passages.length) return;
  const show = () => {
    prepare(before, now);
    run(showReplace());
  };
  offerUndo(texts.replacing.still(before, passages.length), show, texts.replacing.showThem);
}

/** Without a question, since it can be undone, unless a map disappears too. */
function deleteRecord(record: Named) {
  const dialog = $<HTMLDialogElement>("ask");
  const remove = async () => {
    dialog.close();
    if (openPage !== record.id) {
      await saveAll();
      await backend.deleteRecord(record.id);
      await showAgain();
      return offerUndo(texts.inTrash(record.name), () => run(backend.bringBack(record.id).then(showAgain)));
    }
    opening++;
    steps.leave();
    await closeEditors();
    await backend.deleteRecord(record.id);
    openPage = undefined;
    const undo = button(texts.undo, () => run(takingBack(() => bringBack(record.id))));
    fillPage(make("p", texts.inTrash(record.name)), undo);
    deletedPage = record.id;
    await refresh();
  };
  const maps = overview.maps.filter((m) => m.record === record.id).map((m) => m.name);
  if (!maps.length) return run(remove());
  ask(texts.deleteWithMap(record.name), texts.deleteWithMapText(maps.join(", ")), [
    button(texts.delete, () => run(remove())),
    button(texts.cancel, () => dialog.close()),
  ]);
}

/** Several at once. The question names them, since one click can choose very many. */
function deleteRecords(records: Named[], done: () => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const ids = records.map((r) => r.id);
  const remove = async () => {
    dialog.close();
    const shown = openPage && ids.includes(openPage) ? openPage : undefined;
    await saveAll();
    await backend.removeRecords(ids);
    done();
    const said = texts.severalInTrash(ids.length);
    if (shown) {
      opening++;
      steps.leave();
      // What is written is saved already.
      await closeEditors();
      openPage = shownPage = undefined;
      fillPage(make("p", said));
      deletedPage = shown;
      await refresh();
    } else await showAgain();
    offerUndo(said, () =>
      run(backend.bringBackRecords(ids).then(() => (shown && !openPage ? open(shown) : showAgain()))),
    );
  };
  const maps = overview.maps.filter((m) => ids.includes(m.record)).map((m) => m.name);
  const names = records.map((r) => r.name);
  ask(texts.deleteSeveral(ids.length), texts.andMore(names.slice(0, MOST_NAMED), Math.max(0, names.length - MOST_NAMED)), [
    make("p", [maps.length ? texts.mapsGoToo(maps.join(", ")) : "", texts.canComeBack].filter(Boolean).join(" ")),
    button(texts.delete, () => run(remove())),
    button(texts.cancel, () => dialog.close()),
  ]);
}
/** In the question before several are deleted. */
const MOST_NAMED = 12;

async function bringBack(record: string) {
  await backend.bringBack(record);
  await open(record);
}

async function showTrash() {
  const dialog = $<HTMLDialogElement>("ask");
  const deleted = await backend.trash();
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
  const kinds = Object.entries(texts.kinds).sort((a, b) => byName.compare(a[1], b[1]));
  trashFilter.show(place ?? "", [byKind("kind", texts.filter.allKinds, kinds, deleted.map((d) => [d.id, d.kind]))]);
  const rows = deleted.filter((d) => trashFilter.passes(d.id)).map((item) => {
    const row = make("div", "", "row");
    const what = make("span", item.name);
    what.append(make("small", `${texts.kinds[item.kind]}, ${date.format(item.at)}`));
    const back = async () => {
      if (item.kind === "record") {
        dialog.close();
        return bringBack(item.id);
      }
      await backend.bringBack(item.id);
      if (item.kind === "campaign") await readWorlds();
      if (openPage && item.kind !== "pin") await open(openPage);
      else await (inSession() ? showAgain() : refresh());
      await showTrash();
    };
    row.append(what, button(texts.bringBack, () => run(back())));
    return row;
  });
  ask(texts.trash, deleted.length ? texts.trashText : texts.trashEmpty, [
    filterLine(trashFilter),
    ...rows,
    button(texts.close, () => dialog.close()),
  ]);
  trashFilter.lay();
}

const openNotes = () =>
  run(
    showNotes({
      records: () => overview.records,
      openRecord: (id) => run(open(id)),
      change: (work) => run(work().then(refresh)),
      onError: showError,
    }),
  );

/** Shows a page that is not of a record, and in place of the map what `beside` does. */
async function showOwn(what: string, read: () => Promise<HTMLElement[]>, beside: () => unknown = () => showCast(undefined, undefined)) {
  await saveAll();
  const turn = ++opening;
  await readOverview();
  const content = await read();
  if (turn !== opening) return;
  steps.leave();
  await closeEditors();
  const area = $("page-area");
  // A change on the page does not lose the place.
  const top = shownOwn === what && openPage === undefined ? area.scrollTop : 0;
  const back = steps.arrive({ own: what }, place!, nameOfOwn(what));
  chosenMap = back?.map ?? chosenMap;
  shownOwn = what;
  openPage = undefined;
  $("page").style.removeProperty("--topic");
  fillPage(...content);
  area.scrollTop = back?.scroll ?? top;
  await Promise.all([showOverview(), beside()]);
  lookAgain(back, map, drawnMap);
}

const nameOfOwn = (what: string) =>
  what.startsWith(DEPENDS) ? texts.depends.of(recordWith(what.slice(DEPENDS.length))?.name ?? "") : toolText(what) ?? (what === "species" || what === "languages" ? texts.wordLists[what].title : isSession(what) ? (table?.name ?? texts.sessionSide) : (ready?.name ?? ""));

/** The button at the top whose page is shown. One combat is a page of its own. */
const openTool = () =>
  openPage === undefined ? ((shownOwn.startsWith("combat ") ? "combats" : shownOwn) as ToolName) : undefined;

const openRecord = (id: string) => run(open(id));
const showTemplates = (): Promise<void> =>
  showOwn("templates", () =>
    templatesPage({ overview: () => overview, change: (work) => run(work().then(showTemplates)), openList: (list) => run(showWordList(list)) }),
  );
const showWordList = (list: WordList): Promise<void> =>
  showOwn(list, () =>
    wordListPage({
      list,
      overview: () => overview,
      openRecord,
      change: (work) => run(work().then(() => showWordList(list))),
      takeBack: () => void takeBack(false),
    }),
  );
const showSimilar = (): Promise<void> =>
  showOwn("similar", () => similarPage({ overview: () => overview, openRecord, change: (work) => run(join(work)) }));
const showReplace = (): Promise<void> =>
  showOwn("replace", () =>
    replacePage({ overview: () => overview, openRecord, change: (work) => run(saveAll().then(work).finally(showReplace)) }),
  );
/** With the selected words as those that are looked for. */
async function openReplace() {
  const selected = String(getSelection() ?? "").trim();
  if (selected && selected.length < 100 && !selected.includes("\n")) prepare(selected, "");
  await showReplace();
  $<HTMLInputElement>(selected ? "new-words" : "words").focus();
}
const join = async (work: () => Promise<unknown>) => {
  await saveAll();
  await work();
  await showSimilar();
};
const showGaps = () => showOwn("gaps", () => gapsPage(overview, gapFilter, openRecord));
/** The page of what depends on a record is called so, with that record. */
const DEPENDS = "depends ";
const showDepends = (record: string): Promise<void> =>
  showOwn(DEPENDS + record, () =>
    dependsPage(record, {
      overview: () => overview,
      openRecord,
      openStep: (session, step) => run(showSession(session, step ?? undefined)),
      openCombat: (combat) => run(showCombat(combat)),
    }),
  );
const showContradictions = (): Promise<void> =>
  showOwn("contradictions", () =>
    contradictionsPage({
      openList: (list) => run(showWordList(list)),
      overview: () => overview,
      openRecord,
      change: (work) => run(work().then(showContradictions)),
      takeBack: () => void takeBack(false),
    }),
  );
const showRandom = (): Promise<void> =>
  showOwn("random", async () => (await import("./random/page")).randomPage(place!, { overview: () => overview, save: saveRandom, run, show: showRandom }));
async function showRandomTable(id: string) {
  (await import("./random/page")).openTable(place!, id);
  await showRandom();
}
function saveRandom(draft: Draft, again: () => void) {
  const into = place!;
  run(
    (async () => {
      await backend.addDraft(into, "", draft);
      await refresh();
      await open(draft.records[0].id);
      offerUndo(texts.random.added(draft.records.map((r) => r.name).join(", ")), () =>
        run(
          (async () => {
            await closeEditors();
            await backend.deleteRecords(draft.records.map((r) => r.id));
            again();
            await (place === into ? showRandom() : refresh());
          })(),
        ),
      );
    })(),
  );
}
const showTimeline = (): Promise<void> =>
  showOwn("timeline", () => timelinePage(overview, timelineFilter, openRecord, (work) => run(work().then(showTimeline)), () => today.choose()));
const showSessions = () => showOwn("sessions", async () => sessionsPage(overview, openRecord, run, deleteRecord));
const ofCombats = {
  records: () => overview.records,
  openRecord,
  show: (combat?: string) => run(combat ? showCombat(combat) : showCombats()),
  run,
  saved: () => run(refreshStatus("saved")),
  askDay: () => today.choose(),
};
const showCombats = () =>
  showOwn("combats", async () => combatsPage(await backend.combats(), ofCombats));
/** One that is open already goes on without being drawn anew. */
async function showCombat(id: string) {
  if (tracker?.id === id) {
    // The other computer may have deleted it.
    if (!(await tracker.receive())) return showCombats();
    // Only the map behind it was another.
    const back = steps.arrive({ own: `combat ${id}` }, place!, steps.now!.name);
    if (!back) return;
    chosenMap = back.map ?? chosenMap;
    await showOverview();
    lookAgain(back, map, drawnMap);
    return;
  }
  const now = await backend.stepCombat(id, { do: "look" });
  await showOwn(`combat ${id}`, async () => {
    ready = new Tracker(now, ofCombats);
    return [ready.element];
  });
}

// ---- playing a session ---------------------------------------------------------------

/** The page of a session is called so, with its record and the open step. */
const SESSION = "session";
const isSession = (own: string) => own.split(" ")[0] === SESSION;
const inSession = () => openPage === undefined && isSession(shownOwn);

/** Shows the plan of a session: the one that is wanted, or the one that is played now.
 * An empty `step` is the whole session. */
async function showSession(wanted?: string, step?: string): Promise<void> {
  if (!overview.campaign) return closePage();
  const id = chooseSession(overview, wanted);
  if (!id) {
    table = undefined;
    navigation.play();
    return showOwn(SESSION, async () => noSession(newSession));
  }
  if (table?.id !== id) {
    await table?.save();
    const { plan } = await backend.actInSession(id, { do: "look" });
    table = new Table(plan, {
      overview: () => overview,
      openRecord,
      openCombat: (combat) => run(showCombat(combat)),
      print: (id) => print(printedOf({ id, name: recordWith(id)?.name ?? texts.sessionSide })),
      show: (session, of) => run(showSession(session, of)),
      newSession,
      run,
      change: (work) => run(work().then(refresh)),
      onState: (state) => {
        if (state === "saving") return showStatus(state);
        saves++;
        run(refreshStatus("saved"));
      },
      linkNames: (some) => findNames(some),
      onError: showError,
    });
  }
  const now = table;
  navigation.play();
  await saveAll();
  await now.receive();
  const page = now.choose(step === "" ? null : step);
  const shown = now.editors;
  await showOwn(
    `${SESSION} ${id} ${now.openStep ?? ""}`,
    async () => page,
    () => showBeside(id, now.beside),
  );
  if ($("page").contains(page[0])) editors = shown;
}

const newSession = () =>
  askName(texts.newSessionName, texts.add, "", (name) =>
    run(backend.addSession(name).then(async (id) => {
      await refresh();
      await showSession(id);
    })),
  );

/** Opens a campaign with the session that is played in it. */
async function play(campaign?: string) {
  if (campaign && campaign !== place) await enter(campaign, {});
  await showSession();
}

const showKnowledge = (): Promise<void> =>
  showOwn("knowledge", async () =>
    secretsPage(overview, await backend.opened(), knownFilter, {
      overview: () => overview,
      openRecord,
      show: showToPlayers,
      change: (work) => run(work().then(showKnowledge)),
    }),
  );
const showProposals = (): Promise<void> =>
  showOwn("for-the-world", () => proposalsPage(overview, openRecord, (work) => run(work().then(showProposals))));

/** Shows what is open anew, after a change that did not begin there. */
async function showAgain(): Promise<void> {
  const query = $<HTMLInputElement>("search").value;
  if (query.trim()) {
    await refresh();
    return search(query);
  }
  if (openPage) return open(openPage);
  if (tracker) {
    await refresh();
    return showCombat(tracker.id);
  }
  if (shownOwn.startsWith(DEPENDS)) return showDepends(shownOwn.slice(DEPENDS.length));
  if (inSession()) return showSession(table?.id, table?.openStep ?? "");
  return (ownPages[shownOwn] ?? refresh)();
}

/** One after the other, however fast the key is pressed. */
let moving = Promise.resolve();

/** Takes back the last change, whatever it was, or does it again. */
function takeBack(again: boolean): Promise<void> {
  return (moving = moving.then(() => run(moveBack(again))));
}

async function moveBack(again: boolean) {
  if (!place) return;
  const world = worldHere();
  // What was just written is the last change.
  await saveAll();
  const moved = await backend.takeBack(again);
  if (moved && ["campaign", "world"].includes(moved.kind)) {
    await readWorlds();
    if (!isThere(place)) await leaveDeleted(world);
  }
  if (moved) await showMoved(moved);
  sayMoved(moved, again, () => void takeBack(!again));
}

/** Shows everything as it is after a step was taken back, with the pin that it was about. */
async function showMoved({ id, kind }: Moved) {
  const gone = deletedPage;
  await refresh();
  if (gone && !openPage) {
    if (recordWith(gone)) await open(gone);
  } else await showAgain();
  if (mapIsBusy()) return;
  if (kind !== "pin" || !pinOf(id) || journey.row().length) return showMapFoot();
  markPins(id);
  showPinFoot(id);
}

const ownPages: Record<string, () => Promise<void>> = {
  templates: showTemplates,
  species: () => showWordList("species"),
  languages: () => showWordList("languages"),
  similar: showSimilar,
  replace: showReplace,
  gaps: showGaps,
  contradictions: showContradictions,
  random: showRandom,
  timeline: showTimeline,
  sessions: showSessions,
  knowledge: showKnowledge,
  combats: showCombats,
  "for-the-world": showProposals,
};

// ---- back and forward ----------------------------------------------------------------

/** How the panel and the map look now. */
const seenNow = () => ({
  scroll: $("page-area").scrollTop,
  tab: chosenTab.page === openPage ? chosenTab.tab : undefined,
  map: drawnMap,
  view: map?.viewNow(),
  folder: navigation.folder,
});

/** The record that a step is about. */
const recordIn = (what: Step["what"]) => {
  if (typeof what === "string") return undefined;
  if ("record" in what) return what.record;
  return "own" in what && what.own.startsWith(DEPENDS) ? what.own.slice(DEPENDS.length) : undefined;
};

/** A record of another world or campaign is looked for when that is open. */
const isStill = ({ place: where, what }: Step) =>
  isThere(where) &&
  (where !== place || !recordIn(what) || !!recordWith(recordIn(what)));

/** One after the other, however fast the button is pressed. */
let stepping = Promise.resolve();
const step = (by: 1 | -1) => run((stepping = stepping.catch(() => {}).then(() => goStep(by))));

async function goStep(by: 1 | -1): Promise<void> {
  if (!place) return;
  await saveAll();
  const from = steps.now;
  const to = steps.go(by);
  if (!to) return;
  if (from && onlyFolderDiffers(from, to)) {
    navigation.returnTo(to.folder, false);
    steps.arrive(to.what, to.place, to.name);
    $("page-area").scrollTop = to.scroll;
    lookAgain(to, map, drawnMap);
    return;
  }
  if (to.place !== place) {
    await enter(to.place, to);
    if (!isStill(to)) {
      steps.arrive("nothing", place, nameOfMap());
      return goStep(by);
    }
  }
  await showStep(to);
}

async function showStep({ what, folder }: Step): Promise<void> {
  navigation.returnTo(folder, true);
  $<HTMLInputElement>("search").value = "";
  if (what === "nothing") return closePage();
  if ("record" in what) return open(what.record);
  if ("search" in what) {
    $<HTMLInputElement>("search").value = what.search;
    return search(what.search);
  }
  if (what.own.startsWith("combat ")) return showCombat(what.own.slice(7)).catch(showCombats);
  if (isSession(what.own)) return showSession(...what.own.split(" ").slice(1));
  if (what.own.startsWith(DEPENDS)) return showDepends(what.own.slice(DEPENDS.length));
  await ownPages[what.own]();
}

/** The user chose another map. */
async function chooseMap(id: string) {
  if (id !== shownView()?.id) steps.changeMap(overview.maps.find((m) => m.id === id)?.name ?? "");
  chosenMap = id;
  await refresh();
}

async function search(query: string) {
  if (!query.trim()) {
    forgetFound();
    const before = steps.endSearch();
    return before ? showStep(before) : closePage();
  }
  const turn = ++opening;
  steps.leave();
  // What was just written should be found too, but saving it may have to wait
  // for a large synchronization, and then the search goes first.
  await Promise.race([closeEditors(), new Promise((done) => setTimeout(done, SAVED_BY_THEN))]);
  const only = wantsCommands(query);
  const found = only ? [] : await backend.search(query);
  if (turn !== opening) return;
  const campaigns = worlds.find((w) => w.id === place)?.campaigns ?? [];
  const commands = commandsFor(query, {
    overview: () => overview,
    map: () => {
      const view = shownView();
      return view && { in3d: isIn3d(view.id), clean: isClean(view.id) };
    },
    page: () => !!openPage,
    campaigns,
    enter: (campaign, then) => run(enter(campaign, {}).then(then)),
    drawClean,
    light: (to) => run(changeLight(to)),
    takeBack: (again) => void takeBack(again),
    wordList: (list) => run(showWordList(list)),
    worlds: showWorlds,
    newCampaign: addCampaign,
    importWorld,
    linkNames: () => findNames(editors, openPage),
    playerPages: () => run(saveAll().then(() => showPlayerPages(playersOf(overview) ?? []))),
    addMap: askMap,
    matchMaps: canMatch() ? matchMaps : undefined,
    print: printedNow() && (() => {
      const what = printedNow();
      if (what) print(what);
    }),
  });
  const back = steps.arrive({ search: query }, place!, texts.searchFor(query.trim()));
  $("page").style.removeProperty("--topic");
  drawResults = () =>
    fillPage(...resultsPage(query, found, (one) => run(openFound(one)), { found: commands, run: (one) => run(runCommand(one)), only }, foundFilter));
  foundFilter.show(place!, [foundGroup(found, overview)]);
  drawResults();
  searched = query;
  $("page-area").scrollTop = back?.scroll ?? 0;
  if (!back) return;
  chosenMap = back.map ?? chosenMap;
  await showMap();
  lookAgain(back, map, drawnMap);
}

/** What the results on the page were searched for. */
let searched = "";
/** Draws them again, after another choice in the filter. */
let drawResults = () => {};
const foundFilter = new Filter(() => drawResults());

async function runCommand({ opens, run: does }: Command) {
  const field = $<HTMLInputElement>("search");
  field.value = "";
  field.blur();
  // What was open before the search is where the command is meant to work.
  if (!opens) await search("");
  does();
}

/** The next search begins with everything. */
function forgetFound() {
  foundFilter.close();
  foundFilter.clear();
}

/** Opens something that was found, in the campaign where it is. */
async function openFound({ kind, id, name, item, campaign }: Found) {
  if (kind === "campaign") return enter(id);
  if (campaign) await enter(campaign.id, {});
  $<HTMLInputElement>("search").value = "";
  switch (kind) {
    case "record":
      toFollow = toShow = item ?? undefined;
      return open(id);
    case "combat":
      return showCombat(id);
    case "step": {
      const { plan } = await backend.actInSession(id, { do: "look" });
      return showSession(plan.session, plan.session === id ? "" : id);
    }
    case "category":
      await (openPage ? open(openPage) : closePage());
      return navigation.openCategory(id);
    case "note":
      await (openPage ? open(openPage) : closePage());
      return openNotes();
    case "random_table":
      return showRandomTable(id);
    case "creature": {
      await (openPage ? open(openPage) : closePage());
      const creature = (await backend.creatures()).find((c) => c.id === id);
      if (!creature) return;
      askCreature(texts.openCreature(name), id, creature, (now) => run(backend.saveCreature(id, now)));
    }
  }
}

// ---- the map -----------------------------------------------------------------------

/** What the whole window without a page is called. */
const nameOfMap = () => shownView()?.name ?? overview.name;
const shownView = () => overview.maps.find((m) => m.id === chosenMap) ?? overview.maps[0];
/** The pin whose click is opening its record. */
let clickedPin: string | undefined;
/** Everything that the pins on the map are drawn from. */
const drawnFrom = (view: MapView | undefined) => JSON.stringify(view?.pins.map((p) => [p, lookOf(p.record)]));

/** Makes the map that is shown, in 3D if this computer can. */
function drawMap(view: MapView, in3d: boolean) {
  shownPins = drawnFrom(view);
  shownRoads = undefined;
  drawnMap = view.id;
  const flat = () => {
    setIn3d(view.id, false);
    run(showMap().then(() => showMapFoot(make("span", texts.no3d))));
  };
  try {
    const now = showScreen($("map"), view, in3d, {
      clean: isClean(view.id) ? coast?.now : undefined,
      openPin: (pin) => void (namePins?.pick(pin) || party.pick(pinOf(pin)) || measure.pick(pin) || environment?.pickPin(pin) || automizer?.pick(pin) || roads.pick(pin) || journey.pick(pin) || run(openPin(pin))),
      // The map under it is clicked as well.
      openRoad: (road, at) => !!namePins || party.isBusy || measure.isOpen || environment?.pickRoad(road) || automizer?.toggle(road) || roads.open(road, at),
      clickMap: (x, y) => namePins?.putAt(x, y) || party.putAt(x, y) || measure.place(x, y),
      openParty: () => party.open(),
      moveParty: (to) => run(party.move(to)),
      movePin: (pin, x, y) => namePins?.move(pin, x, y) || run(movePin(pin, x, y)),
      // Two quick strokes are no double-click.
      addPin: (x, y) => (!endCorrecting || icons) && !measure.isOpen && !party.isBusy && askPinName(view, x, y),
      menu: (on, at) => mapMenu(view, on, at),
      failed: flat,
      onError: showError,
      saveLooks: (file) => backend.savePainted(view.id, file),
      saveHeights: (heights) => (heights ? toFile(heights).then((f) => backend.saveRelief(view.id, f)) : backend.forgetRelief(view.id)),
    });
    map = now;
    if (!in3d) return;
    showMapFoot(make("span", texts.building3d));
    run(
      now.ready.then(() => {
        if (now !== map) return;
        showMapTools(shownView());
        showMapFoot();
      }),
    );
  } catch (error) {
    if (!in3d) throw error;
    flat();
  }
}

/** Everything that was changed on the map. */
const saveMap = async () => void (await Promise.all([map?.save?.(), coast?.now.save(), political?.now.save()]));

/** Puts the tools away that correct or paint the clean map. */
function putToolsAway() {
  endCorrecting?.();
  endCorrecting = undefined;
  painting = false;
  icons = automizer = forester = environment = namePins = naming = undefined;
  offerAutomizer();
  offerNamePins();
  offerEnvironment();
  pressTools();
}

function stopCorrecting() {
  putToolsAway();
  run(saveMap().then(refresh));
}

/** Reads or makes the clean map, unless it is there already. */
async function findCoast(view: MapView) {
  if (coast?.map === view.id && !coast.now.isBehind(view)) return;
  dropPolitical();
  coast?.now.close();
  coast = undefined;
  showMapFoot(make("span", texts.findingCoast));
  const now = await Coast.open(view, {
    onError: showError,
    save: (file) => backend.saveCoast(view.id, file),
  });
  // Meanwhile it may have been opened for another map.
  if (coast || shownView()?.id !== view.id) return now.close();
  coast = { map: view.id, now };
}

/** The switches between 2D and 3D, and between the picture and the clean map, and what corrects the heights. */
function showMapTools(view: MapView | undefined) {
  roads.offer();
  offerAutomizer();
  offerNamePins();
  offerEnvironment();
  journey.draw();
  party.draw();
  measure.draw();
  showEditing(!!view);
  pressTools();
  const in3d = !!view && isIn3d(view.id);
  const dimensions = $("map-3d");
  dimensions.hidden = !view;
  dimensions.replaceChildren(
    ...flatOr3d(in3d, (to) => {
      if (!view) return;
      setIn3d(view.id, to);
      run(saveMap().then(refresh));
    }),
  );
  $("layers").hidden = !view;
  nameTool("pin-icons", texts.pinIcons, texts.pinIconsHelp);
  $("pin-icons").onclick = () => (icons ? stopCorrecting() : startIcons());
  const relief = asRelief(map);
  const shape = $("shape");
  const clean = !!view && isClean(view.id);
  $<HTMLButtonElement>("shape").disabled = !relief && !(clean && map && coast);
  if (!relief) {
    nameTool("shape", texts.correct, clean ? texts.correctHelp : texts.onlyClean);
    shape.onclick = () => {
      measure.stop();
      const correcting = !!endCorrecting && !painting && !icons && !automizer && !namePins && !naming && !forester && !environment;
      if (endCorrecting) stopCorrecting();
      if (!correcting && map && coast) endCorrecting = showCorrecting($("shaping"), map, coast.now, shownView, run, stopCorrecting);
      pressTools();
    };
    return;
  }
  nameTool("shape", texts.shape, texts.shapeHelp);
  shape.onclick = () => {
    measure.stop();
    if (painting || icons || automizer || namePins || naming || forester || environment) stopCorrecting();
    const end = () => {
      endShaping($("shaping"), relief);
      pressTools();
      run(saveMap().then(refresh));
    };
    const toClean = () => {
      if (!view) return;
      endShaping($("shaping"), relief);
      setClean(view.id, true);
      const again = () => shownView()?.id === view.id && asRelief(map) && isClean(view.id) && $("shaping").hidden && shape.click();
      run(saveMap().then(refresh).then(again));
    };
    if ($("shaping").hidden) showShaping($("shaping"), relief, { run, view: shownView, toClean, done: end });
    else return end();
    pressTools();
  };
}

/** Marks the tool that is in use. The others tell it themselves. */
function pressTools() {
  const others = painting || icons || automizer || namePins || naming || forester || environment;
  pressTool("shape", !others && !$("shaping").hidden);
  pressTool("paint-map", painting);
  pressTool("pin-icons", !!icons);
}

/** The list under the name of the map. */
function mapEntries(): BarEntry[] {
  const view = shownView();
  if (!view) return [];
  const record = overview.records.find((r) => r.id === view.record) ?? { id: view.record, name: view.name };
  return [
    ...overview.maps.map((m) => ({ text: m.name, on: m.id === view.id, does: () => run(chooseMap(m.id)) })),
    "rule",
    { text: texts.addMap, sign: "plus", does: askMap },
    ...(canMatch() ? [{ text: texts.matching.open, sign: "sync", title: texts.matching.openHelp, does: matchMaps } satisfies BarEntry] : []),
    {
      text: texts.seenByPlayers,
      sign: "eye",
      on: view.open,
      title: view.open ? texts.playersSee(view.name) : texts.playersDoNotSee(view.name),
      does: () => openMap(view, view.open ? NOBODY : EVERYONE),
    },
    { text: texts.deleteThisMap, sign: "trash", title: texts.deleteMap(view.name), does: () => deleteRecord(record) },
  ];
}

/** Whether a campaign could have another version of the maps than its world. */
function canMatch() {
  const { campaign, maps } = overview;
  const world = worlds.find((w) => w.id === worldHere());
  return !!maps.length && (campaign ? campaign.mode === "keep_differences" : !!world?.campaigns.length);
}

/** Lets the user make a map the same in the world and in a campaign. */
function matchMaps() {
  const open = shownView();
  if (!open) return;
  const { campaign, name } = overview;
  putToolsAway();
  endShaping($("shaping"), asRelief(map));
  const done = async (said: string) => {
    const step = await backend.stepsNow();
    await refresh();
    const undo = async () => {
      if ((await backend.stepsNow()) !== step) return showError(texts.matching.undoneLater);
      await takeBack(false);
    };
    offerUndo(said, () => run(undo()), texts.undo, true);
  };
  run(
    saveAll().then(refresh).then(() =>
      askMatching({ map: open, world: campaign?.world.name ?? name, campaign: campaign ? name : undefined, done: (said) => run(done(said)) }),
    ),
  );
}

/** Shows the clean map, or the picture. */
function drawClean(to: boolean) {
  const view = shownView();
  if (!view || to === isClean(view.id)) return;
  setClean(view.id, to);
  run(saveMap().then(refresh));
}

/** The list under "Layers": the picture or the clean map, and the political maps. */
function layerEntries(): BarEntry[] {
  const view = shownView();
  if (!view) return [];
  const clean = isClean(view.id);
  const draw = (to: boolean) => () => drawClean(to);
  const lay = (id?: string) => () => id !== political?.id && run(choosePolitical(view, id));
  const colors: BarEntry[] = [
    "rule",
    { head: texts.political },
    { text: texts.noPolitical, on: !political, does: lay() },
    ...view.political.map((p) => ({ text: p.name, on: p.id === political?.id, does: lay(p.id) })),
    { text: texts.newPolitical, sign: "plus", does: () => askPolitical(view) },
  ];
  return [
    { head: texts.drawing },
    { text: texts.picture2d, on: !clean, title: texts.picture2dHelp, does: draw(false) },
    { text: texts.cleanMap, on: clean, title: texts.cleanMapHelp, does: draw(true) },
    ...(clean && coast?.map === view.id ? colors : []),
  ];
}

/** Keeps the zoom and position unless another map is shown. */
async function showMap() {
  let view = shownView();
  document.body.toggleAttribute("data-map", !!view);
  const name = $("maps");
  name.hidden = !view;
  name.dataset.map = view?.id ?? "";
  $("add-map").hidden = !!view;
  if (view) withIcon(name, "map", view.name);
  // Whoever shows the screen to players sees at once whether they know this map.
  const seen = $("map-seen");
  seen.hidden = !view;
  if (view) seen.replaceChildren(eye(view.name, view.open, (open) => openMap(view, open ? EVERYONE : NOBODY), {
        players: playersOf(overview),
        seen: audienceOf(overview, view),
        set: (to) => openMap(view, to),
      }));
  const in3d = !!view && isIn3d(view.id);
  const clean = !!view && isClean(view.id);
  if (coast && coast.map !== view?.id) {
    putToolsAway();
    dropPolitical();
    coast.now.close();
    coast = undefined;
  }
  // Another computer changed it.
  if (clean && coast?.now.isBehind(view!)) shownMap = undefined;
  const key = view && view.id + view.image + (in3d ? " 3D" : "") + (clean ? " clean" : "");
  if (key !== shownMap) {
    // The list of icons is as useful on the other view of the same map.
    const same = !!shownMap?.startsWith(view?.id ?? " ");
    const choosing = icons && same;
    const named = same ? naming?.pin : undefined;
    shownMap = key;
    putToolsAway();
    roads.stop();
    endShaping($("shaping"), asRelief(map));
    map?.close();
    map = drawnMap = undefined;
    showMapFoot();
    showMapTools(view);
    if (in3d) await load3d();
    if (clean) {
      try {
        await findCoast(view!);
      } catch (error) {
        setClean(view!.id, false);
        showError(error);
      }
    }
    // Meanwhile another map may be shown, or this one again with other pins.
    const latest = shownView();
    if (shownMap !== key || !latest || clean !== isClean(latest.id)) return showMap();
    view = latest;
    if (!map) {
      drawMap(view, in3d);
      showMapTools(view);
      if (!in3d) showMapFoot();
      if (choosing) startIcons();
      if (named) startNaming(named);
    }
    // A new one is kept at once, so that corrections and other computers start from it.
    if (clean && !view.coast && coast) run(coast.now.save().then(refresh));
  }
  pinFilter.show(place ?? "", pinGroups(view?.pins ?? [], overview));
  await map?.ready;
  map?.cover(covered());
  map?.filter((pin) => pinFilter.passes(pin.id));
  const relief = asRelief(map);
  if (relief && view) await relief.follow(view);
  await showPolitical();
  if (view) map?.sizePins(view.pin_size);
  showPins();
  pave();
  journey.draw();
  party.draw();
  measure.draw();
  naming?.refresh();
  forester?.refresh();
  environment?.refresh();
}

/** Shows the pins of the map, with those of a draft. */
function showPins() {
  const view = shownView();
  const now = view && { ...view, pins: (namePins ?? naming)?.shown(view.pins) ?? view.pins };
  const pins = drawnFrom(now);
  if (pins === shownPins) return;
  shownPins = pins;
  map?.show(now?.pins ?? []);
}

/** Shows the roads of the map, with those of a draft. */
function pave() {
  const view = shownView();
  const now = automizer?.shown(view?.roads ?? []) ?? view?.roads ?? [];
  // They begin and end at the pins, wherever these are.
  const lines = JSON.stringify([now, now.length ? [view!.coast, view!.pins.map((p) => [p.id, p.x, p.y])] : 0]);
  if (lines === shownRoads || !map) return;
  shownRoads = lines;
  map.pave(now);
  roads.redraw();
  if (now.length) run(drawBridges(map, view!));
}

// ---- political maps -------------------------------------------------------------------

/** The political map that the user chose for the clean map that is shown. */
function chosenPolitical() {
  const view = shownView();
  if (!view || !isClean(view.id) || coast?.map !== view.id) return;
  return view.political.find((p) => p.id === politicalOf(view.id));
}

function dropPolitical() {
  if (painting) putToolsAway();
  map?.lay(undefined);
  political?.now.close();
  political = undefined;
}

/** Lays the chosen political map over the clean map, and offers the others. */
async function showPolitical() {
  const chosen = chosenPolitical();
  if (political && (political.id !== chosen?.id || political.now.isOlderThan(chosen.colors))) dropPolitical();
  if (chosen && coast && !political) {
    const on = coast.now;
    const now = await Political.open(chosen, on, {
      onError: showError,
      save: async (points) => {
        const file = await backend.saveColors(chosen.id, points);
        // Nothing else reads this again after each saving.
        for (const p of overview.maps.flatMap((m) => m.political)) if (p.id === chosen.id) p.colors = file;
        return file;
      },
    });
    // Meanwhile something else may have been chosen, or opened.
    if (political || coast?.now !== on || chosenPolitical()?.id !== chosen.id) return now.close();
    political = { id: chosen.id, now };
  }
  map?.lay(political?.now);
  offerPainting();
}

function offerPainting() {
  const view = shownView();
  const paintIt = $<HTMLButtonElement>("paint-map");
  const offered = !!view && !!map && isClean(view.id) && coast?.map === view.id;
  paintIt.disabled = !offered;
  nameTool("paint-map", texts.paintMap, offered ? texts.paintMapHelp : texts.onlyClean);
  if (!offered) return;
  paintIt.onclick = () => {
    if (painting) return stopCorrecting();
    if (political) return startPainting();
    const [first] = view.political;
    if (first) run(choosePolitical(view, first.id).then(startPainting));
    else askPolitical(view);
  };
}

async function choosePolitical(view: MapView, id: string | undefined) {
  if (painting) putToolsAway();
  setPolitical(view.id, id);
  await saveMap();
  await refresh();
}

function askPolitical(view: MapView) {
  askName(texts.newPoliticalTitle, texts.createPolitical, "", (name) => {
    const add = async () => {
      const id = await backend.addPoliticalMap(view.id, name);
      await choosePolitical(view, id);
      startPainting();
    };
    run(add());
  });
  $("ask").querySelector("input")!.value = texts.newPoliticalName;
}

/** One set of tools at a time. */
function closeTools() {
  // Its panel has to be seen.
  leaveFocus();
  journey.stop();
  party.stop();
  measure.stop();
  closeEditing();
}

/** Puts away the tool of the strip "Edit map" that is in use. */
function closeEditing() {
  roads.stop();
  if (endCorrecting) stopCorrecting();
  const relief = asRelief(map);
  if (relief && !$("shaping").hidden) {
    endShaping($("shaping"), relief);
    pressTools();
    run(saveMap().then(refresh));
  }
}

function startIcons() {
  if (!map) return;
  closeTools();
  const change = async (to: Map<string, IconAndSize>) => {
    await asOne(async () => {
      for (const [id, { icon, size }] of to) {
        const pin = pinOf(id);
        if (pin) await backend.changePin(id, { title: null, note: pin.note, icon, color: pin.color, from_zoom: pin.from_zoom, size });
      }
    }, PIN_AND_ROADS);
    await refresh();
  };
  const all = () => shownView()?.pins ?? [];
  const grow = (pins: string[], percent: number) => map?.grow?.(pins, percent);
  const sizeOfAll = {
    now: () => shownView()?.pin_size ?? 100,
    show: (percent: number) => map?.sizePins(percent),
    keep: async (percent: number) => {
      const view = shownView();
      if (view) await backend.setPinSize(view.id, percent);
      await refresh();
    },
  };
  icons = showPinIcons($("shaping"), marked, { pinOf, all, mark: (pins) => map?.mark(...pins), change, grow, sizeOfAll, run, done: stopCorrecting });
  endCorrecting = icons.end;
  pressTools();
}

/** Writes the name of a pin over the map, and opens the panel that changes how. */
async function writeName(id: string) {
  const pin = pinOf(id);
  if (!pin) return;
  const kinds = coast?.map === shownView()?.id ? coast?.now.kinds : undefined;
  const sign = signOf(pin);
  await backend.setLettering(id, firstLettering(pin, { sign, alone: !buildingOf(sign), isWet: !!kinds && isWater(kinds, placeOf(pin)) }));
  await refresh();
  startNaming(id);
}

function startNaming(id: string) {
  const into = map;
  if (!into || !pinOf(id)?.lettering) return;
  closeTools();
  const keep = async (to: Lettering | null) => {
    await backend.setLettering(id, to);
    await refresh();
  };
  const remove = async () => {
    const before = pinOf(id)?.lettering;
    putToolsAway();
    await keep(null);
    if (before) offerUndo(texts.lettering.removed(labelOf(id)), () => run(keep(before)));
  };
  naming = showNamesPanel($("shaping"), {
    pin: () => pinOf(id),
    show: (pin) => into.letter(pin),
    hold: (held) => into.holdName(held),
    keep,
    remove: () => run(remove()),
    run,
    done: stopCorrecting,
  });
  endCorrecting = naming.end;
  markPins();
  pressTools();
}

/** The button of the panel that makes a network of roads. */
function offerAutomizer() {
  const start = $<HTMLButtonElement>("automize");
  start.disabled = !shownView() || !map;
  nameTool("automize", texts.automizer, texts.automizerHelp);
  start.setAttribute("aria-pressed", String(!!automizer));
  start.onclick = () => (automizer ? stopCorrecting() : startAutomizer());
}

function startAutomizer() {
  if (!map) return;
  closeTools();
  automizer = showAutomizer($("shaping"), {
    view: shownView,
    political: () => chosenPolitical()?.id,
    mark: markPins,
    markRoad: (road) => map?.markRoad(road),
    pave,
    refresh: () => saveMap().then(() => refresh()),
    run,
    done: (made) => {
      putToolsAway();
      if (!made) return showMapFoot();
      const undo = () => run(takingBack(made.undo).then(() => showMapFoot()));
      showMapFoot(make("span", made.text), button(texts.undo, undo));
    },
  });
  endCorrecting = automizer.end;
  offerAutomizer();
}

/** The button of the panel that puts pins at the names on the map. */
function offerNamePins() {
  const start = $<HTMLButtonElement>("name-pins");
  start.disabled = !shownView() || !map;
  nameTool("name-pins", texts.namePins.open, texts.namePins.help);
  start.setAttribute("aria-pressed", String(!!namePins));
  start.onclick = () => (namePins ? stopCorrecting() : startNamePins());
}

function startNamePins() {
  if (!map) return;
  closeTools();
  const places = async () => {
    const others = new Map<string, string[]>();
    for (const [record, name] of await backend.otherNames()) others.set(record, [...(others.get(record) ?? []), name]);
    const keys = new Map(overview.templates.map((t) => [t.id, t.key]));
    const ofMaps = new Set(overview.maps.map((m) => m.record));
    return overview.records
      .filter((r) => !ofMaps.has(r.id) && keys.get(r.template ?? "") !== "character")
      .map((r) => ({ id: r.id, names: [r.name, ...(others.get(r.id) ?? [])], likely: keys.get(r.template ?? "") === "settlement" }));
  };
  namePins = showNamePins($("shaping"), {
    view: shownView,
    places,
    titles: () => [overview.name, ...worlds.filter((w) => w.id === worldHere()).map((w) => w.name)],
    aspect: () => map?.aspect ?? 1,
    inCampaign: () => !!overview.campaign,
    draw: showPins,
    mark: markPins,
    refresh: () => saveMap().then(() => refresh()),
    run,
    done: (made) => {
      putToolsAway();
      if (!made) return showMapFoot();
      const undo = () => run(takingBack(made.undo).then(() => showMapFoot()));
      showMapFoot(make("span", made.text), button(texts.undo, undo));
    },
  });
  endCorrecting = namePins.end;
  offerNamePins();
}

/** The button of the panel that chooses how the map looks, and that plants forests. */
function offerEnvironment() {
  const start = $<HTMLButtonElement>("environment");
  start.disabled = !shownView() || !map;
  nameTool("environment", texts.environment, asRelief(map) ? texts.environmentHelp : texts.environmentHelpFlat);
  start.setAttribute("aria-pressed", String(!!environment || !!forester));
  start.onclick = () => (environment || forester ? stopCorrecting() : run(startEnvironment()));
}

async function turnTo3d(view: MapView) {
  if (asRelief(map)) return;
  setIn3d(view.id, true);
  await saveMap();
  await refresh();
}

/** Gives the map that is shown another light, as the panel "Environment" does. */
async function changeLight(light: Value<"light">) {
  const view = shownView();
  if (!view) return;
  await turnTo3d(view);
  const own = view.styles;
  const before = stylesOf(own).light;
  // The time of day in the calendar would hide what was chosen.
  const byHour = !!daylight();
  const wear = async (to: Value<"light">) => {
    if (own) await backend.setStyles(view.id, { ...own, light: to }).then(refresh);
    else wearEverywhere({ light: to });
  };
  if (byHour) setSetting("hourLight", "off");
  await wear(light);
  offerUndo(texts.commands.lightIs(texts.settings.light.values[light]), () => {
    if (byHour) setSetting("hourLight", "on");
    run(wear(before));
  }, texts.undo, true);
}

/** Only the map in 3D has these looks, so that is shown first. */
async function startEnvironment() {
  const view = shownView();
  if (!view || !map) return;
  closeTools();
  await turnTo3d(view);
  const relief = asRelief(map);
  await relief?.ready;
  if (!relief || relief !== map || environment || shownView()?.id !== view.id) return;
  // Something else may have been opened meanwhile.
  closeTools();
  environment = showEnvironment($("shaping"), relief, {
    view: shownView,
    keep: (styles) => backend.setStyles(view.id, styles).then(refresh),
    keepOne: (item, style) => backend.setStyle(item, style).then(refresh),
    political: () => chosenPolitical()?.id,
    plantForests: () => startForester(relief),
    toClean: () => {
      stopCorrecting();
      setClean(view.id, true);
      run(saveMap().then(refresh).then(() => (isClean(view.id) ? startEnvironment() : undefined)));
    },
    run,
    done: stopCorrecting,
  });
  endCorrecting = environment.end;
  offerEnvironment();
}

function startForester(relief: ReliefMap) {
  closeTools();
  forester = showForester($("shaping"), relief, {
    view: shownView,
    political: () => chosenPolitical()?.id,
    refresh: () => saveMap().then(() => refresh()),
    run,
    done: (made) => {
      putToolsAway();
      if (!made) return run(startEnvironment());
      const undo = () => run(takingBack(made.undo).then(() => showMapFoot()));
      showMapFoot(make("span", made.text), button(texts.undo, undo));
    },
  });
  endCorrecting = forester.end;
  offerEnvironment();
}

/** While icons are chosen, the pins that get them stay marked. */
function markPins(...pins: string[]) {
  marked = icons?.chosen ?? pins;
  map?.mark(...marked);
}

function startPainting() {
  const view = chosenPolitical();
  if (!map || !political || !view || painting) return;
  closeTools();
  const again = (work: Promise<unknown>) => run(work.then(refresh).then(() => painting && showEye()));
  const seen = make("span");
  const showEye = () => {
    const now = chosenPolitical();
    if (now) seen.replaceChildren(eye(now.name, now.open, (open) => again(backend.setOpen(now.id, open))));
  };
  showEye();
  endCorrecting = showPainting($("shaping"), map, political.now, {
    run,
    done: stopCorrecting,
    eye: seen,
    rename: () => {
      const now = chosenPolitical();
      if (now) askName(texts.newNameFor(now.name), texts.rename, now.name, (name) => again(backend.renamePoliticalMap(now.id, name)));
    },
    remove: () => run(removePolitical(view.id, view.name)),
  });
  painting = true;
  pressTools();
}

async function removePolitical(id: string, name: string) {
  putToolsAway();
  await saveMap();
  await backend.deletePart(id);
  await refresh();
  const undo = async () => {
    await backend.bringBack(id);
    await refresh();
    showMapFoot();
  };
  showMapFoot(make("span", texts.politicalRemoved(name)), button(texts.undo, () => run(takingBack(undo))));
}

/** What moving a pin changes. What a campaign has of its own is a difference. */
const PIN_AND_ROADS = ["pin", "road", "difference"];

/** Its roads go to its new place. Finding their ways can take a while. */
const movePin = (pin: string, x: number, y: number, moved = () => {}) =>
  asOne(async () => {
    await backend.movePin(pin, x, y);
    await refresh();
    moved();
    await roads.follow(pin);
  }, PIN_AND_ROADS);

const pinOf = (pin: string) => overview.maps.flatMap((m) => m.pins).find((p) => p.id === pin);
const labelOf = (pin: string) => pinOf(pin)?.label ?? "";

/** Shows a map to players, and asks about its pins; or hides it from them. */
function openMap(map: MapView, to: Seen) {
  const dialog = $<HTMLDialogElement>("ask");
  const set = (withPins: boolean) => () => {
    dialog.close();
    const all = [map, ...(withPins ? [...map.pins, ...map.roads] : [])];
    run(backend.showParts(all.map((i) => [i.id, to])).then(refresh));
  };
  if (!isSeen(to)) return set(false)();
  const pins = map.pins.length;
  ask(texts.openMapTitle(map.name), pins ? texts.openMapText(pins) : "", [
    make("p", isClean(map.id) ? texts.openMapClean : texts.openMapPicture),
    ...(pins ? [button(texts.openWithPins, set(true), "main")] : []),
    button(texts.openWithoutPins, set(false), pins ? "" : "main"),
    button(texts.cancel, () => dialog.close()),
  ]);
}

/** The line under the map: help, or what can be done with the clicked pin. */
function showMapFoot(...content: HTMLElement[]) {
  if (!content.length) markPins();
  roads?.close();
  map?.markRoad(undefined);
  if (!content.length) content = journey.row();
  const { maps, records } = overview;
  const mapHelp = asRelief(map) ? texts.map3dHelp : texts.mapHelp;
  const help = make("span", maps.length ? mapHelp : records.length ? texts.noMap : texts.firstRecord);
  $("map-foot").replaceChildren(...(content.length ? content : [help]));
}

/** What a right-click on a record offers, wherever it is seen. */
const menuOf = (record: Named, from?: string, select?: () => void): Menu =>
  recordMenu(record, from, {
    overview: () => overview,
    open: openRecord,
    showPin: (id) => {
      const found = pinOfRecord(id);
      return found && (() => run(showPinOn(found.map, found.pin.id)));
    },
    depends: (id) => run(showDepends(id)),
    link: (record) => askLink(record, { overview: () => overview, records: () => overview.records, change: changeAround }),
    beside: (id) => ($("panel").hidden || tracker || id === openPage ? undefined : () => second.show(id)),
    copy: ({ id }) => {
      if (overview.campaign?.sessions.some((s) => s.record === id)) return undefined;
      const askIt = async () => askCopy(await backend.page(id), overview, (work) => run(saveAll().then(work).then(open)));
      return () => run(saveAll().then(askIt));
    },
    showPlayers: showToPlayers,
    print: (record) => print(printedOf(record)),
    select,
    arrange: (records, to) => navigation.arrange(records, to),
    change: changeAround,
    remove: deleteRecord,
  });

/** Shows a document before it is saved as a PDF or printed. */
const print = (what: Printed) => run(saveAll().then(refresh).then(() => askPrint(what, overview)));

/** Of a session it is the plan. */
const printedOf = (record: Named): Printed =>
  overview.campaign?.sessions.some((s) => s.record === record.id) ? { title: record.name, session: record.id } : oneRecord(record);

const printedOfAll = (what: Category | Named[]): Printed =>
  Array.isArray(what)
    ? what.length === 1
      ? printedOf(what[0])
      : { title: overview.name, chapters: [{ name: "", depth: 0, records: what }] }
    : { title: what.name, chapters: chaptersOf(overview, what) };

/** What is on the screen, if that can be printed. */
function printedNow(): Printed | undefined {
  if (inSession()) return table && { title: table.name, session: table.id };
  return openPage && shownPage ? printedOf({ id: openPage, name: shownPage.name }) : undefined;
}

function showToPlayers(record: string) {
  const campaigns = worlds.find((w) => w.id === place)?.campaigns.length ?? 0;
  const show = async () => askShow(await backend.page(record), { overview: () => overview, campaigns, change: changeAround });
  run(saveAll().then(show));
}

/** The record with this identity, if it is still there. */
const recordWith = (id: string | null | undefined) => overview.records.find((r) => r.id === id);

/** Runs a change, then shows everything anew. */
const changeAround = (work: () => Promise<unknown>) =>
  run(
    (async () => {
      await saveAll();
      await work();
      await showAgain();
    })(),
  );

/** Whether something is done with the map that has its own use for clicks. */
const mapIsBusy = () => !!endCorrecting || !$("shaping").hidden || party.isBusy;

/** What a right-click on the map offers, or on something on it. */
function mapMenu(view: MapView, on: Clicked, at: { x: number; y: number }) {
  if (mapIsBusy()) return;
  const menu = "pin" in on ? pinMenu(on.pin) : "party" in on ? party.menu() : on.road ? roads.menu(on.road) : groundMenu(view, on.at);
  if (menu) openMenu(at, menu);
}

function pinMenu(id: string): Menu | undefined {
  const pin = pinOf(id);
  if (!pin) return undefined;
  const record = recordOf(pin);
  const see = async () => {
    await backend.setOpen(id, !pin.open);
    await refresh();
    markPins(id);
    showPinFoot(id);
  };
  return {
    title: pin.label,
    groups: [
      [{ text: record ? texts.open : texts.createRecord, sign: record ? lookOf(record.id).sign : "plus", run: () => run(openPin(id)) },
        { text: record ? texts.changeRecord : texts.linkRecord, sign: "link", run: () => askRecordOf(id) }],
      [
        { text: texts.changePin, sign: "picture", run: () => changePin(id) },
        pin.lettering
          ? { text: texts.lettering.change, sign: "text", help: texts.lettering.changeHelp, run: () => startNaming(id) }
          : { text: texts.lettering.write, sign: "text", help: texts.lettering.writeHelp, run: () => run(writeName(id)) },
        { text: pin.open ? texts.hidePin : texts.showPin, sign: "eye", run: () => run(see()) },
      ],
      [...waysFrom({ pin: id }, [pin.x / PARTS, pin.y / PARTS]), { text: texts.roadFromHere, run: () => roads.choose(id) }],
      [{ text: texts.removePin, sign: "trash", deletes: true, run: () => run(removePin(id)) }],
    ],
  };
}

function groundMenu(view: MapView, at: Place): Menu {
  const [x, y] = at.map((n) => Math.round(n * PARTS));
  const in3d = isIn3d(view.id);
  const turn = async () => {
    setIn3d(view.id, !in3d);
    await saveMap();
    await refresh();
  };
  return {
    title: view.name,
    groups: [
      [{ text: texts.addPinHere, sign: "plus", run: () => askPinName(view, x, y) }],
      waysFrom({ at }, at),
      [{ text: in3d ? texts.show2d : texts.show3d, sign: "map", help: in3d ? texts.show2dHelp : texts.show3dHelp, run: () => run(turn()) }],
    ],
  };
}

const waysFrom = (from: Parameters<Measure["begin"]>[0], at: Place): Entry[] => [
  { text: texts.measureFromHere, run: () => measure.begin(from) },
  ...(party.isOffered ? [{ text: texts.movePartyHere, sign: "people", run: () => run(party.move(at)) } as const] : []),
];

// ---- records that are carried onto the map ---------------------------------------------

function placeOnMap(under: Element, records: Named[]): Letting | undefined {
  const view = shownView();
  if (!view || !map || mapIsBusy() || !under.closest("#map")) return undefined;
  const into = map;
  return {
    element: $("map-area"),
    text: texts.putPin(view.name),
    drop: ({ clientX, clientY }) => {
      // Several stand around the place, so that each can be seen.
      const far = records.length > 1 ? 14 + 5 * records.length : 0;
      const spots = records.map((_, i) => {
        const turn = (2 * Math.PI * i) / records.length;
        const spot = into.under({ clientX: clientX + far * Math.sin(turn), clientY: clientY - far * Math.cos(turn) });
        return spot ?? into.under({ clientX, clientY });
      });
      const isOn = (n: number) => n >= 0 && n <= 1;
      const middle = into.under({ clientX, clientY });
      if (!middle || !isOn(middle.u) || !isOn(middle.v)) return;
      const places = spots.map((spot) => [spot!.u, spot!.v].map((n) => Math.round(Math.min(1, Math.max(0, n)) * PARTS)) as Place);
      askPins(view, records, places);
    },
  };
}

/** Pins records to a map. One that has a pin there may only be meant to move it. */
function askPins(view: MapView, records: Named[], places: Place[]) {
  const pinned = new Map(view.pins.map((p) => [p.record, p]));
  const [first] = records;
  const known = pinned.get(first.id);
  if (records.length === 1 && known) {
    const dialog = $<HTMLDialogElement>("ask");
    const does = (work: () => Promise<void>) => () => {
      dialog.close();
      run(work());
    };
    const move = async () => {
      // The line under the map does not wait for its roads.
      await new Promise<void>((shown, failed) => movePin(known.id, ...places[0], shown).catch(failed));
      showNewPins([known.id]);
      offerUndo(texts.pinMoved(first.name), () => run(movePin(known.id, known.x, known.y)));
    };
    ask(texts.hasPin(first.name), "", [
      button(texts.movePinHere, does(move), "main"),
      button(texts.anotherPin, does(() => pinAll(view, records, places))),
      button(texts.cancel, () => dialog.close()),
    ]);
    return;
  }
  const fresh = records.flatMap((record, i) => (pinned.has(record.id) ? [] : [{ record, place: places[i] }]));
  if (!fresh.length) return showMapFoot(make("span", texts.allPinned(view.name)));
  run(pinAll(view, fresh.map((f) => f.record), fresh.map((f) => f.place)));
}

async function pinAll(view: MapView, records: Named[], places: Place[]) {
  const wanted = records.map((record, i) => ({ record: record.id, x: places[i][0], y: places[i][1] }));
  const pins = await backend.addPins(view.id, { records: [], links: [] }, wanted);
  await refresh();
  showNewPins(pins);
  const undo = async () => {
    for (const pin of pins) await backend.removePin(pin);
    await refresh();
    showMapFoot();
  };
  const what = records.length > 1 ? texts.records(records.length) : `“${records[0].name}”`;
  offerUndo(texts.pinPut(what, view.name), () => run(undo()));
}

function showNewPins(pins: string[]) {
  if (pins.length === 1) showPinFoot(pins[0]);
  markPins(...pins);
}

function changePin(pin: string) {
  const now = pinOf(pin);
  if (!now) return;
  const save = async (look: PinLook) => {
    await backend.changePin(pin, look);
    await refresh();
    markPins(pin);
    showPinFoot(pin);
  };
  askPinLook(now, (look) => run(save(look)));
}

function pinNote(note: string): HTMLElement {
  const shown = make("div", "", "pin-note");
  shown.append(...plainShown(note));
  return shown;
}

function showPinFoot(pin: string) {
  const isOpen = pinOf(pin)?.open ?? false;
  const change = async () => {
    await backend.setOpen(pin, !isOpen);
    await refresh();
    showPinFoot(pin);
  };
  const now = pinOf(pin);
  const record = now && recordOf(now);
  const linked = record
    ? [make("span", texts.pinLinkedTo), paint(leads(record.id, withIcon(button("", () => run(open(record.id)), "its-record"), lookOf(record.id).sign, record.name)), lookOf(record.id))]
    : [make("strong", labelOf(pin)), make("span", texts.notLinked)];
  showMapFoot(
    ...linked,
    ...(now ? [button(record ? texts.changeRecord : texts.linkRecord, () => askRecordOf(pin))] : []),
    ...(now?.note ? [pinNote(now.note)] : []),
    ...(now ? [button(texts.changePin, () => changePin(pin), "main")] : []),
    button(isOpen ? texts.hidePin : texts.showPin, () => run(change())),
    button(texts.roadFromHere, () => roads.choose(pin)),
    button(texts.measureFromHere, () => measure.begin({ pin })),
    withIcon(button("", () => run(removePin(pin)), "remove"), "trash", texts.removePin),
  );
}

/** The record that a pin shows. It may have been deleted. */
const recordOf = (pin: MapView["pins"][number]) => overview.records.find((r) => r.id === pin.record);

/** Lets the user choose which record a pin shows. */
function askRecordOf(pin: string) {
  const now = pinOf(pin);
  if (!now) return;
  const before = recordOf(now)?.id;
  const connect = async (to: string) => {
    if (to === before) return;
    await linkPin(pin, to);
    const name = overview.records.find((r) => r.id === to)?.name ?? "";
    offerUndo(texts.pinLinked(name), () => run(linkPin(pin, before ?? null)));
  };
  const picker = recordPicker(texts.addRecordTo, [], connect, {
    records: () => overview.records,
    change: (work) => run(work()),
  });
  const submit = picker.querySelector("button")!;
  submit.textContent = texts.linkPin;
  submit.className = "main";
  picker.append(button(texts.cancel, () => $<HTMLDialogElement>("ask").close()));
  ask(texts.recordOfPin(now.label), texts.recordOfPinText, [picker]);
  picker.querySelector("input")!.focus();
}

/** Links a pin and opens its record, or lets it stand alone again. */
async function linkPin(pin: string, to: string | null) {
  await backend.connectPin(pin, to);
  if (!to) {
    if (openPage) await open(openPage);
    else await refresh();
    markPins(pin);
    return showPinFoot(pin);
  }
  // It stays this pin, also if the record has others.
  clickedPin = pin;
  try {
    await open(to);
    sayLinked(pin);
  } finally {
    clickedPin = undefined;
  }
}

/** The line under the map follows by itself only if another page was opened. */
const sayLinked = (pin: string) => marked.includes(pin) && !icons && showPinFoot(pin);

async function openPin(pin: string) {
  if (icons) return icons.click(pin);
  clickedPin = pin;
  markPins(pin);
  showPinFoot(pin);
  try {
    await follow(pin, await backend.openPin(pin));
  } finally {
    clickedPin = undefined;
  }
}

async function follow(pin: string, opens: Opens) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = labelOf(pin);
  if (opens === "nothing") {
    const create = async () => {
      dialog.close();
      await open(await backend.createRecordForPin(pin));
    };
    ask(texts.noRecord(name), texts.noRecordText, [
      button(texts.createRecord, () => run(create()), "main"),
      button(texts.linkRecord, () => askRecordOf(pin)),
      button(texts.cancel, () => dialog.close()),
    ]);
  } else if ("record" in opens) {
    const before = pinOf(pin)?.record;
    await open(opens.record);
    if (!before) sayLinked(pin);
  } else {
    const connect = async (record: string) => {
      dialog.close();
      await linkPin(pin, record);
    };
    const options = await recordChoices(opens.choose, (record) => run(connect(record)));
    ask(texts.whichRecord(name), "", [...options, button(texts.cancel, () => dialog.close())]);
  }
}

async function removePin(pin: string) {
  const name = labelOf(pin);
  await backend.removePin(pin);
  await refresh();
  const undo = async () => {
    await backend.bringBack(pin);
    await refresh();
    showMapFoot();
  };
  showMapFoot(make("span", texts.pinRemoved(name)), button(texts.undo, () => run(takingBack(undo))));
  markPins();
}

function askPinName(view: MapView, x: number, y: number) {
  const dialog = $<HTMLDialogElement>("ask");
  const add = async (title: string) => {
    dialog.close();
    const { pin, opens } = await backend.addPin(view.id, title, x, y);
    await refresh();
    if (icons) return icons.click(pin);
    markPins(pin);
    // Without a record it stays a pin; only a click asks to create one.
    if (opens !== "nothing") await follow(pin, opens);
  };
  const { form, input } = nameForm(texts.pinName, texts.add, (name) => run(add(name)));
  form.append(button(texts.cancel, () => dialog.close()));
  ask(texts.pinName, texts.pinHelp, [form]);
  input.focus();
}

function askMap() {
  const dialog = $<HTMLDialogElement>("ask");
  const file = make("input");
  file.type = "file";
  file.accept = "image/png,image/jpeg,image/webp";
  file.setAttribute("aria-label", texts.noMap);
  const message = make("p", "", "message");
  const add = async (name: string) => {
    const image = file.files?.[0];
    if (!image) {
      message.textContent = texts.noMap;
      return;
    }
    chosenMap = await backend.addMap(name, await image.arrayBuffer());
    if (setting("newMaps") === "3d") setIn3d(chosenMap, true);
    dialog.close();
    await refresh();
  };
  const { form, input } = nameForm(texts.mapName, texts.add, (name) =>
    void add(name).catch((error) => (message.textContent = String(error))),
  );
  file.onchange = () => {
    if (!input.value) input.value = file.files?.[0]?.name.replace(/\.[^.]*$/, "") ?? "";
  };
  form.append(button(texts.cancel, () => dialog.close()));
  ask(texts.addMap, texts.noMap, [file, form, message, button(texts.addMaps, askMapsFile)]);
}

// ---- choosing between two versions ----------------------------------------------------

function showChoice(question: Question) {
  const dialog = $<HTMLDialogElement>("choice");
  const date = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short" });
  const option = (choice: Choice, title: string, text: string) => {
    const choose = async () => {
      await saveAll();
      await backend.answer(choice);
      dialog.close();
    };
    const element = button("", () => run(choose()), "option");
    element.dataset.choice = choice;
    element.append(make("strong", title), make("span", text));
    return element;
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
  dialog.replaceChildren(
    make("h2", texts.choiceTitle),
    make("p", texts.choiceText),
    ...(both.length ? [make("p", `${texts.changedOnBoth} ${both.join("; ")}`, "both")] : []),
    option("merge", texts.merge, texts.mergeText),
    side("this"),
    side("other"),
    button(texts.later, () => dialog.close()),
  );
  if (!dialog.open) dialog.showModal();
}

// ---- starting ---------------------------------------------------------------------------

function setUp() {
  steps = new Steps(seenNow, isStill, step);
  $("steps").append(...steps.buttons);
  listenForSteps((by) => ($("players").hidden ? step(by) : stepInPlayerView(by)));
  navigation = new Navigation({
    openRecord: (id) => run(open(id)),
    leaves: (folder) => steps.changeFolder(folder),
    change: (work) =>
      run(
        (async () => {
          await work();
          await saveAll();
          // Its categories may have changed their names.
          if (openPage) await open(openPage);
          else await refresh();
        })(),
      ),
    newRecord: (name, category) => run(backend.addRecord(name, null, category).then(open)),
    deleteRecord,
    recordMenu: menuOf,
    deleteRecords,
    print: (what) => print(printedOfAll(what)),
    campaigns: () => worlds.find((w) => w.id === worldHere())?.campaigns ?? [],
    enter: (id) => run(enter(id)),
    play: (campaign) => run(play(campaign)),
    newCampaign: addCampaign,
    addCampaign: askCampaignFile,
    renameCampaign: (id, name) => run(backend.renameCampaign(id, name).then(readWorlds).then(refresh)),
    deleteCampaign: (campaign) =>
      run(
        askToDelete(
          campaign,
          worlds.find((w) => w.id === worldHere()),
          () => $<HTMLDialogElement>("ask").close(),
        ),
      ),
  });
  $("new-template").setAttribute("aria-label", texts.template);
  const input = $<HTMLInputElement>("search");
  input.placeholder = texts.search;
  input.setAttribute("aria-label", texts.search);
  for (const [id, sign, text] of [
    ["sync", "sync", texts.sync],
    ["add-record", "plus", texts.add],
    ["player-view", "eye", texts.playerView],
  ] as [string, Sign, string][]) {
    withIcon($(id), sign, text);
  }
  // Shown as a sign alone.
  $("sync").title = texts.sync;
  $("add-record").title = texts.add;
  setUpPanel(
    () => run(closePage()),
    () => {
      map?.cover(covered());
      const pin = openPage && pinOfRecord(openPage);
      if (pin && pin.map === shownView()?.id) map?.reveal(pin.pin.id, false);
    },
  );
  window.addEventListener("resize", () => map?.cover(covered()));
  setUpListEdge();
  roads = new Roads($<HTMLButtonElement>("add-road"), {
    view: shownView,
    map: () => map,
    foot: showMapFoot,
    refresh: () => saveMap().then(() => refresh()),
    mark: markPins,
    begin: closeTools,
    run,
  });
  journey = new Journey($("journey"), {
    view: shownView,
    map: () => map,
    overview: () => overview,
    foot: showMapFoot,
    refresh: async () => {
      await saveMap();
      if (openPage) await open(openPage);
      else await refresh();
    },
    begin: closeTools,
    open: (id) => run(open(id)),
    openSessions: () => run(showSessions()),
    run,
  });
  measure = new Measure($("measure"), $("measured"), {
    view: shownView,
    map: () => map,
    refresh: () => saveMap().then(() => refresh()),
    begin: closeTools,
    moveParty: () => (party.isOffered ? (to, text, days, arrival) => party.move(to, text, days, arrival) : undefined),
    run,
  });
  party = new Party($("party"), {
    view: shownView,
    map: () => map,
    inCampaign: () => !!overview?.campaign,
    foot: showMapFoot,
    refresh: () => saveMap().then(() => refresh()),
    begin: closeTools,
    measure: () => measure.begin({ party: true }),
    picked: () => measure.pickParty(),
    today: () => today.text,
    run,
  });
  today = new TodayBox($("today"), $("small-today"), {
    overview: () => overview,
    world: () => worldHere()!,
    open: openRecord,
    refresh,
    run,
  });
  network = new Network({
    overview: () => overview,
    openRecord: (id) => run(open(id)),
    menu: (id, at) => {
      const record = recordWith(id);
      if (record) openMenu(at, menuOf(record));
    },
    changed: () => {
      showToolsNow();
      map?.cover(covered());
    },
  });
  second = new Second({
    overview: () => overview,
    openPage: () => openPage,
    write: open,
    changed: () => {
      const beside = $("read-beside");
      beside.setAttribute("aria-pressed", String(second.isOpen));
      beside.title = second.isOpen ? texts.closeSecond : texts.readBeside;
      beside.setAttribute("aria-label", beside.title);
      if (second.isOpen) network.close();
      map?.cover(covered());
    },
    onError: showError,
  });
  $("read-beside").append(icon("columns"));
  $("read-beside").title = texts.readBeside;
  $("read-beside").setAttribute("aria-label", texts.readBeside);
  $("read-beside").onclick = () => (second.isOpen ? second.close() : second.choose());
  setUpBeside((id) => {
    if (document.querySelector("dialog[open]")) return;
    // With nothing to stand beside, it opens as usual.
    if ($("panel").hidden || tracker) run(open(id));
    else second.show(id);
  });
  $("add-map").textContent = texts.addMap;
  $("new-name").setAttribute("aria-label", texts.newRecord);
  $("world").onclick = showWorlds;
  setUpTools({
    notes: openNotes,
    timeline: () => run(showTimeline()),
    network: () => {
      if (network.isOpen) return network.close();
      second.close();
      run(network.open());
    },
    templates: () => run(showTemplates()),
    sessions: () => run(showSessions()),
    knowledge: () => run(showKnowledge()),
    combats: () => run(showCombats()),
    "for-the-world": () => run(showProposals()),
    similar: () => run(showSimilar()),
    replace: () => run(openReplace()),
    gaps: () => run(showGaps()),
    contradictions: () => run(showContradictions()),
    random: () => run(showRandom()),
    trash: () => run(showTrash()),
  });
  $("player-view").title = texts.playerViewHelp;
  $("player-view").onclick = () => {
    // It has a name that may be secret.
    dropUndo();
    run(saveAll().then(() => showPlayerView({ name: overview.name, inCampaign: !!overview.campaign, players: playersOf(overview) }, showError, afterPlayerView)));
  };
  document.addEventListener("keydown", (event) => {
    if (!event.shiftKey || !(event.ctrlKey || event.metaKey) || event.code !== "KeyH") return;
    event.preventDefault();
    if (!document.querySelector("dialog[open]") && $("players").hidden && place) run(openReplace());
  });
  document.addEventListener("keydown", (event) => {
    if (!event.shiftKey || !(event.ctrlKey || event.metaKey) || event.code !== "KeyN") return;
    event.preventDefault();
    const busy = document.querySelector("dialog[open]") || !$("players").hidden || !place;
    if (!busy) openNotes();
  });
  document.addEventListener("keydown", (event) => {
    if (event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey) || event.code !== "KeyK") return;
    event.preventDefault();
    if (document.querySelector("dialog[open]") || !place) return;
    const field = $("players").hidden ? input : $("players").querySelector("input");
    field?.focus();
    field?.select();
  });
  // Without this the system would print the window as it is.
  document.addEventListener("keydown", (event) => {
    if (event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey) || event.code !== "KeyP") return;
    event.preventDefault();
    if (document.querySelector("dialog[open]") || !$("players").hidden || !place) return;
    const what = printedNow();
    if (what) return print(what);
    ask(texts.printing.title, texts.printing.nothingOpen, [button(texts.close, () => $<HTMLDialogElement>("ask").close())]);
  });
  setUpMapBar(closeEditing);
  dropDown($("maps"), mapEntries);
  $("maps").title = texts.chooseMap;
  dropDown(withIcon($("layers"), "list", texts.layers), layerEntries);
  $("layers").title = texts.layersHelp;
  $("map-3d").setAttribute("aria-label", texts.dimensions);
  pinFilter.button.id = "pin-filter";
  $("pin-filter").replaceWith(pinFilter.button);
  let timer: number | undefined;
  input.title = texts.searchHelp;
  withKeys(input, KEYS.search);
  chooseByKeys(input, () => $("page"), () => searched === input.value, () => {
    clearTimeout(timer);
    if (searched === input.value && $("page").querySelector(":is(.results, .commands)")) return Promise.resolve();
    return search(input.value).catch(showError);
  });
  input.oninput = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => run(search(input.value)), 150);
  };
  const linked = (target: Element) => recordWith(place && linkedRecord(target));
  setUpPlayers({
    records: () => overview.records.filter((r) => !overview.campaign?.sessions.some((s) => s.record === r.id)),
    added: () => run(refresh()),
    onError: showError,
  });
  setUpMenus((target) => {
    const record = linked(target);
    return record && menuOf(record);
  });
  setUpCarrying({
    linked: (target) => {
      // A link in a text is marked and moved with the text.
      const record = target.closest("[contenteditable]") ? undefined : linked(target);
      return record && { records: [record] };
    },
    placeAt: (under, cargo, both) => navigation.placeAt(under, cargo, both) ?? placeOnMap(under, cargo.records),
    rest: (on) => navigation.rest(on),
    lists: () => [$("records")],
  });
  setUpTips();
  setUpPreviews(() => overview, showError);
  setUpRecent(input, () => ({ place, records: overview?.records ?? [], openPage }), openRecord);
  setUpShortcuts();
  setUpTakingBack(takeBack);
  setUpResetCamera();
  setUpFocus(closeTools);
  setUpOptions({
    drive: openDrive,
    backups: () => run(backups()),
    files: () => run(saveAll().then(saveAsFiles)),
    updates: () => run(lookForUpdates()),
    shortcuts: showShortcuts,
  }, () => overview?.categories ?? []);
  setUpHelp({ updates: () => run(lookForUpdates()), about: () => run(showAbout()), run });
  setUpAppearance(showError);
  onSetting("distances", () => measure.show());
  $("sync").onclick = () => run(saveAll().then(() => backend.syncNow()));
  $("drive").onclick = openDrive;
  $("add-map").onclick = askMap;
  $("new-record").onsubmit = (event) => {
    event.preventDefault();
    const field = $<HTMLInputElement>("new-name");
    const name = field.value.trim();
    if (!name) return;
    field.value = "";
    const template = $<HTMLSelectElement>("new-template").value || null;
    run(backend.addRecord(name, template, navigation.newRecordsGoTo).then(open));
  };
  document.addEventListener("input", () => (lastInput = Date.now()), true);
}

const saveAll = async () => void (await Promise.all([...editors.map((editor) => editor.save()), ...kept, tracker?.save(), table?.save(), saveMap()]));

async function start() {
  const now = await backend.start();
  ({ google: account, sync } = now);
  await updateFirst(now.version);
  setUp();
  // One after the other, so that an earlier state never replaces a later one.
  let last = Promise.resolve();
  await backend.onSync((state) => {
    last = last.then(() => onSync(state)).catch(showError);
  });
  await backend.onClosing(saveAll);
  // What happened before anybody listened.
  ({ sync } = await backend.start());
  showStatus();
  await findWorlds();
  if (sync.question) showChoice(sync.question);
  if (now.recovered) showRecovered(now.recovered);
  else if (!sync.question && worlds.length && setting("start") === "worlds") showWorlds();
  // Not awaited: it waits for what is asked here.
  run(newsAfterUpdate(now.version, worlds.length > 0));
  return now.self_test;
}

export const state = () => ({ worlds, overview, editors, map, coast, political, sync, page: openPage, network, environment, second });

// A file that is dropped beside the place for it would open instead of the application.
for (const type of ["dragover", "drop"] as const) {
  window.addEventListener(type, (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
}

// Not awaited at the top level: the self-test imports this module, and would wait
// for it for ever in Chromium (WebView2 on Windows). WebKit does not mind.
void start()
  .then(async (selfTest) => {
    if (selfTest) await (await import("./self-test")).run();
  })
  .catch(showError);
