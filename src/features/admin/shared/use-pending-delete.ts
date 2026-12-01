"use client";

import { useEffect, useReducer, useRef } from "react";

import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/data/types";

import { readCsrfCookie } from "./csrf";
import {
  buildBeaconBody,
  dismissOutcome,
  pendingReducer,
  PENDING_DELETES_PATH,
  UNDO_WINDOW_MS,
  visibleRows,
  type PendingDeleteItem,
  type PendingKind,
} from "./pending-delete";

export interface PendingDeleteOptions<T> {
  kind: PendingKind;
  keyOf: (row: T) => string;
  /** The id the server deletes by (a banner id, a category slug). */
  idOf: (row: T) => string;
  /** The name shown in the toast. */
  nameOf: (row: T) => string;
  /** The real delete (a Server Action through `runAction`). */
  remove: (row: T) => Promise<ActionResult<unknown>>;
  /** The delete went through: take the row out of the list for good. */
  onRemoved: (row: T) => void;
  toast: { deleted: string; undo: string; failed: string };
}

/**
 * Deferred delete with undo for an admin list. `schedule(row)` hides the row and shows a toast
 * with an undo action for 8 s; undo only unhides it (no server call); any other way the toast
 * goes away (timeout, close, eviction by newer toasts) sends the delete. A refusal (a category
 * that still has products, say) unhides the row again and shows the server's message.
 *
 * Closing the tab inside the window: `pagehide` sends the pending deletes through
 * `navigator.sendBeacon` to `/admin/pending-deletes`, which re-checks the session and the CSRF
 * token; if the beacon does not arrive the rows simply stay (the safe failure).
 */
export function usePendingDelete<T>(rows: ReadonlyArray<T>, options: PendingDeleteOptions<T>) {
  const toast = useToast();
  const [hidden, dispatch] = useReducer(pendingReducer, []);
  // Deletes not sent yet: read by the `pagehide` flush, written by handlers only.
  const pending = useRef(new Map<string, PendingDeleteItem>());

  useEffect(() => {
    const flush = () => {
      if (pending.current.size === 0) return;
      const csrf = readCsrfCookie();
      if (!csrf || typeof navigator.sendBeacon !== "function") return;
      const body = buildBeaconBody(csrf, [...pending.current.values()]);
      if (navigator.sendBeacon(PENDING_DELETES_PATH, new Blob([body], { type: "text/plain" }))) {
        pending.current.clear();
      }
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  const commit = async (row: T, key: string) => {
    // Gone from the map = the `pagehide` beacon already carried it (a page restored from the
    // back/forward cache): nothing to send again.
    if (!pending.current.has(key)) {
      options.onRemoved(row);
      dispatch({ type: "restore", key });
      return;
    }
    pending.current.delete(key);
    const result = await options.remove(row);
    if (result.ok) options.onRemoved(row);
    else toast({ tone: "danger", title: options.toast.failed, description: result.error });
    dispatch({ type: "restore", key });
  };

  const schedule = (row: T) => {
    const key = options.keyOf(row);
    pending.current.set(key, { kind: options.kind, id: options.idOf(row) });
    dispatch({ type: "hide", key });
    toast({
      tone: "success",
      title: options.toast.deleted,
      description: options.nameOf(row),
      duration: UNDO_WINDOW_MS,
      action: { label: options.toast.undo },
      onDismiss: (reason) => {
        if (dismissOutcome(reason) === "undo") {
          pending.current.delete(key);
          dispatch({ type: "restore", key });
          return;
        }
        void commit(row, key);
      },
    });
  };

  return { visible: visibleRows(rows, hidden, options.keyOf), schedule };
}
