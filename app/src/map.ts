import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { imageUrl, type MapView, type Pin, type Road } from "./backend";
import { crossings } from "./bridges";
import type { Kinds } from "./coast";
import type { Coast } from "./coast-map";
import { make } from "./dom";
import { middleOf } from "./lettering";
import { FlatLetters, type Held } from "./letters-flat";
import { beginning, PARTS, pathOf, type Place } from "./lines";
import { dress, partySign, partyToken, pinInside } from "./pins";
import { withoutTables } from "./plain-tables";
import type { Political } from "./political";
import { calm } from "./screens";
import { onSetting, setting } from "./settings";
import type { Surface } from "./strokes";
import { LEAST_ZOOM, MOST_ZOOM, ZoomBar } from "./zoom-bar";

/** The party's way: that of earlier sessions, and that of the one that is looked at.
 * `party` is where it is at the end, unless that is not on this map. */
export type Trail = { past: Place[][]; now: Place[]; party?: Place };

/** Where the party is now, and what is said about it. */
export type PartyStand = { at: Place; title: string };

/** What the user takes hold of to shape a road: one of its joints, or a place `between`
 * two of them where a new one can be drawn out. */
export type Handle = {
  at: Place;
  between: boolean;
  chosen: boolean;
  help: string;
  drag(to: Place): void;
  drop(): void;
  choose(): void;
  remove(): void;
};

/** What is seen of a map: its middle and zoom in 2D, or the camera in 3D. */
export type View = { center: [number, number]; zoom: number } | { at: number[]; target: number[] };

/** What the rest of the window does with a map, in 2D and in 3D. */
export interface MapScreen extends Surface {
  readonly ready: Promise<void>;
  /** Shows these pins, without changing the zoom or the position. */
  show(pins: Pin[]): void;
  /** Shows only the pins that pass. */
  filter(passes: (pin: Pin) => boolean): void;
  /** Shows which pins the user clicked last. */
  mark(...pins: string[]): void;
  /** Shows what stands at these pins in this size, before it is kept. Only in 3D. */
  grow?(pins: string[], percent: number): void;
  /** Shows the name of a pin over the map another way, before it is kept. */
  letter(pin: Pin): void;
  /** Lets the user draw the name of a pin to another place, and no longer without one. */
  holdName(held: Held | undefined): void;
  /** Shows all pins, and what stands there, in this size. */
  sizePins(percent: number): void;
  /** Shows the map so near, in percent of the size at which the whole of it fits. */
  zoomTo(percent: number): void;
  readonly percent: number;
  /** Shows it as it was seen when it was opened. */
  reset(): void;
  /** Lets the picture be seen through the clean map, to correct that. Only in 2D. */
  seeThrough?(to: boolean): void;
  /** Shows these roads, and `markRoad` which one the user clicked last. */
  pave(roads: Road[]): void;
  markRoad(road: string | undefined): void;
  /** Shows these handles on a road, in place of those before. */
  bend(handles: Handle[]): void;
  /** Shows a road another way while it is bent. */
  bendTo(road: string, line: Place[]): void;
  /** Tells what is land and water, so that bridges can be drawn. Only in 2D. */
  bridge?(kinds: Kinds): void;
  /** Shows the party's way, or takes it away. */
  trace(trail: Trail | undefined): void;
  /** Shows only this part, from 0 to 1, of the way that is looked at. */
  travel(part: number): void;
  /** Shows where the party is now, whatever the zoom and the choice of pins. */
  stand(party: PartyStand | undefined): void;
  /** Shows the places that are measured, and the way between them. */
  survey(ends: Place[], line: Place[]): void;
  /** The width of the map as a part of its height, once it is ready. */
  readonly aspect: number;
  /** The page covers this many pixels on the left. */
  cover(left: number): void;
  /** Moves the map so that a pin can be seen. One that can be seen well already
   * stays, unless `always`. */
  reveal(id: string, always: boolean): void;
  /** The same for any place. */
  revealPlace(at: Place, always: boolean): void;
  /** What is seen now, and seeing that again. The answer is whether it could be shown,
   * which a view in 2D cannot be in 3D. */
  viewNow(): View | undefined;
  showView(view: View): boolean;
  /** Lays a political map over the clean map, or takes it away. */
  lay(political: Political | undefined): void;
  /** The place on the map under a point of the window, from 0 to 1 each way. */
  under(at: { clientX: number; clientY: number }): { u: number; v: number } | undefined;
  /** Keeps what was changed on it, if that is not done at once. */
  save?(): Promise<void>;
  close(): void;
}

