// The family tree: generations from top to bottom, couples side by side, children
// below their parents. It comes from the links "parent of", "married to" and
// "sibling of" alone.
import { listIn, pack, tiesOf, type Card, type Chart, type Point, type Said, type Stroke } from "./charts";
import { texts } from "./texts";

const [WIDTH, HEIGHT] = [184, 50];
/** Between two generations, where the lines are. */
const BETWEEN = 88;
const ROW = HEIGHT + BETWEEN;
const COUPLE_GAP = 34;
const GAP = 26;
const FAMILIES_GAP = 110;
/** How often the order of a generation is looked at again. */
const ROUNDS = 10;
const PLACINGS = 24;
/** What comes after it is only a little nicer, in milliseconds. */
const LONGEST = 250;

/** What all of the drawing works with. `parents` holds no circles. */
type Kin = {
  parents: Map<string, string[]>;
  children: Map<string, string[]>;
  couples: [string, string][];
  siblings: [string, string][];
};

export function familyTree(ties: Said[], nameOf: (record: string) => string): Chart {
  const kinds = tiesOf(ties, ["parent_of", "married_to", "sibling_of"], ["married_to", "sibling_of"]);
  const parentTies = kinds.get("parent_of")!;
  const [married, siblings] = [kinds.get("married_to")!, kinds.get("sibling_of")!];
  // In a fixed order, so that the picture is the same each time.
  const byName = (a: string, b: string) => nameOf(a).localeCompare(nameOf(b)) || (a < b ? -1 : 1);

  const next = new Map<string, string[]>();
  for (const { tie } of [...parentTies, ...married, ...siblings]) {
    listIn(next, tie.from).push(tie.to);
    listIn(next, tie.to).push(tie.from);
  }
  const people = [...next.keys()].sort(byName);
  const part = new Map<string, number>();
  const parts: string[][] = [];
  for (const first of people) {
    if (part.has(first)) continue;
    const members = [first];
    part.set(first, parts.length);
    for (const one of members) {
      for (const other of next.get(one)!) {
        if (part.has(other)) continue;
        part.set(other, parts.length);
        members.push(other);
      }
    }
    parts.push(members.sort(byName));
  }
  const split = (some: Said[]) => {
    const own: Said[][] = parts.map(() => []);
    for (const one of some) own[part.get(one.tie.from)!].push(one);
    return own;
  };
  const [ofParents, ofMarried, ofSiblings] = [parentTies, married, siblings].map(split);
  const until = performance.now() + LONGEST;
  const drawn = parts.map((members, i) => drawFamily(members, ofParents[i], ofMarried[i], ofSiblings[i], until));
  return { ...pack(drawn, FAMILIES_GAP), around: around(parentTies, married, siblings) };
}

// ---- who is what to whom --------------------------------------------------------------

