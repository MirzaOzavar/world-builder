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
