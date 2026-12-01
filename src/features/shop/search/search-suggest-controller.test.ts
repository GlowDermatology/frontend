import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EMPTY_SUGGESTIONS, type CatalogSuggestions } from "@/domain/shop";

import {
  LruCache,
  SuggestController,
  parseSuggestions,
  type SuggestFetchResult,
  type SuggestFetcher,
} from "./search-suggest-controller";

const answer = (name: string): SuggestFetchResult => ({
  suggestions: {
    products: [{ id: 1, segment: "a", name, price: 1000, thumb: null, available: 3 }],
    categories: [],
    brands: [],
  },
  unavailable: false,
});

interface Call {
  term: string;
  signal: AbortSignal;
  resolve: (value: SuggestFetchResult) => void;
  reject: (error: unknown) => void;
}

function harness(options: { debounceMs?: number; cacheSize?: number } = {}) {
  const calls: Call[] = [];
  const fetcher: SuggestFetcher = (term, signal) =>
    new Promise((resolve, reject) => {
      calls.push({ term, signal, resolve, reject });
    });
  const controller = new SuggestController({ fetcher, ...options });
  return { controller, calls };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("LruCache", () => {
  it("evicts the least recently used key past its size", () => {
    const cache = new LruCache<number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1); // a is now the newest
    cache.set("c", 3);
    expect(cache.has("b")).toBe(false);
    expect(cache.has("a")).toBe(true);
    expect(cache.size).toBe(2);
  });
});

describe("SuggestController", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits 250 ms after the last keystroke and sends one request", async () => {
    const { controller, calls } = harness();
    controller.input("kr");
    await vi.advanceTimersByTimeAsync(200);
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(200);
    expect(calls).toHaveLength(0);
    expect(controller.getState().status).toBe("loading");
    await vi.advanceTimersByTimeAsync(60);
    expect(calls.map((call) => call.term)).toEqual(["kre"]);
  });

  it("does not request under two characters and goes idle", async () => {
    const { controller, calls } = harness();
    controller.input("k");
    controller.input("  ");
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(0);
    expect(controller.getState().status).toBe("idle");
  });

  it("falling back below the minimum cancels a pending request", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    controller.input("k");
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(0);
    expect(controller.getState().status).toBe("idle");
  });

  it("aborts the request in flight when a new term starts", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    const first = calls[0]!;
    expect(first.signal.aborted).toBe(false);
    controller.input("krem");
    expect(first.signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(250);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.signal.aborted).toBe(false);
  });

  it("ignores an out-of-order answer", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    controller.input("krem");
    await vi.advanceTimersByTimeAsync(250);
    // the second request answers first, then the stale first one arrives late
    calls[1]!.resolve(answer("krem result"));
    await flush();
    calls[0]!.resolve(answer("kre result"));
    await flush();
    const state = controller.getState();
    expect(state.term).toBe("krem");
    expect(state.suggestions.products[0]?.name).toBe("krem result");
  });

  it("answers from the LRU cache without a new request", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    calls[0]!.resolve(answer("kre result"));
    await flush();
    controller.input("kr");
    controller.input("kre");
    expect(controller.getState()).toMatchObject({ status: "ready", term: "kre" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(1);
  });

  it("keys the cache by the normalised term", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    calls[0]!.resolve(answer("kre result"));
    await flush();
    controller.input("  kre  ");
    expect(controller.getState().status).toBe("ready");
    expect(calls).toHaveLength(1);
  });

  it("holds the request while an IME is composing and sends the committed text", async () => {
    const { controller, calls } = harness();
    controller.compositionStart();
    controller.input("ко");
    controller.input("кре");
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(0);
    controller.compositionEnd("крем");
    await vi.advanceTimersByTimeAsync(250);
    expect(calls.map((call) => call.term)).toEqual(["крем"]);
  });

  it("a failed request is the unavailable state, not a throw, and is not cached", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    calls[0]!.reject(new Error("network"));
    await flush();
    expect(controller.getState()).toMatchObject({ status: "unavailable", term: "kre" });
    controller.input("k");
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    expect(calls).toHaveLength(2);
  });

  it("an unavailable answer from the route is shown but not cached", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    calls[0]!.resolve({ suggestions: EMPTY_SUGGESTIONS, unavailable: true });
    await flush();
    expect(controller.getState().status).toBe("unavailable");
    controller.input("k");
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    expect(calls).toHaveLength(2);
  });

  it("an aborted request does not flip the state to unavailable", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    controller.input("krem");
    calls[0]!.reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
    await flush();
    expect(controller.getState().status).toBe("loading");
  });

  it("keeps the previous answer on screen while the next one loads", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    calls[0]!.resolve(answer("kre result"));
    await flush();
    controller.input("krem");
    const state = controller.getState();
    expect(state.status).toBe("loading");
    expect(state.suggestions.products).toHaveLength(1);
  });

  it("dispose stops the timer and the request, and the controller stays usable", async () => {
    const { controller, calls } = harness();
    controller.input("kre");
    controller.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toHaveLength(0);
    controller.input("kre");
    await vi.advanceTimersByTimeAsync(250);
    expect(calls).toHaveLength(1);
    controller.dispose();
    expect(calls[0]!.signal.aborted).toBe(true);
  });

  it("notifies subscribers on every state change", () => {
    const { controller } = harness();
    const listener = vi.fn();
    const off = controller.subscribe(listener);
    controller.input("kre");
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    controller.input("k");
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("parseSuggestions", () => {
  it("keeps well-formed rows and reads anything else as empty", () => {
    expect(parseSuggestions(null)).toEqual(EMPTY_SUGGESTIONS);
    expect(parseSuggestions("x")).toEqual(EMPTY_SUGGESTIONS);
    const parsed: CatalogSuggestions = parseSuggestions({
      products: [
        { id: 1, segment: "a", name: "A", price: 5, thumb: null, available: 1 },
        { id: "2", segment: "b" },
      ],
      categories: [{ slug: "c", name: "C" }, { slug: 1 }],
      brands: "nope",
    });
    expect(parsed.products).toHaveLength(1);
    expect(parsed.categories).toEqual([{ slug: "c", name: "C" }]);
    expect(parsed.brands).toEqual([]);
  });
});
