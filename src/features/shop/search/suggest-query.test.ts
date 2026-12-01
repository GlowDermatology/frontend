import { describe, expect, it } from "vitest";

import { suggestTermOf } from "./suggest-query";

describe("suggestTermOf", () => {
  it("trims, collapses whitespace and strips control characters", () => {
    expect(suggestTermOf("  krem \n\t  spf\u0000 ")).toBe("krem spf");
  });

  it("answers null under two characters (no backend call)", () => {
    expect(suggestTermOf(null)).toBeNull();
    expect(suggestTermOf(undefined)).toBeNull();
    expect(suggestTermOf("")).toBeNull();
    expect(suggestTermOf("  k ")).toBeNull();
    expect(suggestTermOf("kr")).toBe("kr");
  });

  it("cuts at 64 characters without splitting a surrogate pair", () => {
    expect(Array.from(suggestTermOf("x".repeat(200)) ?? "")).toHaveLength(64);
    expect(Array.from(suggestTermOf("😀".repeat(80)) ?? "")).toHaveLength(64);
  });

  it("keeps the Uzbek o‘/g‘ marks as typed", () => {
    expect(suggestTermOf("ko‘pik")).toBe("ko‘pik");
  });
});
