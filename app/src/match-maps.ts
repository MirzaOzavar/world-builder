// The window that makes a map the same in a campaign and in its world. It shows the map
// as it is beside what it will be, and nothing is changed before the user says so.
import { backend, type MapPartner, type MapView, type Matched, type MatchPart } from "./backend";
import { Coast, drawBridges } from "./coast-map";
import { $, ask, button, labelled, make } from "./dom";
import { groundOf } from "./ground";
import { toFile, type Relief } from "./heights";
import { icon } from "./look";
import type { MapScreen } from "./map";
import { flatOr3d } from "./map-bar";
import "./match-maps.css";
import { Political } from "./political";
import { isClean, isIn3d, keepQuality, load3d, politicalOf, showScreen } from "./screens";
import { texts } from "./texts";

const words = texts.matching;
const PARTS = Object.keys(words.parts) as MatchPart[];
/** What is told about a change only as a number. */
const COUNTED = ["roads", "pins", "political"] as const;

type Asked = {
  /** The map that is open. */
  map: MapView;
  world: string;
  /** The campaign that is open, if it is not the world. */
  campaign: string | undefined;
  /** The maps are the same now. */
  done: (said: string) => void;
};

// ---- one of the two pictures -------------------------------------------------------------

/** From here the far corners are seen in 3D as well, in percent. */
const WHOLE_3D = 82;

/** A map that is only looked at. */
class Pane {
  readonly element = make("div", "", "pane");
  map: MapScreen | undefined;
  private readonly note = make("p");
  private turn = 0;
  private shown = "";

  constructor(private readonly failed3d: () => void) {
    this.note.setAttribute("role", "status");
    this.element.append(this.note);
  }

  /** Draws it, unless it is there already. It keeps what was looked at. */
  async draw(view: MapView, in3d: boolean, clean: boolean, political: string | undefined) {
    const key = JSON.stringify([view, in3d, clean, political]);
    if (key === this.shown) return;
    const mine = ++this.turn;
    const isLate = () => mine !== this.turn;
    this.shown = key;
    this.note.textContent = in3d ? texts.building3d : words.drawing;
    if (in3d) await load3d();
    const coast = clean ? await Coast.open(view, { onError: () => {} }) : undefined;
    // What is on its canvas stays.
    coast?.close();
    if (isLate()) return;
    const before = this.map?.viewNow();
    this.map?.close();
    this.element.querySelector(".drawing")?.remove();
    const area = make("div", "", "drawing");
    this.element.prepend(area);
    const map = (this.map = showScreen(area, view, in3d, { clean: coast, openPin: () => {}, failed: this.failed3d }));
    await map.ready;
    if (isLate()) return;
    map.pave(view.roads);
    if (view.roads.length) await drawBridges(map, view);
    const colors = coast && view.political.find((p) => p.id === political);
    if (colors) {
      const painted = await Political.open(colors, coast, { onError: () => {} });
      painted.close();
      if (!isLate()) map.lay(painted);
    }
    if (isLate()) return;
    if (!before || !map.showView(before)) map.zoomTo(in3d ? WHOLE_3D : 100);
    this.note.textContent = "";
  }

  close() {
    this.turn++;
    this.shown = "";
    this.map?.close();
    this.map = undefined;
  }
}

/** While one of the two is moved, the other one shows the same place. */
function moveTogether(panes: Pane[]): () => void {
  let leader: Pane | undefined;
  let last = "";
  let frame = 0;
  for (const pane of panes) {
    for (const kind of ["pointerenter", "pointerdown", "wheel", "focusin"]) {
      pane.element.addEventListener(kind, () => (leader = pane), { passive: true });
    }
  }
  const look = () => {
    frame = requestAnimationFrame(look);
    const view = leader?.map?.viewNow();
    const now = JSON.stringify(view);
    if (!view || now === last) return;
    last = now;
    for (const pane of panes) if (pane !== leader) pane.map?.showView(view);
  };
  look();
  return () => cancelAnimationFrame(frame);
}

