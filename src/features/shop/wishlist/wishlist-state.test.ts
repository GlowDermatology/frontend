import { describe, expect, it } from "vitest";

import { readWishParam, wishReturnPath } from "./wish-param";
import {
  EMPTY_WISHLIST,
  createWishlistController,
  failureKind,
  isSaved,
  wishlistReducer,
} from "./wishlist-state";

describe("wishlistReducer", () => {
  it("loads the ids and marks the list ready", () => {
    const state = wishlistReducer(EMPTY_WISHLIST, { type: "loaded", ids: [3, 2] });
    expect(state.loaded).toBe(true);
    expect(state.ids).toEqual([3, 2]);
  });

  it("puts a saved product first and takes an unsaved one out", () => {
    let state = wishlistReducer(EMPTY_WISHLIST, { type: "loaded", ids: [3, 2] });
    state = wishlistReducer(state, { type: "optimistic", id: 9, saved: true });
    expect(state.ids).toEqual([9, 3, 2]);
    state = wishlistReducer(state, { type: "optimistic", id: 3, saved: false });
    expect(state.ids).toEqual([9, 2]);
  });

  it("rolls back to the earlier value", () => {
    let state = wishlistReducer(EMPTY_WISHLIST, { type: "loaded", ids: [3] });
    state = wishlistReducer(state, { type: "optimistic", id: 9, saved: true });
    state = wishlistReducer(state, { type: "rollback", id: 9, saved: false });
    expect(state.ids).toEqual([3]);
    expect(state.pending).toEqual({});
  });

  it("keeps a change in flight when a late list arrives", () => {
    let state = wishlistReducer(EMPTY_WISHLIST, { type: "optimistic", id: 9, saved: true });
    state = wishlistReducer(state, { type: "loaded", ids: [3] });
    expect(state.ids).toEqual([9, 3]);
    state = wishlistReducer(state, { type: "settled", id: 9 });
    expect(state.pending).toEqual({});
  });

  it("forgets everything on reset", () => {
    const state = wishlistReducer(wishlistReducer(EMPTY_WISHLIST, { type: "loaded", ids: [1] }), {
      type: "reset",
    });
    expect(state).toBe(EMPTY_WISHLIST);
  });
});

describe("failureKind", () => {
  it("maps the API codes", () => {
    expect(failureKind("wishlist_full")).toBe("full");
    expect(failureKind("not_found")).toBe("not_found");
    expect(failureKind("network_error")).toBe("error");
    expect(failureKind(undefined)).toBe("error");
  });
});

describe("the controller", () => {
  const make = (
    change: (id: number, saved: boolean) => Promise<{ ok: true } | { ok: false; code?: string }>,
  ) => createWishlistController({ load: () => Promise.resolve([5]), change });

  it("saves optimistically and keeps it on success", async () => {
    const seen: boolean[] = [];
    const controller = make(async (id) => {
      seen.push(isSaved(controller.getSnapshot(), id));
      return { ok: true };
    });
    const outcome = await controller.toggle(7);
    expect(outcome).toEqual({ ok: true, saved: true, changed: true });
    expect(seen).toEqual([true]);
    expect(isSaved(controller.getSnapshot(), 7)).toBe(true);
  });

  it("rolls back and names a full list", async () => {
    const controller = make(async () => ({ ok: false, code: "wishlist_full" }));
    const outcome = await controller.toggle(7);
    expect(outcome).toEqual({ ok: false, saved: false, failure: "full" });
    expect(isSaved(controller.getSnapshot(), 7)).toBe(false);
  });

  it("rolls back an unsave that failed", async () => {
    const controller = make(async () => {
      throw new Error("offline");
    });
    controller.ensureLoaded();
    await Promise.resolve();
    await Promise.resolve();
    const outcome = await controller.set(5, false);
    expect(outcome).toEqual({ ok: false, saved: true, failure: "error" });
    expect(isSaved(controller.getSnapshot(), 5)).toBe(true);
  });

  it("does nothing when the product is already in the wanted state", async () => {
    let calls = 0;
    const controller = make(async () => {
      calls += 1;
      return { ok: true };
    });
    expect(await controller.set(7, false)).toEqual({ ok: true, saved: false, changed: false });
    expect(calls).toBe(0);
  });
});

describe("?wish=", () => {
  it("round-trips through the sign-in return path", () => {
    const path = wishReturnPath("/katalog", "?page=2&wish=1", 42);
    expect(path).toBe("/katalog?page=2&wish=42");
    expect(readWishParam(path.split("?")[1] ?? "")).toBe(42);
  });

  it("refuses anything but a positive whole number", () => {
    expect(readWishParam("wish=0")).toBeNull();
    expect(readWishParam("wish=abc")).toBeNull();
    expect(readWishParam("wish=-3")).toBeNull();
    expect(readWishParam("")).toBeNull();
  });
});
