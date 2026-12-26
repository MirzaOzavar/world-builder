// The organization chart: each organization with those who lead it, its parts below
// it, and its members in columns. It comes from the links "part of", "member of",
// "leads", "governs", "serves" and "owns" alone.
import { listIn, pack, tiesOf, type Card, type Chart, type Point, type Said, type Stroke } from "./charts";
import { texts } from "./texts";

const [WIDTH, HEIGHT] = [200, 48];
const HEAD = 40;
const LEAF = 40;
const LEAF_GAP = 8;
/** From an organization down to the line above its parts, and from there to them. */
const [TRUNK, DROP] = [20, 20];
/** Between the line at the side of a column and its cards. */
const INDENT = 18;
const GAP = 34;
const CHARTS_GAP = 90;
/** So many members stand below each other before the next column begins. */
const COLUMN = 8;

export type About = {
  nameOf: (record: string) => string;
  /** Whether it is filed as an organization, whatever is linked to it. */
  isOrganization: (record: string) => boolean;
  /** Whether it is filed as a realm, which can have a ruler. */
  isRealm: (record: string) => boolean;
};
type Below = { child: string; one: Said };
type Head = { person: string; one: Said };

export function organizationChart(ties: Said[], { nameOf, isOrganization, isRealm }: About): Chart {
  const kinds = tiesOf(ties, ["part_of", "member_of", "leads", "governs", "serves", "owns"]);
  const of = (key: string) => kinds.get(key)!;
  const organizations = new Set([...of("member_of").map((t) => t.tie.to), ...of("leads").map((t) => t.tie.to)]);
  const all = new Set(ties.flatMap(({ tie }) => [tie.from, tie.to]));
  for (const id of all) if (isOrganization(id) || isRealm(id)) organizations.add(id);

  const heads = new Map<string, Head[]>();
  const leads = new Map<string, string[]>();
  for (const one of [...of("leads"), ...of("governs")]) {
    const { from, to } = one.tie;
    // Whoever governs a town makes it no organization.
    if (from === to || !organizations.has(to)) continue;
    const known = heads.get(to)?.find((h) => h.person === from);
    if (known) {
      if (one.sure && !known.one.sure) known.one = one;
      continue;
    }
    listIn(heads, to).push({ person: from, one });
    listIn(leads, from).push(to);
  }

  /** What each one stands below, and why. */
  const above = new Map<string, Map<string, Said>>();
  const put = (child: string, parent: string, one: Said) => {
    if (child === parent) return;
    let own = above.get(child);
    if (!own) above.set(child, (own = new Map()));
    const known = own.get(parent);
    if (!known || (one.sure && !known.sure)) own.set(parent, one);
  };
  for (const key of ["part_of", "member_of"]) for (const one of of(key)) put(one.tie.from, one.tie.to, one);
  for (const one of of("owns")) if (organizations.has(one.tie.from) && organizations.has(one.tie.to)) put(one.tie.to, one.tie.from, one);
  for (const one of of("serves")) {
    // Who serves the head of an organization stands below the organization.
    const { from, to } = one.tie;
    const led = leads.get(to);
    if (!led) put(from, to, one);
    else if (!led.some((org) => leads.get(from)?.includes(org))) put(from, led.find((org) => above.get(from)?.has(org)) ?? led[0], one);
  }

  // A member of a part is not named again beside that part, and a head not as a member.
  const reaches = (from: string, to: string) => {
    const seen = new Set([from]);
    for (const id of seen) {
      if (id === to) return true;
      for (const parent of above.get(id)?.keys() ?? []) seen.add(parent);
    }
    return false;
  };
  for (const [child, parents] of above) {
    if (parents.size + (leads.get(child)?.length ?? 0) < 2) continue;
    for (const parent of [...parents.keys()]) {
      const others = [...parents.keys()].filter((p) => p !== parent);
      const nearer = [...others, ...(leads.get(child) ?? [])];
      // In a circle each is above the other, and both stay.
      if (nearer.some((id) => id !== child && reaches(id, parent) && !reaches(parent, id)) || leads.get(child)?.includes(parent)) parents.delete(parent);
    }
  }

  const byName = (a: string, b: string) => nameOf(a).localeCompare(nameOf(b)) || (a < b ? -1 : 1);
  const below = new Map<string, Below[]>();
  for (const [child, parents] of above) for (const [parent, one] of parents) listIn(below, parent).push({ child, one });
  for (const some of below.values()) some.sort((a, b) => byName(a.child, b.child));
  const isBox = (id: string) => below.has(id) || heads.has(id);

  /** Whether there is an organization in it or below it. */
  const holds = new Map<string, boolean>();
  const holdsOne = (id: string): boolean => {
    const seen = new Set([id]);
    for (const one of seen) {
      if (organizations.has(one) || holds.get(one)) return true;
      for (const { child } of below.get(one) ?? []) if (holds.get(child) !== false) seen.add(child);
    }
    for (const one of seen) holds.set(one, false);
    return false;
  };

  const drawn = new Set<string>();
  const parts: { cards: Card[]; strokes: Stroke[] }[] = [];
  const near = new Map<string, Set<string>>();
  /** What each one stands below in the chart. */
  const under = new Map<string, Set<string>>();
  let cards: Card[] = [];
  let strokes: Stroke[] = [];
  let count = 0;
  const add = (record: string, x: number, y: number, width: number, height: number, note: string, joined = false) => {
    const card: Card = { key: `${count++} ${record}`, record, x: x + width / 2, y: y + height / 2, width, height, note, joined };
    cards.push(card);
    return card;
  };
  const touch = (a: string, b: string) => {
    let up = under.get(b);
    if (!up) under.set(b, (up = new Set()));
    up.add(a);
    for (const [one, other] of [[a, b], [b, a]]) {
      let own = near.get(one);
      if (!own) near.set(one, (own = new Set()));
      own.add(other);
    }
  };

  /** What it has below it that is shown. In a realm of places only what leads to an organization. */
  const shownBelow = (id: string, inside: boolean) => (below.get(id) ?? []).filter(({ child }) => inside || holdsOne(child));

  type Box = { id: string; note: string; heads: Head[]; boxes: { box: Box; one: Said }[]; leaves: { child: string; note: string; one: Said }[]; columns: number; rows: number; width: number };
  /** Decides what stands where below an organization, from the bottom up. */
  const measure = (id: string, note: string, inside: boolean): Box => {
    drawn.add(id);
    const within = inside || organizations.has(id);
    const box: Box = { id, note, heads: [...(heads.get(id) ?? [])].sort((a, b) => byName(a.person, b.person)), boxes: [], leaves: [], columns: 0, rows: 0, width: WIDTH };
    for (const { child, one } of shownBelow(id, within)) {
      if (isBox(child) && !drawn.has(child)) box.boxes.push({ box: measure(child, one.said, within), one });
      // It is spread out only once.
      else box.leaves.push({ child, one, note: [one.said, isBox(child) && texts.shownElsewhere].filter(Boolean).join(", ") });
    }
    const { length } = box.leaves;
    // Many members make a block, not one long line.
    box.columns = length && Math.max(Math.ceil(length / COLUMN) <= 3 ? Math.ceil(length / COLUMN) : 3, Math.ceil(Math.sqrt(length / 5)));
    box.rows = box.columns && Math.ceil(length / box.columns);
    const widths = box.boxes.map((b) => b.box.width);
    if (box.columns) widths.unshift(columnsWidth(box));
    box.width = Math.max(WIDTH, widths.reduce((sum, w) => sum + w, 0) + GAP * (widths.length - 1));
    return box;
  };
  const columnsWidth = ({ columns }: Box) => columns * (INDENT + WIDTH) + (columns - 1) * GAP;

  /** Draws it into its width, and gives the card at its top. */
  const drawBox = (box: Box, left: number, top: number): Card => {
    const { id, boxes, leaves, columns, rows } = box;
    const widths = boxes.map((b) => b.box.width);
    if (columns) widths.unshift(columnsWidth(box));
    const inner = widths.reduce((sum, w) => sum + w, 0) + GAP * Math.max(0, widths.length - 1);
    const own = add(id, left + box.width / 2 - WIDTH / 2, top, WIDTH, HEIGHT, box.note);
    let y = top + HEIGHT;
    for (const { person, one } of box.heads) {
      add(person, own.x - WIDTH / 2, y, WIDTH, HEAD, [one.tie.name, one.said && `(${one.said})`].filter(Boolean).join(" "), true);
      touch(id, person);
      y += HEAD;
    }
    if (!widths.length) return own;
    const line = y + TRUNK;
    const start = y;
    let x = left + (box.width - inner) / 2;
    const join = (child: string, path: Point[], one: Said) => {
      touch(id, child);
      strokes.push({ paths: [path.map((p) => ({ ...p }))], kind: "line", unsure: !one.sure, of: [id, child] });
    };
    // Each one has the whole way from the top, so that it can stand out.
    const from = [{ x: own.x, y: start }, { x: own.x, y: line }];
    if (columns) {
      leaves.forEach(({ child, note, one }, i) => {
        const [column, row] = [Math.floor(i / rows), i % rows];
        const side = x + column * (INDENT + WIDTH + GAP);
        const card = add(child, side + INDENT, line + DROP / 2 + row * (LEAF + LEAF_GAP), WIDTH, LEAF, note);
        join(child, [...from, { x: side, y: line }, { x: side, y: card.y }, { x: side + INDENT, y: card.y }], one);
      });
      x += columnsWidth(box) + GAP;
    }
    for (const { box: part, one } of boxes) {
      const card = drawBox(part, x, line + DROP);
      join(part.id, [...from, { x: card.x, y: line }, { x: card.x, y: line + DROP }], one);
      x += part.width + GAP;
    }
    return own;
  };

  const start = (id: string) => {
    if (drawn.has(id) || !isBox(id) || !holdsOne(id)) return;
    const box = measure(id, "", false);
    if (!box.boxes.length && !box.leaves.length && !box.heads.length) return;
    [cards, strokes] = [[], []];
    drawBox(box, 0, 0);
    parts.push({ cards, strokes });
  };
  const boxes = [...new Set([...heads.keys(), ...below.keys()])].sort(byName);
  for (const id of boxes) if (!above.get(id)?.size) start(id);
  // What stands in a circle has no top. An organization is a better one than a person.
  for (const id of boxes) if (organizations.has(id)) start(id);

  return {
    ...pack(parts, CHARTS_GAP),
    around: (record) => {
      const nearest = near.get(record) ?? new Set<string>();
      // The whole way to the top matters too, with those who lead there.
      const way = new Set([record]);
      for (const id of way) for (const parent of under.get(id) ?? []) way.add(parent);
      const words = new Map([...nearest].map((id) => [id, ""]));
      for (const id of way) for (const one of [id, ...(heads.get(id) ?? []).map((h) => h.person)]) if (one !== record) words.set(one, "");
      return { words, nearest };
    },
  };
}
