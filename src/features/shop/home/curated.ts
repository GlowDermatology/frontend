/**
 * The landing's hand-picked sections (admin «Bosh sahifa», `home/` `categories` / `specialists`):
 * the rows staff picked, in their order. `null` keys mean the section is automatic: every row, as
 * listed. A pick the list no longer has (hidden since the summary was cached) is skipped; when none
 * is left, the section falls back to every row rather than vanishing. Pure; unit-tested.
 */
export function curated<T, K>(
  rows: ReadonlyArray<T>,
  keys: ReadonlyArray<K> | null,
  keyOf: (row: T) => K,
): { rows: T[]; picked: boolean } {
  if (keys === null) return { rows: [...rows], picked: false };
  const byKey = new Map(rows.map((row) => [keyOf(row), row] as const));
  const picked = keys.flatMap((key) => {
    const row = byKey.get(key);
    return row === undefined ? [] : [row];
  });
  return picked.length > 0 ? { rows: picked, picked: true } : { rows: [...rows], picked: false };
}
