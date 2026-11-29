"use client";

import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useToast } from "@/components/ui/toast";
import { createHeroSlide } from "@/data/hero-slides.actions";
import { HERO_TONES, type HeroLayout, type HeroTone } from "@/domain/hero";
import type { AdminHeroSlide } from "@/domain/hero-admin";
import { useCopy } from "@/lib/i18n/admin-context";

import { ProductPicker } from "../banners/product-picker";
import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { heroSlidesCopy } from "./copy";
import { LayoutPicker } from "./layout-picker";

/**
 * «Yangi slayd»: the product and the look to start from. The slide is created as a draft, last in the
 * order, and the list opens its editor (`onCreated`).
 */
export function NewSlideDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (slide: AdminHeroSlide) => void;
}) {
  const copy = useCopy(heroSlidesCopy);
  const t = copy.create;
  const toast = useToast();
  const idBase = useId();
  const idempotency = useIdempotencyKey();
  const [productId, setProductId] = useState<string | null>(null);
  const [layout, setLayout] = useState<HeroLayout>("editorial_left");
  const [tone, setTone] = useState<HeroTone>("espresso");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!productId) {
      setError(t.productRequired);
      return;
    }
    setBusy(true);
    setFormError(null);
    const result = idempotency.settle(
      await runAction((csrf) =>
        createHeroSlide({ productId, layout, tone }, idempotency.key, csrf),
      ),
    );
    setBusy(false);
    if (!result.ok) {
      const onProduct = result.fieldErrors?.productId ?? null;
      setError(onProduct);
      setFormError(onProduct ? null : result.error);
      toast({ tone: "danger", title: copy.toast.failed, description: onProduct ?? result.error });
      return;
    }
    toast({ tone: "success", title: copy.toast.created, description: result.data.product.name });
    onCreated(result.data);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      title={t.title}
      description={t.lead}
      className="max-w-[640px]"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2" data-field="productId">
          <label htmlFor={`${idBase}-product`} className="text-label text-ink">
            {t.product}
          </label>
          <ProductPicker
            id={`${idBase}-product`}
            value={productId}
            onChange={(product) => {
              setProductId(product?.id ?? null);
              setError(null);
            }}
            error={error ?? undefined}
            describedBy={error ? `${idBase}-product-error` : undefined}
          />
          {error ? (
            <p
              id={`${idBase}-product-error`}
              role="alert"
              className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
            >
              <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
              {error}
            </p>
          ) : null}
        </div>
        <LayoutPicker value={layout} onChange={setLayout} disabled={busy} />
        <div className="flex flex-col gap-2">
          <span className="text-label text-ink">{copy.tone.label}</span>
          <SegmentedControl<HeroTone>
            label={copy.tone.label}
            value={tone}
            className="self-start"
            onChange={setTone}
            options={HERO_TONES.map((value) => ({ value, label: copy.tone.names[value] }))}
          />
          <p className="m-0 text-body-sm text-ink-muted">{copy.tone.hint}</p>
        </div>
        {formError ? (
          <p
            role="alert"
            className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
          >
            <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
            {formError}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" disabledReason={busy && t.cancelBusy}>
              {t.cancel}
            </Button>
          </DialogClose>
          <Button type="submit" busy={busy}>
            <Icon name="plus" size={18} />
            {busy ? t.busy : t.submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
