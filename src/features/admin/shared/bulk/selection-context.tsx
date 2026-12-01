"use client";

import { createContext, use, useReducer, useState, type ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/toast";
import { BULK_MAX } from "@/domain/bulk";
import { useCopy } from "@/lib/i18n/admin-context";

import { sharedCopy } from "../copy";
import {
  EMPTY_SELECTION,
  pageSelection,
  pageToggleAction,
  selectionReducer,
  type PageSelection,
} from "./selection";

interface SelectionApi {
  selected: ReadonlyArray<string>;
  page: PageSelection;
  isSelected: (id: string) => boolean;
  toggle: (id: string) => void;
  togglePage: () => void;
  clear: () => void;
  /** Keeps only these rows selected (what a bulk action could not change). */
  retain: (ids: ReadonlyArray<string>) => void;
}

const SelectionContext = createContext<SelectionApi | null>(null);

/** The selection of the list below; throws outside a `SelectionProvider`. */
export function useSelection(): SelectionApi {
  const api = use(SelectionContext);
  if (!api) throw new Error("useSelection needs a SelectionProvider");
  return api;
}

/**
 * Holds the selected row ids of a list island (the table and its bulk bar). `resetKey` is the
 * list's own address (page, size, filters and sort): when it changes the selection is cleared,
 * so a selection never outlives the rows it was made on. `pageIds` are the ids of the rows on
 * the page, for the header checkbox. Selecting more than `limit` rows is refused with a toast.
 */
export function SelectionProvider({
  resetKey,
  pageIds,
  limit = BULK_MAX,
  children,
}: {
  resetKey: string;
  pageIds: ReadonlyArray<string>;
  limit?: number;
  children: ReactNode;
}) {
  const t = useCopy(sharedCopy).bulk;
  const toast = useToast();
  const [state, dispatch] = useReducer(selectionReducer, EMPTY_SELECTION);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    dispatch({ type: "clear" });
  }

  const refuseAtLimit = () => toast({ tone: "info", title: t.limit(limit) });

  const api: SelectionApi = {
    selected: state.selected,
    page: pageSelection(state.selected, pageIds),
    isSelected: (id) => state.selected.includes(id),
    toggle: (id) => {
      const next = selectionReducer(state, { type: "toggle", id, limit });
      if (next === state) refuseAtLimit();
      else dispatch({ type: "toggle", id, limit });
    },
    togglePage: () => {
      const action = pageToggleAction(state.selected, pageIds, limit);
      const next = selectionReducer(state, action);
      dispatch(action);
      // A page larger than the limit selects only the first rows: say so.
      if (
        action.type === "selectPage" &&
        pageIds.some((id) => !next.selected.includes(id)) &&
        next.selected.length >= limit
      ) {
        refuseAtLimit();
      }
    },
    clear: () => dispatch({ type: "clear" }),
    retain: (ids) => dispatch({ type: "retain", ids }),
  };
  return <SelectionContext value={api}>{children}</SelectionContext>;
}

/**
 * A table body cell with the row's checkbox (the first cell of every row). Outside a
 * `SelectionProvider` (a table with no bulk actions) it renders nothing.
 */
export function SelectRowCell(props: { id: string; name: string }) {
  return use(SelectionContext) ? <RowCell {...props} /> : null;
}

function RowCell({ id, name }: { id: string; name: string }) {
  const t = useCopy(sharedCopy).bulk;
  const selection = useSelection();
  return (
    <td className="w-11 !py-0 !pr-0">
      <Checkbox
        checked={selection.isSelected(id)}
        onCheckedChange={() => selection.toggle(id)}
        aria-label={t.selectRow(name)}
      />
    </td>
  );
}

/**
 * The header cell checkbox: selects the page (up to the limit), indeterminate when partial.
 * Renders nothing outside a `SelectionProvider`.
 */
export function SelectAllHeader() {
  return use(SelectionContext) ? <AllHeader /> : null;
}

function AllHeader() {
  const t = useCopy(sharedCopy).bulk;
  const selection = useSelection();
  return (
    <th scope="col" className="w-11 !py-0 !pr-0">
      <Checkbox
        checked={
          selection.page === "all" ? true : selection.page === "some" ? "indeterminate" : false
        }
        onCheckedChange={selection.togglePage}
        aria-label={t.selectAll}
      />
    </th>
  );
}
