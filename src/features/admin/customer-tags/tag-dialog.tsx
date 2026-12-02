"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { RadioGroup } from "radix-ui";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Controller, useForm, useWatch, type Path } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Field, TextInput } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { createCustomerTag, updateCustomerTag } from "@/data/customer-crm.actions";
import {
  customerCrmSchemas,
  EMPTY_CUSTOMER_TAG,
  type CustomerTagFormValues,
} from "@/data/customer-crm.schema";
import {
  CUSTOMER_TAG_COLORS,
  suggestTagSlug,
  TAG_NAME_MAX,
  type CustomerTag,
} from "@/domain/customer-crm";
import { cn } from "@/lib/cn";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";
import { useLocalized } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { customerCrmCopy } from "../customers/crm-copy";
import { TagChip, TagDot } from "../customers/tag-chip";

interface TagDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` creates a tag; otherwise its slug is immutable. */
  tag: CustomerTag | null;
  onSaved: (tag: CustomerTag, mode: "create" | "edit") => void;
}

function toValues(tag: CustomerTag | null): CustomerTagFormValues {
  if (!tag) return structuredClone(EMPTY_CUSTOMER_TAG);
  return { slug: tag.slug, name: { ...tag.name }, color: tag.color };
}

/**
 * Create / edit dialog of a customer tag: the names in three languages, the colour (one of the six
 * tokens, a radio group with a swatch and a name each) and the slug (typed on create, suggested from
 * the Uzbek name until edited by hand; read-only afterwards). Save stays disabled, with the reason,
 * until the values pass the schema; every refusal of the server is shown. The list mounts a fresh
 * dialog for every opening.
 */
export function TagDialog({ open, onOpenChange, tag, onSaved }: TagDialogProps) {
  // React Hook Form re-registers fields during render (see AttributeDialog).
  "use no memo";
  const copy = useCopy(customerCrmCopy).tagsPage;
  const t = copy.dialog;
  const locale = useAdminLocale();
  const schemas = useLocalized(customerCrmSchemas);
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const resolver = useMemo(() => zodResolver(schemas.tagForm), [schemas]);
  const editing = tag !== null;
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<CustomerTagFormValues>({
    resolver,
    defaultValues: toValues(tag),
    shouldFocusError: true,
  });
  const values = useWatch({ control });
  const ready = schemas.tagForm.safeParse(values).success;

  const save = async (form: CustomerTagFormValues) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const result = await runAction((csrf) =>
        tag
          ? updateCustomerTag(tag.id, { name: form.name, color: form.color }, csrf)
          : createCustomerTag(form, csrf),
      );
      if (!result.ok) {
        const entries = Object.entries(result.fieldErrors ?? {});
        for (const [path, message] of entries) {
          setError(path as Path<CustomerTagFormValues>, { type: "server", message });
        }
        // Every refusal is shown: a form-level one (409, a lapsed session) also as a toast.
        if (entries.length === 0) {
          setFormError(result.error);
          toast({ tone: "danger", title: t.notSaved, description: result.error });
        }
        return;
      }
      onSaved(result.data, tag ? "edit" : "create");
      onOpenChange(false);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  // Built inside the event handler so the ref reads stay event-time accesses.
  const onSubmit = (event: FormEvent<HTMLFormElement>) => handleSubmit(save)(event);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (saving) return;
        onOpenChange(next);
      }}
      title={editing ? t.editTitle : t.createTitle}
      className="max-w-[560px]"
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label={t.nameUz} error={errors.name?.uz?.message} hint={t.nameUzHint} name="name.uz">
          {(c) => (
            <TextInput
              {...c}
              {...register("name.uz", {
                onChange: (event) => {
                  // Suggest the slug from the Uzbek name until the admin edits it by hand.
                  if (!editing && !slugTouched) {
                    setValue("slug", suggestTagSlug(String(event.target.value)), {
                      shouldValidate: errors.slug !== undefined,
                    });
                  }
                },
              })}
              autoComplete="off"
              maxLength={TAG_NAME_MAX}
            />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t.nameRu} error={errors.name?.ru?.message} name="name.ru">
            {(c) => (
              <TextInput
                {...c}
                {...register("name.ru")}
                lang="ru"
                autoComplete="off"
                maxLength={TAG_NAME_MAX}
              />
            )}
          </Field>
          <Field label={t.nameEn} error={errors.name?.en?.message} name="name.en">
            {(c) => (
              <TextInput
                {...c}
                {...register("name.en")}
                lang="en"
                autoComplete="off"
                maxLength={TAG_NAME_MAX}
              />
            )}
          </Field>
        </div>
        {editing ? (
          <div className="flex flex-col gap-2">
            <span className="text-label text-ink">{t.slug}</span>
            <span className="flex min-h-11 items-center rounded-md bg-surface px-3.5 font-mono text-[14px] break-all text-ink-muted">
              {tag.slug}
            </span>
            <p className="m-0 flex items-start gap-1.5 text-body-sm text-ink-muted">
              <Icon name="lock" size={16} className="mt-px shrink-0" />
              {t.slugLocked}
            </p>
          </div>
        ) : (
          <Field label={t.slug} error={errors.slug?.message} hint={t.slugHint} name="slug">
            {(c) => (
              <TextInput
                {...c}
                {...register("slug", { onChange: () => setSlugTouched(true) })}
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                className="font-mono text-[14px]"
                placeholder={t.slugPlaceholder}
              />
            )}
          </Field>
        )}
        <Field label={t.color} error={errors.color?.message} hint={t.colorHint} name="color">
          {() => (
            <Controller
              control={control}
              name="color"
              render={({ field }) => (
                <RadioGroup.Root
                  ref={field.ref}
                  aria-label={t.color}
                  value={field.value}
                  onValueChange={field.onChange}
                  className="flex flex-wrap gap-2"
                >
                  {CUSTOMER_TAG_COLORS.map((color) => (
                    <RadioGroup.Item
                      key={color}
                      value={color}
                      className={cn(
                        "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-3.5 text-body-sm font-semibold text-ink transition-colors duration-150 outline-none",
                        "hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink",
                        "data-[state=checked]:border-gold-ink data-[state=checked]:bg-gold-soft",
                      )}
                    >
                      <TagDot color={color} className="size-3.5" />
                      {copy.colors[color]}
                      <RadioGroup.Indicator>
                        <Icon name="check" size={14} />
                      </RadioGroup.Indicator>
                    </RadioGroup.Item>
                  ))}
                </RadioGroup.Root>
              )}
            />
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-2.5 rounded-md bg-surface px-3.5 py-3">
          <span className="text-label text-ink">{t.preview}</span>
          <TagChip
            locale={locale}
            tag={{
              name: {
                uz: values.name?.uz?.trim() || "—",
                ru: values.name?.ru ?? "",
                en: values.name?.en ?? "",
              },
              color: values.color ?? "gray",
            }}
          />
        </div>
        {formError && (
          <p
            role="alert"
            className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
          >
            <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
            {formError}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" disabledReason={saving && t.cancelBusy}>
              {t.cancel}
            </Button>
          </DialogClose>
          <Button type="submit" busy={saving} disabledReason={!ready && !saving && t.saveBlocked}>
            <Icon name="check" size={18} />
            {saving ? t.saving : t.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
