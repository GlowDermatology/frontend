import { describe, expect, it } from "vitest";

import { parseQuery, scopeAllows, termKey } from "./query";

describe("parseQuery", () => {
  it("treats #10248 and 10248 as an order number", () => {
    expect(parseQuery("#10248")).toMatchObject({ orderId: 10248, phone: null, scope: "all" });
    expect(parseQuery("10248")).toMatchObject({ orderId: 10248, phone: null });
    expect(parseQuery("  # 77 ")).toMatchObject({ orderId: 77 });
    expect(parseQuery("0")).toMatchObject({ orderId: null });
  });

  it("treats +998… and 7 or more digits as a phone", () => {
    expect(parseQuery("+998 90 123-45-67")).toMatchObject({
      phone: "+998901234567",
      orderId: null,
    });
    expect(parseQuery("901234567")).toMatchObject({ phone: "901234567", orderId: null });
    expect(parseQuery("(90) 123 45 67")).toMatchObject({ phone: "901234567" });
  });

  it("reads exactly 7 digits as both (the server prefers the order)", () => {
    expect(parseQuery("1234567")).toMatchObject({ orderId: 1234567, phone: "1234567" });
    expect(parseQuery("#1234567")).toMatchObject({ orderId: 1234567, phone: null });
  });

  it("restricts the scope with o: c: p: s: and searches the rest", () => {
    expect(parseQuery("o:dilnoza")).toMatchObject({ scope: "orders", term: "dilnoza" });
    expect(parseQuery("C: Aziz")).toMatchObject({ scope: "customers", term: "Aziz" });
    expect(parseQuery("p:serum")).toMatchObject({ scope: "products", serverTerm: "serum" });
    expect(parseQuery("s:jasur")).toMatchObject({ scope: "specialists" });
    expect(parseQuery("o:10248")).toMatchObject({ scope: "orders", orderId: 10248 });
    expect(parseQuery("x:foo")).toMatchObject({ scope: "all", term: "x:foo" });
  });

  it("shows actions only after >", () => {
    expect(parseQuery(">theme")).toMatchObject({
      scope: "actions",
      term: "theme",
      serverTerm: null,
    });
    expect(parseQuery(">")).toMatchObject({ scope: "actions", term: "" });
  });

  it("asks the server from 2 characters, at most 64", () => {
    expect(parseQuery("a").serverTerm).toBeNull();
    expect(parseQuery("ab").serverTerm).toBe("ab");
    expect(parseQuery("x".repeat(100)).serverTerm).toHaveLength(64);
    expect(parseQuery("").serverTerm).toBeNull();
  });
});

describe("scope and cache key", () => {
  it("scopeAllows", () => {
    expect(scopeAllows("all", "orders")).toBe(true);
    expect(scopeAllows("orders", "orders")).toBe(true);
    expect(scopeAllows("orders", "customers")).toBe(false);
  });

  it("termKey ignores case and spacing", () => {
    expect(termKey("  Dilnoza   KARIMOVA ")).toBe("dilnoza karimova");
  });
});
