"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles, IconButton } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { deleteAttribute, reorderAttributes, updateAttribute } from "@/data/attributes.actions";
import {
  ATTRIBUTE_KINDS,
  ATTRIBUTES_PAGE_SIZE,
  needsPagination,
  type AttributeKind,
  type CatalogAttribute,
} from "@/domain/attribute";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { ListFilterBar, useListFilter } from "../shared/list-filter";
import { PageHeader } from "../shared/page-header";
import { Pagination } from "../shared/pagination";
import { ReorderButtons } from "../shared/reorder-buttons";
import { useRowDrag } from "../shared/row-drag";
import { upsertRow, useOrderedList } from "../shared/use-ordered-list";
import { usePendingDelete } from "../shared/use-pending-delete";
import type { PendingKind } from "../shared/pending-delete";
import { AttributeDialog } from "./attribute-dialog";
import { AttributesTableHead } from "./attributes-table";
import { attributesCopy } from "./copy";

interface AttributesViewProps {
  kind: AttributeKind;
  /** Every row of the kind, ordered by position (a reorder must send the whole set). */
  attributes: CatalogAttribute[];
  /** The page of the table when there are more than one page of rows (`?page=`). */
  page: number;
}

type DialogState = { mode: "create" } | { mode: "edit"; attribute: CatalogAttribute } | null;

const PENDING_KIND: Record<AttributeKind, PendingKind> = {
  brands: "brand",
  "skin-types": "skin-type",
  concerns: "concern",
};

const slugOf = (attribute: CatalogAttribute) => attribute.slug;

/**
 * Atributlar: the three tabs (brands, skin types, concerns; `?kind=`) over one table, like the
 * categories'. Rows reorder by dragging or with the arrows (`PUT <kind>/order/` with the exact
 * set), the Faol switch saves at once, the dialog creates and edits, and a delete is deferred
 * behind an undo toast. A brand in use is refused by the server (409 `brand_in_use`): the row
 * comes back and the server's message is shown. The list is local state fed by each action's
 * answer; a newer server list (a refresh, another tab) replaces it. The page mounts this view
 * with `key={kind}`, so every tab starts clean.
 */