/** What was clicked: a pin, a road, the party, or only a place, which roads have too. */
export type Clicked = { pin: string } | { party: true } | { road?: string; at: Place };

export type Options = {
  openPin: (id: string) => void;
  /** Without these two the map is only looked at. */
  movePin?: (id: string, x: number, y: number) => void;
  addPin?: (x: number, y: number) => void;
  /** Without these two the party stands still. */
  openParty?: () => void;
  moveParty?: (to: Place) => void;
  /** A click on the map beside its pins. The answer is whether it was meant for something. */
  clickMap?: (x: number, y: number) => boolean;
  /** A right-click on the map, or on something on it. */
  menu?: (on: Clicked, at: { x: number; y: number }) => void;
  /** A click on a road, and where it was. Without it roads are only looked at. */
  openRoad?: (id: string, at: Place) => void;
  /** The drawing to be shown instead of the picture. */
  clean?: Coast;
};

/** In the numbers of the map library, where each doubles the size. */
const MOST_CUT_OFF = 0.5;
/** So many pixels of the mouse wheel make the map twice as large. */
const WHEEL = { slow: 120, normal: 60, fast: 30 };
/** A pin closer to an edge than this is brought to the middle. */
const EDGE = 48;

export const handleClass = ({ between, chosen }: Handle) => `road-joint${between ? " between" : ""}${chosen ? " chosen" : ""}`;

const pointOf = ({ originalEvent: { clientX: x, clientY: y } }: L.LeafletMouseEvent) => ({ x, y });

const noMenu = (e: Event) => e.preventDefault();

export class WorldMap implements MapScreen {
  readonly map: L.Map;
  readonly markers = new Map<string, L.Marker>();
  readonly ready: Promise<void>;
  private readonly bar: ZoomBar;
  /** Ends listening to the settings. */
  private readonly forget: () => void;
  private marked: string[] = [];
  private markedRoad: string | undefined;
  private renderer: L.Renderer | undefined;
  private measuredRenderer: L.Renderer | undefined;
  private trailRenderer: L.Renderer | undefined;
  private pins: Pin[] = [];
  private passes = (_: Pin) => true;
  private readonly names: FlatLetters;
  /** The zoom at which the whole map just fits. */
  private fitted = 0;
  private size = { width: 1, height: 1 };
  /** The picture, while it can be seen through the clean map. */
  private below: L.ImageOverlay | undefined;
  private picture = "";
  /** Known once the picture is there. */
  private bounds: L.LatLngBounds | undefined;
  /** How much of the left side is behind the page. */
  private covered = 0;
  private readonly circle = make("div", "", "brush-circle");
  private roads: { id: string; top: L.Polyline; lines: L.Polyline[]; bridges: L.LayerGroup }[] = [];
  private handles: L.LayerGroup | undefined;
  private kinds: Kinds | undefined;
  private paving: L.LayerGroup | undefined;
  private trail: { now: Place[]; party?: Place; group: L.LayerGroup; lines: L.Polyline[]; token: L.Marker } | undefined;
  private measured: L.LayerGroup | undefined;
  private party: L.Marker | undefined;
  private painted: { political: Political; layer: L.Layer } | undefined;
  /** Where the right button was pressed while something is painted. */
  private moving: { x: number; y: number } | undefined;

