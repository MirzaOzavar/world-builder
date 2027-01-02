// Species and languages that the texts tell of characters. They are found in the core, and
// written only after the user approved them.
import { backend, type Overview, type WordFind, type WordList } from "./backend";
import { button, make } from "./dom";
import { leads } from "./preview";
import { READY } from "./ready-words";
import { texts } from "./texts";
import { approving, notLeftOut } from "./told";

type Options = {
  overview: () => Overview;
  openRecord: (id: string) => void;
  change: (work: () => Promise<unknown>) => void;
  takeBack: () => void;
};

const t = texts.wordLists.found;

/** What the user left out, on this computer. It comes back when the text says something else. */
const LEFT_OUT = "words left out";
const key = ({ record, word, passage }: WordFind) => JSON.stringify([record.id, word, passage]);

/** For the page of a list. */
export async function foundWords(list: WordList, options: Options): Promise<HTMLElement[]> {
  const { offers: all, in_world } = await backend.toldWords(list, READY[list]);
  if (!all.length && !in_world) return [];
  const words = { ...texts.contradicting.told, ...t, ...t[list] };
  const area = make("section", "", "found-words");
  area.append(make("h2", t.title));
  if (all.length) area.append(make("p", words.text));
  area.append(
    ...approving(all, options, {
      key,
      store: LEFT_OUT,
      words,
      says: ({ word, listed, passage, read_in }) => {
        const says = [make("b", word), make("q", passage)];
        if (read_in) {
          const where = make("span", t.on, "from");
          where.append(leads(read_in.id, button(read_in.name, () => options.openRecord(read_in.id), "named")));
          says.push(where);
        }
        if (!listed) says.push(make("small", t.isNew));
        return says;
      },
      write: (chosen) => backend.writeFoundWords(list, chosen.map((o) => [o.record.id, o.word])),
    }),
  );
  if (in_world) area.append(make("p", t.inWorld(in_world), "compared"));
  return [area];
}

/** For Contradictions, where the user looks for what Eä noticed: how many wait on the
 * pages of the lists. */
export async function foundElsewhere(openList: (list: WordList) => void): Promise<HTMLElement[]> {
  const lists: WordList[] = ["species", "languages"];
  const open = await Promise.all(
    lists.map(async (list) => notLeftOut((await backend.toldWords(list, READY[list])).offers, LEFT_OUT, key).length),
  );
  const buttons = lists.flatMap((list, i) => (open[i] ? [button(t[list].open(open[i]), () => openList(list))] : []));
  if (!buttons.length) return [];
  const line = make("p", "", "word-pages");
  line.id = "found-words";
  line.append(t.elsewhere, ...buttons);
  return [line];
}
