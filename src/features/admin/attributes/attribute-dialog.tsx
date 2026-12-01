"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Controller, useForm, useWatch, type Path } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Field, TextInput } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { createAttribute, updateAttribute } from "@/data/attributes.actions";
import {
  attributeSchemas,
  EMPTY_ATTRIBUTE,
  type AttributeFormValues,
} from "@/data/attributes.schema";
import {
  suggestAttributeSlug,
  type AttributeKind,
  type CatalogAttribute,
} from "@/domain/attribute";
import { useCopy } from "@/lib/i18n/admin-context";
import { useLocalized } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { attributesCopy } from "./copy";

interface AttributeDialogProps {
  kind: AttributeKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` creates a row; otherwise its slug is immutable. */
  attribute: CatalogAttribute | null;
  onSaved: (attribute: CatalogAttribute, mode: "create" | "edit") => void;
}

function toValues(attribute: CatalogAttribute | null): AttributeFormValues {
  if (!attribute) return structuredClone(EMPTY_ATTRIBUTE);
  return { slug: attribute.slug, name: { ...attribute.name }, isActive: attribute.isActive };
}

/**
 * Create / edit dialog of a brand, a skin type or a concern: the names in three languages, the
 * slug (typed on create, suggested from the Uzbek name until edited by hand; read-only afterwards)
 * and the active switch. The save stays disabled, with the reason, until the values pass the
 * schema; every refusal of the server is shown (field errors under the field, the rest in the
 * dialog and a toast). The list mounts a fresh dialog for every opening.
 */
export function AttributeDialog({
  kind,
  open,
  onOpenChange,
  attribute,
  onSaved,
}: AttributeDialogProps) {
  // React Hook Form re-registers fields during render (see CategoryDialog).
  "use no memo";
  const copy = useCopy(attributesCopy);
  const t = copy.dialog;
  const k = copy.kinds[kind];
  const schemas = useLocalized(attributeSchemas);
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const resolver = useMemo(() => zodResolver(schemas.form), [schemas]);
  const editing = attribute !== null;
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<AttributeFormValues>({
    resolver,
    defaultValues: toValues(attribute),
    shouldFocusError: true,
  });
  const values = useWatch({ control });
  const ready = schemas.form.safeParse(values).success;

  const save = async (form: AttributeFormValues) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const result = await runAction((csrf) =>
        attribute
          ? updateAttribute(
              kind,
              attribute.slug,
              { name: form.name, isActive: form.isActive },
              csrf,
            )
          : createAttribute(kind, form, csrf),
      );
      if (!result.ok) {
        const entries = Object.entries(result.fieldErrors ?? {});
        for (const [path, message] of entries) {
          setError(path as Path<AttributeFormValues>, { type: "server", message });
        }
        // Every refusal is shown: a form-level one (409, a lapsed session) also as a toast.
        if (entries.length === 0) {
          setFormError(result.error);
          toast({ tone: "danger", title: copy.toast.notSaved, description: result.error });
        }
        return;
      }
      onSaved(result.data, attribute ? "edit" : "create");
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
      title={editing ? k.editTitle : k.createTitle}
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
                    setValue("slug", suggestAttributeSlug(String(event.target.value)), {
                      shouldValidate: errors.slug !== undefined,
                    });
                  }
                },
              })}
              autoComplete="off"
              maxLength={60}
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
                maxLength={60}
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
                maxLength={60}
              />
            )}
          </Field>
        </div>
        {editing ? (
          <div className="flex flex-col gap-2">
            <span className="text-label text-ink">{t.slug}</span>
            <span className="flex min-h-11 items-center rounded-md bg-surface px-3.5 font-mono text-[14px] break-all text-ink-muted">
              {attribute.slug}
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
                placeholder={k.slugPlaceholder}
              />
            )}
          </Field>
        )}
        <div className="flex items-center justify-between gap-3 rounded-md bg-surface px-3.5 py-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-label text-ink">{t.active}</span>
            <span className="text-caption font-normal text-ink-muted">{k.activeHint}</span>
          </span>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <Switch
                ref={field.ref}
                checked={field.value}
                onCheckedChange={field.onChange}
                aria-label={k.activeSwitch}
              />
            )}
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
