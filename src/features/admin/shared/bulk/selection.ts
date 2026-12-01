/**
 * The selection of a bulk-actionable list, pure: row ids on the current page, capped at the
 * request limit. The provider (`selection-context.tsx`) holds it in a reducer and clears it when
 * the list's page, filters or sort change.
 */

export interface SelectionState {
  /** Selected row ids, in the order they were selected. */
  selected: ReadonlyArray<string>;
}

export const EMPTY_SELECTION: SelectionState = { selected: [] };

export type SelectionAction =
  | { type: "toggle"; id: string; limit: number }
  /** Adds the page's ids that are not selected yet, up to `limit` in all. */
  | { type: "selectPage"; ids: ReadonlyArray<string>; limit: number }
  | { type: "deselectPage"; ids: ReadonlyArray<string> }
  | { type: "clear" }
  /** Keeps only these ids (the rows a bulk action could not change). */
  | { type: "retain"; ids: ReadonlyArray<string> };

/** Returns the same state object when an action changes nothing (a refusal at the limit too). */
export function selectionReducer(state: SelectionState, action: SelectionAction): SelectionState {
  switch (action.type) {
    case "toggle": {
      if (state.selected.includes(action.id)) {
        return { selected: state.selected.filter((id) => id !== action.id) };
      }
      if (state.selected.length >= action.limit) return state;
      return { selected: [...state.selected, action.id] };
    }
    case "selectPage": {
      const next = [...state.selected];
      for (const id of action.ids) {
        if (next.length >= action.limit) break;
        if (!next.includes(id)) next.push(id);
      }
      return next.length === state.selected.length ? state : { selected: next };
    }
    case "deselectPage": {
      const drop = new Set(action.ids);
      const next = state.selected.filter((id) => !drop.has(id));
      return next.length === state.selected.length ? state : { selected: next };
    }
    case "clear":
      return state.selected.length === 0 ? state : EMPTY_SELECTION;
    case "retain": {
      const keep = new Set(action.ids);
      const next = state.selected.filter((id) => keep.has(id));
      return next.length === state.selected.length ? state : { selected: next };
    }
  }
}

/** How much of the page is selected: the header checkbox's `false` / `"indeterminate"` / `true`. */
export type PageSelection = "none" | "some" | "all";

export function pageSelection(
  selected: ReadonlyArray<string>,
  pageIds: ReadonlyArray<string>,
): PageSelection {
  if (pageIds.length === 0) return "none";
  const chosen = pageIds.filter((id) => selected.includes(id)).length;
  if (chosen === 0) return "none";
  return chosen === pageIds.length ? "all" : "some";
}

/**
 * What the header checkbox does: deselect the page when it is fully selected or the limit stops
 * it growing (a partial selection at the cap), else select the rest of it.
 */
export function pageToggleAction(
  selected: ReadonlyArray<string>,
  pageIds: ReadonlyArray<string>,
  limit: number,
): SelectionAction {
  const state = pageSelection(selected, pageIds);
  if (state === "all" || (state === "some" && selected.length >= limit)) {
    return { type: "deselectPage", ids: pageIds };
  }
  return { type: "selectPage", ids: pageIds, limit };
}
