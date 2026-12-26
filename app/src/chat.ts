// Questions about the open world or campaign, and what is written there on them.
// The answers are found on this computer, by the core.
import "./chat.css";
import { backend, type Answer, type Named, type Overview, type Page, type Passage } from "./backend";
import { detailsText } from "./details";
import { $, button, make } from "./dom";
import { icon, lookOf, paint } from "./look";
import { Reading } from "./reading";
import { texts } from "./texts";

const LANGUAGE = "chat language";
/** More answers than this are taken away from the top. */
const KEPT = 40;
/** How much of an answer is shown at once, in pixels. */
const HIGH = 380;
/** How many names of a list are shown at once. */
const NAMES = 60;

export type ChatOptions = {
  overview: () => Overview;
  /** The record whose page is open. */
  openPage: () => string | undefined;
  openRecord: (id: string) => void;
  /** Until what was just written can be found, or not much longer. */
  written: () => Promise<unknown>;
  /** It was opened or closed. */
  changed: () => void;
};

type Said = { element: HTMLElement; reading?: Reading };

export class Chat {
  private readonly area = $("chat");
  private readonly log = $("chat-log");
  private readonly input = $<HTMLInputElement>("chat-input");
  private said: Said[] = [];
  /** The world or campaign that was talked about. */
  private place = "";
  /** What the last answer was about. */
  private before: string | undefined;

  constructor(private readonly options: ChatOptions) {
    this.area.setAttribute("aria-label", texts.chat);
    this.area.querySelector("h2")!.textContent = texts.chat;
    this.input.placeholder = texts.chatPlaceholder;
    this.input.setAttribute("aria-label", texts.chatPlaceholder);
    for (const [id, sign, text] of [["close-chat", "close", texts.closeChat], ["clear-chat", "trash", texts.clearChat], ["send-chat", "send", texts.sendChat]] as const) {
      $(id).append(icon(sign));
      $(id).title = text;
      $(id).setAttribute("aria-label", text);
    }
    $("close-chat").onclick = () => this.close();
    $("clear-chat").onclick = () => {
      this.clear();
      this.input.focus();
    };
    $("chat-form").onsubmit = (event) => {
      event.preventDefault();
      const question = this.input.value.trim();
      if (!question) return;
      this.input.value = "";
      void this.ask(question);
    };
    this.area.onkeydown = (event) => {
      if (event.key === "Escape") this.close();
    };
  }

  get isOpen() {
    return !this.area.hidden;
  }

  open() {
    // A creature beside a fight stands in the same place.
    $("beside").querySelector<HTMLElement>(".close")?.click();
    this.area.hidden = false;
    document.body.toggleAttribute("data-chat", true);
    this.enter();
    this.options.changed();
    this.input.focus();
  }

  close() {
    if (!this.isOpen) return;
    this.area.hidden = true;
    document.body.toggleAttribute("data-chat", false);
    this.options.changed();
  }

  /** Another world begins with an empty conversation. */
  enter() {
    if (this.place === backend.openPlace()) return;
    this.place = backend.openPlace();
    this.clear();
  }

  private clear() {
    for (const { reading } of this.said) reading?.close();
    this.said = [];
    this.before = undefined;
    this.log.replaceChildren(this.welcome());
  }

  private get words() {
    const kept = localStorage.getItem(LANGUAGE) ?? navigator.language;
    return texts.answers[kept.startsWith("tr") ? "tr" : "en"];
  }

  /** What can be asked, with names of this world. */
  private welcome() {
    const { records } = this.options.overview();
    const box = make("div", "", "welcome");
    const { words } = this;
    box.append(make("p", words.welcome));
    const open = records.find((r) => r.id === this.options.openPage());
    const one = open ?? records[0];
    const examples = [...(one ? [words.askAbout(one.name)] : []), ...words.examples];
    box.append(...examples.map((question) => button(question, () => void this.ask(question), "example")));
    return box;
  }

  private add(element: HTMLElement, reading?: Reading) {
    this.log.querySelector(".welcome")?.remove();
    this.log.append(element);
    this.said.push({ element, reading });
    while (this.said.length > 2 * KEPT) {
      const first = this.said.shift()!;
      first.reading?.close();
      first.element.remove();
    }
  }

  async ask(question: string) {
    const { place } = this;
    this.add(make("p", question, "question"));
    const waiting = make("div", "…", "answer");
    this.log.append(waiting);
    this.log.scrollTop = this.log.scrollHeight;
    const reading = new Reading();
    const element = make("div", "", "answer");
    try {
      await this.options.written();
      const answer = await backend.ask(question, this.before ?? this.options.openPage() ?? null);
      if (answer.turkish !== null) localStorage.setItem(LANGUAGE, answer.turkish ? "tr" : "en");
      const content = await this.content(answer, reading);
      if (place !== this.place) return waiting.remove();
      element.append(...content);
      if (answer.reply === "about") this.before = answer.record.id;
    } catch (error) {
      element.append(make("p", String(error), "message"));
    }
    waiting.remove();
    if (place !== this.place) return reading.close();
    this.add(element, reading);
    this.shorten(element);
    // The question stays in view above a long answer.
    this.said.at(-2)?.element.scrollIntoView({ block: "start" });
  }

