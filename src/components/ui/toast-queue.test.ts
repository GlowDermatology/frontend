import { describe, expect, it, vi } from "vitest";

import { dismissToast, enqueueToast, pushToast, type ToastDismissReason } from "./toast-queue";

type T = { id: number; onDismiss?: (reason: ToastDismissReason) => void };

describe("toast queue", () => {
  it("keeps at most max toasts and reports the evicted oldest", () => {
    let list: T[] = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const result = enqueueToast(list, { id: 4 });
    list = result.toasts;
    expect(list.map((t) => t.id)).toEqual([2, 3, 4]);
    expect(result.evicted.map((t) => t.id)).toEqual([1]);
  });

  it("fires onDismiss('evicted') once for a pushed-out toast", () => {
    const spy = vi.fn();
    const { toasts, notifications } = pushToast<T>(
      [{ id: 1, onDismiss: spy }, { id: 2 }, { id: 3 }],
      { id: 4 },
    );
    expect(toasts.map((t) => t.id)).toEqual([2, 3, 4]);
    notifications.forEach((fire) => fire());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("evicted");
  });

  it("does not evict below the cap", () => {
    const { notifications } = pushToast<T>([{ id: 1, onDismiss: vi.fn() }], { id: 2 });
    expect(notifications).toHaveLength(0);
  });

  it.each(["timeout", "action", "close"] as const)("fires %s exactly once", (reason) => {
    const spy = vi.fn();
    const first = dismissToast<T>([{ id: 1, onDismiss: spy }, { id: 2 }], 1, reason);
    first.notifications.forEach((fire) => fire());
    expect(first.toasts.map((t) => t.id)).toEqual([2]);
    // A second dismissal of the same id (e.g. timer after close) is a no-op.
    const second = dismissToast<T>(first.toasts, 1, "timeout");
    second.notifications.forEach((fire) => fire());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(reason);
  });
});
