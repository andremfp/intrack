/** Minimum row shape needed to pick the latest consultation per NOC. */
export interface NocRow {
  process_number: number | null;
  date: string | null;
  created_at: string | null;
}

/** True when `a` is a later consultation than `b` (date, then created_at). */
function isLater(a: NocRow, b: NocRow): boolean {
  const dateA = a.date ?? "";
  const dateB = b.date ?? "";
  if (dateA !== dateB) return dateA > dateB;
  return (a.created_at ?? "") > (b.created_at ?? "");
}

/**
 * Keeps only the latest consultation of each NOC (`process_number`).
 *
 * Rows are expected to belong to a single user (the metrics query is already
 * scoped by user_id/RLS) and to be already narrowed to the selected window, so
 * "latest" means latest in that window. `isEligible` restricts the candidates
 * (e.g. rows that carry HTA data): ineligible rows never win, and a NOC with no
 * eligible row is dropped. Rows without a NOC are never grouped together.
 * Single O(n) pass; the input is not mutated.
 */
export function latestPerNoc<T extends NocRow>(
  rows: readonly T[],
  isEligible?: (row: T) => boolean
): T[] {
  const latestByNoc = new Map<number, T>();
  const withoutNoc: T[] = [];

  for (const row of rows) {
    if (isEligible && !isEligible(row)) continue;

    if (row.process_number === null || row.process_number === undefined) {
      withoutNoc.push(row);
      continue;
    }

    const current = latestByNoc.get(row.process_number);
    if (!current || isLater(row, current)) {
      latestByNoc.set(row.process_number, row);
    }
  }

  return [...latestByNoc.values(), ...withoutNoc];
}
