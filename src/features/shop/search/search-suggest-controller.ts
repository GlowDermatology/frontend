import { EMPTY_SUGGESTIONS, type CatalogSuggestions } from "@/domain/shop";
import type { Locale } from "@/lib/i18n/locales";

import {
  SUGGEST_PATH,
  SUGGEST_UNAVAILABLE_HEADER,
  SUGGEST_UNAVAILABLE_VALUE,
  suggestTermOf,
} from "./suggest-query";

/**
 * The search box's request logic, with no React in it so it can be tested with fake timers.
 *
 * Safeguards, all in one place:
 * - a term must be at least 2 characters (`suggestTermOf`), else nothing is requested;
 * - 250 ms debounce: only the last keystroke of a burst reaches the network;
 * - a new request aborts the one in flight (`AbortController`);
 * - every request has a sequence number, and an answer that is not the latest is ignored
 *   (an aborted fetch can still resolve in some runtimes);
 * - answers are kept in an LRU cache (30 terms) keyed by the normalised term, so typing back
 *   over a term or reopening the box costs nothing; "unavailable" answers are not cached;
 * - nothing is requested while an IME is composing (the half-typed syllable is not a query);
 * - a failure is a state (`unavailable`), never a throw.
 */

export const SUGGEST_DEBOUNCE_MS = 250;
export const SUGGEST_CACHE_SIZE = 30;

export type SuggestStatus = "idle" | "loading" | "ready" | "unavailable";

export interface SuggestState {
  status: SuggestStatus;
  /** The normalised term the state answers; `""` when idle. */
  term: string;
  /** The latest answer (kept while the next one loads, so the list does not flash empty). */
  suggestions: CatalogSuggestions;
}

export interface SuggestFetchResult {
  suggestions: CatalogSuggestions;
  /** The server could not ask the API: show the quiet row, do not cache. */
  unavailable: boolean;
}

export type SuggestFetcher = (term: string, signal: AbortSignal) => Promise<SuggestFetchResult>;

/** A least-recently-used map: reading a key makes it the newest, the oldest goes past `max`. */
export class LruCache<V> {
  private readonly entries = new Map<string, V>();

  constructor(private readonly max: number) {}

  get(key: string): V | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  set(key: string, value: V): void {
    this.entries.delete(key);
    this.entries.set(key, value);
    while (this.entries.size > this.max) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
  }

  get size(): number {
    return this.entries.size;
  }
}

const IDLE: SuggestState = { status: "idle", term: "", suggestions: EMPTY_SUGGESTIONS };

function isAbort(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "AbortError"
  );
}

export interface SuggestControllerOptions {
  fetcher: SuggestFetcher;
  debounceMs?: number;
  cacheSize?: number;
}

export class SuggestController {
  private state: SuggestState = IDLE;
  private readonly listeners = new Set<() => void>();
  private readonly cache: LruCache<CatalogSuggestions>;
  private readonly fetcher: SuggestFetcher;
  private readonly debounceMs: number;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abort: AbortController | null = null;
  private sequence = 0;
  private composing = false;
  /** The term of the request in flight or waiting out its debounce (so a repeat does not restart it). */
  private pendingTerm: string | null = null;

  constructor(options: SuggestControllerOptions) {
    this.fetcher = options.fetcher;
    this.debounceMs = options.debounceMs ?? SUGGEST_DEBOUNCE_MS;
    this.cache = new LruCache(options.cacheSize ?? SUGGEST_CACHE_SIZE);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): SuggestState => this.state;

  /** The input's value changed. While an IME is composing the change is held until it ends. */
  input(raw: string): void {
    if (this.composing) return;
    const term = suggestTermOf(raw);
    if (!term) {
      this.cancel();
      this.set(IDLE);
      return;
    }
    const cached = this.cache.get(term);
    if (cached) {
      this.cancel();
      this.set({ status: "ready", term, suggestions: cached });
      return;
    }
    if (this.pendingTerm === term) return;
    this.cancel();
    this.pendingTerm = term;
    this.set({ ...this.state, status: "loading", term });
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run(term);
    }, this.debounceMs);
  }

  compositionStart(): void {
    this.composing = true;
  }

  /** The IME committed its text: handle the value as an ordinary change. */
  compositionEnd(raw: string): void {
    this.composing = false;
    this.input(raw);
  }

  /** Stops the timer and the request (the box unmounts, or the input is cleared). Reusable afterwards. */
  dispose(): void {
    this.cancel();
  }

  private cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.abort?.abort();
    this.abort = null;
    this.pendingTerm = null;
    this.sequence += 1;
  }

  private async run(term: string): Promise<void> {
    this.sequence += 1;
    const mine = this.sequence;
    const controller = new AbortController();
    this.abort = controller;
    try {
      const result = await this.fetcher(term, controller.signal);
      if (mine !== this.sequence) return;
      this.settle();
      if (result.unavailable) {
        this.set({ status: "unavailable", term, suggestions: EMPTY_SUGGESTIONS });
        return;
      }
      this.cache.set(term, result.suggestions);
      this.set({ status: "ready", term, suggestions: result.suggestions });
    } catch (error) {
      if (mine !== this.sequence || isAbort(error)) return;
      this.settle();
      this.set({ status: "unavailable", term, suggestions: EMPTY_SUGGESTIONS });
    }
  }

  private settle(): void {
    this.abort = null;
    this.pendingTerm = null;
  }

  private set(next: SuggestState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}

function names(value: unknown): { slug: string; name: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    const item = row as { slug?: unknown; name?: unknown } | null;
    return typeof item?.slug === "string" && typeof item.name === "string"
      ? [{ slug: item.slug, name: item.name }]
      : [];
  });
}

/** The route's JSON, defensively read (a proxy or an old deploy may answer anything). */
export function parseSuggestions(value: unknown): CatalogSuggestions {
  if (typeof value !== "object" || value === null) return EMPTY_SUGGESTIONS;
  const raw = value as { products?: unknown; categories?: unknown; brands?: unknown };
  const products = Array.isArray(raw.products)
    ? raw.products.flatMap((row) => {
        const item = row as Record<string, unknown> | null;
        if (
          typeof item?.id === "number" &&
          typeof item.segment === "string" &&
          typeof item.name === "string" &&
          typeof item.price === "number" &&
          typeof item.available === "number"
        ) {
          return [
            {
              id: item.id,
              segment: item.segment,
              name: item.name,
              price: item.price,
              thumb: typeof item.thumb === "string" ? item.thumb : null,
              available: item.available,
            },
          ];
        }
        return [];
      })
    : [];
  return { products, categories: names(raw.categories), brands: names(raw.brands) };
}

/** The browser's fetcher: same-origin `GET /api/shop/suggest`, never Django directly (CSP `connect-src 'self'`). */
export function createSuggestFetcher(locale: Locale): SuggestFetcher {
  return async (term, signal) => {
    const params = new URLSearchParams({ q: term, locale });
    const response = await fetch(`${SUGGEST_PATH}?${params.toString()}`, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) throw new Error(`suggest ${response.status}`);
    const unavailable =
      response.headers.get(SUGGEST_UNAVAILABLE_HEADER) === SUGGEST_UNAVAILABLE_VALUE;
    return { suggestions: parseSuggestions(await response.json()), unavailable };
  };
}
