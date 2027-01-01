/** A list entry with a key that stays the same while the entry is edited. */
export type Row<T> = T & { key: string };

export function toRow<T extends object>(entry: T): Row<T> {
  return { ...entry, key: nextKey() };
}

let lastKey = 0;
function nextKey() {
  lastKey += 1;
  return String(lastKey);
}

export function changeRow<T>(
  rows: Row<T>[],
  key: string,
  part: Partial<T>,
): Row<T>[] {
  return rows.map((row) => (row.key === key ? { ...row, ...part } : row));
}

/** Swaps the entry at `index` with its neighbour above (-1) or below (1). */
export function moveRow<T>(rows: T[], index: number, offset: -1 | 1): T[] {
  const moved = [...rows];
  const [row] = moved.splice(index, 1);
  if (row !== undefined) moved.splice(index + offset, 0, row);
  return moved;
}
