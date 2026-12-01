import { describe, expect, it } from "vitest";

import { addReturnPath, clampQuantity, parseQtyParam } from "./quantity";

describe("clampQuantity", () => {
  it("keeps the value within 1..max", () => {
    expect(clampQuantity(3, 5)).toBe(3);
    expect(clampQuantity(9, 5)).toBe(5);
    expect(clampQuantity(0, 5)).toBe(1);
    expect(clampQuantity(-4, 5)).toBe(1);
    expect(clampQuantity(2.9, 5)).toBe(2);
    expect(clampQuantity(Number.NaN, 5)).toBe(1);
  });

  it("never goes below 1 or above the API's 99", () => {
    expect(clampQuantity(5, 0)).toBe(1);
    expect(clampQuantity(500, 1000)).toBe(99);
  });
});

describe("parseQtyParam", () => {
  it("reads and clamps a ?qty=", () => {
    expect(parseQtyParam("3", 10)).toBe(3);
    expect(parseQtyParam("30", 10)).toBe(10);
    expect(parseQtyParam("0", 10)).toBe(1);
  });

  it("falls back to 1 for junk", () => {
    expect(parseQtyParam(null, 10)).toBe(1);
    expect(parseQtyParam("abc", 10)).toBe(1);
    expect(parseQtyParam("-2", 10)).toBe(1);
    expect(parseQtyParam("2.5", 10)).toBe(1);
    expect(parseQtyParam("12345", 10)).toBe(1);
  });
});

describe("addReturnPath", () => {
  it("carries the quantity only when it is more than one", () => {
    expect(addReturnPath("/mahsulotlar/x", 4, 1)).toBe("/mahsulotlar/x?add=4");
    expect(addReturnPath("/mahsulotlar/x", 4, 3)).toBe("/mahsulotlar/x?add=4&qty=3");
    expect(addReturnPath("/a?b=1", 4, 2)).toBe("/a?b=1&add=4&qty=2");
  });
});
