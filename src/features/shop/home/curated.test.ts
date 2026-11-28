import { describe, expect, it } from "vitest";

import { curated } from "./curated";

const rows = [
  { slug: "acne", n: 1 },
  { slug: "dry", n: 2 },
  { slug: "oily", n: 3 },
];

describe("curated", () => {
  it("keeps every row when the section is automatic", () => {
    expect(curated(rows, null, (row) => row.slug)).toEqual({ rows, picked: false });
  });

  it("shows the picks in their order, only those", () => {
    const result = curated(rows, ["oily", "acne"], (row) => row.slug);
    expect(result).toEqual({ rows: [rows[2], rows[0]], picked: true });
  });

  it("skips a pick the list no longer has, and falls back when none is left", () => {
    expect(curated(rows, ["gone", "dry"], (row) => row.slug).rows).toEqual([rows[1]]);
    expect(curated(rows, ["gone"], (row) => row.slug)).toEqual({ rows, picked: false });
  });
});
