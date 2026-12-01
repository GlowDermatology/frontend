"use client";

import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import type { BulkItemResult, BulkResult } from "@/domain/bulk";
import type { ActionResult } from "@/data/types";
import { useCopy } from "@/lib/i18n/admin-context";

import { sharedCopy } from "../copy";
import { bulkTone, summarizeBulk, type BulkSummary } from "./bulk-result";

/**
 * Reports a bulk action: one toast saying how many rows changed (green: all, amber: some, red:
 * none) and, when any failed, a «Details» action that opens a dialog listing each failed row with
 * the server's reason. `settle(result, labelOf)` handles the whole `ActionResult` (a request-level
 * refusal is a danger toast) and returns the summary of an answered request, else `null`. Render
 * the returned `dialog` once next to the bar.
 */
export function useBulkReport(): {
  settle: (
    result: ActionResult<BulkResult>,
    labelOf?: (id: number) => string,
  ) => BulkSummary | null;
  dialog: ReactNode;
} {
  const t = useCopy(sharedCopy).bulk.result;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<{ failure: BulkItemResult; label: string }[]>([]);

  const settle = (result: ActionResult<BulkResult>, labelOf?: (id: number) => string) => {
    if (!result.ok) {
      toast({ tone: "danger", title: t.failedTitle, description: result.error });
      return null;
    }
    const summary = summarizeBulk(result.data);
    const title =
      summary.outcome === "all"
        ? t.allOk(summary.succeeded)
        : summary.outcome === "partial"
          ? t.partial(summary.succeeded, summary.failed)
          : t.allFailed(summary.failed);
    if (summary.failed > 0) {
      setRows(
        summary.failures.map((failure) => ({
          failure,
          label: labelOf ? labelOf(failure.id) : String(failure.id),
        })),
      );
    }
    toast({
      tone: bulkTone(summary.outcome),
      title,
      // Failures stay long enough to open the details.
      duration: summary.failed > 0 ? 12_000 : undefined,
      action: summary.failed > 0 ? { label: t.details, onClick: () => setOpen(true) } : undefined,
    });
    return summary;
  };

  const dialog = (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t.detailsTitle}
      description={t.detailsLead}
      className="max-w-[560px]"
    >
      <div className="max-h-[50dvh] overflow-y-auto">
        <table className="data-table w-full">
          <thead>
            <tr>
              <th scope="col">{t.id}</th>
              <th scope="col">{t.reason}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ failure, label }) => (
              <tr key={failure.id}>
                <td className="font-bold whitespace-nowrap tabular-nums">{label}</td>
                <td>{failure.message || t.noReason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => setOpen(false)}>
          {t.close}
        </Button>
      </div>
    </Dialog>
  );

  return { settle, dialog };
}
