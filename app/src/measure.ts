// Measuring on the map: choosing two places, and what lies between them.
import { backend, type Arrival, type MapView } from "./backend";
import { kindsOf } from "./coast-map";
import { $, ask, button, make } from "./dom";
import { groundOf } from "./ground";
import { PARTS, pathOf, placeOf, type Place } from "./lines";
import type { MapScreen } from "./map";
import { setting } from "./settings";
import { texts } from "./texts";
import { daysOf, distanceInWords, LARGEST, measure, milesOf, paceOf, PER_MILE, placeAfter, sizeInWords, timeInWords, TRAVELLERS, unit, type Found, type Measured, type Traveller, type Way } from "./travel";

/** A pin, a place without one, or the party, wherever it goes. */
type End = { pin: string } | { at: Place } | { party: true };

type Window = {
  /** The map that is shown, as it is known now. */
  view: () => MapView | undefined;
  map: () => MapScreen | undefined;
  /** Keeps what was changed on the map, and reads everything again. */
  refresh: () => Promise<void>;
  /** Puts away what else is done with the map. */
  begin: () => void;
  /** Moves the party on this map, and the date by whole days. Nothing where there is none, as in a world. */
  moveParty: () => ((to: Place, text: string, days?: number, arrival?: Arrival) => Promise<void>) | undefined;
  run: (work: Promise<unknown>) => void;
};

const GROUPS: [string, Way[]][] = [
  [texts.overLand, ["both", "roads", "land"]],
  [texts.throughAir, ["air"]],
  [texts.overSea, ["sea"]],
];

/** Days that are over. The sum of a way can be a hair less than it should be. */
const wholeDays = (days: number) => Math.floor(days + 1e-6);

export class Measure {
  /** The map that is measured, and the places that were chosen on it. */
  private now: { map: string; ends: End[] } | undefined;
  private found: Measured | undefined;
  /** The way the user looked at last, and the one that is shown, if that is not there. */
  private wanted: Way = "both";
  private way: Way = "both";
  /** What was measured last. When it changes, it is measured again. */
  private asked = "";
  /** How the party travels, and for how many days. */
  private who: Traveller = "foot";
  private days = 1;

  constructor(
    private readonly start: HTMLElement,
    private readonly area: HTMLElement,
    private readonly window: Window,
  ) {
    start.textContent = texts.measure;
    start.title = texts.measureHelp;
    start.onclick = () => (this.now ? this.stop() : this.begin());
    document.addEventListener("keydown", (e) => {
      // A question over the map closes first.
      if (e.key === "Escape" && this.now && !document.querySelector("dialog[open]")) this.stop();
    });
    this.show();
  }

  get isOpen() {
    return !!this.now;
  }

  /** Begins with a pin or the party, or without any place yet. */
  begin(from?: End) {
    const view = this.window.view();
    if (!view) return;
    if (!view.size) return this.askSize(view, () => this.begin(from));
    this.window.begin();
    this.now = { map: view.id, ends: from ? [from] : [] };
    this.found = undefined;
    this.draw();
  }

  stop() {
    if (!this.now) return;
    this.now = this.found = undefined;
    this.asked = "";
    this.show();
    this.window.map()?.survey([], []);
  }

  // ---- choosing the places ----------------------------------------------------------------

  /** Tells whether a click on a pin was meant for measuring. */
  pick(pin: string): boolean {
    return this.choose({ pin });
  }

  /** The same for a click on the party. */
  pickParty(): boolean {
    return this.choose({ party: true });
  }

  /** Tells whether a click on the map was meant for measuring. */
  place(x: number, y: number): boolean {
    return this.choose({ at: [x / PARTS, y / PARTS] });
  }

  private choose(end: End): boolean {
    if (!this.now) return false;
    const { ends } = this.now;
    // After two places the next click begins anew.
    if (ends.length > 1) this.now.ends = [end];
    else if (JSON.stringify(ends[0]) !== JSON.stringify(end)) ends.push(end);
    this.draw();
    return true;
  }

  private pinOf(end: End) {
    return "pin" in end ? this.window.view()?.pins.find((p) => p.id === end.pin) : undefined;
  }
  private placeOf(end: End): Place | undefined {
    if ("at" in end) return end.at;
    if ("party" in end) {
      const party = this.window.view()?.party;
      return party ? placeOf(party) : undefined;
    }
    const pin = this.pinOf(end);
    return pin && placeOf(pin);
  }
  private nameOf(end: End) {
    return "party" in end ? texts.party : this.pinOf(end)?.label || texts.somewhere;
  }

  // ---- measuring -----------------------------------------------------------------------------