// ---- what differs ------------------------------------------------------------------------

/** Heights are kept in steps, so an estimate and its file are not quite the same. */
const STEP = 1 / 3000;
const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((n, i) => n === b[i]);

/** The heights and forests of two maps, which are in one file each. */
class Grounds {
  private constructor(readonly to: Relief, readonly from: Relief) {}

  static async of(to: MapView, from: MapView): Promise<Grounds> {
    // One after the other, because an estimate serves both.
    const ground = await groundOf(to);
    return new Grounds(ground, await groundOf(from));
  }

  /** Heights of one map and forests of another only fit if both have as many points. */
  get fit() {
    return this.to.width === this.from.width && this.to.height === this.from.height;
  }
  get heights() {
    const { to, from } = this;
    return !this.fit || to.strength !== from.strength || to.heights.some((h, i) => Math.abs(h - from.heights[i]) > STEP);
  }
  get forests() {
    const { to, from } = this;
    return !this.fit || !sameBytes(to.forest, from.forest) || !sameBytes(to.trees, from.trees);
  }
  /** The map with only the forests of the other one, or with all but these. */
  mixed(only: "heights" | "forests"): Relief {
    const [land, woods] = only === "heights" ? [this.from, this.to] : [this.to, this.from];
    return { ...land, forest: woods.forest, trees: woods.trees };
  }
}

/** Which parts of two maps are not the same, from what taking over everything does. */
function differing({ before, from, counts }: Matched, grounds: Grounds | undefined): MatchPart[] {
  const other = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const does: Record<MatchPart, boolean> = {
    picture: before.image !== from.image || other(before.size, from.size),
    heights: !!grounds?.heights,
    forests: !!grounds?.forests,
    water: before.coast !== from.coast,
    roads: !!counts.roads,
    pins: !!counts.pins || before.pin_size !== from.pin_size,
    political: !!counts.political,
    looks: other(before.styles, from.styles) || before.painted !== from.painted,
  };
  return PARTS.filter((part) => does[part]);
}

// ---- the window ----------------------------------------------------------------------------

const choice = (type: "radio" | "checkbox", text: string, more: string, change: () => void) => {
  const box = make("input");
  Object.assign(box, { type, name: type === "radio" ? "direction" : "", onchange: change });
  const label = make("label", "", "choice");
  const what = make("span", text);
  const small = make("small", more);
  what.append(small);
  label.append(box, what);
  return { box, label, small };
};

const has = ({ maps }: MapPartner, map: string) => maps.some((m) => m.id === map);