  constructor(
    element: HTMLElement,
    view: MapView,
    private readonly options: Options,
  ) {
    this.map = L.map(element, {
      crs: L.CRS.Simple,
      attributionControl: false,
      doubleClickZoom: false,
      minZoom: -5,
      maxZoom: 2,
      // Any size, so that the bar and the wheel can show exactly what is wanted.
      zoomSnap: 0,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: WHEEL[setting("wheel")],
      zoomControl: false,
    });
    this.forget = onSetting("wheel", () => (this.map.options.wheelPxPerZoomLevel = WHEEL[setting("wheel")]));
    this.bar = new ZoomBar(element, (percent) => this.zoomTo(percent), () => this.reset());
    this.sizePins(view.pin_size);
    this.names = new FlatLetters(this.map, {
      size: () => this.size,
      isShown: (pin) => this.passes(pin) && this.percent * 1.01 >= pin.from_zoom,
      open: (pin, e) => {
        const { u, v } = this.under(e);
        L.DomEvent.stop(e);
        if (!options.clickMap?.(Math.round(u * PARTS), Math.round(v * PARTS)) && e.detail < 2) options.openPin(pin);
      },
      menu: (pin, at) => options.menu?.({ pin }, at),
    });
    this.circle.hidden = true;
    element.append(this.circle);
    this.ready = new Promise((resolve, reject) => {
      const image = new Image();
      image.onerror = () => reject(new Error("the map image could not be shown"));
      image.onload = () => {
        this.size = { width: image.naturalWidth, height: image.naturalHeight };
        const bounds = L.latLngBounds([0, 0], [this.size.height, this.size.width]);
        const { clean } = options;
        // It takes any element, not only an SVG.
        if (clean) L.svgOverlay(clean.canvas as unknown as SVGElement, bounds, { className: "clean-map" }).addTo(this.map);
        else L.imageOverlay(image.src, bounds).addTo(this.map);
        this.bounds = bounds;
        this.picture = image.src;
        this.fit();
        this.map.setView(bounds.getCenter(), this.filling(), { animate: false });
        this.limit();
        // In a larger window the map is larger too, as in 3D. Else it would count as seen
        // from further away, and pins that wait for a closer look would go.
        this.map.on("resize", () => {
          const { percent } = this;
          this.fit();
          this.map.setView(this.map.getCenter(), this.fitted + Math.log2(percent / 100), { animate: false });
          this.choose();
          this.bar.show(this.percent);
        });
        this.map.on("zoom", () => this.bar.show(this.percent));
        this.bar.show(this.percent);
        this.map.on("zoomend", () => this.choose());
        this.show(view.pins);
        this.map.on("dblclick", (e) => {
          const { x, y } = this.parts(e.latlng);
          options.addPin?.(x, y);
        });
        this.map.on("contextmenu", (e) => {
          e.originalEvent.preventDefault();
          if (!bounds.contains(e.latlng)) return;
          const { x, y } = this.parts(e.latlng);
          options.menu?.({ at: [x / PARTS, y / PARTS] }, pointOf(e));
        });
        this.map.on("click", (e) => {
          if (!bounds.contains(e.latlng)) return;
          const { x, y } = this.parts(e.latlng);
          options.clickMap?.(x, y);
        });
        resolve();
      };
      image.src = imageUrl(view.image);
    });
  }

  /** Shows these pins, without changing the zoom or the position. */
  show(pins: Pin[]) {
    for (const marker of this.markers.values()) marker.remove();
    this.markers.clear();
    this.pins = pins;
    for (const pin of pins) {
      const inside = pinInside(pin);
      const sign = inside.querySelector(".icon");
      // The style tells how large it is.
      const icon = L.divIcon({ className: sign ? "pin with-sign" : "pin", html: inside, iconSize: undefined });
      const marker = L.marker(this.place(pin.x, pin.y), {
        icon,
        draggable: !!this.options.movePin,
        title: [pin.label, withoutTables(pin.note)].filter(Boolean).join("\n"),
      });
      // Its element is made anew each time it is put on the map.
      marker.on("add", () => {
        dress(marker.getElement()!, pin, this.marked.includes(pin.id));
        marker.getElement()!.classList.toggle("written", !!this.pins.find((p) => p.id === pin.id)?.lettering);
      });
      marker.on("dragend", () => {
        const { x, y } = this.parts(marker.getLatLng());
        marker.setLatLng(this.place(x, y));
        this.options.movePin?.(pin.id, x, y);
      });
      marker.on("click", () => this.options.openPin(pin.id));
      marker.on("contextmenu", (e) => {
        L.DomEvent.stop(e.originalEvent);
        this.options.menu?.({ pin: pin.id }, pointOf(e));
      });
      this.markers.set(pin.id, marker);
    }
    this.names.show(pins);
    this.choose();
  }

  letter(pin: Pin) {
    this.pins = this.pins.map((p) => (p.id === pin.id ? pin : p));
    this.names.change(pin);
    this.markers.get(pin.id)?.getElement()?.classList.toggle("written", !!pin.lettering);
    this.choose();
  }

  holdName(held: Held | undefined) {
    this.names.hold(held);
  }

  /** Shows only the pins that pass. */
  filter(passes: (pin: Pin) => boolean) {
    this.passes = passes;
    this.choose();
  }

