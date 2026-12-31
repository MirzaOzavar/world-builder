// Links in a text that lead to records. Most show the name that the record has now,
// whatever it was when the link was made. Those with a mark behind the identity keep
// the words they were made from, such as "the king".
const RECORD = "record:";
const WRITTEN = "#written";

/** The record that a link leads to, if it is one to a record. */
export const recordOf = (href: string) =>
  href.startsWith(RECORD) ? href.slice(RECORD.length).replace(WRITTEN, "") : undefined;

/** Where a link made from these words leads. */
export const linkTo = ({ id, name }: { id: string; name: string }, words: string) =>
  `${RECORD}${id}${words === name ? "" : WRITTEN}`;

/** A link in a name that has no other signs, such as that of a step. */
export const linkText = (record: { id: string; name: string }, words: string) =>
  `[${words.replace(/[[\]\\]/g, "\\$&")}](${linkTo(record, words)})`;

/** Such a name in its parts: the words as they are read, and the record they lead to. */
export function partsOf(written: string): { words: string; record?: string }[] {
  const parts: { words: string; record?: string }[] = [];
  let end = 0;
  for (const { 0: link, 1: words, 2: target, index } of written.matchAll(/\[((?:\\.|[^\\[\]])*)\]\((record:[^)]*)\)/g)) {
    if (index > end) parts.push({ words: written.slice(end, index) });
    parts.push({ words: words.replace(/\\(.)/g, "$1"), record: recordOf(target) });
    end = index + link.length;
  }
  if (end < written.length) parts.push({ words: written.slice(end) });
  return parts;
}
