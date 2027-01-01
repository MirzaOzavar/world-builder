// Which of the players see something: all of them, or some that are chosen one by one.
// Only a campaign has players. They are the pages in its category “Player Characters”.
import { backend, type Named, type Overview } from "./backend";
import { $, ask, button, make } from "./dom";
import { texts } from "./texts";

/** `players` counts only while it is not open to all. */
export type Seen = { open: boolean; players: string[] };
export const EVERYONE: Seen = { open: true, players: [] };
export const NOBODY: Seen = { open: false, players: [] };

export const isSeen = ({ open, players }: Seen) => open || players.length > 0;
export const isSame = (a: Seen, b: Seen) =>
  a.open === b.open && (a.open || (a.players.length === b.players.length && a.players.every((p) => b.players.includes(p))));

/** Nothing in the world itself, which has no players. */
export const playersOf = (overview: Overview): Named[] | undefined => overview.campaign?.players.slice();
export const audienceOf = ({ campaign }: Overview, { id, open }: { id: string; open: boolean }): Seen => ({
  open,
  players: open ? [] : (campaign?.shown_to[id] ?? []),
});
/** Nothing if all see it, or nobody. */
export function namesOf(seen: Seen, players: Named[] = []): string {
  if (seen.open) return "";
  return players.filter((p) => seen.players.includes(p.id)).map((p) => p.name).join(", ");
}

/** What the list needs of the window to add a player. */
let main: { records: () => Named[]; added: () => void; onError: (error: unknown) => void };
export const setUpPlayers = (tell: typeof main) => void (main = tell);

/** A field that makes a page the character of a player. The list stands in a form, so
 * this is none of its own. */
function playerAdder(players: Named[], added: (player: Named) => void): HTMLElement {
  const area = make("div", "", "add-player");
  const input = make("input");
  input.placeholder = texts.who.add;
  input.setAttribute("aria-label", texts.who.add);
  const known = make("datalist");
  known.id = `players-${crypto.randomUUID()}`;
  input.setAttribute("list", known.id);
  const said = make("small");
  said.setAttribute("role", "status");
  const free = () => main.records().filter((r) => !players.some((p) => p.id === r.id));
  const offer = () => known.replaceChildren(...[...new Set(free().map((r) => r.name))].map((name) => new Option(name, name)));
  const add = async () => {
    const name = input.value.trim();
    if (!name) return input.focus();
    const same = (r: Named) => r.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr");
    const found = free().filter(same);
    if (found.length !== 1) {
      said.textContent = found.length ? texts.who.several(name) : texts.who.none(name);
      return;
    }
    const [{ id, name: called }] = found;
    await backend.addPlayer(id);
    input.value = said.textContent = "";
    players.push({ id, name: called });
    added({ id, name: called });
    offer();
    main.added();
  };
  const run = () => void add().catch(main.onError);
  input.onkeydown = (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    run();
  };
  offer();
  area.append(input, known, button(texts.add, run), said);
  return area;
}

/** All players, and under them each one. Who is added here joins `players`. Without `start` what is there is seen by
 * different players, and the first click decides for all of it. */
export function whoList(players: Named[], start: Seen | undefined, changed: (to: Seen) => void) {
  const element = make("fieldset", "", "who");
  element.append(make("legend", texts.who.legend));
  let now = start;
  const row = (name: string, of: string) => {
    const label = make("label", "", of);
    const box = make("input");
    box.type = "checkbox";
    label.append(box, make("span", name));
    list.append(label);
    return box;
  };
  const list = make("div");
  const all = row(texts.who.all, "all");
  const boxes: HTMLInputElement[] = [];
  const addRow = ({ id, name }: Named) => {
    const box = row(name, "one");
    box.onchange = () => {
      const before = !now ? [] : now.open ? players.map((p) => p.id) : now.players;
      const others = before.filter((p) => p !== id);
      // Ticking them all one by one leaves out who joins later, so it is not “all”.
      set({ open: false, players: box.checked ? [...others, id] : others });
    };
    boxes.push(box);
  };
  const draw = () => {
    const some = !now || (!now.open && now.players.length > 0);
    all.checked = !!now?.open;
    all.indeterminate = some;
    hint.textContent = !now ? texts.who.mixed : players.length ? texts.who.later : texts.who.noPlayers;
    boxes.forEach((box, n) => {
      box.checked = !!now && (now.open || now.players.includes(players[n].id));
      box.indeterminate = !now;
    });
  };
  const set = (to: Seen) => {
    now = to;
    draw();
    changed(to);
  };
  all.onchange = () => set(all.checked ? EVERYONE : NOBODY);
  players.forEach(addRow);
  const hint = make("small");
  const adder = playerAdder(players, (player) => {
    addRow(player);
    draw();
  });
  element.append(list, adder, hint);
  draw();
  return {
    element,
    show: (to: Seen | undefined) => {
      now = to;
      draw();
    },
  };
}

/** Asks who sees one thing. */
export function askWho(title: string, text: string, players: Named[], start: Seen, then: (to: Seen) => void, canBeNobody = true) {
  const dialog = $<HTMLDialogElement>("ask");
  let to = start;
  const save = make("button", texts.save, "main");
  const list = whoList(players, start, (now) => {
    to = now;
    save.disabled = !canBeNobody && !isSeen(to);
  });
  const buttons = make("div", "", "buttons");
  buttons.append(save, button(texts.cancel, () => dialog.close()));
  const form = make("form");
  form.append(list.element, buttons);
  form.onsubmit = (event) => {
    event.preventDefault();
    dialog.close();
    then(to);
  };
  ask(title, text, [form]);
}
