import { describe, expect, it, vi } from "vitest";

import { createLocalStore, type StorageLike } from "./local-store";

function fakeStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const isNumbers = (x: unknown): x is number[] =>
  Array.isArray(x) && x.every((n) => typeof n === "number");

describe("createLocalStore", () => {
  it("returns the fallback when nothing is stored", () => {
    const store = createLocalStore<number[]>("k", {
      version: 1,
      validate: isNumbers,
      fallback: [],
      storage: fakeStorage(),
    });
    expect(store.get()).toEqual([]);
    expect(store.getServerSnapshot()).toEqual([]);
  });

  it("round-trips a versioned envelope and keeps a stable reference", () => {
    const storage = fakeStorage();
    const store = createLocalStore<number[]>("k", {
      version: 2,
      validate: isNumbers,
      fallback: [],
      storage,
    });
    const listener = vi.fn();
    store.subscribe(listener);
    store.set([1, 2]);
    expect(JSON.parse(storage.data.get("k")!)).toEqual({ v: 2, data: [1, 2] });
    expect(store.get()).toEqual([1, 2]);
    expect(store.get()).toBe(store.get());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("rejects another version or invalid data", () => {
    const storage = fakeStorage();
    const make = (version: number) =>
      createLocalStore<number[]>("k", { version, validate: isNumbers, fallback: [9], storage });
    storage.data.set("k", JSON.stringify({ v: 1, data: [1] }));
    expect(make(1).get()).toEqual([1]);
    expect(make(2).get()).toEqual([9]);
    storage.data.set("k", JSON.stringify({ v: 1, data: ["x"] }));
    expect(make(1).get()).toEqual([9]);
    storage.data.set("k", "{not json");
    expect(make(1).get()).toEqual([9]);
  });

  it("supports a parser and an array cap", () => {
    const store = createLocalStore<number[]>("k", {
      version: 1,
      validate: (x) => (isNumbers(x) ? x.filter((n) => n > 0) : null),
      fallback: [],
      max: 3,
      storage: fakeStorage(),
    });
    store.set([1, 2, 3, 4, 5]);
    expect(store.get()).toEqual([3, 4, 5]);
    store.set((current) => [...current, 6]);
    expect(store.get()).toEqual([4, 5, 6]);
  });

  it("clear restores the fallback and notifies", () => {
    const storage = fakeStorage();
    const store = createLocalStore<number[]>("k", {
      version: 1,
      validate: isNumbers,
      fallback: [],
      storage,
    });
    store.set([1]);
    const listener = vi.fn();
    store.subscribe(listener);
    store.clear();
    expect(storage.data.has("k")).toBe(false);
    expect(store.get()).toEqual([]);
    expect(listener).toHaveBeenCalled();
  });

  it("falls back to memory when storage throws", () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const store = createLocalStore<number[]>("k", {
      version: 1,
      validate: isNumbers,
      fallback: [],
      storage: broken,
    });
    expect(store.get()).toEqual([]);
    store.set([7]);
    expect(store.get()).toEqual([7]);
    store.clear();
    expect(store.get()).toEqual([]);
  });

  it("works with no storage at all", () => {
    const store = createLocalStore<number>("k", {
      version: 1,
      validate: (x): x is number => typeof x === "number",
      fallback: 0,
      storage: null,
    });
    store.set(5);
    expect(store.get()).toBe(5);
  });
});