  /** Pins that wait for a closer look are left out until then. */
  private choose() {
    const { percent } = this;
    for (const pin of this.pins) {
      const marker = this.markers.get(pin.id)!;
      // A little less counts too.
      const shown = !pin.lettering?.alone && this.passes(pin) && percent * 1.01 >= pin.from_zoom;
      if (shown !== this.map.hasLayer(marker)) {
        if (shown) marker.addTo(this.map);
        else marker.remove();
      }
    }
    this.names.choose();
  }

  get percent() {
    return 100 * 2 ** (this.map.getZoom() - this.fitted);
  }

  /** The middle of what the page leaves free stays where it is. */
  zoomTo(percent: number) {
    const { map, bounds } = this;
    if (!bounds) return;
    const { x, y } = map.getSize();
    const middle = map.containerPointToLatLng([(this.hidden(x) + x) / 2, y / 2]);
    map.stop();
    map.setZoomAround(middle, this.fitted + Math.log2(percent / 100), { animate: false });
    this.bar.show(this.percent);
  }

  /** Fills the window, unless too much of a long or high map would be lost. */
  private filling() {
    return Math.min(this.map.getBoundsZoom(this.bounds!, true), this.fitted + MOST_CUT_OFF);
  }

  /** Beside a page its middle is in the middle of what that leaves free. */
  reset() {
    const { map, bounds } = this;
    if (!bounds) return;
    const zoom = this.filling();
    const middle = map.project(bounds.getCenter(), zoom).subtract([this.hidden(map.getSize().x) / 2, 0]);
    map.stop();
    map.setView(map.unproject(middle, zoom), zoom, { animate: !calm(), duration: 0.4 });
    this.bar.show(this.percent);
  }

  /** Finds out how large the whole map can be shown. The bar reaches both of its ends
   * with every picture, a small one too. */
  private fit() {
    this.fitted = this.map.getBoundsZoom(this.bounds!);
    this.map.setMinZoom(Math.min(-5, this.fitted + Math.log2(LEAST_ZOOM / 100)));
    this.map.setMaxZoom(Math.max(2, this.fitted + Math.log2(MOST_ZOOM / 100)));
  }

  /** Behind a wide page there is nothing to see. */
  private hidden(width: number) {
    return width - this.covered > 4 * EDGE ? this.covered : 0;
  }

  sizePins(percent: number) {
    this.map.getContainer().style.setProperty("--pins", String(percent / 100));
  }

  /** Shows which pins the user clicked last. */
  mark(...pins: string[]) {
    this.marked = pins;
    for (const [id, marker] of this.markers) marker.getElement()?.classList.toggle("marked", pins.includes(id));
    this.names.mark(pins);
  }

  /** Shows these roads under the pins. Where two meet, no edge lies over the other. */
  pave(roads: Road[]) {
    this.paving?.remove();
    this.roads = [];
    if (!roads.length) return;
    const pane = this.map.getPane("roads") ?? this.map.createPane("roads");
    pane.style.zIndex = "450";
    const renderer = (this.renderer ??= L.svg({ pane: "roads", padding: 0.5 }));
    const paths = roads.map((road) => pathOf(road, this.pins));
    const lines = paths.map((path) => this.places(path));
    const line = (i: number, className: string, weight: number, interactive = false) =>
      L.polyline(lines[i], { renderer, pane: "roads", className, weight, interactive, smoothFactor: 0.5 });
    const edges = roads.map((_, i) => line(i, "road-edge", 3.2));
    this.paving = L.layerGroup(edges);
    roads.forEach(({ id, draft }, i) => {
      const top = line(i, `road-top ${draft ? `draft ${draft}` : ""}`, 1.8);
      this.roads.push({ id, top, lines: [edges[i], top], bridges: L.layerGroup() });
      this.paving!.addLayer(top);
    });
    this.roads.forEach(({ bridges }, i) => {
      this.paving!.addLayer(bridges);
      this.span(bridges, paths[i]);
    });
    const { openRoad } = this.options;
    if (openRoad) {
      // Wide enough to be hit.
      roads.forEach(({ id, label }, i) => {
        const area = line(i, "road-area", 16, true).bindTooltip(label, { sticky: true });
        this.roads[i].lines.push(area);
        area.on("contextmenu", (e) => {
          L.DomEvent.stop(e.originalEvent);
          const { x, y } = this.parts(e.latlng);
          this.options.menu?.({ road: id, at: [x / PARTS, y / PARTS] }, pointOf(e));
        });
        this.paving!.addLayer(
          area.on("click", (e) => {
            // The second click of a double-click is not meant for the road.
            if (e.originalEvent.detail > 1) return;
            const { x, y } = this.parts(e.latlng);
            openRoad(id, [x / PARTS, y / PARTS]);
          }),
        );
      });
    }
    this.paving.addTo(this.map);
    this.markRoad(this.markedRoad);
  }

