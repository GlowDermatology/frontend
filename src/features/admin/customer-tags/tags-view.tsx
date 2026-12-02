"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button, buttonStyles, IconButton } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { ScrollRegion } from "@/components/ui/scroll-region";
import { SearchInput } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { deleteCustomerTag, reorderCustomerTags } from "@/data/customer-crm.actions";
import { tagLabel, type CustomerTag } from "@/domain/customer-crm";
import { searchKey } from "@/lib/search";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { customerCrmCopy } from "../customers/crm-copy";
import { TagChip } from "../customers/tag-chip";
import { runAction } from "../shared/action-client";
import { PageHeader } from "../shared/page-header";
import { ReorderButtons } from "../shared/reorder-buttons";
import { useRowDrag } from "../shared/row-drag";
import { upsertRow, useOrderedList } from "../shared/use-ordered-list";
import { usePendingDelete } from "../shared/use-pending-delete";
import { TagDialog } from "./tag-dialog";

type DialogState = { mode: "create" } | { mode: "edit"; tag: CustomerTag } | null;

const slugOf = (tag: CustomerTag) => tag.slug;

/**
 * Mijoz teglari: the customer tags in display order, like the attributes' tables. Rows reorder by
 * dragging or with the arrows (`PUT customer-tags/order/` with the exact set of slugs), the dialog
 * creates and edits (names in three languages, one of six colours), and a delete is deferred
 * behind an undo toast (the tag then leaves every customer). A name opens that tag's customers.
 */
