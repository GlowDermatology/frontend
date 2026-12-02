import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EMPTY_SEARCH, type AdminSearchResults } from "@/domain/admin-search";

import {
  AdminSearchController,
  createSearchFetcher,
  parseSearchResults,
  SEARCH_DEBOUNCE_MS,
} from "./search-controller";

const answer = (name: string): AdminSearchResults => ({
  ...EMPTY_SEARCH,
  customers: [{ id: "1", name, phoneMasked: "+998 ** *** 45 67", ordersCount: 2 }],
});

type Fetcher = (term: string, signal: AbortSignal) => Promise<AdminSearchResults>;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("AdminSearchController", () => {
  it("asks nothing below 2 characters", () => {
    const fetcher = vi.fn<Fetcher>();
    const c = new AdminSearchController(fetcher);
    c.input("a");
    c.input(null);
    vi.advanceTimersByTime(1000);
    expect(fetcher).not.toHaveBeenCalled();
    expect(c.getState().status).toBe("idle");
  });

  it("debounces 200 ms: only the last keystroke of a burst is sent", async () => {
    const fetcher = vi.fn<Fetcher>(async (term) => answer(term));
    const c = new AdminSearchController(fetcher);
    c.input("di");
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    c.input("dil");
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(fetcher).not.toHaveBeenCalled();
    expect(c.getState().status).toBe("loading");
    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("dil", expect.any(AbortSignal));
    expect(c.getState()).toMatchObject({ status: "ready", term: "dil" });
    expect(c.getState().results.customers[0]?.name).toBe("dil");
  });

  it("aborts the request in flight when a newer term is typed, and ignores a late answer", async () => {
    const resolvers: Array<(value: AdminSearchResults) => void> = [];
    const signals: AbortSignal[] = [];
    const fetcher = vi.fn<Fetcher>(
      (_term, signal) =>
        new Promise<AdminSearchResults>((resolve) => {
          signals.push(signal);
          resolvers.push(resolve);
        }),
    );
    const c = new AdminSearchController(fetcher);
    c.input("first");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    c.input("second");
    expect(signals[0]?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    resolvers[1]?.(answer("second"));
    await vi.advanceTimersByTimeAsync(0);
    resolvers[0]?.(answer("first")); // an aborted fetch that resolved anyway
    await vi.advanceTimersByTimeAsync(0);
    expect(c.getState().results.customers[0]?.name).toBe("second");
    expect(c.getState().term).toBe("second");
  });

  it("caches answers by normalised term (least recently used out)", async () => {
    const fetcher = vi.fn<Fetcher>(async (term) => answer(term));
    const c = new AdminSearchController(fetcher, SEARCH_DEBOUNCE_MS, 2);
    for (const term of ["aa", "bb"]) {
      c.input(term);
      await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
    c.input("  AA ");
    expect(c.getState()).toMatchObject({ status: "ready", term: "aa" });
    expect(fetcher).toHaveBeenCalledTimes(2);
    c.input("cc");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); // evicts bb (aa was read last)
    c.input("bb");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("reports a failure as a state and retries without the debounce; failures are not cached", async () => {
    const fetcher = vi
      .fn<Fetcher>()
      .mockRejectedValueOnce(new Error("502"))
      .mockResolvedValueOnce(answer("ok"));
    const c = new AdminSearchController(fetcher);
    c.input("fail");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(c.getState().status).toBe("unavailable");
    c.retry();
    expect(c.getState().status).toBe("loading");
    await vi.advanceTimersByTimeAsync(0);
    expect(c.getState()).toMatchObject({ status: "ready", term: "fail" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("waits out an IME composition", async () => {
    const fetcher = vi.fn<Fetcher>(async (term) => answer(term));
    const c = new AdminSearchController(fetcher);
    c.compositionStart();
    c.input("жа");
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetcher).not.toHaveBeenCalled();
    c.compositionEnd("жасур");
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(fetcher).toHaveBeenCalledWith("жасур", expect.any(AbortSignal));
  });

  it("dispose cancels the timer and the request and resets to idle", async () => {
    const fetcher = vi.fn<Fetcher>(async (term) => answer(term));
    const c = new AdminSearchController(fetcher);
    c.input("pending");
    c.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetcher).not.toHaveBeenCalled();
    expect(c.getState().status).toBe("idle");
  });
});

describe("the browser fetcher", () => {
  const json = (body: unknown, init: ResponseInit = {}) =>
    new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
      ...init,
    });

  it("reads the route's JSON and sends the term uncached with the session", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => json(answer("Aziz")));
    const results = await createSearchFetcher(fetchImpl)("aziz k", new AbortController().signal);
    expect(results.customers[0]?.name).toBe("Aziz");
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("/admin/search?q=aziz%20k");
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      cache: "no-store",
      credentials: "same-origin",
    });
  });

  it("throws on a refusal, the login page or a stray body (the controller shows unavailable)", async () => {
    const signal = new AbortController().signal;
    const failing = createSearchFetcher((async () => json({}, { status: 502 })) as never);
    await expect(failing("ab", signal)).rejects.toThrow();
    const login = new Response("<html></html>", { headers: { "content-type": "text/html" } });
    await expect(createSearchFetcher((async () => login) as never)("ab", signal)).rejects.toThrow();
    await expect(
      createSearchFetcher((async () => json(null)) as never)("ab", signal),
    ).rejects.toThrow();
  });

  it("drops malformed rows", () => {
    const parsed = parseSearchResults({
      orders: [
        { id: 5, status: "processing", total: 100, customerName: "A", createdAt: "" },
        { id: "x" },
      ],
      customers: [{ id: "1", name: "", phoneMasked: "" }],
      products: "nope",
    });
    expect(parsed.orders).toHaveLength(1);
    expect(parsed.customers).toHaveLength(0);
    expect(parsed.products).toEqual([]);
    expect(parsed.specialists).toEqual([]);
  });
});
