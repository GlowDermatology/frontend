"use client";

import { useId, useState } from "react";

import { Select } from "@/components/ui/select";
import type { HomeSectionItem, HomeSectionKind } from "@/domain/home-section";
import { useCopy } from "@/lib/i18n/admin-context";

import { ProductPicker } from "../banners/product-picker";
import { homeSectionsCopy } from "./copy";

interface AddPickProps {
  kind: HomeSectionKind;
  /** Categories and specialists to choose from (the section's automatic list: every active one). */
  options: ReadonlyArray<HomeSectionItem>;
  picked: ReadonlyArray<HomeSectionItem>;
  onAdd: (item: HomeSectionItem) => void;
}

/**
 * Adds a pick: a product is searched in the catalog (the banner link picker, reset after each
 * pick); a category or a specialist is chosen from the ones not picked yet. The server re-checks
 * each pick on save (a product must show on the landing: a photo for the carousel, on promo for
 * «Aksiyada»).
 */
export function AddPick({ kind, options, picked, onAdd }: AddPickProps) {
  const t = useCopy(homeSectionsCopy).add;
  const id = useId();
  const [round, setRound] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const label = kind === "products" ? t.product : kind === "categories" ? t.category : t.specialist;

  if (kind === "products") {
    return (
      <div className="flex flex-col gap-1.5" data-add-pick="products">
        {/* The search box carries its own label («Mahsulotlarni qidirish»). */}
        <span className="text-label font-semibold text-ink">{label}</span>
        <ProductPicker
          key={round}
          id={id}
          value={null}
          onChange={(product) => {
            if (!product) return;
            if (picked.some((item) => item.id === product.id)) {
              setMessage(t.already);
            } else {
              setMessage(null);
              onAdd({
                id: product.id,
                name: product.name,
                imageUrl: product.imageUrl ?? null,
                issue: null,
              });
            }
            setRound((current) => current + 1);
          }}
        />
        {message && <span className="text-caption text-ink-muted">{message}</span>}
      </div>
    );
  }

  const left = options.filter((option) => !picked.some((item) => item.id === option.id));
  return (
    <div className="flex flex-col gap-1.5" data-add-pick={kind}>
      <label htmlFor={id} className="text-label font-semibold text-ink">
        {label}
      </label>
      <Select
        id={id}
        value=""
        placeholder={t.choose}
        disabledReason={left.length === 0 ? t.noneLeft : null}
        options={left.map((option) => ({ value: option.id, label: option.name }))}
        onValueChange={(value) => {
          const option = left.find((item) => item.id === value);
          if (option) onAdd(option);
        }}
      />
    </div>
  );
}