  /** The rest of a long answer waits behind a button. */
  private shorten(element: HTMLElement) {
    const body = element.querySelector<HTMLElement>(".whole");
    if (!body || body.scrollHeight <= HIGH * 1.3) return;
    body.style.maxHeight = `${HIGH}px`;
    body.classList.add("cut");
    const rest = button(this.words.showAll, () => {
      body.style.maxHeight = "";
      body.classList.remove("cut");
      rest.remove();
    });
    rest.className = "rest";
    body.after(rest);
  }

  // ---- what an answer looks like -------------------------------------------------

  private record({ id, name }: Named, text = name) {
    return paint(button(text, () => this.options.openRecord(id), "record"), lookOf(id));
  }

  private names(records: Named[], choose?: (one: Named) => void) {
    const list = make("div", "", "names");
    const show = (some: Named[]) =>
      some.map((one) => {
        const entry = this.record(one);
        if (choose) entry.onclick = () => choose(one);
        return entry;
      });
    list.append(...show(records.slice(0, NAMES)));
    if (records.length > NAMES) {
      const rest = button(this.words.showAll, () => rest.replaceWith(...show(records.slice(NAMES))));
      list.append(rest);
    }
    return list;
  }

  private passages(passages: Passage[]) {
    return passages.map(({ record, title, text }): HTMLElement => {
      const part = make("blockquote");
      const from = make("footer");
      from.append(this.record(record), ...(title ? [make("small", title)] : []));
      part.append(make("p", text), from);
      return part;
    });
  }

  private async content(answer: Answer, reading: Reading): Promise<HTMLElement[]> {
    const { words } = this;
    switch (answer.reply) {
      case "about":
        return this.about(answer, reading);
      case "between": {
        const { first, second, links, shared, passages } = answer;
        const { calendar } = this.options.overview();
        const ties = links.map((link) => {
          const line = make("p", "", "tie");
          const said = detailsText(link.details, calendar);
          line.append(this.record(first), ` ${link.label} `, this.record(second), said ? ` (${said})` : "");
          return line;
        });
        const nothing = !links.length && !passages.length && !shared.length;
        const parts: HTMLElement[] = [make("p", nothing ? words.nothingBetween(first.name, second.name) : words.between(first.name, second.name)), ...ties];
        if (passages.length) parts.push(make("h3", words.writtenOfBoth), ...this.passages(passages));
        if (shared.length) parts.push(make("h3", words.linkedToBoth), this.names(shared));
        if (nothing) parts.push(this.names([first, second], (one) => void this.ask(words.askAbout(one.name))));
        return parts;
      }
      case "list": {
        const { name, of, listed, records } = answer;
        if (!records.length) return [make("p", words.noneListed(of?.name))];
        const what = name ? `${name}: ` : "";
        return [make("p", what + words.listed[listed](records.length, of?.name)), this.names(records)];
      }
      case "which":
        return [make("p", words.which), this.names(answer.records, (one) => void this.ask(words.askAbout(one.name)))];
      case "passages":
        return [make("p", words.onlyTexts), ...this.passages(answer.passages)];
      case "nothing":
        return [make("p", words.nothing)];
      case "greeting":
        return [make("p", words.greeting)];
    }
  }

  private async about(answer: Extract<Answer, { reply: "about" }>, reading: Reading) {
    const { words } = this;
    const { record, guessed, not_written, elsewhere, more } = answer;
    const page = await backend.page(record.id);
    const head = make("h3", "", "subject");
    head.append(icon(lookOf(record.id).sign), this.record(record));
    const parts: HTMLElement[] = [paint(head, lookOf(record.id))];
    if (guessed) parts.push(make("p", words.guessed(record.name)));
    if (not_written) parts.push(make("p", words.notWritten));
    const shown = answer.parts ? only(page, new Set(answer.parts)) : page;
    const whole = make("div", "", "whole");
    whole.append(...reading.show(shown, this.options.overview(), this.options.openRecord));
    if (whole.childElementCount) parts.push(whole);
    else if (!elsewhere.length && !not_written) parts.push(make("p", words.onlyAName));
    if (elsewhere.length) parts.push(make("h3", words.elsewhere), ...this.passages(elsewhere));
    if (more) parts.push(make("p", words.moreElsewhere, "soft"));
    return parts;
  }
}

/** A page with nothing but these parts. */
function only(page: Page, parts: Set<string>): Page {
  const has = ({ id }: { id: string }) => parts.has(id);
  const fields = page.fields.map((f) => ({ ...f, values: f.values.filter(has), links: f.links.filter(has) }));
  return {
    ...page,
    names: [],
    pictures: [],
    event: page.event && has(page.event) ? page.event : null,
    fields: fields.filter((f) => f.values.length || f.links.length),
    sections: page.sections.filter(has),
    links: page.links.filter(has),
  };
}
