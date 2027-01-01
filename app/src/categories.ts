// Counting what is in the categories, for the list of the owner and that of the players.
import type { Category, Overview, RecordRow } from "./backend";

export type Filing = Pick<Overview, "categories" | "records">;

/** A record in several of the subcategories counts once. */
export function countIn({ categories }: Filing, category: Category): number {
  const start = categories.indexOf(category);
  const found = new Set(category.records);
  for (const below of categories.slice(start + 1)) {
    if (below.depth <= category.depth) break;
    below.records.forEach((r) => found.add(r));
  }
  return found.size;
}

/** The records in no category. */
export function without({ categories, records }: Filing): RecordRow[] {
  const somewhere = new Set(categories.flatMap((c) => c.records));
  return records.filter((r) => !somewhere.has(r.id));
}
