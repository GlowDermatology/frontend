"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { setCustomerTags } from "@/data/customer-crm.actions";
import {
  MAX_CUSTOMER_TAGS,
  sameTagSet,
  tagLabel,
  toggleTagId,
  type CustomerTag,
} from "@/domain/customer-crm";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { runAction } from "../shared/action-client";
import { customerCrmCopy } from "./crm-copy";
import { TagChip, TagDot } from "./tag-chip";

interface CustomerTagsEditorProps {
  customerId: string;
  /** The customer's tags, in display order. */
  tags: CustomerTag[];
  /** Every tag that exists, for the picker (`null`: they could not be read). */
  options: CustomerTag[] | null;
  /** Called with the saved set (the server's answer), so the card shows it at once. */
  onSaved: (tags: CustomerTag[]) => void;
}

/**
 * The tag chips of the customer card and the "Edit tags" dialog: every tag as a row with its
 * colour dot and a checkbox (at most 20 per customer). Saving is disabled, with the reason, until
 * the set differs from the saved one; a refusal is shown in the dialog and as a toast. New tags
 * are created on the tags page, which the dialog links to.
 */
export function CustomerTagsEditor({
  customerId,
  tags,
  options,
  onSaved,
}: CustomerTagsEditorProps) {
  const t = useCopy(customerCrmCopy).tags;
  const locale = useAdminLocale();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savedIds = tags.map((tag) => tag.id);
  const changed = !sameTagSet(draft, savedIds);
  const full = draft.length >= MAX_CUSTOMER_TAGS;

  const openDialog = () => {
    setDraft(savedIds);
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const result = await runAction((csrf) => setCustomerTags(customerId, draft, csrf));
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      toast({ tone: "danger", title: t.notSaved, description: result.error });
      return;
    }
    onSaved(result.data);
    setOpen(false);
    toast({ tone: "success", title: t.saved });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.length > 0 ? (
        <ul aria-label={t.listLabel} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {tags.map((tag) => (
            <li key={tag.id} className="max-w-full">
              <TagChip tag={tag} locale={locale} />
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-body-sm text-ink-muted">{t.none}</span>
      )}
      <button
        type="button"
        onClick={openDialog}
        className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:bg-gold-soft hover:decoration-gold"
      >
        <Icon name="pencil" size={14} />
        {t.edit}
      </button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (saving) return;
          setOpen(next);
        }}
        title={t.dialogTitle}
        description={t.dialogLead(MAX_CUSTOMER_TAGS)}
        className="max-w-[480px]"
      >
        <div className="flex flex-col gap-4">
          {options === null || options.length === 0 ? (
            <p className="m-0 text-body-sm text-ink-muted">{t.noTagsYet}</p>
          ) : (
            <ul aria-label={t.pickerLabel} className="m-0 flex list-none flex-col p-0">
              {options.map((tag) => {
                const checked = draft.includes(tag.id);
                const label = tagLabel(tag, locale);
                return (
                  <li key={tag.id}>
                    <Checkbox
                      checked={checked}
                      disabled={saving || (!checked && full)}
                      onCheckedChange={() => setDraft((current) => toggleTagId(current, tag.id))}
                      label={
                        <span className="flex items-center gap-2 text-body-sm font-semibold text-ink">
                          <TagDot color={tag.color} />
                          {label}
                        </span>
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          {full && (
            <p className="m-0 flex items-start gap-1.5 text-body-sm text-ink-muted">
              <Icon name="info" size={16} className="mt-px shrink-0" />
              {t.limit(MAX_CUSTOMER_TAGS)}
            </p>
          )}
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-body-sm text-ink-muted">
            {t.createLead}{" "}
            <Link
              href="/admin/customers/tags"
              className="font-bold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-gold"
            >
              {t.manage}
            </Link>
          </p>
          {error && (
            <p
              role="alert"
              className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
            >
              <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline" disabledReason={saving && t.cancelBusy}>
                {t.cancel}
              </Button>
            </DialogClose>
            <Button
              busy={saving}
              onClick={() => void save()}
              disabledReason={!changed && !saving && t.saveBlocked}
            >
              <Icon name="check" size={18} />
              {saving ? t.saving : t.save}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