function around(parentTies: Said[], married: Said[], siblings: Said[]): Chart["around"] {
  const [up, down, beside] = [new Map<string, string[]>(), new Map<string, string[]>(), new Map<string, string[]>()];
  for (const { tie, sure } of parentTies) {
    if (!sure) continue;
    listIn(up, tie.to).push(tie.from);
    listIn(down, tie.from).push(tie.to);
  }
  for (const { tie, sure } of siblings) {
    if (!sure) continue;
    listIn(beside, tie.from).push(tie.to);
    listIn(beside, tie.to).push(tie.from);
  }
  return (record) => {
    /** Steps up to the common ancestor and down again. The shortest way counts. */
    const steps = new Map<string, [number, number]>([[record, [0, 0]]]);
    const add = (id: string, way: [number, number]) => {
      const known = steps.get(id);
      if (known && known[0] + known[1] <= way[0] + way[1]) return false;
      steps.set(id, way);
      return true;
    };
    const above: [string, number][] = [[record, 0]];
    const seen = new Set([record]);
    for (const [id, n] of above) {
      for (const parent of up.get(id) ?? []) {
        if (seen.has(parent)) continue;
        seen.add(parent);
        add(parent, [n + 1, 0]);
        above.push([parent, n + 1]);
      }
    }
    const below: [string, [number, number]][] = above.map(([id, n]) => [id, [n, 0]]);
    // Of some only that they are siblings is known, and not their parents.
    for (const [id, n] of above) for (const other of beside.get(id) ?? []) if (add(other, [n + 1, 1])) below.push([other, [n + 1, 1]]);
    for (const [id, [n, m]] of below) {
      for (const child of down.get(id) ?? []) if (add(child, [n, m + 1])) below.push([child, [n, m + 1]]);
    }
    steps.delete(record);

    const words = new Map<string, string>();
    const nearest = new Set<string>();
    for (const [id, [n, m]] of steps) {
      words.set(id, texts.kin(n, m));
      if (n + m === 1 || (n === 1 && m === 1)) nearest.add(id);
    }
    const direct = (some: Said[], word: (from: boolean) => string) => {
      for (const { tie, said } of some) {
        if (tie.from !== record && tie.to !== record) continue;
        const other = tie.from === record ? tie.to : tie.from;
        const what = word(tie.from === record);
        nearest.add(other);
        // Two can be more than one thing to each other.
        const before = words.get(other);
        const now = said ? `${what} (${said})` : what;
        words.set(other, before && before !== what ? `${before}, ${now}` : now);
      }
    };
    direct(parentTies, (isParent) => (isParent ? texts.kin(0, 1) : texts.kin(1, 0)));
    direct(siblings, () => texts.kin(1, 1));
    direct(married, () => texts.spouse);
    return { words, nearest };
  };
}

// ---- one family -------------------------------------------------------------------------

