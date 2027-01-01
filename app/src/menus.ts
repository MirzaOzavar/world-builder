// What a right-click on a record offers, in the same order everywhere.
import { backend, type Category, type Named, type Overview } from "./backend";
import type { Carried } from "./carry";
import type { Entry, Menu } from "./context-menu";
import { askName } from "./dom";
import { lookOf } from "./look";
import { mayHold } from "./select";
import { texts } from "./texts";

type Tell = {
  overview: () => Overview;
  open: (record: string) => void;
  /** Beside the page. Nothing if there is none, or if it is the one that is open. */
  beside: (record: string) => (() => void) | undefined;
  /** Moves the map to its pin. Nothing if it has none. */
  showPin: (record: string) => (() => void) | undefined;
  depends: (record: string) => void;
  link: (record: Named) => void;
  showPlayers: (record: string) => void;
  print: (record: Named) => void;
  /** Nothing if it cannot be copied. */
  copy: (record: Named) => (() => void) | undefined;
  /** Chooses it in the list, to go on with others. Nothing where it is not seen there. */
  select?: () => void;
  arrange: (records: Carried[], to: string | undefined) => void;
  change: (work: () => Promise<unknown>) => void;
  remove: (record: Named) => void;
};

/** `from` is the category it was clicked in. */
export function recordMenu(record: Named, from: string | undefined, tell: Tell): Menu {
  const overview = tell.overview();
  const { categories, starred } = overview;
  const { id, name } = record;
  const may = (c: Category) => mayHold(overview, c, [record]);
  const holds = categories.filter((c) => c.records.includes(id));
  // Seen elsewhere, it can still be told where it is moved from if it is in one alone.
  const source = holds.find((c) => c.id === from) ?? (holds.length === 1 ? holds[0] : undefined);
  const leaves = source && may(source) ? source : undefined;
  const others = categories.filter((c) => !holds.includes(c) && may(c));
  const into = (from: string | undefined) => (): Entry[] =>
    others.map((c) => ({ text: "\u2003".repeat(c.depth) + c.name, sign: "folder", run: () => tell.arrange([{ ...record, from }], c.id) }));
  const star = starred.includes(id);
  const [beside, copy, { select }] = [tell.beside(id), tell.copy(record), tell];
  const showPin = tell.showPin(id);
  const rename = () => askName(texts.newNameFor(name), texts.rename, name, (now) => tell.change(() => backend.renameRecord(id, now)));
  return {
    title: name,
    groups: [
      [
        { text: texts.open, sign: lookOf(id).sign, run: () => tell.open(id) },
        ...(beside ? [{ text: texts.openBeside, sign: "columns", run: beside } as const] : []),
        ...(showPin ? [{ text: texts.showOnMap, sign: "map", run: showPin } as const] : []),
        { text: texts.depends.title, sign: "depends", run: () => tell.depends(id) },
      ],
      [
        { text: texts.linkToOther, sign: "link", run: () => tell.link(record) },
        ...(others.length && leaves ? [{ text: texts.moveToCategory, sign: "folder", inside: into(leaves.id) } as const] : []),
        ...(others.length ? [{ text: texts.addToCategory.replace("…", ""), sign: "plus", inside: into(undefined) } as const] : []),
        ...(leaves ? [{ text: texts.takeOut(leaves.name), sign: "close", run: () => tell.arrange([{ ...record, from: leaves.id }], undefined) } as const] : []),
      ],
      [
        { text: star ? texts.starOff : texts.starOn, sign: "star", run: () => tell.change(() => backend.setStar(id, !star)) },
        { text: texts.showing.open, sign: "eye", run: () => tell.showPlayers(id) },
        { text: texts.rename, sign: "text", run: rename },
        { text: texts.printing.open, sign: "print", run: () => tell.print(record) },
        ...(copy ? [{ text: texts.makeCopyOf, sign: "page", run: copy } as const] : []),
        ...(select ? [{ text: texts.selectThis, sign: "tick", run: select } as const] : []),
      ],
      [{ text: texts.delete, sign: "trash", deletes: true, run: () => tell.remove(record) }],
    ],
  };
}
