import type { IconName } from "@/components/ui/icon";
import { searchKey } from "@/lib/search";

/** `searchKey` without apostrophes too, so «tolovlar» finds «To‘lovlar». */
const fold = (text: string) => searchKey(text).replaceAll("'", "");

import { scopeAllows, type ParsedQuery } from "./query";

/**
 * The palette's rows and how they are chosen: pure functions over already-localized entries, so
 * ranking, merging and the empty-query layout are unit-tested without React.
 */

export type EntryGroup =
  | "smart"
  | "search"
  | "orders"
  | "customers"
  | "products"
  | "specialists"
  | "pages"
  | "actions"
  | "recent";

/** Non-navigation actions the palette runs itself (the host component knows how). */
export type CommandId = "toggle-theme" | "toggle-sidebar" | "sign-out" | "export-orders";

export interface PaletteEntry {
  /** Unique within the list (also the option's DOM id suffix). */
  id: string;
  group: EntryGroup;
  icon: IconName;
  title: string;
  /** Status, masked phone, price, SKU, … */
  subtitle?: string;
  /** Right-aligned: the kind («Sahifa»), a total, … */
  hint?: string;
  /** Where Enter goes (a path of the panel). */
  href?: string;
  /** Run instead of navigating. */
  command?: CommandId;
  /** Texts the local filter matches (labels in every language, aliases). */
  keywords?: ReadonlyArray<string>;
  /** The title to remember it under, when the row's own is a sentence («Open order #…»). */
  recordTitle?: string;
  /** Remember the record when it is opened. */
  record?: { kind: "order" | "customer" | "product" | "specialist"; id: string };
}

/** 0 = no match; the more of the term the text starts with, the higher. */
export function matchScore(text: string, term: string): number {
  const words = fold(term).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 1;
  const haystack = fold(text);
  if (!words.every((word) => haystack.includes(word))) return 0;
  const joined = words.join(" ");
  if (haystack === joined) return 100;
  if (haystack.startsWith(joined)) return 80;
  if (haystack.split(/[\s\-/·]+/).some((part) => part.startsWith(words[0]!))) return 60;
  return 40;
}

/** The best score of an entry over its title and keywords (every language). */
export function entryScore(entry: PaletteEntry, term: string): number {
  let best = matchScore(entry.title, term);
  for (const keyword of entry.keywords ?? []) best = Math.max(best, matchScore(keyword, term));
  return best;
}

/** Entries matching `term`, best first (ties keep their order); everything for an empty term. */
export function rankEntries(
  entries: ReadonlyArray<PaletteEntry>,
  term: string,
): Array<{ entry: PaletteEntry; score: number }> {
  return entries
    .map((entry, index) => ({ entry, score: entryScore(entry, term), index }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ entry, score }) => ({ entry, score }));
}

export interface Section {
  group: EntryGroup;
  entries: PaletteEntry[];
}

export interface SectionInput {
  parsed: ParsedQuery;
  /** Every page the user may open. */
  pages: ReadonlyArray<PaletteEntry>;
  /** Every action the user may run. */
  actions: ReadonlyArray<PaletteEntry>;
  /** The last records opened. */
  recent: ReadonlyArray<PaletteEntry>;
  /** Instant rows from the parse: «Open order #…», «Search customers by phone». */
  smart: ReadonlyArray<PaletteEntry>;
  /** «Search orders for “…”» rows (leave the palette for the list page). */
  searchRows: ReadonlyArray<PaletteEntry>;
  /** The server's answer, already turned into rows; empty until it arrives. */
  server: Readonly<
    Record<"orders" | "customers" | "products" | "specialists", ReadonlyArray<PaletteEntry>>
  >;
}

const TOP_PAGES = 6;
const MAX_PAGES = 6;
const MAX_ACTIONS = 8;
/** A page or action that starts with the term outranks the server's entities. */
const STRONG = 60;

/**
 * The list the palette shows:
 *
 * - empty query: Recent, then the top pages, then every action;
 * - `>`: actions only (filtered by what follows it);
 * - otherwise: the instant rows; then pages and actions whose name starts with the term (a
 *   «Mahsulotlar» typed as «mah» goes first); the server's entities (restricted by an `o:` `c:`
 *   `p:` `s:` prefix); the «search in …» rows; then the weaker page and action matches.
 */
export function buildSections(input: SectionInput): Section[] {
  const { parsed } = input;
  const sections: Section[] = [];
  const add = (group: EntryGroup, entries: ReadonlyArray<PaletteEntry>) => {
    if (entries.length > 0) sections.push({ group, entries: [...entries] });
  };

  if (parsed.scope === "actions") {
    add(
      "actions",
      rankEntries(input.actions, parsed.term)
        .slice(0, MAX_ACTIONS)
        .map((row) => row.entry),
    );
    return sections;
  }

  if (parsed.term === "" && parsed.scope === "all") {
    add("recent", input.recent);
    add("pages", input.pages.slice(0, TOP_PAGES));
    add("actions", input.actions.slice(0, MAX_ACTIONS));
    return sections;
  }

  const scoped = parsed.scope !== "all";
  const pages = scoped ? [] : rankEntries(input.pages, parsed.term);
  const actions = scoped ? [] : rankEntries(input.actions, parsed.term);
  const strongPages = pages.filter((row) => row.score >= STRONG).map((row) => row.entry);
  const strongActions = actions.filter((row) => row.score >= STRONG).map((row) => row.entry);
  const weakPages = pages.filter((row) => row.score < STRONG).map((row) => row.entry);
  const weakActions = actions.filter((row) => row.score < STRONG).map((row) => row.entry);

  add("smart", input.smart);
  add("pages", strongPages.slice(0, MAX_PAGES));
  add("actions", strongActions.slice(0, MAX_ACTIONS));
  if (parsed.term === "") {
    // A bare prefix («o:») lists the recent records of that kind.
    const kind = parsed.scope.slice(0, -1);
    add(
      "recent",
      input.recent.filter((entry) => entry.record?.kind === kind),
    );
  }
  for (const kind of ["orders", "customers", "products", "specialists"] as const) {
    if (scopeAllows(parsed.scope, kind)) add(kind, input.server[kind]);
  }
  add("search", input.searchRows);
  add("pages", weakPages.slice(0, MAX_PAGES - strongPages.length));
  add("actions", weakActions.slice(0, MAX_ACTIONS - strongActions.length));
  return sections;
}

/** The rows in display order, for the arrow keys. */
export const flatten = (sections: ReadonlyArray<Section>): PaletteEntry[] =>
  sections.flatMap((section) => section.entries);

/** The next active index for ↑ / ↓ (wraps around). */
export function moveActive(index: number, delta: 1 | -1, size: number): number {
  if (size <= 0) return 0;
  return (index + delta + size) % size;
}