function drawFamily(members: string[], parentTies: Said[], married: Said[], siblings: Said[], until: number) {
  const pairs = (some: Said[]) => some.map(({ tie }): [string, string] => [tie.from, tie.to]);
  const kin = withoutCircles(members, parentTies);
  const couples = pairs(married);
  // Those with a child together stand together too.
  const isCouple = new Set(couples.map(([a, b]) => pairOf(a, b)));
  const certain = new Set(parentTies.filter((t) => t.sure).map((t) => `${t.tie.from} ${t.tie.to}`));
  const sureParents = (child: string) => kin.parents.get(child)!.filter((p) => certain.has(`${p} ${child}`));
  for (const child of members) {
    const both = sureParents(child);
    if (both.length === 2 && !isCouple.has(pairOf(both[0], both[1]))) {
      isCouple.add(pairOf(both[0], both[1]));
      couples.push([both[0], both[1]]);
    }
  }
  const row = generations(members, { ...kin, couples, siblings: pairs(siblings) });
  const { x, neighbors } = arrange(members, kin, couples, row, until);

  const cards = members.map((id): Card => ({ key: id, record: id, x: x.get(id)!, y: row.get(id)! * ROW, width: WIDTH, height: HEIGHT, note: "" }));
  const at = new Map(cards.map((c) => [c.record, c]));
  const strokes: Stroke[] = [];

  // Couples: a line between them, or below the cards that are between them.
  const joins = (a: Card, b: Card): Point[] => {
    if (a.y !== b.y) return [a, b].map(({ x, y }) => ({ x, y }));
    const [left, right] = a.x < b.x ? [a, b] : [b, a];
    if (neighbors.has(pairOf(a.record, b.record))) return [{ x: left.x + WIDTH / 2, y: a.y }, { x: right.x - WIDTH / 2, y: a.y }];
    const y = a.y + HEIGHT / 2;
    return [{ x: left.x + 30, y }, { x: left.x + 30, y: y + 12 }, { x: right.x - 30, y: y + 12 }, { x: right.x - 30, y }];
  };
  const wed = new Set(married.map(({ tie }) => pairOf(tie.from, tie.to)));
  for (const { tie, sure } of married) strokes.push({ paths: [joins(at.get(tie.from)!, at.get(tie.to)!)], kind: "couple", unsure: !sure, of: [tie.from, tie.to] });
  for (const [a, b] of couples) {
    if (wed.has(pairOf(a, b)) || !neighbors.has(pairOf(a, b))) continue;
    strokes.push({ paths: [joins(at.get(a)!, at.get(b)!)], kind: "line", unsure: false, of: [a, b] });
  }

  // Children of the same parents share a line. A rumored parent has one of their own.
  const groups = new Map<string, { parents: string[]; children: string[]; unsure: boolean }>();
  const join = (parents: string[], child: string, unsure: boolean) => {
    const key = `${unsure} ${[...parents].sort().join(" ")}`;
    const group = groups.get(key);
    if (group) group.children.push(child);
    else groups.set(key, { parents, children: [child], unsure });
  };
  const known = new Map<string, string[]>();
  for (const { tie, sure } of parentTies) {
    if (sure) listIn(known, tie.to).push(tie.from);
    else join([tie.from], tie.to, true);
  }
  for (const [child, parents] of known) join(parents, child, false);

  type Line = { of: string[]; unsure: boolean; from: Point[]; to: Point[]; row: number; left: number; right: number };
  const lines = [...groups.values()].map(({ parents, children, unsure }): Line => {
    const aside = unsure ? 14 : 0;
    const [a, b] = parents.map((p) => at.get(p)!);
    const together = parents.length === 2 && a.y === b.y && neighbors.has(pairOf(a.record, b.record));
    const from = together ? [{ x: (a.x + b.x) / 2, y: a.y }] : parents.map((p) => ({ x: at.get(p)!.x + aside, y: at.get(p)!.y + HEIGHT / 2 }));
    const to = children.map((c) => ({ x: at.get(c)!.x + aside, y: at.get(c)!.y - HEIGHT / 2 }));
    const all = [...from, ...to].map((p) => p.x);
    return { of: [...parents, ...children], unsure, from, to, row: Math.min(...children.map((c) => row.get(c)!)), left: Math.min(...all), right: Math.max(...all) };
  });
  for (const { tie, sure } of siblings) {
    const [a, b] = [at.get(tie.from)!, at.get(tie.to)!];
    // It can be seen already if they hang from the same line.
    const shared = sureParents(tie.from).some((p) => sureParents(tie.to).includes(p));
    if (shared) continue;
    if (a.y !== b.y) {
      strokes.push({ paths: [[a, b].map(({ x, y }) => ({ x, y }))], kind: "line", unsure: !sure, of: [tie.from, tie.to] });
      continue;
    }
    const to = [a, b].map((c) => ({ x: c.x - 14, y: c.y - HEIGHT / 2 }));
    lines.push({ of: [tie.from, tie.to], unsure: !sure, from: [], to, row: row.get(tie.from)!, left: Math.min(to[0].x, to[1].x), right: Math.max(to[0].x, to[1].x) });
  }

  // Lines of different families in the same place are at different heights.
  const inRow = new Map<number, Line[]>();
  for (const line of lines) listIn(inRow, line.row).push(line);
  for (const [n, some] of inRow) {
    const ends: number[] = [];
    const lane = new Map<Line, number>();
    for (const line of some.sort((a, b) => a.left - b.left || a.right - b.right)) {
      if (line.right - line.left < 0.5) continue;
      let free = ends.findIndex((end) => end < line.left - 8);
      if (free < 0) free = ends.length;
      ends[free] = line.right;
      lane.set(line, free);
    }
    const step = Math.min(13, (BETWEEN - 40) / Math.max(1, ends.length - 1));
    for (const line of some) {
      const y = n * ROW - HEIGHT / 2 - 22 - (lane.get(line) ?? 0) * step;
      const paths = [...line.from.map((p) => [p, { x: p.x, y }]), ...line.to.map((p) => [{ x: p.x, y }, p])];
      if (lane.has(line)) paths.push([{ x: line.left, y }, { x: line.right, y }]);
      strokes.push({ paths, kind: "line", unsure: line.unsure, of: line.of });
    }
  }
  return { cards, strokes };
}

