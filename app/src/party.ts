// Where the party of a campaign is now: a sign of its own on each map. It is no pin, so
// it stands anywhere, is always seen, and opens no page. The journey tells where it was.
import { backend, type Arrival, type MapView, type PartyView, type Pin } from "./backend";
import type { Menu } from "./context-menu";
import { button, make, withIcon } from "./dom";
import { PARTS, placeOf, type Place } from "./lines";
import type { MapScreen } from "./map";
import { eye } from "./marks";
import { setting } from "./settings";
import { texts } from "./texts";
import { offerUndo } from "./undo";

type Window = {
  view: () => MapView | undefined;
  map: () => MapScreen | undefined;
  inCampaign: () => boolean;
  /** The line under the map. */
  foot: (...content: HTMLElement[]) => void;
  /** Keeps what was changed on the map, and reads everything again. */
  refresh: () => Promise<void>;
  /** Puts away what else is done with the map. */
  begin: () => void;
  /** Measures from the party, or tells whether a click on it was meant for measuring. */
  measure: () => void;
  picked: () => boolean;
  /** Which day it is, in words, if that is known. */
  today: () => string | undefined;
  run: (work: Promise<unknown>) => void;
};

/** The second click of a double-click is not meant for the map either. */
const DOUBLE_CLICK = 600;

const written = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
const movedAt = ({ moved }: PartyView) => texts.partyMovedAt(written.format(new Date(moved)));

export class Party {
  private readonly find = button("", () => this.look());
  private readonly sight = button("", () => this.toggle());
  /** The next click on the map puts it there. */
  private placing = false;
  private placed = -Infinity;
  private drawn: { map: MapScreen; what: string } | undefined;

