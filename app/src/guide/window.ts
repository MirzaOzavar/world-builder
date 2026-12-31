// The window of the user guide. It is loaded only when somebody opens it.
import "./guide.css";
import { $, button, make, withIcon } from "../dom";
import { texts } from "../texts";
import { endPointing, ring, seenOf } from "./pointing";
import { draw, search, topicOf, type Leads } from "./read";
import { TARGETS, type Target } from "./targets";
import { GUIDE } from "./text";

const t = texts.helping;
const dialog = $<HTMLDialogElement>("guide");

const field = make("input");
field.type = "search";
field.placeholder = t.search;
field.setAttribute("aria-label", t.search);
const list = make("div", "", "topics");
const content = make("div", "", "topic");
/** How far down each topic was read. */
const read = new Map<string, number>();
let open: string | undefined;

const leads: Leads = {
  open: (where) => show(where),
  show: point,
  enlarge: (url, caption) => {
    const large = $<HTMLDialogElement>("picture");
    const image = make("img");
    image.src = url;
    image.alt = caption;
    large.replaceChildren(image, make("p", caption), button(texts.close, () => large.close()));
    large.onclick = () => large.close();
    large.onclose = () => large.replaceChildren();
    large.showModal();
  },
};

function setUp() {
  const side = make("nav");
  side.setAttribute("aria-label", t.guide);
  side.append(field, list);
  const close = button(texts.close, () => dialog.close(), "main");
  dialog.setAttribute("aria-label", t.guide);
  dialog.replaceChildren(side, content, close);
  for (const { title, topics } of GUIDE) {
    list.append(make("h3", title));
    for (const topic of topics) {
      const entry = withIcon(button("", () => show(topic.id)), topic.sign, topic.title);
      entry.dataset.topic = topic.id;
      list.append(entry);
    }
  }
  field.oninput = () => (field.value.trim() ? showFound(field.value) : show(open!));
  field.onkeydown = (event) => {
    if (event.key === "Enter") content.querySelector<HTMLElement>(".hits button")?.click();
  };
}

const keepPlace = () => open && !field.value && read.set(open, content.scrollTop);

function mark(topic?: string) {
  for (const entry of list.querySelectorAll<HTMLElement>("button")) entry.setAttribute("aria-current", String(entry.dataset.topic === topic));
  list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
}

/** Opens a topic, at one of its headings if that is said. */
function show(where: string) {
  const [id, heading] = where.split("#");
  const topic = topicOf(id)!;
  keepPlace();
  field.value = "";
  open = id;
  content.replaceChildren(make("h2", topic.title), ...draw(topic, leads));
  mark(id);
  content.scrollTop = 0;
  const part = heading && [...content.querySelectorAll("h3")].find((h) => h.textContent === heading);
  if (part) {
    part.scrollIntoView({ block: "start" });
    part.focus({ preventScroll: true });
  }
}

function showFound(query: string) {
  keepPlace();
  mark();
  const hits = search(query);
  const found = make("ul", "", "hits");
  for (const { topic, heading, text } of hits) {
    const entry = button("", () => show(heading ? `${topic.id}#${heading}` : topic.id));
    const title = make("strong", heading || topic.title);
    entry.append(title, ...(heading ? [make("small", topic.title)] : []), make("span", text.length > 150 ? `${text.slice(0, 150).trimEnd()}…` : text));
    const item = make("li");
    item.append(entry);
    found.append(item);
  }
  content.replaceChildren(make("h2", texts.results(query.trim())), ...(hits.length ? [found] : [make("p", t.nothing)]));
  content.scrollTop = 0;
}

/** Without a topic, the one that was read last. */
export function openGuide(topic?: string) {
  endPointing();
  if (!dialog.firstChild) setUp();
  if (!dialog.open) dialog.showModal();
  const goesOn = !topic || topic === open;
  show(topic ?? open ?? "first-steps");
  if (goesOn) content.scrollTop = read.get(open!) ?? 0;
  content.tabIndex = -1;
  content.focus({ preventScroll: true });
}

/** Closes the guide and rings what it speaks of. The next click anywhere ends it, and
 * does what it does otherwise. */
function point(target: Target) {
  const topic = open;
  keepPlace();
  dialog.close();
  const [selector, needs] = TARGETS[target];
  // The tools that change a map may be put away.
  if (document.querySelector("#map-tools[hidden]")?.querySelector(selector)) document.querySelector<HTMLElement>("#edit-map:not([hidden])")?.click();
  // On a long page it may be further down.
  document.querySelector(`#page :is(${selector})`)?.scrollIntoView({ block: "center" });
  const seen = seenOf(selector);
  const works = seen.length && !seen.every((e) => e.matches(":disabled"));
  const words = make("div", "", "line");
  const back = button(t.back, () => openGuide(topic), "main");
  words.append(make("span", works ? t.here : t.needs[needs]), back);
  ring(seen, words, (event) => {
    if (event instanceof KeyboardEvent ? event.key === "Escape" : !words.contains(event.target as Node)) endPointing();
  });
  back.focus({ preventScroll: true });
}
