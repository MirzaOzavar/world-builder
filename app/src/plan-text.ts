// Reads steps out of a text: a line that is typed, or a whole plan that was written
// elsewhere, with its headings and bullets.

/** A name, and how far it stands under the steps before it. */
export type NewStep = [name: string, level: number];

const DEEPEST = 2;
/** What a heading of the plan begins with: "IV — ", "3. ", "II) ". */
const NUMBERED = /^(?:[IVXL]{1,6}|\d{1,2})\s*(?:[.):]|\s[-–—])\s*(?=\S)/;
/** Signs of a list, and how deep they stand. */
const SIGNS: [RegExp, number][] = [
  [/^(?:[•●‣*]|[-–—](?=\s))\s*/, 1],
  [/^(?:[○◦▪■▫]|o(?=\s))\s*/, 2],
];
const TAB = 4;

/** The steps of a text, one for each line. */
export function stepsIn(text: string): NewStep[] {
  const steps: NewStep[] = [];
  const lines = text.replace(/\r/g, "").split("\n").filter((line) => line.trim());
  const indents = rising(lines.map(indentOf));
  // The same sign can stand at several depths.
  const depths = new Map(SIGNS.map((sign) => [sign, rising(lines.filter((line) => signOf(line) === sign).map(indentOf))]));
  let hasSigns = false;
  for (const line of lines) {
    const said = line.trim();
    const sign = signOf(line);
    const deeper = indents.indexOf(indentOf(line));
    if (sign) {
      hasSigns = true;
      const name = said.replace(sign[0], "").trim();
      if (name) steps.push([name, sign[1] + depths.get(sign)!.indexOf(indentOf(line))]);
      continue;
    }
    if (NUMBERED.test(said)) {
      steps.push([said.replace(NUMBERED, ""), deeper]);
      continue;
    }
    // A long line of a list goes on in the next one.
    const last = steps.at(-1);
    if (hasSigns && last && /^\p{Ll}/u.test(said)) last[0] += ` ${said}`;
    else steps.push([said, deeper]);
  }
  const least = Math.min(...steps.map(([, level]) => level));
  let most = 0;
  return steps.map(([name, level]) => {
    const now = Math.min(level - least, most, DEEPEST);
    most = now + 1;
    return [name, now];
  });
}

const signOf = (line: string) => SIGNS.find(([look]) => look.test(line.trim()));
/** Each once, the smallest first. */
const rising = (all: number[]) => [...new Set(all)].sort((a, b) => a - b);
const indentOf = (line: string) => line.replace(/\t/g, " ".repeat(TAB)).search(/\S/);

const ROMAN: [number, string][] = [[50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

/** 4 as IV. */
export function roman(n: number): string {
  let text = "";
  for (const [value, sign] of ROMAN) for (; n >= value; n -= value) text += sign;
  return text;
}
