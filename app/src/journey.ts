// The party's way through a campaign, session by session, on the map.
import { backend, type MapView, type Opens, type Overview, type Pin } from "./backend";
import { $, ask, button, make } from "./dom";
import { recordChoices, recordPicker, type FieldsOptions } from "./fields";
import { arc, distance, lengthOf, pathOf, placeOf, type Place } from "./lines";
import { lookOf, paint } from "./look";
import type { MapScreen, Trail } from "./map";
import { calm } from "./screens";
import { leads } from "./preview";
import { texts } from "./texts";
import { asOne, takesStroke, takingBack } from "./undo";

type Session = NonNullable<Overview["campaign"]>["sessions"][number];

/** A road that is longer than this many times the straight way is not taken. */
const DETOUR = 2.5;
/** How long a session is played: for a whole map from left to right, and the limits. */
const [ACROSS, SHORTEST, LONGEST] = [4200, 900, 5000];
const PAUSE = 600;
/** So near, in widths of the map, two places are the same. */
const SAME = 0.01;
/** Without movement each session is shown this long. */
const STILL = 1500;

/** The way along roads between two pins, if there is one that is no great detour. */
export function byRoad(from: Pin, to: Pin, view: Pick<MapView, "pins" | "roads">, aspect: number): Place[] | undefined {
  const roads = view.roads.map((road) => {
    const line = pathOf(road, view.pins);
    return { ends: [road.from, road.to], line, long: lengthOf(line, aspect) };
  });
  const best = new Map<string, { long: number; line: Place[] }>([[from.id, { long: 0, line: [placeOf(from)] }]]);
  const done = new Set<string>();
  const limit = DETOUR * distance(placeOf(from), placeOf(to), aspect);
  for (;;) {
    const [next] = [...best].filter(([id]) => !done.has(id)).sort((a, b) => a[1].long - b[1].long);
    if (!next || next[1].long > limit) return undefined;
    const [here, { long, line }] = next;
    if (here === to.id) return line;
    done.add(here);
    for (const road of roads) {
      const end = road.ends.indexOf(here);
      if (end < 0) continue;
      const there = road.ends[1 - end];
      if ((best.get(there)?.long ?? Infinity) <= long + road.long) continue;
      const way = end ? road.line.toReversed() : road.line;
      best.set(there, { long: long + road.long, line: [...line, ...way.slice(1)] });
    }
  }
}

/** The sessions in the order they are played, with the way of each on this map. A session
 * begins where the one before it ended. */
export function waysOf(sessions: Session[], view: Pick<MapView, "pins" | "roads">, aspect: number) {
  const played = sessions.filter((s) => s.progress !== "cancelled").sort((a, b) => a.number - b.number);
  let last: { record: string; name: string; session: number } | undefined;
  /** Where the party was seen last on this map, and whether it is still there. */
  let at: Pin | undefined;
  let here = false;
  return played.map((session) => {
    const from = last;
    const line: Place[] = at ? [placeOf(at)] : [];
    for (const { record, name } of session.stops) {
      last = { record, name, session: session.number };
      const pin = view.pins.find((p) => p.record === record);
      const straight = here;
      here = !!pin;
      if (!pin) continue;
      if (at && at.id !== pin.id) {
        // Between them it may have been somewhere else, so no road is claimed.
        const road = straight ? byRoad(at, pin, view, aspect) : undefined;
        line.push(...(road ?? arc(placeOf(at), placeOf(pin), aspect)).slice(1));
      } else if (!at) line.push(placeOf(pin));
      at = pin;
    }
    return { session, from, line, party: here && at ? placeOf(at) : undefined };
  });
}

type Window = {
  view: () => MapView | undefined;
  map: () => MapScreen | undefined;
  overview: () => Overview | undefined;
  /** The line under the map. */
  foot: (...content: HTMLElement[]) => void;
  refresh: () => Promise<void>;
  /** Puts away what else is done with the map. */
  begin: () => void;
  open: (record: string) => void;
  openSessions: () => void;
  run: (work: Promise<unknown>) => void;
};