  constructor(
    private readonly bar: HTMLElement,
    private readonly window: Window,
  ) {
    withIcon(this.find, "people", texts.party);
    this.find.title = texts.partyHelp;
    bar.append(this.find, this.sight);
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !this.placing) return;
      this.stop();
      this.window.foot();
    });
  }

  private get now() {
    return this.window.view()?.party ?? undefined;
  }

  /** In the world itself there is no party. */
  get isOffered() {
    return this.window.inCampaign() && !!this.window.view() && !!this.window.map();
  }

  /** A click on the map is or was just meant for the party. */
  get isBusy() {
    return this.placing || performance.now() - this.placed < DOUBLE_CLICK;
  }

  /** Shows it on the map that is there now, and the buttons above. */
  draw() {
    const { now, bar, find, sight, isOffered } = this;
    if (!isOffered) this.stop();
    bar.hidden = !isOffered;
    const seen = !!now && !now.hidden;
    find.setAttribute("aria-pressed", String(seen || this.placing));
    sight.hidden = !now;
    sight.textContent = seen ? texts.hideParty : texts.showParty;
    sight.title = seen ? texts.hidePartyHelp : texts.showPartyHelp;
    const map = this.window.map();
    if (!map) return;
    const shown = seen ? { at: placeOf(now), title: `${texts.party}\n${movedAt(now)}` } : undefined;
    const what = JSON.stringify(shown);
    if (this.drawn?.map === map && this.drawn.what === what) return;
    this.drawn = { map, what };
    // Before that it cannot tell where a place is.
    map.ready.then(() => map === this.window.map() && map.stand(shown), () => {});
  }

  // ---- putting it somewhere ----------------------------------------------------------------

  /** The button: finds the party, or lets the user put it on this map. */
  private look() {
    if (this.placing) {
      this.stop();
      return this.window.foot();
    }
    const { now } = this;
    if (!now) return this.place();
    if (!now.hidden && this.window.picked()) return;
    const show = () => {
      this.row();
      this.window.map()?.revealPlace(placeOf(now), false);
    };
    if (now.hidden) this.window.run(this.change({ ...now, hidden: false }).then(show));
    else show();
  }

  private place() {
    this.window.begin();
    this.placing = true;
    document.body.toggleAttribute("data-placing", true);
    this.draw();
    const cancel = button(texts.cancel, () => {
      this.stop();
      this.window.foot();
    });
    this.window.foot(make("strong", texts.party), make("span", texts.clickParty), cancel);
  }

  stop() {
    // What is begun next has its own clicks.
    this.placed = -Infinity;
    if (!this.placing) return;
    this.placing = false;
    document.body.toggleAttribute("data-placing", false);
    this.draw();
  }

  /** Tells whether a click on the map was meant for the party. */
  putAt(x: number, y: number): boolean {
    if (!this.placing) return this.isBusy;
    this.stop();
    this.placed = performance.now();
    this.window.run(this.move([x / PARTS, y / PARTS], texts.partyPut).then(() => this.row()));
    return true;
  }

  /** The same for a click on a pin: the party is there then, but not tied to it. */
  pick(pin: Pin | undefined): boolean {
    return this.placing && !!pin && this.putAt(pin.x, pin.y);
  }

  /** Moves it on the map that is shown, and offers to undo that. The date goes on by the
   * days that passed, and where it arrives is written down. */
  async move(to: Place, text: string = texts.partyMoved, days = 0, arrival?: Arrival) {
    const map = this.window.view()?.id;
    if (!map) return;
    const [x, y] = to.map((n) => Math.round(Math.min(1, Math.max(0, n)) * PARTS));
    // Moved by hand, it only stands elsewhere. A journey takes its days.
    const events = setting("tellDays") === "on";
    const before = days || arrival ? await backend.travel(map, { to: [x, y], days, events, arrival: arrival ?? null }) : await backend.moveParty(map, x, y);
    await this.window.refresh();
    if (this.isOpen) this.row();
    const undo = async () => {
      await (Array.isArray(before) ? backend.travelBack(map, before) : backend.setParty(map, before));
      await this.window.refresh();
      if (this.isOpen) this.row();
    };
    const today = days ? this.window.today() : undefined;
    const [, passed, written] = Array.isArray(before) ? before : [];
    const says = [text];
    if (today) says.push(texts.todayIs(today));
    if (written) says.push(texts.nowOnTimeline(arrival!.name));
    if (passed?.came.length) says.push(texts.haveHappened(passed.came.length));
    offerUndo(says.join(" "), () => this.window.run(undo()));
  }

  // ---- what can be done with it ----------------------------------------------------------------

  private async change(to: PartyView | null) {
    const map = this.window.view()?.id;
    if (!map) return;
    await backend.setParty(map, to);
    await this.window.refresh();
    if (this.isOpen) this.row();
  }

  private toggle() {
    const { now } = this;
    if (now) this.window.run(this.change({ ...now, hidden: !now.hidden }));
  }

  /** The line under the map is about the party. */
  private get isOpen() {
    return !!document.querySelector("#map-foot [data-party]");
  }

  /** It was clicked on the map. */
  open() {
    if (!this.placing && !this.window.picked()) this.row();
  }

  /** What a right-click on it offers. */
  menu(): Menu {
    const now = this.now!;
    return {
      title: texts.party,
      groups: [
        [
          { text: texts.measureFromHere, run: () => this.window.measure() },
          { text: texts.putElsewhere, run: () => this.place() },
        ],
        [
          { text: now.open ? texts.hidePin : texts.showPin, sign: "eye", run: () => this.window.run(this.change({ ...now, open: !now.open })) },
          { text: texts.hidePartyHere, help: texts.hidePartyHelp, run: () => this.toggle() },
        ],
        [{ text: texts.removeParty, sign: "trash", deletes: true, run: () => this.window.run(this.remove(now)) }],
      ],
    };
  }

  private async remove(now: PartyView) {
    const map = this.window.view()!.id;
    await this.change(null);
    offerUndo(texts.partyRemoved, () => this.window.run(backend.setParty(map, now).then(() => this.window.refresh())));
  }

  private row() {
    const { now } = this;
    if (!now || now.hidden) return this.window.foot();
    const name = make("strong", texts.party);
    name.dataset.party = "";
    this.window.foot(
      name,
      make("span", movedAt(now)),
      button(texts.measureFromHere, () => this.window.measure(), "main"),
      button(texts.putElsewhere, () => this.place()),
      eye(texts.party, now.open, (open) => this.window.run(this.change({ ...now, open }))),
      withIcon(button("", () => this.window.run(this.remove(now)), "remove"), "trash", texts.removeParty),
    );
  }
}
