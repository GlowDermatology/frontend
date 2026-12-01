/** Why a toast went away; passed to `ToastInput.onDismiss` exactly once per toast. */
export type ToastDismissReason = "timeout" | "action" | "close" | "evicted";

/** At most this many toasts are visible; a new one pushes the oldest out. */
export const MAX_VISIBLE_TOASTS = 3;

interface Queued {
  id: number;
}

/** Appends `next`, evicting the oldest toasts beyond `max`. Pure; the caller fires `onDismiss`. */
export function enqueueToast<T extends Queued>(
  current: ReadonlyArray<T>,
  next: T,
  max: number = MAX_VISIBLE_TOASTS,
): { toasts: T[]; evicted: T[] } {
  const all = [...current, next];
  const cut = Math.max(0, all.length - max);
  return { toasts: all.slice(cut), evicted: all.slice(0, cut) };
}

/** Removes a toast by id; `removed` is `undefined` when it is already gone (so a reason fires once). */
export function removeToast<T extends Queued>(
  current: ReadonlyArray<T>,
  id: number,
): { toasts: T[]; removed: T | undefined } {
  const removed = current.find((toast) => toast.id === id);
  return { toasts: current.filter((toast) => toast.id !== id), removed };
}

/**
 * The whole queue transition with its notifications: used by the provider and unit-tested.
 * `notify` is called once per removed toast with the reason.
 */
export function pushToast<T extends Queued & { onDismiss?: (reason: ToastDismissReason) => void }>(
  current: ReadonlyArray<T>,
  next: T,
  max: number = MAX_VISIBLE_TOASTS,
): { toasts: T[]; notifications: Array<() => void> } {
  const { toasts, evicted } = enqueueToast(current, next, max);
  return {
    toasts,
    notifications: evicted.flatMap((toast) =>
      toast.onDismiss ? [() => toast.onDismiss?.("evicted")] : [],
    ),
  };
}

export function dismissToast<
  T extends Queued & { onDismiss?: (reason: ToastDismissReason) => void },
>(
  current: ReadonlyArray<T>,
  id: number,
  reason: ToastDismissReason,
): { toasts: T[]; notifications: Array<() => void> } {
  const { toasts, removed } = removeToast(current, id);
  return {
    toasts,
    notifications: removed?.onDismiss ? [() => removed.onDismiss?.(reason)] : [],
  };
}