  /** Shows on the map that is there now what is measured, and measures again if the
   * places, the land, the roads or the size of the map are others than before. */
  draw() {
    const view = this.window.view();
    this.start.hidden = !view || !this.window.map();
    if (!this.now) return;
    const places = this.now.ends.map((end) => this.placeOf(end)).filter((place) => !!place);
    if (view?.id !== this.now.map || !view.size || places.length < this.now.ends.length) return this.stop();
    const { size, relief, coast, image } = view;
    const roads = view.roads.map((road) => pathOf(road, view.pins));
    const asked = JSON.stringify([places, size, relief, coast, image, roads]);
    if (asked !== this.asked) {
      this.asked = asked;
      this.found = undefined;
      const [from, to] = places;
      if (to) this.window.run(this.find(asked, view, from, to, roads, [size[0] / PER_MILE, size[1] / PER_MILE]));
    }
    this.show();
    this.line();
  }

  private async find(asked: string, view: MapView, from: Place, to: Place, roads: Place[][], size: Place) {
    try {
      const relief = await groundOf(view, await kindsOf(view));
      // Meanwhile something else may be measured.
      if (this.asked !== asked) return;
      const found = await measure({ relief, from, to, roads, size });
      if (this.asked !== asked) return;
      this.found = found;
      this.way = ([this.wanted, "both", "land", "sea"] as const).find((way) => found[way]) ?? "air";
      this.show();
      this.line();
    } catch (error) {
      if (this.asked === asked) this.stop();
      throw error;
    }
  }

  private line() {
    const map = this.window.map();
    const ends = this.now?.ends.map((end) => this.placeOf(end)!) ?? [];
    const line = this.found?.[this.way]?.line ?? [];
    // Before that it cannot tell where a place is.
    map?.ready.then(() => map === this.window.map() && this.now && map.survey(ends, line), () => {});
  }

  // ---- what is shown ---------------------------------------------------------------------------

  /** Also after another unit was chosen. */
  show() {
    const { area, now, start } = this;
    start.setAttribute("aria-pressed", String(!!now));
    document.body.toggleAttribute("data-measuring", !!now);
    area.hidden = !now;
    // At first there is no world yet.
    const size = now && this.window.view()?.size;
    if (!now || !size) return area.replaceChildren();
    const [from, to] = now.ends;
    const title = make("h3", !from ? texts.measure : to ? `${this.nameOf(from)} → ${this.nameOf(to)}` : this.nameOf(from));
    const help = make("small", !from ? texts.measureFrom : !to ? texts.measureTo : this.found ? texts.measureAgain : texts.measuring);
    const scale = make("div", "", "scale");
    scale.append(
      make("small", texts.mapSize(sizeInWords([size[0] / PER_MILE, size[1] / PER_MILE]))),
      button(texts.changeSize, () => this.askSize(this.window.view()!, () => {})),
    );
    const actions = make("div", "", "actions");
    actions.append(button(texts.shapeDone, () => this.stop(), "main"));
    area.replaceChildren(title, ...(this.found ? this.results(this.found) : []), help, scale, actions);
  }

  private results(found: Measured): HTMLElement[] {
    const { roads = [] } = this.window.view() ?? {};
    const missing: Record<Way, string> = {
      roads: roads.length ? texts.noRoadBetween : texts.noRoads,
      both: texts.noLandBetween,
      land: texts.noLandBetween,
      sea: texts.noSeaBetween,
      air: "",
    };
    const list = make("div", "", "ways");
    for (const [name, ways] of GROUPS) {
      list.append(make("h4", name));
      for (const way of ways) {
        const there = found[way];
        const row = button("", () => {
          this.way = this.wanted = way;
          this.show();
          this.line();
        });
        row.dataset.way = way;
        row.disabled = !there;
        row.setAttribute("aria-pressed", String(way === this.way));
        row.append(make("span", texts.ways[way]), there ? make("strong", distanceInWords(milesOf(there))) : make("em", missing[way]));
        list.append(row);
      }
    }
    const chosen = found[this.way];
    if (!chosen) return [list];
    const times = make("dl", "", "times");
    for (const who of TRAVELLERS[this.way]) {
      const pace = paceOf(who);
      const row = make("div");
      row.title = texts.pace(pace.day, pace.hours, unit());
      row.append(make("dt", texts.travellers[who]), make("dd", timeInWords(daysOf(chosen, who), pace)));
      times.append(row);
    }
    return [list, make("h4", texts.howLong(texts.ways[this.way])), times, make("small", texts.travelDay), ...this.forParty(chosen)];
  }

  // ---- the party ------------------------------------------------------------------------------------

