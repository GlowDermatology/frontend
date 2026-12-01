import { describe, expect, it } from "vitest";

import { createLocalStore } from "@/lib/storage/local-store";

import { parseRecent, pushRecent, RECENT_MAX, recentHref, type RecentEntry } from "./recent";

const entry = (id: number, kind: RecentEntry["kind"] = "order"): RecentEntry => ({
  kind,
  id: String(id),
  title: `#${id}`,
});

describe("pushRecent", () => {
  it("puts the newest first", () => {
    expect(pushRecent([entry(1), entry(2)], entry(3)).map((e) => e.id)).toEqual(["3", "1", "2"]);
  });

  it("moves a record opened again to the front instead of duplicating it", () => {
    const next = pushRecent([entry(1), entry(2), entry(3)], { ...entry(3), title: "renamed" });
    expect(next.map((e) => e.id)).toEqual(["3", "1", "2"]);
    expect(next[0]?.title).toBe("renamed");
  });

  it("keeps kinds apart: order 5 and customer 5 are different records", () => {
    expect(pushRecent([entry(5, "order")], entry(5, "customer"))).toHaveLength(2);
  });

  it("keeps at most 8", () => {
    let list: RecentEntry[] = [];
    for (let i = 1; i <= 12; i += 1) list = pushRecent(list, entry(i));
    expect(list).toHaveLength(RECENT_MAX);
    expect(list[0]?.id).toBe("12");
    expect(list.at(-1)?.id).toBe("5");
  });
});

describe("parseRecent", () => {
  it("drops bad rows, duplicates and the surplus", () => {
    const rows = [
      entry(1),
      entry(1),
      { kind: "nope", id: "2", title: "x" },
      { kind: "order", id: "", title: "x" },
      "junk",
      ...Array.from({ length: 12 }, (_, i) => entry(100 + i)),
    ];
    const parsed = parseRecent(rows)!;
    expect(parsed).toHaveLength(RECENT_MAX);
    expect(parsed[0]?.id).toBe("1");
    expect(parseRecent({})).toBeNull();
  });
});

describe("the store", () => {
  it("round-trips through storage and reads garbage as empty", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
    const store = createLocalStore<RecentEntry[]>("gd_admin_recent", {
      version: 1,
      validate: parseRecent,
      fallback: [],
      storage,
    });
    store.set(pushRecent(store.get(), entry(1)));
    store.set(pushRecent(store.get(), entry(2)));
    expect(store.get().map((e) => e.id)).toEqual(["2", "1"]);
    data.set("gd_admin_recent", "not json");
    expect(store.get()).toEqual([]);
  });
});

describe("recentHref", () => {
  it("builds each record's page", () => {
    expect(recentHref({ kind: "order", id: "10248" })).toBe("/admin/orders/10248");
    expect(recentHref({ kind: "customer", id: "7" })).toBe("/admin/customers/7");
    expect(recentHref({ kind: "product", id: "p 1" })).toBe("/admin/products/p%201");
    expect(recentHref({ kind: "specialist", id: "3" })).toBe("/admin/specialists/3");
  });
});
