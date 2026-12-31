// The categories as boxes, as in the window of files on a computer: only what is in
// the open category is seen, and a line above tells where that is. What the boxes do
// is up to the navigation.
import { smallImageUrl, type RecordRow } from "./backend";
import { button, make } from "./dom";
import { icon, lookOf, paint, type Look } from "./look";
import { calm } from "./screens";
import { texts } from "./texts";

/** How the categories are shown is remembered on this computer, for worlds and for
 * campaigns apart. */
const keyOf = (inCampaign: boolean) => `categories of ${inCampaign ? "campaigns" : "worlds"}`;
export const showsBoxes = (inCampaign: boolean) => localStorage.getItem(keyOf(inCampaign)) === "boxes";
export const showBoxes = (inCampaign: boolean, to: boolean) =>
  localStorage.setItem(keyOf(inCampaign), to ? "boxes" : "list");

/** The two buttons for it. */
export function viewButtons(boxes: boolean, change: (boxes: boolean) => void): HTMLElement[] {
  return ([false, true] as const).map((to) => {
    const element = button("", () => change(to));
    element.append(icon(to ? "boxes" : "list"));
    element.title = to ? texts.asBoxes : texts.asList;
    element.setAttribute("aria-label", element.title);
    element.setAttribute("aria-pressed", String(to === boxes));
    return element;
  });
}

/** Something that holds others. */
export type Folder = { id: string; name: string; count: number; look: Look };

/** The picture of a box is its first child, its name and what is said below follow. */
function box(look: Look, picture: Element, name: string, below: string, onclick: () => void) {
  const item = paint(make("li"), look);
  const entry = button("", onclick);
  entry.append(picture, make("span", name), ...(below ? [make("small", below)] : []));
  // Two lines do not hold every name.
  entry.title = name;
  item.append(entry);
  return { item, entry };
}

const tile = (look: Look) => {
  const element = make("div", "", "tile");
  element.append(icon(look.sign));
  return element;
};

export function folderBox({ name, count, look }: Folder, open: () => void): HTMLElement {
  const { item } = box(look, tile(look), name, count ? texts.records(count) : "", open);
  item.className = "folder";
  return item;
}

export function recordBox(record: RecordRow, open: (event: MouseEvent) => void) {
  const look = lookOf(record.id);
  const { name, picture, standing } = record;
  let shown: HTMLElement = tile(look);
  if (picture) {
    const image = make("img");
    image.src = smallImageUrl(picture);
    image.alt = "";
    image.loading = "lazy";
    image.decoding = "async";
    image.onerror = () => image.replaceWith(tile(look));
    shown = image;
  }
  const { item, entry } = box(look, shown, name, standing ? texts.standingShort[standing] : "", () => {});
  entry.onclick = open;
  entry.className = "record";
  if (standing) entry.title = `${name}\n${texts.standing[standing]}`;
  return { item, entry };
}

export function addBox(text: string, add: () => void): HTMLElement {
  const { item } = box({ color: "soft", sign: "plus" }, tile({ color: "soft", sign: "plus" }), text, "", add);
  item.className = "add";
  return item;
}

/** Where one is, from the top down. The last one is open. */
export function pathLine(path: { name: string; open: () => void }[], more: HTMLElement[]): HTMLElement[] {
  const above = path.at(-2)!;
  const up = button("", above.open, "up");
  up.append(icon("up"));
  up.title = texts.upTo(above.name);
  up.setAttribute("aria-label", up.title);
  const places = make("div", "", "places");
  for (const [i, { name, open }] of path.entries()) {
    if (i === path.length - 1) {
      const here = make("strong", name);
      here.setAttribute("aria-current", "location");
      places.append(here);
    } else places.append(button(name, open), make("span", "›"));
  }
  return [up, places, ...more];
}

/** What is opened comes nearer, and what one returns to comes from behind. */
export function moveInto(list: HTMLElement, deeper: boolean) {
  if (calm()) return;
  const from = { opacity: 0, transform: `scale(${deeper ? 0.93 : 1.06})` };
  list.animate([from, { opacity: 1, transform: "none" }], { duration: 160, easing: "ease-out" });
}