export function TagsView({ tags }: { tags: CustomerTag[] }) {
  const copy = useCopy(customerCrmCopy).tagsPage;
  const locale = useAdminLocale();
  const fmt = useFormat();
  const toast = useToast();
  const { items, move, apply, announcement } = useOrderedList(tags, {
    keyOf: slugOf,
    label: (tag) => `«${tagLabel(tag, locale)}»`,
    send: (slugs) => runAction((csrf) => reorderCustomerTags(slugs, csrf)),
    onError: (message) => toast({ tone: "danger", title: copy.orderFailed, description: message }),
  });
  const { visible, schedule } = usePendingDelete(items, {
    kind: "customer-tag",
    keyOf: slugOf,
    idOf: (tag) => String(tag.id),
    nameOf: (tag) => tag.name.uz,
    remove: (tag) => runAction((csrf) => deleteCustomerTag(tag.id, csrf)),
    onRemoved: (tag) => apply((rows) => rows.filter((item) => item.slug !== tag.slug)),
    toast: { deleted: copy.deleted, undo: copy.undo, failed: copy.failed },
  });
  // A pending delete hides its row, so the visible index is not the list index.
  const moveVisible = (from: number, to: number): boolean => {
    const a = items.findIndex((item) => item.slug === visible[from]?.slug);
    const b = items.findIndex((item) => item.slug === visible[to]?.slug);
    return a < 0 || b < 0 ? false : move(a, b);
  };
  const { rowProps } = useRowDrag(moveVisible);
  const [search, setSearch] = useState("");
  const term = searchKey(search);
  const matches = (tag: CustomerTag) =>
    !term ||
    [tag.name.uz, tag.name.ru, tag.name.en, tag.slug].some((text) =>
      searchKey(text).includes(term),
    );
  const [dialog, setDialog] = useState<DialogState>(null);
  // Mounts a fresh dialog (and form) for every opening.
  const [instance, setInstance] = useState(0);
  const [deleting, setDeleting] = useState<CustomerTag | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const deleted = useRef(false);

  const rows = visible.map((tag, index) => ({ tag, index })).filter(({ tag }) => matches(tag));

  const openDialog = (state: Exclude<DialogState, null>) => {
    setInstance((current) => current + 1);
    setDialog(state);
  };

  const onSaved = (tag: CustomerTag, mode: "create" | "edit") => {
    apply((current) => upsertRow(current, tag, slugOf));
    toast({
      tone: "success",
      title: mode === "create" ? copy.created : copy.saved,
      description: tag.name.uz,
    });
  };

  const confirmDelete = () => {
    if (!deleting) return;
    schedule(deleting);
    deleted.current = true;
    setDeleting(null);
  };

  return (
    <>
      <PageHeader
        eyebrow={copy.eyebrow(fmt.number(visible.length))}
        title={copy.title}
        actions={
          <button
            type="button"
            ref={addButton}
            onClick={() => openDialog({ mode: "create" })}
            className={buttonStyles()}
          >
            <Icon name="plus" size={18} />
            {copy.add}
          </button>
        }
      />

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <section
        aria-label={copy.region}
        className="overflow-hidden rounded-lg bg-surface-raised shadow-sm"
      >
        {visible.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-4">
            <SearchInput
              label={copy.filter}
              placeholder={copy.filter}
              value={search}
              maxLength={64}
              onChange={(event) => setSearch(event.target.value)}
              wrapperClassName="max-w-[320px] flex-[1_1_220px] gap-2 bg-transparent px-3"
            />
          </div>
        )}
        {visible.length > 0 ? (
          <ScrollRegion label={copy.table}>
            <table className="data-table min-w-[640px]">
              <thead>
                <tr>
                  <th scope="col">{copy.order}</th>
                  <th scope="col">{copy.name}</th>
                  <th scope="col">{copy.slug}</th>
                  <th scope="col">{copy.color}</th>
                  <th scope="col">
                    <span className="sr-only">{copy.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ tag, index }) => {
                  const name = tagLabel(tag, locale);
                  return (
                    <tr key={tag.slug} {...(term ? {} : rowProps(index))}>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          <Icon name="grip" size={16} className="text-ink-muted" />
                          {term ? (
                            <span className="w-6 text-right text-body-sm text-ink-muted tabular-nums">
                              {index + 1}
                            </span>
                          ) : (
                            <ReorderButtons
                              subject={name}
                              index={index}
                              count={visible.length}
                              onMove={moveVisible}
                            />
                          )}
                        </span>
                      </td>
                      <td>
                        <span className="flex max-w-[320px] min-w-0 flex-col">
                          <Link
                            href={`/admin/customers?tag=${encodeURIComponent(tag.slug)}` as Route}
                            aria-label={copy.seeCustomers(name)}
                            lang="uz"
                            className="font-bold break-words text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold"
                          >
                            {tag.name.uz}
                          </Link>
                          <span className="truncate text-[12px] text-ink-muted">
                            {[tag.name.ru, tag.name.en].filter(Boolean).join(" · ") ||
                              copy.noTranslations}
                          </span>
                        </span>
                      </td>
                      <td className="font-mono text-[12px] text-ink-muted">{tag.slug}</td>
                      <td>
                        <span className="flex flex-wrap items-center gap-2">
                          <TagChip tag={tag} locale={locale} />
                          <span className="text-caption font-normal text-ink-muted">
                            {copy.colors[tag.color]}
                          </span>
                        </span>
                      </td>
                      <td>
                        <span className="flex justify-end gap-0.5">
                          <IconButton
                            size="sm"
                            aria-label={copy.edit(name)}
                            onClick={() => openDialog({ mode: "edit", tag })}
                          >
                            <Icon name="pencil" size={18} />
                          </IconButton>
                          <IconButton
                            size="sm"
                            aria-label={copy.remove(name)}
                            onClick={() => setDeleting(tag)}
                            className="hover:text-danger"
                          >
                            <Icon name="trash" size={18} />
                          </IconButton>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p className="m-0 px-6 py-10 text-center text-body-sm text-ink-muted">
                {copy.nothingFound}
              </p>
            )}
          </ScrollRegion>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-gold-soft text-gold-ink">
              <Icon name="tag" size={22} />
            </span>
            <p className="m-0 text-subheading text-ink">{copy.emptyTitle}</p>
            <p className="m-0 max-w-[420px] text-body-sm text-ink-muted">{copy.emptyLead}</p>
            <Button variant="secondary" onClick={() => openDialog({ mode: "create" })}>
              <Icon name="plus" size={18} />
              {copy.add}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 text-caption font-normal text-ink-muted">
          <Icon name="info" size={14} className="shrink-0" />
          <span className="min-w-0 flex-1">{copy.footer}</span>
        </div>
      </section>

      <TagDialog
        key={instance}
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) setDialog(null);
        }}
        tag={dialog?.mode === "edit" ? dialog.tag : null}
        onSaved={onSaved}
      />

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        onCloseAutoFocus={(event) => {
          // The row (and its trash button) is gone after a delete: focus the add button.
          if (deleted.current) {
            event.preventDefault();
            deleted.current = false;
            addButton.current?.focus();
          }
        }}
        title={deleting ? copy.removeDialog.title(tagLabel(deleting, locale)) : ""}
        description={copy.removeDialog.lead}
      >
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline">{copy.removeDialog.cancel}</Button>
          </AlertDialogCancel>
          <Button variant="destructive" onClick={confirmDelete}>
            {copy.removeDialog.confirm}
          </Button>
        </div>
      </AlertDialog>
    </>
  );
}
