import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { imageUrl, type MapView, type Pin } from "./backend";
import { pinColor, pinSign } from "./pins";

type Options = {
  openPin: (id: string) => void;
  /** Without these two the map is only looked at. */
  movePin?: (id: string, x: number, y: number) => void;
  addPin?: (x: number, y: number) => void;
};

/** Pins are stored as parts of the image, 0 to 1000000, so that they stay in
 * place when a larger or smaller drawing replaces it. */
const PARTS = 1_000_000;

export class WorldMap {
  readonly map: L.Map;
  readonly markers = new Map<string, L.Marker>();
  readonly ready: Promise<void>;
  private marked: string | undefined;
  private pins: Pin[] = [];
  private passes = (_: Pin) => true;
  /** The zoom at which the whole map just fits. */
  private fitted = 0;
  private size = { width: 1, height: 1 };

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
      zoomSnap: 0.25,
    });
    this.ready = new Promise((resolve, reject) => {
      const image = new Image();
      image.onerror = () => reject(new Error("the map image could not be shown"));
      image.onload = () => {
        this.size = { width: image.naturalWidth, height: image.naturalHeight };
        const bounds = L.latLngBounds([0, 0], [this.size.height, this.size.width]);
        L.imageOverlay(image.src, bounds).addTo(this.map);
        this.map.fitBounds(bounds);
        this.map.setMaxBounds(bounds.pad(0.3));
        this.fitted = this.map.getZoom();
        // A larger window fits the map at another zoom.
        this.map.on("resize", () => {
          this.fitted = this.map.getBoundsZoom(bounds);
          this.choose();
        });
        this.map.on("zoomend", () => this.choose());
        this.show(view.pins);
        this.map.on("dblclick", (e) => {
          const { x, y } = this.parts(e.latlng);
          options.addPin?.(x, y);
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
      const inside = document.createElement("div");
      const label = document.createElement("span");
      label.textContent = pin.label;
      const sign = pinSign(pin.icon);
      inside.append(...(sign ? [sign] : []), label);
      const size = sign ? 28 : 22;
      const icon = L.divIcon({ className: sign ? "pin with-sign" : "pin", html: inside, iconSize: [size, size] });
      const marker = L.marker(this.place(pin.x, pin.y), {
        icon,
        draggable: !!this.options.movePin,
        title: [pin.label, pin.note].filter(Boolean).join("\n"),
      });
      // Its element is made anew each time it is put on the map.
      marker.on("add", () => {
        const color = pinColor(pin.color);
        if (color) marker.getElement()!.style.background = color;
        marker.getElement()!.classList.toggle("marked", pin.id === this.marked);
      });
      marker.on("dragend", () => {
        const { x, y } = this.parts(marker.getLatLng());
        marker.setLatLng(this.place(x, y));
        this.options.movePin?.(pin.id, x, y);
      });
      marker.on("click", () => this.options.openPin(pin.id));
      this.markers.set(pin.id, marker);
    }
    this.choose();
  }

  /** Shows only the pins that pass. */
  filter(passes: (pin: Pin) => boolean) {
    this.passes = passes;
    this.choose();
  }

  /** Pins that wait for a closer look are left out until then. */
  private choose() {
    const percent = 100 * 2 ** (this.map.getZoom() - this.fitted);
    for (const pin of this.pins) {
      const marker = this.markers.get(pin.id)!;
      // The zoom goes in steps, so a little less counts too.
      const shown = this.passes(pin) && percent * 1.01 >= pin.from_zoom;
      if (shown !== this.map.hasLayer(marker)) {
        if (shown) marker.addTo(this.map);
        else marker.remove();
      }
    }
  }

  /** Shows which pin the user clicked last. */
  mark(pin: string | undefined) {
    this.marked = pin;
    for (const [id, marker] of this.markers) marker.getElement()?.classList.toggle("marked", id === pin);
  }

  place(x: number, y: number): L.LatLng {
    return L.latLng(this.size.height * (1 - y / PARTS), (this.size.width * x) / PARTS);
  }

  private parts(at: L.LatLng) {
    const part = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * PARTS);
    return { x: part(at.lng / this.size.width), y: part(1 - at.lat / this.size.height) };
  }

  close() {
    this.map.remove();
  }
}
