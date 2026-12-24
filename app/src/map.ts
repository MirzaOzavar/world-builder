import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { imageUrl, type MapView, type Pin } from "./backend";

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
    for (const pin of pins) {
      const label = document.createElement("span");
      label.textContent = pin.label;
      const icon = L.divIcon({ className: "pin", html: label, iconSize: [22, 22] });
      const marker = L.marker(this.place(pin.x, pin.y), { icon, draggable: !!this.options.movePin, title: pin.label });
      marker.on("dragend", () => {
        const { x, y } = this.parts(marker.getLatLng());
        marker.setLatLng(this.place(x, y));
        this.options.movePin?.(pin.id, x, y);
      });
      marker.on("click", () => this.options.openPin(pin.id));
      marker.addTo(this.map);
      this.markers.set(pin.id, marker);
    }
    this.mark(this.marked);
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
