// Records that may be the same thing written twice, and joining two of them.
import { backend, type Named, type Overview } from "./backend";
import { $, ask, button, make, nameForm } from "./dom";
import { recordChoices } from "./fields";
import { leads } from "./preview";
import { texts } from "./texts";
import { takingBack } from "./undo";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  /** Does it, then draws the page of similar records anew. */
  change: (work: () => Promise<unknown>) => void;
};

/** Pairs the user called different, on this computer. */
const DIFFERENT = "different records";
const key = (a: Named, b: Named) => [a.id, b.id].sort().join(" ");
const different = () => new Set<string>(JSON.parse(localStorage.getItem(DIFFERENT) ?? "[]"));

/** The last joining, until the application closes or another one is made. */
let last: { keep: Named; gone: Named } | undefined;

const SHOWN = 100;

export async function similarPage(options: Options): Promise<HTMLElement[]> {
  const known = different();
  const pairs = (await backend.similar()).filter(([a, b]) => !known.has(key(a, b)));
  const list = make("ul", "", "pairs");
  for (const [a, b] of pairs.slice(0, SHOWN)) {
    const item = make("li");
    const both = make("div");
    both.append(
      leads(a.id, button(a.name, () => options.openRecord(a.id))),
      make("small", texts.or),
      leads(b.id, button(b.name, () => options.openRecord(b.id))),
    );
    const apart = button(texts.areDifferent, () =>
      options.change(async () => {
        localStorage.setItem(DIFFERENT, JSON.stringify([...different(), key(a, b)]));
      }),
    );
    item.append(both, button(texts.join, () => void askToJoin(a, b, options.change), "main"), apart);
    list.append(item);
  }
  return [make("h1", texts.similar), ...undoLine(options), make("p", pairs.length ? texts.similarText : texts.noSimilar), list];
}

function undoLine(options: Options): HTMLElement[] {
  // It may be of another world, or brought back in another way.
  const { records } = options.overview();
  if (!last || !records.some((r) => r.id === last!.keep.id)) return [];
  const { keep, gone } = last;
  const line = make("div", "", "standing");
  const undo = button(texts.undo, () =>
    options.change(async () => {
      await takingBack(backend.separateRecords);
      last = undefined;
    }),
  );
  line.id = "joined";
  line.append(make("span", texts.joined(gone.name, keep.name)), button(texts.openIt(keep.name), () => options.openRecord(keep.id)), undo);
  return [line];
}

/** Lets the user choose which one stays. */
export async function askToJoin(a: Named, b: Named, change: Options["change"]) {
  const dialog = $<HTMLDialogElement>("ask");
  const choose = (id: string) => {
    dialog.close();
    const [keep, gone] = id === a.id ? [a, b] : [b, a];
    change(async () => {
      await backend.joinRecords(keep.id, gone.id);
      last = { keep, gone };
    });
  };
  const choices = await recordChoices([a, b], choose);
  ask(texts.joinTitle, texts.joinText, [...choices, button(texts.cancel, () => dialog.close())]);
}

/** Joins a record with any other one, whatever their names. */
export function askOther(record: Named, records: Named[], change: Options["change"]) {
  const dialog = $<HTMLDialogElement>("ask");
  const others = records.filter((r) => r.id !== record.id);
  const message = make("p", "", "message");
  const lower = (name: string) => name.toLocaleLowerCase("tr");
  const { form, input } = nameForm(texts.addRecordTo, texts.next, (name) => {
    input.blur();
    const found = others.filter((r) => lower(r.name) === lower(name));
    if (!found.length) {
      message.textContent = texts.noSuchRecord(name);
    } else if (found.length === 1) void askToJoin(record, found[0], change);
    else {
      const chosen = (id: string) => void askToJoin(record, found.find((r) => r.id === id)!, change);
      void recordChoices(found, chosen).then((choices) =>
        ask(texts.whichRecordHere(name), "", [...choices, button(texts.cancel, () => dialog.close())]),
      );
    }
  });
  const known = make("datalist");
  known.id = "records-to-join";
  known.append(...[...new Set(others.map((r) => r.name))].map((name) => new Option(name, name)));
  input.setAttribute("list", known.id);
  form.append(known, button(texts.cancel, () => dialog.close()));
  ask(texts.joinWith(record.name), texts.joinWithText, [form, message]);
}
