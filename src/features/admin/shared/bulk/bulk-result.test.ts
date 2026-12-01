import { describe, expect, it } from "vitest";

import { bulkTone, summarizeBulk } from "./bulk-result";

const row = (id: number, ok: boolean, message?: string) => ({
  id,
  ok,
  ...(message ? { message } : {}),
});

describe("summarizeBulk", () => {
  it("all rows changed", () => {
    const s = summarizeBulk({ results: [row(1, true), row(2, true)], succeeded: 2, failed: 0 });
    expect(s).toMatchObject({ outcome: "all", succeeded: 2, failed: 0, changedIds: [1, 2] });
    expect(s.failures).toEqual([]);
    expect(bulkTone(s.outcome)).toBe("success");
  });

  it("some rows refused: a warning with the failures", () => {
    const s = summarizeBulk({
      results: [row(1, true), row(2, false, "no"), row(3, false)],
      succeeded: 1,
      failed: 2,
    });
    expect(s).toMatchObject({ outcome: "partial", succeeded: 1, failed: 2, changedIds: [1] });
    expect(s.failures.map((f) => f.id)).toEqual([2, 3]);
    expect(bulkTone(s.outcome)).toBe("warning");
  });

  it("nothing changed: a danger", () => {
    const s = summarizeBulk({ results: [row(5, false, "x")], succeeded: 0, failed: 1 });
    expect(s.outcome).toBe("none");
    expect(bulkTone(s.outcome)).toBe("danger");
  });

  it("counts from the rows, not from the server totals", () => {
    const s = summarizeBulk({ results: [row(1, true), row(2, false)], succeeded: 9, failed: 9 });
    expect(s).toMatchObject({ succeeded: 1, failed: 1 });
  });
});
