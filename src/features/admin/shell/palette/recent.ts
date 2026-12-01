import { createLocalStore } from "@/lib/storage/local-store";

/**
 * The palette's «Recently opened»: the last 8 orders, customers, products and specialists the
 * admin opened, newest first (`localStorage` key `gd_admin_recent`). Written by the palette when
 * it opens one, and by a small effect on each detail page (`RecordVisit`), so a visit through the
 * list counts too. The title and subtitle are stored as the admin saw them; the row is always
 * rebuilt from the kind and id, so a stale text is the only thing a changed record can leave.
 */

export const RECENT_KEY = "gd_admin_recent";
export const RECENT_MAX = 8;

export const RECENT_KINDS = ["order", "customer", "product", "specialist"] as const;
export type RecentKind = (typeof RECENT_KINDS)[number];

export interface RecentEntry {
  kind: RecentKind;
  id: string;
  title: string;
  subtitle?: string;
}

/** The page of a record. */
export function recentHref(entry: Pick<RecentEntry, "kind" | "id">): string {
  const id = encodeURIComponent(entry.id);
  switch (entry.kind) {
    case "order":
      return `/admin/orders/${id}`;
    case "customer":
      return `/admin/customers/${id}`;
    case "product":
      return `/admin/products/${id}`;
    case "specialist":
      return `/admin/specialists/${id}`;
  }
}

const isKind = (value: unknown): value is RecentKind => RECENT_KINDS.some((kind) => kind === value);

/** Reads what storage holds: bad rows are dropped, duplicates and the surplus too. */
export function parseRecent(value: unknown): RecentEntry[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const entries: RecentEntry[] = [];
  for (const row of value as unknown[]) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    if (!isKind(r.kind) || typeof r.id !== "string" || r.id === "" || typeof r.title !== "string") {
      continue;
    }
    const key = `${r.kind}:${r.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      kind: r.kind,
      id: r.id,
      title: r.title.slice(0, 120),
      ...(typeof r.subtitle === "string" ? { subtitle: r.subtitle.slice(0, 120) } : {}),
    });
    if (entries.length === RECENT_MAX) break;
  }
  return entries;
}

/** Puts `entry` first; an earlier copy of the same record goes; at most `RECENT_MAX` stay. */
export function pushRecent(list: ReadonlyArray<RecentEntry>, entry: RecentEntry): RecentEntry[] {
  const rest = list.filter((item) => !(item.kind === entry.kind && item.id === entry.id));
  return [entry, ...rest].slice(0, RECENT_MAX);
}

export const recentStore = createLocalStore<RecentEntry[]>(RECENT_KEY, {
  version: 1,
  validate: parseRecent,
  fallback: [],
});

/** Remembers a record the admin opened (a no-op when it is already the newest with this text). */
export function recordRecent(entry: RecentEntry): void {
  const current = recentStore.get();
  const first = current[0];
  if (
    first &&
    first.kind === entry.kind &&
    first.id === entry.id &&
    first.title === entry.title &&
    first.subtitle === entry.subtitle
  ) {
    return;
  }
  recentStore.set(pushRecent(current, entry));
}
