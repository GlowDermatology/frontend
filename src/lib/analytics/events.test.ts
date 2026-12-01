import { describe, expect, it } from "vitest";

import {
  MAX_BATCH,
  buildEvent,
  cleanPath,
  looksPersonal,
  parseBatch,
  sanitizeProps,
} from "./events";

const SESSION = "123e4567-e89b-42d3-a456-426614174000";

describe("sanitizeProps", () => {
  it("keeps flat valid props and drops bad keys, long strings, objects and NaN", () => {
    expect(
      sanitizeProps({
        ok: "x",
        n: 3,
        b: true,
        z: null,
        "Bad-Key": 1,
        long: "a".repeat(201),
        nested: { a: 1 },
        list: [1],
        nan: Number.NaN,
      }),
    ).toEqual({ ok: "x", n: 3, b: true, z: null });
  });

  it("caps the number of keys at 20", () => {
    const many = Object.fromEntries(
      Array.from({ length: 30 }, (_, index) => [`k${"a".repeat(index + 1)}`, index]),
    );
    expect(Object.keys(sanitizeProps(many) ?? {})).toHaveLength(20);
  });

  it("refuses the whole event when a value looks like a phone or an e-mail", () => {
    expect(sanitizeProps({ query: "+998 90 123-45-67" })).toBeNull();
    expect(sanitizeProps({ query: "ann@example.com" })).toBeNull();
    expect(sanitizeProps({ query: "serum 30 ml" })).toEqual({ query: "serum 30 ml" });
  });

  it("treats a non-object as no props", () => {
    expect(sanitizeProps(undefined)).toEqual({});
    expect(sanitizeProps([1, 2])).toEqual({});
  });
});

describe("looksPersonal / cleanPath", () => {
  it("spots seven digits once separators go", () => {
    expect(looksPersonal("(90) 123 45 67")).toBe(true);
    expect(looksPersonal("123456")).toBe(false);
  });

  it("drops the query and hash and requires a leading slash", () => {
    expect(cleanPath("/katalog?q=krem#x")).toBe("/katalog");
    expect(cleanPath("katalog")).toBeNull();
    expect(cleanPath("/" + "a".repeat(300))).toBeNull();
    expect(cleanPath("/x/ann@example.com")).toBeNull();
  });
});

describe("buildEvent", () => {
  const now = Date.UTC(2026, 11, 1, 10, 0, 0);

  it("lifts product_id out of props", () => {
    expect(buildEvent("add_to_cart", { product_id: 7, quantity: 2 }, "/m?x=1", now)).toEqual({
      name: "add_to_cart",
      occurred_at: "2026-12-01T10:00:00.000Z",
      path: "/m",
      product_id: 7,
      props: { quantity: 2 },
    });
  });

  it("refuses unknown names, bad paths and personal data", () => {
    expect(buildEvent("nope", {}, "/", now)).toBeNull();
    expect(buildEvent("page_view", {}, "x", now)).toBeNull();
    expect(buildEvent("search", { query: "a@b.co" }, "/", now)).toBeNull();
  });
});

describe("parseBatch", () => {
  const event = { name: "page_view", path: "/", occurred_at: "2026-12-01T10:00:00Z" };

  it("accepts a well-formed batch", () => {
    const batch = parseBatch({ session_id: SESSION, events: [event] });
    expect(batch?.events).toHaveLength(1);
    expect(batch?.events[0]?.name).toBe("page_view");
  });

  it("rejects a bad session, no events or more than 20", () => {
    expect(parseBatch(null)).toBeNull();
    expect(parseBatch({ session_id: "nope", events: [event] })).toBeNull();
    expect(parseBatch({ session_id: SESSION, events: [] })).toBeNull();
    expect(
      parseBatch({ session_id: SESSION, events: Array(MAX_BATCH + 1).fill(event) }),
    ).toBeNull();
  });

  it("filters out the bad events and rejects a batch left empty", () => {
    const batch = parseBatch({
      session_id: SESSION,
      events: [
        event,
        { name: "unknown", path: "/" },
        { name: "search", path: "/", props: { q: "x@y.zz" } },
      ],
    });
    expect(batch?.events).toHaveLength(1);
    expect(
      parseBatch({ session_id: SESSION, events: [{ name: "unknown", path: "/" }] }),
    ).toBeNull();
  });
});
