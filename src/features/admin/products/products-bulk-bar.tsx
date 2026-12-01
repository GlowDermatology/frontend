"use client";

import { useState } from "react";

import { Button, buttonStyles } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/menu";
import { Select, type SelectOption } from "@/components/ui/select";
import { bulkProducts } from "@/data/products.actions";
import type { ProductBulkAction } from "@/domain/bulk";
import type { Category } from "@/domain/category";
import { useCopy } from "@/lib/i18n/admin-context";

import { runAction } from "../shared/action-client";
import { BulkBar } from "../shared/bulk/bulk-bar";
import { useSelection } from "../shared/bulk/selection-context";
import { useBulkReport } from "../shared/bulk/use-bulk-report";
import { sharedCopy } from "../shared/copy";
import { useIdempotencyKey } from "../shared/idempotency";
import { productsCopy } from "./copy";

/**
 * The bulk bar of the products list: publish, hide, and (under «Boshqa amallar») set a category
 * and set or clear the promo flag. Every action asks first in an `AlertDialog`, then sends ONE
 * `products/bulk/` request and refreshes once; a product the single update would refuse (an
 * active product needs a category and a photo) fails alone and is listed in the result toast.
 * `names` maps a product id to its name for that list.
 */
export function ProductsBulkBar({
  categories,
  names,
}: {
  categories: ReadonlyArray<Category>;
  names: Readonly<Record<string, string>>;
}) {
  const t = useCopy(productsCopy).bulk;
  const shared = useCopy(sharedCopy).bulk;
  const selection = useSelection();
  const idempotency = useIdempotencyKey();
  const { settle, dialog } = useBulkReport();
  const [action, setAction] = useState<ProductBulkAction | null>(null);
  // The dialog keeps its words while it fades out after the action is cleared.
  const [shown, setShown] = useState<ProductBulkAction>("publish");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  if (action !== null && action !== shown) setShown(action);

  const ids = selection.selected.map(Number);

  const ask = (next: ProductBulkAction) => {
    setCategory("");
    setAction(next);
  };

  const moreItems: ActionMenuItem[] = [
    { key: "set_category", label: t.setCategory, onSelect: () => ask("set_category") },
    { key: "set_promo", label: t.setPromo, onSelect: () => ask("set_promo") },
    { key: "clear_promo", label: t.clearPromo, onSelect: () => ask("clear_promo") },
  ];

  const categoryOptions: SelectOption[] = categories.map((item) => ({
    value: item.slug,
    label: item.name.uz || item.slug,
  }));

  const needsCategory = shown === "set_category";
  const missingCategory = needsCategory && category === "";

  const confirm = async () => {
    if (action === null || busy || missingCategory) return;
    setBusy(true);
    const result = idempotency.settle(
      await runAction((csrf) =>
        bulkProducts(
          ids,
          { action, ...(action === "set_category" ? { category } : {}) },
          idempotency.key,
          csrf,
        ),
      ),
    );
    setBusy(false);
    setAction(null);
    const summary = settle(result, (id) => names[String(id)] ?? String(id));
    // The rows that changed leave the selection; the refused ones stay for another try.
    if (summary) selection.retain(summary.failures.map((failure) => String(failure.id)));
  };

  return (
    <>
      <BulkBar>
        <Button variant="secondary" size="sm" onClick={() => ask("publish")}>
          <Icon name="eye" size={16} />
          {t.publish}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => ask("hide")}>
          <Icon name="eye-off" size={16} />
          {t.hide}
        </Button>
        <ActionMenu
          label={t.more}
          items={moreItems}
          busy={busy}
          triggerClassName={buttonStyles({ variant: "secondary", size: "sm" })}
          trigger={
            <>
              {t.more}
              <Icon name="chevron-down" size={14} />
            </>
          }
        />
      </BulkBar>
      {dialog}
      <AlertDialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setAction(null);
        }}
        title={t.confirmTitle[shown](ids.length)}
        description={<p className="m-0 text-[14px] leading-5 text-ink">{t.confirmLead[shown]}</p>}
      >
        {needsCategory && (
          <Select<string>
            aria-label={t.category}
            prefix={`${t.category}:`}
            value={category}
            onValueChange={setCategory}
            options={categoryOptions}
            placeholder={t.categoryPlaceholder}
          />
        )}
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabledReason={busy && t.busyReason}>
              {shared.cancel}
            </Button>
          </AlertDialogCancel>
          <Button
            onClick={() => void confirm()}
            busy={busy}
            disabledReason={!busy && missingCategory && t.categoryReason}
          >
            {busy ? t.busy : t.confirm}
          </Button>
        </div>
      </AlertDialog>
    </>
  );
}