  /** Takes the party to the end of the way, or from its beginning some days along it. */
  private forParty(chosen: Found): HTMLElement[] {
    const move = this.window.moveParty();
    const [from, to] = this.now?.ends ?? [];
    if (!move || !from || !to || "party" in to) return [];
    const area = make("div", "", "for-party");
    const name = this.nameOf(to);
    const arrive = (text: string, days = 0, arrival?: Arrival) => {
      const end = this.placeOf(to)!;
      // From there it can go on.
      this.now!.ends = [{ party: true }];
      this.window.run(move(end, text, days, arrival));
    };
    const there = button(texts.movePartyHere, () => arrive(texts.partyMoved));
    if (!("party" in from)) {
      area.append(there);
      return [make("h4", texts.party), area];
    }
    const travellers = TRAVELLERS[this.way];
    if (!travellers.includes(this.who)) this.who = travellers[0];
    const days = make("input");
    Object.assign(days, { type: "number", min: "0.5", step: "0.5", value: String(this.days) });
    days.setAttribute("aria-label", texts.travelDays);
    const who = make("select");
    who.setAttribute("aria-label", texts.travelHow);
    who.append(...travellers.map((t) => new Option(texts.travellers[t], t, false, t === this.who)));
    const go = button(texts.travel, () => {
      const [spent, whole] = [this.days, daysOf(chosen, this.who)];
      if (spent >= whole) {
        // A place without a name is none that a timeline could tell of.
        const pin = "pin" in to ? this.pinOf(to) : undefined;
        const tells = pin?.label && setting("tellTravels") === "on";
        const arrival = tells ? { name: texts.partyReaches(pin.label), place: pin.record } : undefined;
        return arrive(texts.partyArrived(name, timeInWords(whole, paceOf(this.who))), wholeDays(whole), arrival);
      }
      this.window.run(move(placeAfter(chosen, this.who, spent), texts.partyTravelled(spent), wholeDays(spent)));
    }, "main");
    const says = make("small");
    const tell = () => {
      const typed = Number(days.value);
      go.disabled = !(typed > 0);
      if (typed > 0) this.days = typed;
      const whole = daysOf(chosen, this.who);
      const time = timeInWords(whole, paceOf(this.who));
      says.textContent = this.days >= whole ? texts.arrivesAfter(time) : texts.wholeWay(time);
    };
    days.oninput = tell;
    who.onchange = () => {
      this.who = who.value as Traveller;
      tell();
    };
    tell();
    area.append(days, make("span", texts.days), who, go);
    return [make("h4", texts.partyTravels), area, says, there];
  }

  // ---- the size of the map ------------------------------------------------------------------------

  private askSize(view: MapView, then: () => void) {
    const map = this.window.map();
    const dialog = $<HTMLDialogElement>("ask");
    const form = make("form", "", "map-size");
    const { perMile, name } = unit();
    const [width, height] = [0, 1].map((side) => {
      const input = make("input");
      Object.assign(input, { type: "number", min: "0.001", max: String(Math.floor(LARGEST * perMile)), step: "any", required: true });
      if (view.size) input.value = String(Number(((view.size[side] / PER_MILE) * perMile).toPrecision(7)));
      return input;
    });
    const words = make("small");
    const tell = () => {
      const size: Place = [width.valueAsNumber / perMile, height.valueAsNumber / perMile];
      words.textContent = size.every((n) => n > 0) ? sizeInWords(size) : texts.mapSizeHelp;
    };
    // The other side follows from the picture until the user writes it too.
    const written = new Set<HTMLInputElement>();
    const typed = (input: HTMLInputElement, other: HTMLInputElement, times: number) => () => {
      written.add(input);
      if (!written.has(other)) {
        const n = input.valueAsNumber * times;
        other.value = n > 0 ? String(Number(n.toPrecision(6))) : "";
      }
      tell();
    };
    const aspect = map?.aspect ?? 1;
    width.oninput = typed(width, height, 1 / aspect);
    height.oninput = typed(height, width, aspect);
    const fields = make("div", "", "sides");
    for (const [input, side] of [[width, texts.mapWide(name)], [height, texts.mapHigh(name)]] as const) {
      const label = make("label", side);
      label.append(input);
      fields.append(label);
    }
    form.append(fields, words, make("button", texts.saveSize, "main"), button(texts.cancel, () => dialog.close()));
    form.onsubmit = (event) => {
      event.preventDefault();
      const [x, y] = [width, height].map((input) => Math.max(1, Math.round((input.valueAsNumber / perMile) * PER_MILE)));
      dialog.close();
      this.window.run(backend.setMapSize(view.id, [x, y]).then(this.window.refresh).then(then));
    };
    tell();
    ask(texts.mapSizeTitle(view.name), texts.mapSizeText(name), [form]);
    width.select();
  }
}
