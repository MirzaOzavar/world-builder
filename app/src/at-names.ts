// Names after an @ in a field of one line, such as the name of a step. The field shows
// "@Grey Inn", and what is stored has a link to that record in its place.
import { backend, type Named } from "./backend";
import { make } from "./dom";
import { fit, plain } from "./linking";
import { icon, lookOf, paint } from "./look";
import { linkText, partsOf } from "./record-links";
import { texts } from "./texts";

export type AtOptions = {
  records: () => Named[];
  /** Called when a record was created from the field. */
  recordAdded: () => void;
  onError: (error: unknown) => void;
};

const LETTER = /[\p{L}\p{N}\p{M}]/u;
/** The most that are offered, and the longest name that is looked for. */
const OFFERED = 8;
const LONGEST = 60;

/** Whether an @ here begins a name, and is not within an address. */
const begins = (text: string, at: number) => text[at] === "@" && !(at && LETTER.test(text[at - 1]));

/** The longest of these names that a text begins with, as a whole word. */
function nameAt(text: string, names: Named[]): Named[] {
  let found: Named[] = [];
  for (const one of names) {
    const { length } = one.name;
    if (!length || length < (found[0]?.name.length ?? 0) || LETTER.test(text[length] ?? "")) continue;
    if (plain(text.slice(0, length)) !== plain(one.name)) continue;
    if (length > (found[0]?.name.length ?? 0)) found = [];
    found.push(one);
  }
  return found;
}

/** Makes a link of each name of a record that stands after an @. `picked` are those that
 * were chosen from the list; of others with the same name nobody knows which is meant. */
export function withLinks(text: string, records: Named[], picked: Named[] = []): string {
  const left = [...picked];
  let result = "";
  for (let at = 0; at < text.length; at++) {
    if (begins(text, at)) {
      const rest = text.slice(at + 1);
      const [chosen] = nameAt(rest, left);
      const known = nameAt(rest, records);
      const longer = (known[0]?.name.length ?? 0) > (chosen?.name.length ?? 0);
      const one = longer ? (known.length === 1 ? known[0] : undefined) : chosen;
      if (one) {
        // The same name can be chosen twice for two records, in this order.
        if (one === chosen && left.filter((p) => p.name === one.name).length > 1) left.splice(left.indexOf(one), 1);
        const now = records.find((r) => r.id === one.id)?.name ?? one.name;
        result += linkText({ id: one.id, name: now }, one.name);
        at += one.name.length;
        continue;
      }
    }
    result += text[at];
  }
  return result;
}

type Entry = { name: string; record?: Named };

/** Offers records in a field as soon as an @ is typed. */
export class AtNames {
  private picked: Named[] = [];
  private readonly list = make("ul", "", "suggestions");
  private entries: Entry[] = [];
  private chosen = -1;
  /** The @ whose list was closed with Escape. */
  private closed = -1;

  constructor(
    private readonly input: HTMLInputElement,
    private readonly options: AtOptions,
  ) {
    input.addEventListener("input", () => this.look());
    input.addEventListener("blur", () => this.hide());
    input.addEventListener("keydown", (event) => this.key(event));
  }

  /** Shows a stored name in the field. */
  show(written: string) {
    this.picked = [];
    const parts = partsOf(written).map(({ words, record }) => {
      if (record) this.picked.push({ id: record, name: words });
      return record ? `@${words}` : words;
    });
    this.input.value = parts.join("");
  }

  /** What is stored for a text of this field. */
  written(text: string): string {
    return withLinks(text, this.options.records(), this.picked);
  }

  clear() {
    this.input.value = "";
    this.picked = [];
    this.hide();
  }

  /** The @ before the cursor and what is typed after it, unless that name is complete. */
  private typed(): { at: number; words: string } | undefined {
    const { value, selectionStart: end } = this.input;
    if (end === null || end !== this.input.selectionEnd) return undefined;
    const at = value.lastIndexOf("@", end - 1);
    const words = value.slice(at + 1, end);
    if (at < 0 || !end || !begins(value, at) || words.length > LONGEST || /^\s/.test(words)) return undefined;
    const [done] = nameAt(words, this.picked);
    return done && words.length > done.name.length ? undefined : { at, words };
  }