const pairOf = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`);

/** Somebody who is their own ancestor would have no generation. The link that closes
 * such a circle is drawn, but moves nobody. */
function withoutCircles(members: string[], ties: Said[]): Pick<Kin, "parents" | "children"> {
  const all = new Map<string, string[]>(members.map((m) => [m, []]));
  // What is true comes first, so that a rumor closes the circle.
  for (const { tie } of [...ties].sort((a, b) => Number(b.sure) - Number(a.sure))) all.get(tie.from)!.push(tie.to);
  const parents = new Map<string, string[]>(members.map((m) => [m, []]));
  const children = new Map<string, string[]>(members.map((m) => [m, []]));
  const state = new Map<string, "open" | "done">();
  const from = (first: string) => {
    if (state.has(first)) return;
    state.set(first, "open");
    // A list instead of calls within calls, for very long lines of ancestors.
    const way = [{ id: first, next: 0 }];
    while (way.length) {
      const here = way.at(-1)!;
      const child = all.get(here.id)![here.next++];
      if (child === undefined) {
        state.set(here.id, "done");
        way.pop();
      } else if (state.get(child) !== "open") {
        children.get(here.id)!.push(child);
        parents.get(child)!.push(here.id);
        if (!state.has(child)) {
          state.set(child, "open");
          way.push({ id: child, next: 0 });
        }
      }
    }
  };
  const hasParent = new Set(ties.map((t) => t.tie.to));
  for (const one of members) if (!hasParent.has(one)) from(one);
  for (const one of members) from(one);
  return { parents, children };
}

/** The row of each: couples and siblings in the same one, parents above. */
function generations(members: string[], { children, couples, siblings }: Kin): Map<string, number> {
  const group = new Map(members.map((m) => [m, m]));
  const inside = new Map(members.map((m) => [m, [m]]));
  const reaches = (from: string, to: string) => {
    const seen = new Set([from]);
    for (const one of seen) {
      for (const person of inside.get(one)!) {
        for (const child of children.get(person)!) {
          const next = group.get(child)!;
          if (next === to) return true;
          seen.add(next);
        }
      }
    }
    return false;
  };
  const together = (a: string, b: string) => {
    const [one, other] = [group.get(a)!, group.get(b)!];
    // An uncle who married his niece stays in his own generation.
    if (one === other || reaches(one, other) || reaches(other, one)) return;
    const [stays, goes] = inside.get(one)!.length >= inside.get(other)!.length ? [one, other] : [other, one];
    for (const person of inside.get(goes)!) group.set(person, stays);
    inside.get(stays)!.push(...inside.get(goes)!);
    inside.delete(goes);
  };
  for (const [a, b] of couples) together(a, b);
  for (const [a, b] of siblings) together(a, b);
  for (const some of children.values()) for (const child of some.slice(1)) together(some[0], child);

  // From the top as far up as possible, then each one down to its children.
  const below = new Map([...inside].map(([id, some]) => [id, new Set(some.flatMap((p) => children.get(p)!.map((c) => group.get(c)!)))]));
  const above = new Map([...inside.keys()].map((id) => [id, 0]));
  for (const some of below.values()) for (const one of some) above.set(one, above.get(one)! + 1);
  const row = new Map([...inside.keys()].map((id) => [id, 0]));
  const order = [...inside.keys()].filter((id) => !above.get(id));
  for (const id of order) {
    for (const one of below.get(id)!) {
      row.set(one, Math.max(row.get(one)!, row.get(id)! + 1));
      above.set(one, above.get(one)! - 1);
      if (!above.get(one)) order.push(one);
    }
  }
  for (const id of order.reverse()) {
    const next = [...below.get(id)!].map((one) => row.get(one)!);
    if (next.length) row.set(id, Math.min(...next) - 1);
  }
  const first = Math.min(...row.values());
  return new Map(members.map((m) => [m, row.get(group.get(m)!)! - first]));
}

/** Couples that stand together, as one. `left` is the middle of its first card. */
type Block = { people: string[]; row: number; left: number };
const STEP = WIDTH + COUPLE_GAP;

/** Where each one stands from left to right. */
function arrange(members: string[], { parents, children }: Pick<Kin, "parents" | "children">, couples: [string, string][], row: Map<string, number>, until: number) {
  const partners = new Map<string, string[]>();
  for (const [a, b] of couples) {
    if (row.get(a) !== row.get(b)) continue;
    listIn(partners, a).push(b);
    listIn(partners, b).push(a);
  }
  const blockOf = new Map<string, Block>();
  const blocks: Block[] = [];
  const count = (id: string) => partners.get(id)?.length ?? 0;
  // One with several partners stands between the first two of them.
  for (const first of [...members].sort((a, b) => (count(a) === 1 ? 0 : 1) - (count(b) === 1 ? 0 : 1))) {
    if (blockOf.has(first)) continue;
    const block: Block = { people: [], row: row.get(first)!, left: 0 };
    const waiting = [first];
    while (waiting.length) {
      const one = waiting.pop()!;
      if (blockOf.has(one)) continue;
      blockOf.set(one, block);
      block.people.push(one);
      waiting.push(...(partners.get(one) ?? []).filter((p) => !blockOf.has(p)));
    }
    blocks.push(block);
  }
  const rows: Block[][] = Array.from({ length: Math.max(...row.values()) + 1 }, () => []);
  // The first order follows each line down, so that a simple tree has no crossings.
  const placed = new Set<Block>();
  const place = (first: Block) => {
    const waiting = [first];
    while (waiting.length) {
      const block = waiting.pop()!;
      if (placed.has(block)) continue;
      placed.add(block);
      rows[block.row].push(block);
      waiting.push(...block.people.flatMap((p) => children.get(p)!.map((c) => blockOf.get(c)!)).reverse());
    }
  };
  for (const block of blocks) if (block.people.every((p) => !parents.get(p)!.length)) place(block);
  for (const block of blocks) place(block);

  const x = new Map<string, number>();
  const move = (block: Block, left: number) => {
    block.left = left;
    block.people.forEach((p, i) => x.set(p, left + i * STEP));
  };
  const sameParents = (a: Block, b: Block) => {
    const [one, other] = [a, b].map((block) => new Set(block.people.flatMap((p) => parents.get(p)!)));
    return [...one].some((p) => other.has(p));
  };
  const room = (a: Block, b: Block) => (a.people.length - 1) * STEP + WIDTH + (sameParents(a, b) ? GAP : GAP * 2);
  const mean = (some: number[]) => some.reduce((sum, n) => sum + n, 0) / some.length;
  const middle = (some: string[]) => mean(some.map((p) => x.get(p)!));
  /** Where a block would like to be: below its parents, above its children, or both. */
  const wish = (block: Block, what: "up" | "down" | "both"): number | undefined => {
    const wishes: number[] = [];
    block.people.forEach((p, i) => {
      if (what !== "up" && parents.get(p)!.length) wishes.push(middle(parents.get(p)!) - i * STEP);
      if (what === "down") return;
      // The children of each couple count together.
      const byOthers = new Map<string, string[]>();
      for (const child of children.get(p)!) listIn(byOthers, parents.get(child)!.join(" ")).push(child);
      for (const some of byOthers.values()) wishes.push(middle(some) - middle(parents.get(some[0])!) + x.get(p)! - i * STEP);
    });
    return wishes.length ? mean(wishes) : undefined;
  };
  /** Gives each block of a row the place nearest to its wish that keeps the order. */
  const settle = (some: Block[], what: "up" | "down" | "both") => {
    let shift = 0;
    const groups: { wish: number; size: number; blocks: [Block, number][] }[] = [];
    some.forEach((block, i) => {
      if (i) shift += room(some[i - 1], block);
      let group = { wish: (wish(block, what) ?? block.left) - shift, size: 1, blocks: [[block, shift]] as [Block, number][] };
      while (groups.length && groups.at(-1)!.wish > group.wish) {
        const before = groups.pop()!;
        const size = before.size + group.size;
        group = { wish: (before.wish * before.size + group.wish * group.size) / size, size, blocks: [...before.blocks, ...group.blocks] };
      }
      groups.push(group);
    });
    for (const { wish, blocks } of groups) for (const [block, shift] of blocks) move(block, wish + shift);
  };
  const pass = (order: Block[][], what: "up" | "down" | "both") => {
    for (const some of what === "up" ? [...order].reverse() : order) settle(some, what);
  };
  const crossings = () => {
    let sum = 0;
    for (let n = 1; n < rows.length; n++) {
      const ends = rows[n].flatMap((b) => b.people).flatMap((p) => (parents.get(p)!.length ? [[middle(parents.get(p)!), x.get(p)!]] : []));
      ends.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      // Counts the pairs in the wrong order while sorting them.
      const sort = (list: number[]): number[] => {
        if (list.length < 2) return list;
        const [a, b] = [sort(list.slice(0, list.length >> 1)), sort(list.slice(list.length >> 1))];
        const sorted: number[] = [];
        let [i, j] = [0, 0];
        while (i < a.length || j < b.length) {
          if (j >= b.length || (i < a.length && a[i] <= b[j])) sorted.push(a[i++]);
          else {
            sorted.push(b[j++]);
            sum += a.length - i;
          }
        }
        return sorted;
      };
      sort(ends.map((e) => e[1]));
    }
    return sum;
  };

  for (const some of rows) {
    let left = 0;
    some.forEach((block, i) => {
      if (i) left += room(some[i - 1], block);
      move(block, left);
    });
  }
  pass(rows, "down");
  pass(rows, "up");
  const now = () => rows.map((some) => some.map((block) => ({ block, people: [...block.people] })));
  let [best, fewest] = [now(), crossings()];
  for (let round = 0; round < ROUNDS && fewest > 0 && performance.now() < until; round++) {
    const what = round % 2 ? "up" : "down";
    for (const some of what === "up" ? [...rows].reverse() : rows) {
      for (const block of some) {
        // A couple turns around if the parents of the one on the left are on the right.
        const pulls = block.people.map((p) => {
          const others = what === "down" ? parents.get(p)! : children.get(p)!;
          return others.length ? middle(others) : undefined;
        });
        const known = pulls.filter((p) => p !== undefined);
        const outer = [pulls[0] ?? block.left, pulls.at(-1) ?? block.left];
        if (known.length > 1 ? outer[0] > outer[1] : known.length === 1 && known[0] !== undefined && turnsAlone(pulls, block)) {
          block.people.reverse();
          move(block, block.left);
        }
      }
      const wishes = new Map(some.map((b) => [b, (wish(b, what) ?? b.left) + ((b.people.length - 1) * STEP) / 2]));
      some.sort((a, b) => wishes.get(a)! - wishes.get(b)!);
      settle(some, what);
    }
    const found = crossings();
    if (found < fewest) [best, fewest] = [now(), found];
  }
  best.forEach((some, n) => {
    rows[n] = some.map(({ block, people }) => {
      block.people = people;
      move(block, block.left);
      return block;
    });
  });
  for (let i = 0; i < PLACINGS && (i < 4 || performance.now() < until); i++) pass(rows, i % 2 ? "up" : "down");
  for (let i = 0; i < 4; i++) pass(rows, "both");

  const neighbors = new Set(blocks.flatMap(({ people }) => people.slice(1).map((p, i) => pairOf(people[i], p))));
  return { x, neighbors };
}

/** Whether the only one with relatives in the next row stands on the far side of them. */
function turnsAlone(pulls: (number | undefined)[], { left, people }: Block): boolean {
  const i = pulls.findIndex((p) => p !== undefined);
  const middle = left + ((people.length - 1) * STEP) / 2;
  return pulls[i]! < middle ? i > (people.length - 1) / 2 : i < (people.length - 1) / 2;
}
