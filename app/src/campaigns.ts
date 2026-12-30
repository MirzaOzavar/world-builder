// Campaigns: making one, its sessions, and what it makes part of its world.
import { backend, type Mode, type Named, type Overview, type Page, type Progress, type Proposal, type World } from "./backend";
import { $, ask, askName, bin, button, labelled, make } from "./dom";
import { recordPicker, type FieldsOptions } from "./fields";
import { lookOf, paint } from "./look";
import { plainText } from "./history";
import { followWorld } from "./marks";
import { Reading } from "./reading";
import { texts } from "./texts";

// ---- a new campaign ------------------------------------------------------------

/** Asks for the name, the world if there are several, and the mode, which has
 * no answer beforehand because it is a choice for good. */
export function newCampaign(worlds: World[], world: string | undefined, made: (id: Promise<string>) => void) {
  const dialog = $<HTMLDialogElement>("ask");
  const name = make("input");
  const base = make("select");
  base.append(...worlds.map((w) => new Option(w.name, w.id, false, w.id === world)));
  const modes = make("fieldset");
  modes.append(make("legend", texts.campaignMode));
  for (const mode of Object.keys(texts.modes) as Mode[]) {
    const choice = make("input");
    choice.type = "radio";
    choice.name = "mode";
    choice.value = mode;
    const label = make("label", "", "choice");
    const what = make("span", texts.modes[mode]);
    what.append(make("small", texts.modeTexts[mode]));
    label.append(choice, what);
    modes.append(label);
  }
  modes.append(make("p", texts.modeStays));
  const message = make("p", "", "message");
  const form = make("form");
  form.append(
    labelled(texts.campaignName, name),
    ...(worlds.length > 1 ? [labelled(texts.campaignWorld, base)] : []),
    modes,
    message,
    make("button", texts.createCampaign, "main"),
    button(texts.cancel, () => dialog.close()),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const mode = form.querySelector<HTMLInputElement>("input[name=mode]:checked")?.value as Mode | undefined;
    if (!name.value.trim()) return name.focus();
    if (!mode) {
      message.textContent = texts.chooseMode;
      return;
    }
    dialog.close();
    made(backend.createCampaign(base.value, name.value, mode));
  };
  ask(texts.newCampaign, texts.campaignText, [form]);
  name.focus();
}

// ---- what stands under the name of a page ----------------------------------------

export function standingLine(page: Page, overview: Overview, options: FieldsOptions): HTMLElement[] {
  const line = make("p", "", "standing");
  if (page.standing === "not_yet" && overview.campaign) line.append(texts.notYetHere);
  else if (page.standing === "differs") {
    const follow = () => followWorld(page.name, async () => page.id, options.change);
    line.append(texts.nameDiffers, button(texts.follow, follow));
  } else if (page.standing) line.append(texts.standing[page.standing]);
  line.append(...page.roles.map((role) => make("span", role, "chip")));
  return line.childNodes.length ? [line] : [];
}

// ---- sessions ----------------------------------------------------------------------

export function sessionsPage(
  overview: Overview,
  open: (record: string) => void,
  run: (work: Promise<unknown>) => void,
  remove: (session: Named) => void,
): HTMLElement[] {
  const sessions = overview.campaign?.sessions ?? [];
  const list = make("ul", "", "results");
  for (const session of sessions) {
    const entry = button("", () => open(session.record));
    const state = [texts.progress[session.progress], session.played_on && day(session.played_on)];
    entry.append(
      make("strong", `${texts.session(session.number)}: ${session.name}`),
      make("span", state.filter(Boolean).join(", ")),
    );
    const item = make("li");
    item.append(entry, bin(texts.deleteThis(session.name), () => remove({ id: session.record, name: session.name })));
    list.append(item);
  }
  const add = button(
    texts.newSession,
    () =>
      askName(texts.newSessionName, texts.add, "", (name) => run(backend.addSession(name).then(open))),
    "main",
  );
  return [make("h1", texts.sessions), ...(sessions.length ? [] : [make("p", texts.noSessions)]), add, list];
}

