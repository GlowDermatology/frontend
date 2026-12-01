"use client";

import { useState } from "react";

import { Button, buttonStyles } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/menu";
import { useToast } from "@/components/ui/toast";
import { bulkChangeOrderStatus } from "@/data/orders.actions";
import { BULK_MAX } from "@/domain/bulk";
import { orderLabelsCopy } from "@/domain/copy/orders";
import type { OrderStatus } from "@/domain/order";
import { useCopy } from "@/lib/i18n/admin-context";

import { runAction } from "../shared/action-client";
import { BulkBar } from "../shared/bulk/bulk-bar";
import { useSelection } from "../shared/bulk/selection-context";
import { useBulkReport } from "../shared/bulk/use-bulk-report";
import { sharedCopy } from "../shared/copy";
import { useIdempotencyKey } from "../shared/idempotency";
import { ordersCopy } from "./copy";
import { printHref } from "./print/document";

/** Packing slips open one tab each; more than this would flood the browser. */
export const MAX_PRINT_TABS = 20;

/** The statuses an admin can set by hand (`manualTransitions`: the next step of a paid order). */
const BULK_STATUSES: ReadonlyArray<OrderStatus> = ["handed_to_courier", "delivered"];

/**
 * The bulk bar of the orders list: «Holatni o‘zgartirish» (a menu of the manual statuses, an
 * `AlertDialog` to confirm, then ONE `orders/bulk-status/` request and one refresh; each order
 * follows the single transition's rules, so refusals come back per order in the result toast)
 * and «Qadoqlash varaqalari» (one print tab per selected order, at most `MAX_PRINT_TABS`).
 */
export function OrdersBulkBar() {
  const copy = useCopy(ordersCopy);
  const t = copy.bulk;
  const shared = useCopy(sharedCopy).bulk;
  const labels = useCopy(orderLabelsCopy);
  const toast = useToast();
  const selection = useSelection();
  const idempotency = useIdempotencyKey();
  const { settle, dialog } = useBulkReport();
  const [target, setTarget] = useState<OrderStatus | null>(null);
  // The dialog keeps its words while it fades out after the target is cleared.
  const [shown, setShown] = useState<OrderStatus>("delivered");
  const [busy, setBusy] = useState(false);
  if (target !== null && target !== shown) setShown(target);

  const ids = selection.selected.map(Number);

  const statusItems: ActionMenuItem[] = BULK_STATUSES.map((status) => ({
    key: status,
    label: labels.status[status],
    onSelect: () => setTarget(status),
  }));

  const confirm = async () => {
    if (target === null || busy) return;
    setBusy(true);
    const result = idempotency.settle(
      await runAction((csrf) => bulkChangeOrderStatus(ids, target, idempotency.key, csrf)),
    );
    setBusy(false);
    setTarget(null);
    const summary = settle(result, t.orderNo);
    // The rows that changed leave the selection; the refused ones stay for another try.
    if (summary) selection.retain(summary.failures.map((failure) => String(failure.id)));
  };

  const printAll = () => {
    let blocked = false;
    for (const id of ids) {
      const tab = window.open(printHref(id, "packing"), "_blank", "noopener,noreferrer");
      if (!tab) blocked = true;
    }
    if (blocked) toast({ tone: "warning", title: t.popupBlocked, description: t.popupBlockedHint });
  };

  const tooMany = ids.length > MAX_PRINT_TABS ? t.printLimit(MAX_PRINT_TABS) : null;

  return (
    <>
      <BulkBar>
        <ActionMenu
          label={t.statusMenu}
          items={statusItems}
          busy={busy}
          triggerClassName={buttonStyles({ variant: "secondary", size: "sm" })}
          trigger={
            <>
              {t.changeStatus}
              <Icon name="chevron-down" size={14} />
            </>
          }
        />
        <Button variant="secondary" size="sm" onClick={printAll} disabledReason={tooMany}>
          <Icon name="receipt" size={16} />
          {t.printPacking}
        </Button>
      </BulkBar>
      {dialog}
      <AlertDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setTarget(null);
        }}
        title={t.confirmTitle(Math.min(ids.length, BULK_MAX), labels.status[shown])}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{t.confirmLead}</p>}
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabledReason={busy && t.busyReason}>
              {shared.cancel}
            </Button>
          </AlertDialogCancel>
          <Button onClick={() => void confirm()} busy={busy}>
            {busy ? t.busy : t.confirm}
          </Button>
        </div>
      </AlertDialog>
    </>
  );
}