export async function askMatching({ map: open, world, campaign, done }: Asked) {
  const partners = (await backend.mapPartners()).filter((p) => p.maps.length);
  if (!partners.length) return ask(words.title, words.nobody, [button(texts.close, () => $<HTMLDialogElement>("ask").close())]);
  const dialog = $<HTMLDialogElement>("match");
  let partner: MapPartner = partners.find((p) => has(p, open.id)) ?? partners[0];
  let map = has(partner, open.id) ? open.id : partner.maps[0].id;
  // Who works on a map in a campaign wants it in the world, and the other way round.
  let toWorld = !!campaign;
  let in3d = isIn3d(map);
  /** Counts what was asked for, so that a slow answer does not replace a later one. */
  let turn = 0;
  let grounds: Grounds | undefined;
  let now: Matched | undefined;
  let chosen = new Set<MatchPart>();
  let offered: MatchPart[] = [];
  /** What the preview was made for. */
  let asked: { which: MatchPart[]; mixed?: string } = { which: PARTS };
  const mixes = new Map<string, Promise<string>>();

  const message = make("p", "", "message");
  const act = button(words.act, () => void apply(), "main");
  act.id = "match-now";
  const fail = (error: unknown) => {
    message.textContent = String(error instanceof Error ? error.message : error);
    act.disabled = true;
  };
  const run = (work: Promise<unknown>) => void work.catch(fail);

  const flat = () => {
    in3d = false;
    showDimensions();
    run(draw());
  };
  const [old, next] = [new Pane(flat), new Pane(flat)];
  next.element.classList.add("new");

  // ---- what the user chooses
  const campaigns = make("select");
  campaigns.append(...partners.map((p) => new Option(p.name, p.id)));
  campaigns.value = partner.id;
  campaigns.onchange = () => {
    partner = partners.find((p) => p.id === campaigns.value)!;
    if (!has(partner, map)) map = partner.maps[0].id;
    fillMaps();
    run(begin());
  };
  const maps = make("select");
  maps.id = "match-map";
  const fillMaps = () => {
    maps.replaceChildren(...partner.maps.map(({ id, name }) => new Option(name, id, false, id === map)));
    nameWays();
  };
  maps.onchange = () => {
    map = maps.value;
    in3d = isIn3d(map);
    showDimensions();
    run(begin());
  };
  const ways = make("fieldset");
  const go = (to: boolean) => () => {
    toWorld = to;
    run(begin());
  };
  const [intoWorld, intoCampaign] = [choice("radio", words.toWorld, "", go(true)), choice("radio", words.toCampaign, "", go(false))];
  intoWorld.box.value = "world";
  intoCampaign.box.value = "campaign";
  intoWorld.box.checked = toWorld;
  intoCampaign.box.checked = !toWorld;
  const nameWays = () => {
    intoWorld.small.textContent = words.changes(world, partner.name);
    intoCampaign.small.textContent = words.changes(partner.name, world);
  };
  ways.append(make("legend", words.which), intoWorld.label, intoCampaign.label);
  const parts = make("fieldset");
  const notes = make("div", "", "notes");
  const wishes = make("div", "", "wishes");
  wishes.append(
    ...(partners.length > 1 ? [labelled(words.campaign, campaigns)] : []),
    labelled(words.map, maps),
    ways,
    parts,
    notes,
  );

  // ---- the two pictures
  const dimensions = make("div", "", "dimensions");
  dimensions.setAttribute("role", "group");
  dimensions.setAttribute("aria-label", texts.dimensions);
  const showDimensions = () =>
    dimensions.replaceChildren(
      ...flatOr3d(in3d, (to) => {
        in3d = to;
        showDimensions();
        run(draw());
      }),
    );
  const head = make("div", "", "head");
  const arrow = make("i");
  arrow.append(icon("back"));
  head.append(make("h3", words.after), dimensions);
  const pictures = make("div", "", "pictures");
  pictures.append(make("h3", words.before), make("span"), head, old.element, arrow, next.element);

  const wish = (which: MatchPart[], mixed?: string) => ({ campaign: partner.id, map, to_world: toWorld, parts: which, mixed: mixed ?? null });

  /** Another map, campaign or direction: what differs, all of which is chosen at first. */
  const begin = async () => {
    const mine = ++turn;
    act.disabled = true;
    message.textContent = "";
    now = grounds = undefined;
    mixes.clear();
    notes.replaceChildren(make("p", words.comparing));
    parts.replaceChildren();
    const all = await backend.previewMatch(wish(PARTS));
    const read = all.before.relief === all.from.relief && all.before.image === all.from.image ? undefined : await Grounds.of(all.before, all.from);
    if (mine !== turn) return;
    [now, grounds, asked] = [all, read, { which: PARTS }];
    offered = differing(all, grounds);
    chosen = new Set(offered);
    fillParts(all);
    await look();
  };

  const fillParts = ({ counts }: Matched) => {
    const lines = offered.map((part) => {
      const number = COUNTED.find((p) => p === part);
      const more = number && counts[number] ? words.counts(counts[number]) : "";
      const one = choice("checkbox", words.parts[part], more, () => {
        const both: MatchPart[] = ["heights", "forests"];
        // Without the same points they cannot be taken apart.
        const together = both.includes(part) && !grounds?.fit ? both : [part];
        for (const p of together) chosen[one.box.checked ? "add" : "delete"](p);
        for (const box of parts.querySelectorAll<HTMLInputElement>("input")) box.checked = chosen.has(box.value as MatchPart);
        run(again());
      });
      one.box.value = part;
      one.box.checked = true;
      return one.label;
    });
    parts.replaceChildren(...(lines.length ? [make("legend", words.what), ...lines] : []));
  };

  /** Other parts were chosen. */
  const again = async () => {
    const mine = ++turn;
    act.disabled = true;
    message.textContent = "";
    const which = [...chosen];
    let half: "heights" | "forests" | undefined;
    if (chosen.has("heights") !== chosen.has("forests")) {
      const [mine, other] = chosen.has("heights") ? (["heights", "forests"] as const) : (["forests", "heights"] as const);
      // They are in one file. If the other one is the same, all of it can be taken.
      if (offered.includes(other)) half = mine;
      else which.push(other);
    }
    let mixed: string | undefined;
    if (half && grounds) {
      if (!mixes.has(half)) mixes.set(half, toFile(grounds.mixed(half)).then(backend.keepMixed));
      mixed = await mixes.get(half);
    }
    if (mine !== turn) return;
    const found = await backend.previewMatch(wish(which, mixed));
    if (mine !== turn) return;
    now = found;
    asked = { which, mixed };
    await look();
  };
  /** Says what will happen, and draws it. */
  const look = async () => {
    if (!now) return;
    const { stay, others } = now;
    const lines: HTMLElement[] = [];
    if (!offered.length) lines.push(make("p", words.same));
    else {
      if (others.length) lines.push(make("p", words.others(others.map((c) => c.name)), "warning"));
      if (stay.length && chosen.has("pins")) lines.push(make("p", words.stay(stay)));
      if (!in3d && ["heights", "forests", "looks"].some((p) => chosen.has(p as MatchPart))) lines.push(make("p", words.only3d));
      lines.push(make("p", words.canUndo));
    }
    notes.replaceChildren(...lines);
    act.disabled = !chosen.size;
    await draw();
  };

  const draw = async () => {
    if (!now) return;
    const { before, after, from } = now;
    const onlyPicture = offered.every((p) => p === "picture");
    const clean = isClean(map) || (!!(before.coast ?? from.coast) && !onlyPicture);
    const all = [...before.political, ...from.political];
    const painted = all.find((p) => p.id === politicalOf(map)) ?? (offered.includes("political") ? all[0] : undefined);
    await Promise.all([old.draw(before, in3d, clean, painted?.id), next.draw(after, in3d, clean, painted?.id)]);
  };

  const apply = async () => {
    if (!now) return;
    act.disabled = true;
    try {
      await backend.matchMaps(wish(asked.which, asked.mixed), now.seal);
    } catch (error) {
      // Something was written meanwhile. The user sees the new state first.
      await begin().catch(() => {});
      return void (message.textContent = String(error));
    }
    const said = words.done(now.before.name, toWorld ? world : partner.name);
    dialog.close();
    done(said);
  };

  const footer = make("footer");
  footer.append(message, button(texts.cancel, () => dialog.close()), act);
  dialog.replaceChildren(make("h2", words.title), wishes, pictures, footer);
  const apart = moveTogether([old, next]);
  const giveBack = keepQuality();
  dialog.onclose = () => {
    turn++;
    apart();
    old.close();
    next.close();
    giveBack();
    document.body.removeAttribute("data-matching");
    dialog.replaceChildren();
  };
  fillMaps();
  showDimensions();
  document.body.setAttribute("data-matching", "");
  dialog.showModal();
  await begin().catch(fail);
}
