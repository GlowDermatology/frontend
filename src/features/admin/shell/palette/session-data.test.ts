import { describe, expect, it } from "vitest";

import { recentStore, recordRecent } from "./recent";
import { clearSessionData } from "./session-data";

describe("clearSessionData", () => {
  it("empties the recently opened records", () => {
    recordRecent({ kind: "customer", id: "7", title: "Dilnoza Karimova" });
    recordRecent({ kind: "order", id: "10248", title: "Order No. 10248" });
    expect(recentStore.get()).toHaveLength(2);
    clearSessionData();
    expect(recentStore.get()).toEqual([]);
  });

  it("is safe to call with nothing stored", () => {
    clearSessionData();
    clearSessionData();
    expect(recentStore.get()).toEqual([]);
  });
});
