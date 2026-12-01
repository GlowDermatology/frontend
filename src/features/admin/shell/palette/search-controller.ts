import { EMPTY_SEARCH, SEARCH_MIN_LENGTH, type AdminSearchResults } from "@/domain/admin-search";
import { LruCache } from "@/features/shop/search/search-suggest-controller";

import { termKey } from "./query";

/**
 * The palette's server search, with no React in it so it can be tested with fake timers (the
 * storefront's `SuggestController` pattern, for `admin/search/`):
 *
 * - a term shorter than 2 characters asks nothing;
 * - 200 ms debounce: only the last keystroke of a burst reaches the network;
 * - a new request aborts the one in flight (`AbortController`), and every request has a sequence
 *   number, so an answer that is not the latest is ignored (an aborted fetch can still resolve);
 * - answers are kept in an LRU cache (30 terms) keyed by the normalised term;
 * - nothing is requested while an IME is composing;
 * - a failure is a state (`unavailable`, shown with a retry), never a throw and never silent.
 */

export const SEARCH_DEBOUNCE_MS = 200;
export const SEARCH_CACHE_SIZE = 30;

export type SearchStatus = "idle" | "loading" | "ready" | "unavailable";

export interface SearchState {
  status: SearchStatus;
  /** The normalised term the state answers; `""` when idle. */
  term: string;
  /** The latest answer (kept while the next one loads, so the list does not flash empty). */
  results: AdminSearchResults;
}

export type SearchFetcher = (term: string, signal: AbortSignal) => Promise<AdminSearchResults>;

const IDLE: SearchState = { status: "idle", term: "", results: EMPTY_SEARCH };

const isAbort = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  (error as { name: unknown }).name === "AbortError";

export class AdminSearchController {
  private state: SearchState = IDLE;
  private readonly listeners = new Set<() => void>();
  private readonly cache: LruCache<AdminSearchResults>;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private abort: AbortController | null = null;
  private sequence = 0;
  private composing = false;
  /** The term in flight or waiting out its debounce (a repeat does not restart it). */
  private pendingTerm: string | null = null;
  /** The last term asked for, so `retry()` can repeat it. */
  private lastTerm = "";

  constructor(
    private readonly fetcher: SearchFetcher,
    private readonly debounceMs: number = SEARCH_DEBOUNCE_MS,
    cacheSize: number = SEARCH_CACHE_SIZE,
  ) {
    this.cache = new LruCache(cacheSize);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): SearchState => this.state;

  /** The text to search changed (`null`: nothing to ask — too short, or an actions-only query). */
  input(raw: string | null): void {
    if (this.composing) return;
    const term = raw === null ? "" : termKey(raw);
    if (term.length < SEARCH_MIN_LENGTH) {
      this.cancel();
      this.lastTerm = "";
      this.set(IDLE);
      return;
    }
    this.lastTerm = term;
    const cached = this.cache.get(term);
    if (cached) {
      this.cancel();
      this.set({ status: "ready", term, results: cached });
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

  /** Asks the last term again (after a failure), without the debounce. */
  retry(): void {
    const term = this.lastTerm;
    if (term.length < SEARCH_MIN_LENGTH) return;
    this.cancel();
    this.pendingTerm = term;
    this.set({ ...this.state, status: "loading", term });
    void this.run(term);
  }

  compositionStart(): void {
    this.composing = true;
  }

  /** The IME committed its text: handle the value as an ordinary change. */
  compositionEnd(raw: string | null): void {
    this.composing = false;
    this.input(raw);
  }

  /** Stops the timer and the request (the palette closes). Reusable afterwards. */
  dispose(): void {
    this.cancel();
    this.lastTerm = "";
    this.set(IDLE);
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
      const results = await this.fetcher(term, controller.signal);
      if (mine !== this.sequence) return;
      this.settle();
      this.cache.set(term, results);
      this.set({ status: "ready", term, results });
    } catch (error) {
      if (mine !== this.sequence || isAbort(error)) return;
      this.settle();
      this.set({ status: "unavailable", term, results: EMPTY_SEARCH });
    }
  }

  private settle(): void {
    this.abort = null;
    this.pendingTerm = null;
  }

  private set(next: SearchState): void {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }
}

const asRows = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    : [];
const str = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** Reads the route's JSON; anything but an object is an error (the controller shows «unavailable»). */
export function parseSearchResults(value: unknown): AdminSearchResults {
  if (typeof value !== "object" || value === null) throw new Error("search: not an object");
  const raw = value as Record<string, unknown>;
  return {
    orders: asRows(raw.orders).flatMap((r) =>
      typeof r.id === "number"
        ? [
            {
              id: r.id,
              status: str(r.status),
              total: num(r.total),
              customerName: str(r.customerName),
              createdAt: str(r.createdAt),
            },
          ]
        : [],
    ),
    customers: asRows(raw.customers).flatMap((r) =>
      typeof r.id === "string" && str(r.name) !== ""
        ? [
            {
              id: r.id,
              name: str(r.name),
              phoneMasked: str(r.phoneMasked),
              ordersCount: typeof r.ordersCount === "number" ? r.ordersCount : null,
            },
          ]
        : [],
    ),
    products: asRows(raw.products).flatMap((r) =>
      typeof r.id === "string"
        ? [
            {
              id: r.id,
              name: str(r.name),
              sku: str(r.sku),
              price: num(r.price),
              thumbnailUrl: typeof r.thumbnailUrl === "string" ? r.thumbnailUrl : null,
              status: str(r.status),
            },
          ]
        : [],
    ),
    specialists: asRows(raw.specialists).flatMap((r) =>
      typeof r.id === "string" ? [{ id: r.id, name: str(r.name), slug: str(r.slug) }] : [],
    ),
  };
}

export const SEARCH_PATH = "/admin/search";

/** The browser's fetcher: same-origin `GET /admin/search?q=`, session cookie, never cached. */
export function createSearchFetcher(
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): SearchFetcher {
  return async (term, signal) => {
    const response = await fetchImpl(`${SEARCH_PATH}?q=${encodeURIComponent(term)}`, {
      signal,
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/json/i.test(type)) throw new Error(`search ${response.status}`);
    return parseSearchResults(await response.json());
  };
}