  private look() {
    const typed = this.typed();
    if (typed?.at !== this.closed) this.closed = -1;
    if (!typed || typed.at === this.closed) return this.hide();
    const wanted = plain(typed.words.trim());
    const records = this.options.records();
    const found = records.flatMap((record) => {
      const how = fit(record.name, wanted);
      return how === undefined ? [] : [{ record, how }];
    });
    this.entries = found
      .sort((a, b) => a.how - b.how)
      .slice(0, OFFERED)
      .map(({ record }) => ({ name: record.name, record }));
    // With nothing found the text just goes on, and Enter does what it does without a list.
    this.chosen = this.entries.length ? 0 : -1;
    // After a whole name comes the rest of the sentence.
    const goesOn = !found.length && nameAt(typed.words, records).length;
    if (wanted && !goesOn && !records.some((r) => plain(r.name) === wanted)) this.entries.push({ name: typed.words.trim() });
    this.draw();
  }

  private draw() {
    const { entries, input, list } = this;
    if (!entries.length) return this.hide();
    list.replaceChildren(
      ...entries.map((entry, i) => {
        const item = make("li");
        const { record } = entry;
        if (record) paint(item, lookOf(record.id)).append(icon(lookOf(record.id).sign));
        item.append(make("span", record ? record.name : texts.create(entry.name)));
        item.classList.toggle("chosen", i === this.chosen);
        item.addEventListener("mousedown", (event) => {
          event.preventDefault();
          this.take(entry);
        });
        return item;
      }),
    );
    // What is open as a dialog lies over everything else.
    (input.closest("dialog") ?? document.body).append(list);
    const at = input.getBoundingClientRect();
    const { width, height } = list.getBoundingClientRect();
    const below = at.bottom + 4 + height <= innerHeight || at.top < height + 4;
    list.style.left = `${Math.max(8, Math.min(at.left, innerWidth - width - 8))}px`;
    list.style.top = `${below ? at.bottom + 4 : at.top - 4 - height}px`;
  }

  private hide() {
    this.list.remove();
    this.entries = [];
  }

  private key(event: KeyboardEvent) {
    const { entries } = this;
    if (!entries.length || event.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      this.chosen = this.chosen < 0 && step < 0 ? entries.length - 1 : (this.chosen + step + entries.length) % entries.length;
      this.draw();
    } else if (event.key === "Escape") {
      this.closed = this.typed()?.at ?? -1;
      this.hide();
    } else if ((event.key === "Enter" || event.key === "Tab") && entries[this.chosen]) this.take(entries[this.chosen]);
    else return;
    // The keys are for the list, not for the field or its dialog.
    event.preventDefault();
    event.stopPropagation();
  }

  private take({ name, record }: Entry) {
    const { input, options } = this;
    const typed = this.typed();
    this.hide();
    if (!typed) return;
    const { at, words } = typed;
    const put = (one: Named) => {
      // While it was created the text may have become another.
      if (input.value.slice(at + 1, at + 1 + words.length) !== words) return;
      const rest = input.value.slice(at + 1 + words.length);
      const begin = `${input.value.slice(0, at)}@${one.name}${/^\s/.test(rest) ? "" : " "}`;
      // Those before it in the text stay before it.
      const before = [...input.value.slice(0, at).matchAll(/@/g)].filter(({ index }) => begins(input.value, index)).length;
      this.picked.splice(before, 0, one);
      input.value = begin + rest;
      input.setSelectionRange(begin.length, begin.length);
    };
    if (record) return put(record);
    backend
      .addRecord(name)
      .then((id) => {
        put({ id, name });
        options.recordAdded();
      })
      .catch(options.onError);
  }
}