export class Journey {
  private shown = false;
  /** The session up to which the way is shown. Without one it is the last that has any. */
  private chosen: string | undefined;
  private adding = false;
  /** Those that were added since this began. */
  private added: string[] = [];
  /** One after the other, in the order of the clicks. */
  private last: Promise<unknown> = Promise.resolve();
  /** The map can be measured from now on. */
  private measured: MapScreen | undefined;
  private drawn: { map: MapScreen; what: string } | undefined;
  /** Stops what is playing. */
  private still: (() => void) | undefined;

  constructor(
    private readonly start: HTMLElement,
    private readonly window: Window,
  ) {
    start.textContent = texts.journey;
    start.title = texts.journeyHelp;
    start.onclick = () => (this.shown ? this.hide() : this.show());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.adding) this.stop();
    });
  }

  private get sessions() {
    return this.window.overview()?.campaign?.sessions ?? [];
  }

  private ways() {
    const view = this.window.view();
    return view ? waysOf(this.sessions, view, this.window.map()?.aspect ?? 1) : [];
  }

  private now(ways: ReturnType<Journey["ways"]>) {
    return (
      ways.find((w) => w.session.record === this.chosen) ??
      ways.findLast((w) => w.session.stops.length && w.session.progress === "happened") ??
      ways.findLast((w) => w.session.stops.length) ??
      ways.at(-1)
    );
  }

  // ---- showing it ------------------------------------------------------------------------

  /** Another world or campaign is open. */
  forget() {
    this.shown = this.adding = false;
    this.chosen = undefined;
    this.still?.();
  }

  /** Shows the way up to a session. */
  show(session?: string) {
    this.shown = true;
    if (session) this.chosen = session;
    this.draw();
    this.window.foot();
  }

  private hide() {
    this.shown = this.adding = false;
    this.draw();
    this.window.foot();
  }

  /** The page of a session was opened. */
  follow(session: string) {
    if (this.shown && !this.adding && this.sessions.some((s) => s.record === session)) this.show(session);
  }

  /** Draws it on the map that is shown, unless it is there already. */
  draw() {
    const map = this.window.map();
    const inCampaign = !!this.window.overview()?.campaign;
    if (!inCampaign) this.shown = this.adding = false;
    this.start.hidden = !inCampaign || !map;
    this.start.setAttribute("aria-pressed", String(this.shown));
    if (!map) return;
    if (this.measured !== map) {
      const measured = () => {
        if (this.window.map() !== map) return;
        this.measured = map;
        this.draw();
        if (this.shown) this.window.foot();
      };
      return void map.ready.then(measured, () => {});
    }
    const trail = this.shown ? this.trail() : undefined;
    const what = JSON.stringify(trail);
    if (this.drawn?.map === map && this.drawn.what === what) return;
    this.still?.();
    const had = this.drawn?.map === map && this.drawn.what;
    this.drawn = { map, what };
    if (trail || had) map.trace(trail);
  }

  private trail(): Trail {
    const ways = this.ways();
    const now = this.now(ways);
    if (!now) return { past: [], now: [] };
    const past = ways.slice(0, ways.indexOf(now)).map((w) => w.line);
    // Where the party is now, its own sign is enough.
    const party = this.window.view()?.party;
    const same = party && !party.hidden && now.party && distance(placeOf(party), now.party, this.window.map()?.aspect ?? 1) < SAME;
    return { past: past.filter((line) => line.length > 1), now: now.line, party: same ? undefined : now.party };
  }

  /** What stands under the map while the way is shown. */
  row(): HTMLElement[] {
    if (!this.shown) return [];
    const ways = this.ways();
    const now = this.now(ways);
    if (!now) return [make("span", texts.noSessions), button(texts.sessions, this.window.openSessions, "main")];
    const { session, from } = now;
    const step = (by: number, text: string, sign: string) => {
      const to = ways[ways.indexOf(now) + by]?.session.record;
      const go = button(sign, () => this.show(to));
      go.disabled = !to;
      go.title = text;
      go.setAttribute("aria-label", text);
      return go;
    };
    const name = `${texts.session(session.number)}: ${session.name}`;
    const way = make("span", "", "way");
    const pins = this.window.view()?.pins ?? [];
    const stops = [...(from && session.stops.length ? [{ ...from, before: true }] : []), ...session.stops];
    way.append(
      ...stops.flatMap((stop, i) => {
        const place = paint(button(stop.name, () => this.window.open(stop.record)), lookOf(stop.record));
        if ("before" in stop) place.classList.add("before");
        if (!pins.some((p) => p.record === stop.record)) {
          place.classList.add("away");
          place.title = texts.notOnThisMap;
        }
        return i ? [make("span", "→"), place] : [place];
      }),
    );
    if (this.adding) {
      const undo = takesStroke(button(texts.undoStop, () => this.next(() => takingBack(() => this.takeBack()))));
      undo.disabled = !this.added.length;
      return [make("strong", name), make("span", texts.clickStops), way, undo, button(texts.done, () => this.stop(), "main")];
    }
    const play = button(this.still ? texts.stopPlaying : texts.play, () => (this.still ? this.still() : void this.play()));
    play.id = "play-journey";
    play.disabled = !this.still && !ways.some((w) => w.line.length > 1);
    return [
      step(-1, texts.sessionBefore, "‹"),
      make("strong", name),
      ...(session.progress === "planned" ? [make("span", texts.progress.planned)] : []),
      step(1, texts.sessionAfter, "›"),
      ...(session.stops.length ? [way] : [make("span", texts.noStops)]),
      button(texts.addStops, () => this.begin()),
      play,
      button(texts.openPage, () => this.window.open(session.record)),
    ];
  }

  // ---- playing it -------------------------------------------------------------------------

  /** Lets the party walk from this session on, or from the first after the last one. */
  private async play() {
    const all = this.ways();
    const now = this.now(all);
    const last = all.findLastIndex((w) => w.line.length > 1);
    const from = now ? all.indexOf(now) : 0;
    const begin = from >= last ? 0 : from;
    let playing = true;
    /** Ends the waiting between two pictures too. */
    let wake = () => {};
    this.still = () => {
      playing = false;
      this.still = undefined;
      wake();
      this.window.map()?.travel(1);
      if (this.shown) this.window.foot();
    };
    const mine = this.still;
    const wait = (ms: number) =>
      new Promise<void>((done) => {
        wake = done;
        setTimeout(done, ms);
      });
    for (const { session, line } of all.slice(begin, last + 1)) {
      if (line.length < 2) continue;
      // Drawing something else ends what is playing.
      this.still = undefined;
      this.chosen = session.record;
      this.draw();
      this.still = mine;
      this.window.foot();
      const map = this.window.map();
      if (!map) break;
      if (calm()) {
        await wait(STILL);
      } else {
        const ms = Math.min(LONGEST, Math.max(SHORTEST, lengthOf(line, map.aspect) * ACROSS));
        const start = performance.now();
        for (let part = 0; part < 1 && playing; ) {
          part = Math.min(1, (performance.now() - start) / ms);
          map.travel(part * part * (3 - 2 * part));
          await new Promise(requestAnimationFrame);
        }
        if (playing) await wait(PAUSE);
      }
      if (!playing) return;
    }
    mine();
  }

  // ---- adding stops --------------------------------------------------------------------------

  private begin() {
    this.window.begin();
    if (!this.window.view()?.pins.length) return this.window.foot(make("span", texts.stopsNeedPins));
    this.chosen = this.now(this.ways())?.session.record;
    this.adding = true;
    this.added = [];
    this.draw();
    this.window.foot();
  }

  stop() {
    if (!this.adding) return;
    this.adding = false;
    this.window.foot();
  }

  private next(work: () => Promise<unknown>) {
    this.last = this.last.then(work, work);
    this.window.run(this.last);
  }

  /** Tells whether a click on a pin was meant for the way. */
  pick(pin: string): boolean {
    if (!this.adding) return false;
    this.next(() => asOne(() => this.add(pin)));
    return true;
  }

  private async add(pin: string) {
    const session = this.chosen;
    if (!this.adding || !session) return;
    const record = await placeOfPin(pin, this.window.view()?.pins.find((p) => p.id === pin)?.label ?? "", await backend.openPin(pin));
    const stops = this.sessions.find((s) => s.record === session)?.stops;
    // Two quick clicks are one.
    if (!record || !stops || stops.at(-1)?.record === record) return;
    this.added.push(await backend.addStop(session, record));
    await this.window.refresh();
    this.window.foot();
  }

  private async takeBack() {
    const stop = this.added.pop();
    if (!stop) return;
    await backend.deletePart(stop);
    await this.window.refresh();
    this.window.foot();
  }
}

