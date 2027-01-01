// A small card with the beginning of a page, for a link that the pointer rests on.
import { backend, imageUrl, type Overview, type Page } from "./backend";
import { whenText } from "./dates";
import { $, make } from "./dom";
import { plainText } from "./history";
import { icon, lookOf, paint } from "./look";
import { recordOf as recordIn } from "./record-links";
import { setting } from "./settings";
import { texts } from "./texts";

/** So long the pointer rests before the card appears, so that none flashes up on the
 * way over a page. */
const RESTS = 350;
/** Letters of the text that are shown. */
const LONGEST = 260;
const GAP = 8;

/** Says of a button to which record it leads. */
export function leads<T extends HTMLElement>(record: string, element: T): T {
  element.dataset.leads = record;
  return element;
}

const LINKS = '[data-leads], a[href^="record:"]';
const recordOf = (link: HTMLElement) => link.dataset.leads ?? recordIn(link.getAttribute("href")!)!;

/** The record that a link in the window leads to. Players only read. */
export function linkedRecord(target: Element): string | undefined {
  const link = target.closest<HTMLElement>(`${LINKS}, [data-found]`);
  return link && !link.closest("#players") ? (link.dataset.found ?? recordOf(link)) : undefined;
}

let card: HTMLElement | undefined;
let over: HTMLElement | undefined;
let timer: number | undefined;

function hide() {
  clearTimeout(timer);
  over = undefined;
  card?.remove();
  card = undefined;
}

export function setUpPreviews(overview: () => Overview, onError: (error: unknown) => void) {
  document.addEventListener("pointerover", (event) => {
    // A finger does not rest over anything.
    const link = event.pointerType === "touch" || setting("previews") === "off" ? null : (event.target as Element).closest<HTMLElement>(LINKS);
    if (link === (over ?? null)) return;
    hide();
    if (!link) return;
    over = link;
    timer = window.setTimeout(() => void show(link, overview()).catch(onError), RESTS);
  });
  document.documentElement.addEventListener("pointerleave", hide);
  for (const type of ["pointerdown", "keydown", "scroll", "wheel"]) document.addEventListener(type, hide, true);
}

async function show(link: HTMLElement, overview: Overview) {
  const forPlayers = !!link.closest("#players");
  // It may have been deleted.
  const page = await backend.page(recordOf(link), forPlayers, $("players").dataset.player).catch(() => undefined);
  if (over !== link || !link.isConnected || !page) return;
  card = draw(page, overview, forPlayers);
  // What is open as a dialog lies over everything else.
  (link.closest("dialog") ?? document.body).append(card);
  // A link can go over two lines.
  const at = link.getClientRects()[0] ?? link.getBoundingClientRect();
  const { width, height } = card.getBoundingClientRect();
  const below = at.bottom + GAP + height <= innerHeight || at.top < height + GAP;
  card.style.left = `${Math.max(GAP, Math.min(at.left, innerWidth - width - GAP))}px`;
  card.style.top = `${Math.max(GAP, below ? at.bottom + GAP : at.top - GAP - height)}px`;
}

/** What kind of page it is. Players hear neither of templates nor of categories. */
function kindOf(page: Page, { templates, categories, calendar }: Overview, forPlayers: boolean): string {
  const template = templates.find((t) => t.id === page.template)?.name;
  const category = categories.find((c) => page.categories.includes(c.id))?.name;
  const session = page.session && texts.session(page.session.number);
  const heading = page.heading.now === "others" ? undefined : texts.headings[page.heading.now];
  const kind = forPlayers ? heading : (session ?? template ?? category);
  return [kind, page.event && whenText(page.event.when, calendar)].filter(Boolean).join(" · ");
}

/** The first sentences that are written on it, of a field if there are no others. */
function beginning({ sections, fields }: Page): string {
  const written = [...sections, ...fields.flatMap((f) => f.values)].flatMap(({ content }) =>
    content.type === "text" ? plainText(content.value).replace(/\s+/g, " ").trim() || [] : [],
  );
  const [text = ""] = written;
  if (text.length <= LONGEST) return text;
  const cut = text.slice(0, LONGEST);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), LONGEST / 2))} …`;
}

function draw(page: Page, overview: Overview, forPlayers: boolean): HTMLElement {
  const look = lookOf(page.id);
  const element = paint(make("div", "", "preview"), look);
  element.setAttribute("role", "tooltip");
  const [picture] = page.pictures;
  if (picture) {
    const image = make("img");
    image.src = imageUrl(picture.image);
    image.alt = "";
    image.decoding = "async";
    element.append(image);
  }
  const head = make("div", "", "name");
  head.append(icon(look.sign), make("strong", page.name));
  const kind = kindOf(page, overview, forPlayers);
  const text = beginning(page);
  element.append(head, ...(kind ? [make("small", kind)] : []), make("p", text || texts.nothingWritten, text ? "" : "hint"));
  return element;
}
