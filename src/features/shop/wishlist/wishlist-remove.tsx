"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { useOptionalToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/locales";

import { wishlistCopy } from "../copy/wishlist";
import { setWishlisted } from "./wishlist-store";

/** "Remove" on a saved product: unsaves it, then re-reads the page so the card goes. */
export function WishlistRemove({
  locale,
  productId,
  name,
}: {
  locale: Locale;
  productId: number;
  name: string;
}) {
  const copy = wishlistCopy[locale];
  const router = useRouter();
  const toast = useOptionalToast();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    const outcome = await setWishlisted(productId, false, locale);
    setBusy(false);
    if (outcome.ok) {
      toast?.({ title: copy.removed(name) });
      router.refresh();
    } else {
      toast?.({ title: copy.errors.generic, tone: "danger" });
    }
  };

  return (
    <button
      type="button"
      onClick={() => void remove()}
      disabled={busy}
      aria-busy={busy || undefined}
      aria-label={copy.removeLabel(name)}
      className="inline-flex h-11 items-center gap-1.5 self-start rounded-full px-2 text-body-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-60"
    >
      <Icon name="trash" size={16} />
      {copy.remove}
    </button>
  );
}
