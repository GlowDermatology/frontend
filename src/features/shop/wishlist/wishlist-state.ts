/**
 * The saved-products state of one signed-in visitor, as a pure reducer (unit-tested). The ids come
 * from `me/wishlist/ids/` once; a heart flips its product at once (optimistic) and the request that
 * follows either confirms it or rolls it back. A change still in flight (`pending`) wins over a
 * list that arrives late, so a slow first load never undoes a tap.
 */

export interface WishlistState {
  /** `true` once the id list was read (a heart before that shows "not saved"). */
  loaded: boolean;
  /** Saved product ids, newest first. */
  ids: ReadonlyArray<number>;
  /** Product id → the value its in-flight request wants. */
  pending: Readonly<Record<number, boolean>>;
}

export const EMPTY_WISHLIST: WishlistState = { loaded: false, ids: [], pending: {} };

export type WishlistEvent =
  | { type: "loaded"; ids: ReadonlyArray<number> }
  | { type: "optimistic"; id: number; saved: boolean }
  | { type: "settled"; id: number }
  | { type: "rollback"; id: number; saved: boolean }
  | { type: "reset" };

function withSaved(ids: ReadonlyArray<number>, id: number, saved: boolean): ReadonlyArray<number> {
  const without = ids.filter((value) => value !== id);
  return saved ? [id, ...without] : without;
}

function withoutKey(pending: WishlistState["pending"], id: number): WishlistState["pending"] {
  const rest = { ...pending };
  delete rest[id];
  return rest;
}

export function wishlistReducer(state: WishlistState, event: WishlistEvent): WishlistState {
  switch (event.type) {
    case "loaded": {
      let ids = event.ids;
      for (const [key, saved] of Object.entries(state.pending)) {
        ids = withSaved(ids, Number(key), saved);
      }
      return { ...state, loaded: true, ids };
    }
    case "optimistic":
      return {
        ...state,
        ids: withSaved(state.ids, event.id, event.saved),
        pending: { ...state.pending, [event.id]: event.saved },
      };
    case "settled":
      return { ...state, pending: withoutKey(state.pending, event.id) };
    case "rollback":
      return {
        ...state,
        ids: withSaved(state.ids, event.id, event.saved),
        pending: withoutKey(state.pending, event.id),
      };
    case "reset":
      return EMPTY_WISHLIST;
  }
}

export function isSaved(state: WishlistState, id: number): boolean {
  return state.ids.includes(id);
}

/** Why a change did not stick, for the toast. */
export type WishlistFailure = "full" | "not_found" | "error";

export function failureKind(code: string | undefined): WishlistFailure {
  if (code === "wishlist_full") return "full";
  if (code === "not_found") return "not_found";
  return "error";
}

export type ToggleOutcome =
  | { ok: true; saved: boolean; changed: boolean }
  | { ok: false; saved: boolean; failure: WishlistFailure };

export interface WishlistApi {
  /** Read the saved ids; `null` when they could not be read (quietly). */
  load: () => Promise<ReadonlyArray<number> | null>;
  /** Save or unsave one product; the failing result carries the API's code. */
  change: (id: number, saved: boolean) => Promise<{ ok: true } | { ok: false; code?: string }>;
}

/**
 * The store behind `useWishlist()`: the reducer plus its listeners and the requests, with the
 * network injected. `toggle` is optimistic and returns what the heart should announce.
 */
export function createWishlistController(api: WishlistApi) {
  let state = EMPTY_WISHLIST;
  let loading = false;
  const listeners = new Set<() => void>();

  const dispatch = (event: WishlistEvent) => {
    const next = wishlistReducer(state, event);
    if (next === state) return;
    state = next;
    for (const listener of listeners) listener();
  };

  const ensureLoaded = () => {
    if (state.loaded || loading) return;
    loading = true;
    void api
      .load()
      .then((ids) => {
        if (ids) dispatch({ type: "loaded", ids });
      })
      .catch(() => {})
      .finally(() => {
        loading = false;
      });
  };

  /** Sets one product to `saved`; no-op when it already is. */
  const set = async (id: number, saved: boolean): Promise<ToggleOutcome> => {
    const before = isSaved(state, id);
    // One request per product at a time: a second tap while the first is in flight is ignored.
    if (id in state.pending || before === saved) return { ok: true, saved: before, changed: false };
    dispatch({ type: "optimistic", id, saved });
    let result: Awaited<ReturnType<WishlistApi["change"]>>;
    try {
      result = await api.change(id, saved);
    } catch {
      result = { ok: false };
    }
    if (result.ok) {
      dispatch({ type: "settled", id });
      return { ok: true, saved, changed: true };
    }
    dispatch({ type: "rollback", id, saved: before });
    return { ok: false, saved: before, failure: failureKind(result.code) };
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    ensureLoaded,
    set,
    toggle: (id: number) => set(id, !isSaved(state, id)),
    reset: () => {
      loading = false;
      dispatch({ type: "reset" });
    },
  };
}

export type WishlistController = ReturnType<typeof createWishlistController>;
