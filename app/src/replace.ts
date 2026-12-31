// Finding words in everything that was written in a world and its campaigns, and
// putting others in their place, after a look at every place.
import { backend, type Overview, type Passage, type Wanted } from "./backend";
import { button, labelled, make } from "./dom";
import { lookOf, paint } from "./look";
import { leads } from "./preview";
import { texts } from "./texts";
import { offerUndo } from "./undo";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** Saves what is being written, runs a change, and shows this page anew. */
  change: (work: () => Promise<unknown>) => void;
};

/** What was typed, until the application closes. */
const typed: Wanted & { to: string } = { words: "", whole: true, any_case: false, to: "" };
/** Whether the words were looked for, and not only typed. */
let looked = false;

/** Fills in what is to be corrected, such as the former name of a record. */
export function prepare(words: string, to: string) {
  Object.assign(typed, { words, to, whole: true, any_case: false });
  looked = true;
}

const SHOWN = 100;
const t = texts.replacing;

export async function replacePage(options: Options): Promise<HTMLElement[]> {
  const form = make("form", "", "replace-form");
  const words = make("input");
  const to = make("input");
  words.id = "words";
  to.id = "new-words";
  words.value = typed.words;
  to.value = typed.to;
  words.spellcheck = to.spellcheck = false;
  const whole = tick(t.whole, typed.whole);
  const case_ = tick(t.sameCase, !typed.any_case);
  const ticks = make("div", "", "ticks");
  ticks.append(whole.label, case_.label);
  form.append(labelled(t.words, words), labelled(t.to, to), ticks, make("button", t.look, "main"));
  const read = () => Object.assign(typed, { words: words.value.trim(), to: to.value.trim(), whole: whole.box.checked, any_case: !case_.box.checked });
  const look = () => {
    read();
    looked = !!typed.words;
    options.change(async () => {});
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    look();
  };
  for (const { box } of [whole, case_]) box.onchange = () => (looked ? look() : read());
  const top = [make("h1", texts.replace), make("p", t.text), form];
  if (!looked) return top;
  const { words: wanted, whole: only, any_case } = typed;
  const asked: Wanted = { words: wanted, whole: only, any_case };
  const { passages, more } = await backend.findWords(asked);
  if (!passages.length) return [...top, make("p", t.nothing(wanted), "message calm")];
  return [...top, ...found(passages, more, asked, to, options)];
}

function tick(text: string, on: boolean) {
  const box = make("input");
  box.type = "checkbox";
  box.checked = on;
  const label = make("label", "", "tick");
  label.append(box, make("span", text));
  return { box, label };
}

function found(passages: Passage[], more: boolean, asked: Wanted, to: HTMLInputElement, options: Options): HTMLElement[] {
  const on = new Set(passages);
  const boxes = new Map<Passage, HTMLInputElement>();
  /** The boxes of whole pages. */
  const pages: { box: HTMLInputElement; of: Passage[] }[] = [];
  const everything = tick(texts.selectAll, true);
  pages.push({ box: everything.box, of: passages });
  const status = make("span", "", "counts");
  status.setAttribute("role", "status");

  const replace = button("", () => {
    typed.to = to.value.trim();
    const chosen = new Map<string, { item: string; seen: string; numbers: number[] }>();
    for (const { item, seen, number } of on) {
      if (!chosen.has(item)) chosen.set(item, { item, seen, numbers: [] });
      chosen.get(item)!.numbers.push(number);
    }
    const count = on.size;
    options.change(async () => {
      await backend.replaceWords(asked, typed.to, [...chosen.values()]);
      offerUndo(t.done(count), () => options.change(() => backend.putWordsBack()));
    });
  }, "main");
  replace.id = "replace-all";
  const news: HTMLElement[] = [];
  const count = () => {
    for (const [passage, box] of boxes) box.checked = on.has(passage);
    for (const { box, of } of pages) {
      const chosen = of.filter((p) => on.has(p)).length;
      box.checked = chosen === of.length;
      box.indeterminate = chosen > 0 && chosen < of.length;
    }
    status.textContent = t.counts(on.size, passages.length);
    replace.textContent = t.replace(on.size);
    replace.disabled = !on.size || to.value.trim() === asked.words;
    replace.title = to.value.trim() === asked.words ? t.same : "";
    for (const element of news) element.textContent = to.value.trim();
  };
  to.oninput = count;
  const set = (some: Passage[], to: boolean) => {
    for (const passage of some) to ? on.add(passage) : on.delete(passage);
    count();
  };

  const list = make("ul", "", "passages");
  // Those on one page stand together already.
  const groups: Passage[][] = [];
  const key = ({ page, campaign, kind }: Passage) => `${page?.id ?? kind} ${campaign?.id}`;
  for (const passage of passages) {
    const last = groups.at(-1);
    if (last && key(last[0]) === key(passage)) last.push(passage);
    else groups.push([passage]);
  }
  const add = (some: Passage[][]) => {
    for (const group of some) {
      const { page, campaign, kind } = group[0];
      const item = make("li");
      const head = make("div", "", "head");
      const { box, label } = tick("", true);
      const name = page?.name ?? texts.kinds[kind];
      box.setAttribute("aria-label", t.allOf(name));
      box.onchange = () => set(group, box.checked);
      pages.push({ box, of: group });
      head.append(label);
      const known = page && options.overview().records.some((r) => r.id === page.id);
      if (page) paint(item, lookOf(page.id));
      head.append(known ? leads(page.id, button(name, () => options.openRecord(page.id), "name")) : make("strong", name));
      if (campaign) head.append(make("small", texts.inCampaign(campaign.name)));
      item.append(head, ...group.map(row));
      list.append(item);
    }
    count();
  };
  const row = (passage: Passage) => {
    const { box, label } = tick("", true);
    boxes.set(passage, box);
    box.onchange = () => set([passage], box.checked);
    const text = label.querySelector("span")!;
    const now = make("ins");
    news.push(now);
    const where = passage.is_name && passage.kind === "record" ? t.itsName : passage.title || texts.kinds[passage.kind];
    text.append(make("b", `${where}: `), passage.before, make("del", passage.found), " ", now, passage.after);
    label.classList.add("passage");
    return label;
  };
  // More are drawn when they are asked for. All of them count.
  let drawn = 0;
  const next = button("", () => {
    add(groups.slice(drawn, (drawn += SHOWN)));
    next.hidden = drawn >= groups.length;
    next.textContent = t.more(groups.length - drawn);
  }, "more-results");
  const bar = make("div", "", "replace-bar");
  bar.append(everything.label, status, replace);
  everything.box.onchange = () => set(passages, everything.box.checked);
  next.click();
  return [bar, ...(more ? [make("p", t.tooMany(passages.length), "hint")] : []), list, next];
}