  markRoad(road: string | undefined) {
    this.markedRoad = road;
    for (const { id, top } of this.roads) top.getElement()?.classList.toggle("marked", id === road);
  }

  /** Draws the bridges of one road. */
  private span(to: L.LayerGroup, path: Place[]) {
    to.clearLayers();
    if (!this.kinds || !this.renderer) return;
    const { renderer } = this;
    for (const bridge of crossings(path, this.kinds).bridges) {
      for (const className of ["bridge-edge", "bridge-top"]) {
        to.addLayer(L.polyline(this.places(bridge), { renderer, pane: "roads", className, interactive: false, lineCap: "butt", smoothFactor: 0 }));
      }
    }
  }

  bridge(kinds: Kinds) {
    this.kinds = kinds;
    for (const { top, bridges } of this.roads) this.span(bridges, this.pathOnMap(top));
  }

  private pathOnMap(line: L.Polyline) {
    return (line.getLatLngs() as L.LatLng[]).map(({ lat, lng }): Place => [lng / this.size.width, 1 - lat / this.size.height]);
  }

  bendTo(road: string, line: Place[]) {
    const found = this.roads.find((r) => r.id === road);
    if (!found) return;
    const places = this.places(line);
    for (const part of found.lines) part.setLatLngs(places);
    this.span(found.bridges, line);
  }

  bend(handles: Handle[]) {
    this.handles?.remove();
    this.handles = undefined;
    const { surface } = this;
    surface.classList.remove("bending");
    if (!handles.length) return;
    const pane = this.map.getPane("handles") ?? this.map.createPane("handles");
    // Over the pins.
    pane.style.zIndex = "640";
    const marks = handles.map((handle) => {
      const icon = L.divIcon({ className: handleClass(handle), iconSize: undefined });
      const mark = L.marker(this.places([handle.at])[0], { icon, pane: "handles", draggable: true, title: handle.help });
      const stopped = (does: () => void) => (e: L.LeafletMouseEvent) => {
        L.DomEvent.stop(e.originalEvent);
        does();
      };
      mark.on("dragstart", () => {
        surface.classList.add("bending");
        mark.getElement()!.classList.add("held");
      });
      mark.on("drag", () => {
        const { x, y } = this.parts(mark.getLatLng());
        handle.drag([x / PARTS, y / PARTS]);
      });
      mark.on("dragend", () => handle.drop());
      mark.on("click", stopped(() => handle.choose()));
      mark.on("contextmenu", stopped(() => handle.remove()));
      mark.on("dblclick", stopped(() => {}));
      mark.on("keydown", (e) => {
        if (["Delete", "Backspace"].includes((e as L.LeafletKeyboardEvent).originalEvent.key)) handle.remove();
      });
      return mark;
    });
    this.handles = L.layerGroup(marks).addTo(this.map);
  }

  get aspect() {
    return this.size.width / this.size.height;
  }

  /** Shows the party's way between the roads and the pins. */
  trace(trail: Trail | undefined) {
    this.trail?.group.remove();
    this.trail = undefined;
    if (!trail) return;
    const { past, now, party } = trail;
    const pane = this.map.getPane("journey") ?? this.map.createPane("journey");
    pane.style.zIndex = "460";
    pane.style.pointerEvents = "none";
    const renderer = (this.trailRenderer ??= L.svg({ pane: "journey", padding: 0.5 }));
    const group = L.layerGroup();
    const line = (places: Place[], className: string) =>
      L.polyline(this.places(places), { renderer, pane: "journey", className, interactive: false, smoothFactor: 0.5 }).addTo(group);
    for (const places of past) {
      line(places, "way-edge past");
      line(places, "way-line past");
    }
    const lines = [line(now, "way-edge"), line(now, "way-line")];
    const icon = L.divIcon({ className: "party", html: partyToken(), iconSize: [26, 32], iconAnchor: [13, 44] });
    const token = L.marker([0, 0], { icon, interactive: false, keyboard: false, zIndexOffset: 10_000 });
    this.trail = { now, party, group: group.addTo(this.map), lines, token };
    this.travel(1);
  }