export function AttributesView({ kind, attributes, page }: AttributesViewProps) {
  const copy = useCopy(attributesCopy);
  const t = copy.list;
  const k = copy.kinds[kind];
  const fmt = useFormat();
  const toast = useToast();
  const router = useRouter();
  const [switching, startSwitch] = useTransition();
  const { items, move, apply, announcement } = useOrderedList(attributes, {
    keyOf: slugOf,
    label: (attribute) => `«${attribute.name.uz}»`,
    send: (slugs) => runAction((csrf) => reorderAttributes(kind, slugs, csrf)),
    onError: (message) =>
      toast({ tone: "danger", title: copy.toast.orderFailed, description: message }),
  });
  const { visible, schedule } = usePendingDelete(items, {
    kind: PENDING_KIND[kind],
    keyOf: slugOf,
    idOf: slugOf,
    nameOf: (attribute) => attribute.name.uz,
    remove: (attribute) => runAction((csrf) => deleteAttribute(kind, attribute.slug, csrf)),
    onRemoved: (attribute) => apply((rows) => rows.filter((item) => item.slug !== attribute.slug)),
    toast: { deleted: k.deleted, undo: copy.toast.undo, failed: copy.toast.failed },
  });
  // A pending delete hides its row, so the visible index is not the list index.
  const moveVisible = (from: number, to: number): boolean => {
    const a = items.findIndex((item) => item.slug === visible[from]?.slug);
    const b = items.findIndex((item) => item.slug === visible[to]?.slug);
    return a < 0 || b < 0 ? false : move(a, b);
  };
  const { rowProps } = useRowDrag(moveVisible);
  const filter = useListFilter<CatalogAttribute>(
    (attribute) => [attribute.name.uz, attribute.name.ru, attribute.name.en, attribute.slug],
    (attribute) => attribute.isActive,
  );
  const [dialog, setDialog] = useState<DialogState>(null);
  // Mounts a fresh dialog (and form) for every opening.
  const [instance, setInstance] = useState(0);
  const [deleting, setDeleting] = useState<CatalogAttribute | null>(null);
  const [savingStatus, setSavingStatus] = useState<ReadonlyArray<string>>([]);
  const addButton = useRef<HTMLButtonElement>(null);
  const deletedSlug = useRef<string | null>(null);

  const paged = needsPagination(visible.length) && !filter.filtered;
  const pageCount = Math.max(1, Math.ceil(visible.length / ATTRIBUTES_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const offset = paged ? (currentPage - 1) * ATTRIBUTES_PAGE_SIZE : 0;
  const rows = visible
    .map((attribute, index) => ({ attribute, index }))
    .filter(({ attribute }) => filter.matches(attribute))
    .slice(offset, paged ? offset + ATTRIBUTES_PAGE_SIZE : undefined);

  const hrefFor = (target: number): Route =>
    `/admin/attributes?kind=${kind}${target > 1 ? `&page=${target}` : ""}` as Route;

  const openDialog = (state: Exclude<DialogState, null>) => {
    setInstance((current) => current + 1);
    setDialog(state);
  };

  const onSaved = (attribute: CatalogAttribute, mode: "create" | "edit") => {
    apply((current) => upsertRow(current, attribute, slugOf));
    toast({
      tone: "success",
      title: mode === "create" ? k.created : k.saved,
      description: attribute.name.uz,
    });
  };

  // The row goes at once; the server delete waits for the undo toast to end (`usePendingDelete`).
  const confirmDelete = () => {
    if (!deleting) return;
    schedule(deleting);
    deletedSlug.current = deleting.slug;
    setDeleting(null);
  };

  const toggleActive = async (attribute: CatalogAttribute, isActive: boolean) => {
    if (savingStatus.includes(attribute.slug)) return;
    setSavingStatus((current) => [...current, attribute.slug]);
    const result = await runAction((csrf) =>
      updateAttribute(kind, attribute.slug, { name: attribute.name, isActive }, csrf),
    );
    setSavingStatus((current) => current.filter((slug) => slug !== attribute.slug));
    if (!result.ok) {
      toast({ tone: "danger", title: copy.toast.statusFailed, description: result.error });
      return;
    }
    apply((current) => upsertRow(current, result.data, slugOf));
  };

  return (
    <>
      <PageHeader
        eyebrow={k.eyebrow(fmt.number(visible.length))}
        title={copy.title}
        actions={
          <button
            type="button"
            ref={addButton}
            onClick={() => openDialog({ mode: "create" })}
            className={buttonStyles()}
          >
            <Icon name="plus" size={18} />
            {k.add}
          </button>
        }
      />

      <div className="flex">
        <SegmentedControl<AttributeKind>
          label={copy.tabs}
          value={kind}
          onChange={(next) =>
            startSwitch(() => {
              router.replace(`/admin/attributes?kind=${next}` as Route, { scroll: false });
            })
          }
          options={ATTRIBUTE_KINDS.map((value) => ({
            value,
            label: copy.kinds[value].tab,
          }))}
        />
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <section
        aria-label={k.region}
        aria-busy={switching || undefined}
        className="overflow-hidden rounded-lg bg-surface-raised shadow-sm"
      >
        {visible.length > 0 && <ListFilterBar label={t.filter} filter={filter} />}
        {visible.length > 0 ? (
          <ScrollRegion label={k.table}>
            <table className="data-table min-w-[760px]">
              <AttributesTableHead t={t} />
              <tbody>
                {rows.map(({ attribute, index }) => (
                  <tr key={attribute.slug} {...(filter.filtered ? {} : rowProps(index))}>
                    <td>
                      <span className="inline-flex items-center gap-1">
                        <Icon name="grip" size={16} className="text-ink-muted" />
                        {filter.filtered ? (
                          <span className="w-6 text-right text-body-sm text-ink-muted tabular-nums">
                            {index + 1}
                          </span>
                        ) : (
                          <ReorderButtons
                            subject={attribute.name.uz}
                            index={index}
                            count={visible.length}
                            onMove={moveVisible}
                          />
                        )}
                      </span>
                    </td>
                    <td>
                      <span className="flex max-w-[320px] min-w-0 flex-col">
                        <span lang="uz" className="font-bold break-words text-ink">
                          {attribute.name.uz}
                        </span>
                        <span className="truncate text-[12px] text-ink-muted">
                          {[attribute.name.ru, attribute.name.en].filter(Boolean).join(" · ") ||
                            t.noTranslations}
                        </span>
                      </span>
                    </td>
                    <td className="font-mono text-[12px] text-ink-muted">{attribute.slug}</td>
                    <td className="text-right tabular-nums">
                      {fmt.number(attribute.productCount)}
                    </td>
                    <td>
                      <span className="flex items-center gap-2.5">
                        <Switch
                          checked={attribute.isActive}
                          busy={savingStatus.includes(attribute.slug)}
                          onCheckedChange={(next) => void toggleActive(attribute, next)}
                          aria-label={t.activeToggle(attribute.name.uz)}
                        />
                        <Badge tone={attribute.isActive ? "success" : "neutral"}>
                          {attribute.isActive ? t.active : t.inactive}
                        </Badge>
                      </span>
                    </td>
                    <td>
                      <span className="flex justify-end gap-0.5">
                        <IconButton
                          size="sm"
                          aria-label={t.edit(attribute.name.uz)}
                          onClick={() => openDialog({ mode: "edit", attribute })}
                        >
                          <Icon name="pencil" size={18} />
                        </IconButton>
                        <IconButton
                          size="sm"
                          aria-label={t.remove(attribute.name.uz)}
                          onClick={() => setDeleting(attribute)}
                          className="hover:text-danger"
                        >
                          <Icon name="trash" size={18} />
                        </IconButton>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="m-0 px-6 py-10 text-center text-body-sm text-ink-muted">
                {t.nothingFound}
              </p>
            )}
          </ScrollRegion>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
              <Icon name="tag" size={22} />
            </span>
            <p className="m-0 text-subheading text-ink">{k.emptyTitle}</p>
            <p className="m-0 max-w-[420px] text-body-sm text-ink-muted">{k.emptyLead}</p>
            <Button variant="secondary" onClick={() => openDialog({ mode: "create" })}>
              <Icon name="plus" size={18} />
              {k.add}
            </Button>
          </div>
        )}
        {paged && (
          <div className="border-t border-line px-4 py-3">
            <Pagination page={currentPage} pageCount={pageCount} hrefFor={hrefFor} />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-caption font-normal text-ink-muted">
          <Icon name="info" size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">{k.footer}</span>
        </div>
      </section>

      <AttributeDialog
        key={instance}
        kind={kind}
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        attribute={dialog?.mode === "edit" ? dialog.attribute : null}
        onSaved={onSaved}
      />

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        onCloseAutoFocus={(event) => {
          // The row (and its trash button) is gone after a delete: focus the add button.
          if (deletedSlug.current) {
            event.preventDefault();
            deletedSlug.current = null;
            addButton.current?.focus();
          }
        }}
        title={deleting ? copy.remove.title(deleting.name.uz) : ""}
        description={
          deleting && (
            <span className="flex flex-col gap-2 text-[14px] leading-5 text-ink">
              <span>{copy.remove.lead}</span>
              {deleting.productCount > 0 && (
                <span className="font-semibold">
                  {kind === "brands"
                    ? copy.remove.brandInUse(fmt.number(deleting.productCount))
                    : copy.remove.detach(fmt.number(deleting.productCount))}
                </span>
              )}
            </span>
          )
        }
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline">{copy.remove.cancel}</Button>
          </AlertDialogCancel>
          <Button variant="destructive" onClick={confirmDelete}>
            {copy.remove.confirm}
          </Button>
        </div>
      </AlertDialog>
    </>
  );
}
