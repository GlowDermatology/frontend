"use client";

import { createLocalStore, useLocalStore } from "@/lib/storage/local-store";

import { isActiveSearch, normalizeSearch } from "../routing/catalog-query";

/**
 * The visitor's last searches (`gd_recent_searches`, this browser only): newest first, at most
 * eight, one per query ignoring case. Only what was submitted or opened from the box is kept,
 * never half-typed text, and nothing leaves the browser.
 */
export const RECENT_SEARCHES_KEY = "gd_recent_searches";
export const RECENT_SEARCHES_MAX = 8;

const keyOf = (query: string) => query.toLowerCase();

/** `query` added as the newest search: normalised, deduplicated case-insensitively, cut at the maximum. Pure. */
export function addRecentSearch(
  list: ReadonlyArray<string>,
  query: string,
  max: number = RECENT_SEARCHES_MAX,
): string[] {
  const clean = normalizeSearch(query);
  if (!isActiveSearch(clean)) return [...list];
  const key = keyOf(clean);
  return [clean, ...list.filter((item) => keyOf(item) !== key)].slice(0, max);
}

/** `query` taken out of the list (case-insensitively). Pure. */
export function removeRecentSearch(list: ReadonlyArray<string>, query: string): string[] {
  const key = keyOf(query);
  return list.filter((item) => keyOf(item) !== key);
}

/** What was read from storage, made safe: strings only, normalised, deduplicated, at most eight. */
export function cleanRecentSearches(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const clean = normalizeSearch(item);
    if (isActiveSearch(clean) && !out.some((seen) => keyOf(seen) === keyOf(clean))) {
      out.push(clean);
    }
  }
  return out.slice(0, RECENT_SEARCHES_MAX);
}

const EMPTY: string[] = [];

export const recentSearchesStore = createLocalStore<string[]>(RECENT_SEARCHES_KEY, {
  version: 1,
  validate: cleanRecentSearches,
  fallback: EMPTY,
});

export function recordRecentSearch(query: string): void {
  recentSearchesStore.set((current) => addRecentSearch(current, query));
}

export function forgetRecentSearch(query: string): void {
  recentSearchesStore.set((current) => removeRecentSearch(current, query));
}

export function clearRecentSearches(): void {
  recentSearchesStore.clear();
}

/** The recent searches (empty on the server and during hydration). */
export function useRecentSearches(): string[] {
  return useLocalStore(recentSearchesStore);
}