const day = (date: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00Z`));

/** The number, day and state of the session whose page is open. */
export function sessionLine(page: Page, options: FieldsOptions, play: () => void): HTMLElement[] {
  const { session } = page;
  if (!session) return [];
  const played = make("input");
  played.type = "date";
  played.value = session.played_on ?? "";
  const state = make("select");
  state.id = "session-state";
  const states = Object.entries(texts.progress) as [Progress, string][];
  state.append(...states.map(([value, text]) => new Option(text, value, false, value === session.progress)));
  const save = () =>
    options.change(() => backend.saveSession(session.id, played.value || null, state.value as Progress));
  played.onchange = save;
  state.onchange = save;
  const line = make("div", "", "session");
  line.append(
    make("strong", texts.session(session.number)),
    labelled(texts.playedOn, played),
    labelled(texts.sessionState, state),
    button(texts.planSession, play),
  );
  return [line];
}

const reading = new Reading();
/** Whose panel is shown, so that it keeps its place. */
let beside: string | undefined;
let showsMap = false;
let turn = (_toMap: boolean) => {};
/** Shows the map beside an open session, in the place of what is linked to it. */
export const showMapBeside = () => turn(true);

/** Shows what is linked to an open session in the place of the map. */
export async function showCast(page: Page | undefined, options: FieldsOptions | undefined) {
  const panel = $("cast");
  const back = $("show-cast");
  const link = options?.overview().campaign?.session_link;
  if (!page?.session || !options || !link) {
    panel.hidden = back.hidden = true;
    beside = undefined;
    turn = () => {};
    reading.close();
    panel.replaceChildren();
    return;
  }
  const same = beside === page.id;
  const top = same ? panel.scrollTop : 0;
  if (!same) showsMap = false;
  beside = page.id;
  const linked = [...new Set(page.links.map((l) => l.record))];
  const pages = await Promise.all(linked.map((id) => backend.page(id)));
  if (beside !== page.id) return;
  reading.close();
  const picker = recordPicker(
    texts.addToSession,
    [page.id, ...linked],
    (to) => backend.addLink(page.id, link, false, to),
    options,
  );
  const cards = pages.map((one) => {
    const card = paint(make("section", "", "card"), lookOf(one.id));
    const name = make("h3");
    name.append(button(one.name, () => options.openRecord(one.id)));
    // That it is linked to this session needs no saying.
    const others = { ...one, links: one.links.filter((l) => l.record !== page.id) };
    card.append(name, ...reading.show(others, options.overview(), options.openRecord));
    return card;
  });
  fillBeside(texts.inThisSession, texts.showCast, [picker, ...(cards.length ? cards : [make("p", texts.inThisSessionText)])]);
  panel.scrollTop = top;
}

/** Shows what belongs to a session beside its plan, unless the user wants the map there.
 * What is shown already stays as it is. */
export function showBeside(session: string, content: HTMLElement[]) {
  const key = `plan of ${session}`;
  if (beside !== key) showsMap = false;
  else if (content.every((part) => $("cast").contains(part))) return;
  beside = key;
  reading.close();
  fillBeside(texts.whatHappened, texts.showLines, content);
}

function fillBeside(title: string, showAgain: string, content: HTMLElement[]) {
  const panel = $("cast");
  const back = $("show-cast");
  const head = make("div", "", "head");
  head.append(make("h2", title), button(texts.showMap, () => turn(true)));
  panel.replaceChildren(head, ...content);
  back.textContent = showAgain;
  turn = (toMap) => {
    showsMap = toMap;
    panel.hidden = toMap;
    back.hidden = !toMap;
  };
  back.onclick = () => turn(false);
  turn(showsMap);
}

// ---- approval ------------------------------------------------------------------------

/** Runs a change, then draws this page anew. */
type Change = (work: () => Promise<unknown>) => void;

export async function proposalsPage(
  overview: Overview,
  open: (record: string) => void,
  change: Change,
): Promise<HTMLElement[]> {
  const proposals = await backend.proposals();
  const title = make("h1", texts.forTheWorld);
  if (!proposals.length) return [title, make("p", texts.nothingForTheWorld)];
  const boxes = new Map<Proposal, HTMLInputElement>();
  const others = make("div", "", "others");
  const approve = button(
    texts.makePart(0),
    () => {
      const seals = chosen().map((p) => p.seal);
      const keep = [...others.querySelectorAll<HTMLInputElement>("input:checked")].map((box) => box.value);
      change(() => backend.approve(seals, keep));
    },
    "main",
  );
  approve.id = "approve";
  const chosen = () => proposals.filter((p) => boxes.get(p)!.checked);
  const adapt = () => {
    const now = chosen();
    approve.disabled = !now.length;
    approve.textContent = texts.makePart(now.length);
    all.checked = now.length === proposals.length;
    const kept = new Set([...others.querySelectorAll<HTMLInputElement>("input:checked")].map((box) => box.value));
    const touched = new Map(now.flatMap((p) => p.also_changes).map((c) => [c.id, c.name]));
    others.replaceChildren(
      ...(touched.size ? [make("p", texts.otherCampaigns)] : []),
      ...[...touched].map(([id, name]) => {
        const box = tick(kept.has(id));
        box.value = id;
        return line(box, name);
      }),
    );
  };
  const all = tick(false);
  all.onchange = () => {
    boxes.forEach((box) => (box.checked = all.checked));
    adapt();
  };
  const list = make("ul", "", "proposals");
  for (const proposal of proposals) {
    const box = tick(false);
    box.onchange = adapt;
    boxes.set(proposal, box);
    const item = make("li");
    const { record, kind, title, before, after } = proposal;
    const what = title && title !== record.name ? title : texts.kinds[kind];
    const head = line(box, record.name);
    head.append(make("small", `${texts.changes[proposal.change]}: ${what}`));
    const body = make("div");
    if (before) body.append(make("del", plainText(before)));
    if (after) body.append(make("ins", plainText(after)));
    if (proposal.world_changed_since) body.append(make("p", texts.worldMovedOn, "message"));
    item.append(head, body);
    if (proposal.change !== "remove") item.append(button(texts.openPage, () => open(record.id)));
    list.append(item);
  }
  adapt();
  const about = make("p", texts.forTheWorldText(overview.campaign?.world.name ?? ""));
  return [title, about, line(all, texts.chooseAll), list, others, approve];
}

function tick(checked: boolean): HTMLInputElement {
  const box = make("input");
  box.type = "checkbox";
  box.checked = checked;
  return box;
}

function line(box: HTMLInputElement, text: string): HTMLLabelElement {
  const label = make("label", "", "choice");
  label.append(box, make("span", text));
  return label;
}