  travel(part: number) {
    if (!this.trail) return;
    const { now, party, group, lines, token } = this.trail;
    const walked = this.places(beginning(now, part, this.aspect));
    for (const line of lines) line.setLatLngs(walked);
    const at = part < 1 ? walked.at(-1) : party && this.places([party])[0];
    if (at) token.setLatLng(at).addTo(group);
    else group.removeLayer(token);
  }

  stand(party: PartyStand | undefined) {
    this.party?.remove();
    this.party = undefined;
    if (!party) return;
    const { openParty, moveParty } = this.options;
    const icon = L.divIcon({ className: "party-now", html: partySign(party.title), iconSize: [0, 0] });
    const marker = L.marker(this.places([party.at])[0], { icon, draggable: !!moveParty, interactive: !!openParty, keyboard: !!openParty, zIndexOffset: 20_000 });
    marker.on("click", () => openParty?.());
    marker.on("contextmenu", (e) => {
      L.DomEvent.stop(e.originalEvent);
      this.options.menu?.({ party: true }, pointOf(e));
    });
    marker.on("dragend", () => {
      const { x, y } = this.parts(marker.getLatLng());
      // It cannot leave the map.
      marker.setLatLng(this.place(x, y));
      moveParty?.([x / PARTS, y / PARTS]);
    });
    this.party = marker.addTo(this.map);
  }

  survey(ends: Place[], line: Place[]) {
    this.measured?.remove();
    const pane = this.map.getPane("measured") ?? this.map.createPane("measured");
    pane.style.zIndex = "470";
    pane.style.pointerEvents = "none";
    const renderer = (this.measuredRenderer ??= L.svg({ pane: "measured", padding: 0.5 }));
    const lines = (line.length ? ["measured-edge", "measured-line"] : []).map((className) =>
      L.polyline(this.places(line), { renderer, pane: "measured", className, interactive: false, smoothFactor: 0.5 }),
    );
    const icon = L.divIcon({ className: "measured-end", iconSize: [34, 34] });
    const marks = this.places(ends).map((at) => L.marker(at, { icon, pane: "measured", interactive: false, keyboard: false }));
    this.measured = L.layerGroup([...lines, ...marks]).addTo(this.map);
  }

  private places(line: Place[]) {
    return line.map(([u, v]) => this.place(u * PARTS, v * PARTS));
  }

  /** The page covers this many pixels on the left. */
  cover(left: number) {
    this.covered = left;
    this.limit();
  }

  /** Moves the map so that a pin is in the middle of what the page leaves free,
   * as far as the map reaches. One that can be seen well already stays, unless `always`. */
  reveal(id: string, always: boolean) {
    const pin = this.pins.find((p) => p.id === id);
    if (!pin) return;
    // Without its pin only the name is there to be seen.
    const at = pin.lettering?.alone ? middleOf(pin, pin.lettering) : { u: pin.x / PARTS, v: pin.y / PARTS };
    this.bring(this.place(at.u * PARTS, at.v * PARTS), pin.from_zoom, always);
  }

  revealPlace(at: Place, always: boolean) {
    if (this.bounds) this.bring(this.places([at])[0], 0, always);
  }

  /** `from` is the zoom that is needed at least, in percent. */
  private bring(at: L.LatLng, from: number, always: boolean) {
    const { map, bounds } = this;
    if (!bounds) return;
    const { x: width, y: height } = map.getSize();
    const left = this.hidden(width);
    const needed = this.fitted + Math.log2(from / 100);
    const zoom = Math.max(map.getZoom(), needed);
    const now = map.latLngToContainerPoint(at);
    const seen = now.x > left + EDGE && now.x < width - EDGE && now.y > EDGE && now.y < height - EDGE;
    if (seen && !always && zoom === map.getZoom()) return;
    const corner = map.project(bounds.getNorthWest(), zoom);
    const size = map.project(bounds.getSouthEast(), zoom).subtract(corner);
    const spot = map.project(at, zoom).subtract(corner);
    /** Where the free part begins on the map, without showing what is beyond it. */
    const begin = (spot: number, free: number, size: number) =>
      size > free ? Math.min(Math.max(spot - free / 2, 0), size - free) : (size - free) / 2;
    const start = L.point(begin(spot.x, width - left, size.x) - left, begin(spot.y, height, size.y));
    const middle = map.unproject(corner.add(start).add([width / 2, height / 2]), zoom);
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.setView(middle, zoom, { animate, duration: 0.4 });
  }