/** The page of a pin. One that has none yet gets one. */
async function placeOfPin(pin: string, name: string, opens: Opens): Promise<string | undefined> {
  if (opens === "nothing") return backend.createRecordForPin(pin);
  if ("record" in opens) return opens.record;
  const dialog = $<HTMLDialogElement>("ask");
  return new Promise((answer) => {
    const choose = (record: string) => {
      answer(backend.connectPin(pin, record).then(() => record));
      dialog.close();
    };
    // Also when it is closed with Escape.
    dialog.addEventListener("close", () => answer(undefined), { once: true });
    void recordChoices(opens.choose, choose).then((choices) =>
      ask(texts.whichRecord(name), "", [...choices, button(texts.cancel, () => dialog.close())]),
    );
  });
}

// ---- on pages ------------------------------------------------------------------------------

/** The stops of the session whose page is open. */
export function stopsOf(record: string, options: FieldsOptions, show: () => void): HTMLElement[] {
  const overview = options.overview();
  const sessions = overview.campaign?.sessions ?? [];
  const session = sessions.find((s) => s.record === record);
  if (!session) return [];
  const { stops } = session;
  const before = sessions.find((s) => s.number < session.number && s.progress !== "cancelled" && s.stops.length);
  const pinned = new Set(overview.maps.flatMap((m) => m.pins.map((p) => p.record)));
  const list = make("ol");
  stops.forEach((stop, i) => {
    const row = make("li");
    const move = (by: number, text: string, sign: string) => {
      // Behind the stop before the one it passes, or behind the one after it.
      const after = by < 0 ? stops[i - 2] : stops[i + 1];
      const go = small(sign, text, () => options.change(() => backend.movePart(stop.id, after?.id ?? null)));
      go.disabled = !stops[i + by];
      return go;
    };
    row.append(
      paint(leads(stop.record, button(stop.name, () => options.openRecord(stop.record))), lookOf(stop.record)),
      ...(pinned.has(stop.record) ? [] : [make("small", texts.onNoMap)]),
      move(-1, texts.stopEarlier, "↑"),
      move(1, texts.stopLater, "↓"),
      small("×", texts.removeStop(stop.name), () => options.change(() => backend.deletePart(stop.id))),
    );
    list.append(row);
  });
  const last = before?.stops.at(-1);
  const area = make("section", "", "journey");
  const head = make("div", "", "head");
  head.append(make("h2", texts.journey), ...(overview.maps.length ? [button(texts.showOnMap, show)] : []));
  area.append(
    head,
    ...(last ? [make("p", texts.beginsAt(last.name, before!.number))] : []),
    ...(stops.length ? [list] : []),
    recordPicker(texts.addStop, [record], (to) => backend.addStop(record, to), options),
  );
  return [area];
}

function small(sign: string, text: string, onclick: () => void) {
  const element = button(sign, onclick);
  element.title = text;
  element.setAttribute("aria-label", text);
  return element;
}

/** The sessions in which the party came to a place. */
export function visitsOf(record: string, options: FieldsOptions): HTMLElement[] {
  const sessions = options.overview().campaign?.sessions ?? [];
  const here = sessions.filter((s) => s.progress !== "cancelled" && s.stops.some((stop) => stop.record === record));
  if (!here.length) return [];
  const line = make("p", `${texts.partyWasHere} `, "backlinks visits");
  line.append(
    ...here.toReversed().map((s) => {
      const open = leads(s.record, button(texts.session(s.number), () => options.openRecord(s.record)));
      return open;
    }),
  );
  return [line];
}