  viewNow(): View | undefined {
    if (!this.bounds) return undefined;
    const { lat, lng } = this.map.getCenter();
    return { center: [lat, lng], zoom: this.map.getZoom() };
  }

  showView(view: View) {
    if (!("zoom" in view) || !this.bounds) return false;
    // Without `reset` it is only pushed there by whole pixels, and is a little off.
    const exactly = { animate: false, reset: true };
    this.map.setView(view.center, view.zoom, exactly);
    return true;
  }

  /** Beside a page the map may be moved further, to see its left end too. */
  private limit() {
    if (this.bounds) this.map.setMaxBounds(this.bounds.pad(this.covered ? 0.75 : 0.3));
  }

  place(x: number, y: number): L.LatLng {
    return L.latLng(this.size.height * (1 - y / PARTS), (this.size.width * x) / PARTS);
  }

  /** The place on the map under a point of the window, from 0 to 1 each way. */
  under(at: { clientX: number; clientY: number }) {
    const box = this.map.getContainer().getBoundingClientRect();
    const { lat, lng } = this.map.containerPointToLatLng([at.clientX - box.left, at.clientY - box.top]);
    return { u: lng / this.size.width, v: 1 - lat / this.size.height };
  }

  seeThrough(to: boolean) {
    this.below?.remove();
    this.below = to && this.bounds && this.picture ? L.imageOverlay(this.picture, this.bounds, { className: "through", opacity: 0.55, zIndex: 2 }).addTo(this.map) : undefined;
  }

  lay(political: Political | undefined) {
    if (political === this.painted?.political || !this.bounds) return;
    this.painted?.layer.remove();
    this.painted = undefined;
    if (!political) return;
    const layer = L.svgOverlay(political.canvas as unknown as SVGElement, this.bounds, { className: "political-map" });
    this.painted = { political, layer: layer.addTo(this.map) };
  }

  // ---- painting ------------------------------------------------------------------------

  get surface() {
    return this.map.getContainer();
  }

  aim(at: { clientX: number; clientY: number }, radius?: number) {
    this.circle.hidden = radius === undefined;
    if (radius === undefined) return;
    const box = this.surface.getBoundingClientRect();
    const long = Math.max(this.size.width, this.size.height) * this.map.getZoomScale(this.map.getZoom(), 0);
    this.circle.style.width = this.circle.style.height = `${2 * radius * long}px`;
    this.circle.style.transform = `translate(${at.clientX - box.left}px, ${at.clientY - box.top}px) translate(-50%, -50%)`;
  }

  hold(to: boolean) {
    const { surface } = this;
    surface.classList.toggle("correcting", to);
    if (to) {
      this.map.dragging.disable();
      surface.addEventListener("pointerdown", this.startMoving);
      surface.addEventListener("contextmenu", noMenu);
      addEventListener("pointermove", this.move);
      addEventListener("pointerup", this.stopMoving);
      addEventListener("pointercancel", this.stopMoving);
      return;
    }
    this.map.dragging.enable();
    this.circle.hidden = true;
    this.stopMoving();
    surface.removeEventListener("pointerdown", this.startMoving);
    surface.removeEventListener("contextmenu", noMenu);
    removeEventListener("pointermove", this.move);
    removeEventListener("pointerup", this.stopMoving);
    removeEventListener("pointercancel", this.stopMoving);
  }

  private readonly startMoving = (e: PointerEvent) => {
    if (e.button === 2) this.moving = { x: e.clientX, y: e.clientY };
  };
  private readonly move = (e: PointerEvent) => {
    if (!this.moving) return;
    this.map.panBy([this.moving.x - e.clientX, this.moving.y - e.clientY], { animate: false });
    this.moving = { x: e.clientX, y: e.clientY };
  };
  private readonly stopMoving = () => (this.moving = undefined);

  private parts(at: L.LatLng) {
    const part = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * PARTS);
    return { x: part(at.lng / this.size.width), y: part(1 - at.lat / this.size.height) };
  }

  close() {
    this.forget();
    this.bar.remove();
    this.map.remove();
  }
}
