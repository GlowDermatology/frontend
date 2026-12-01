"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Icon } from "@/components/ui/icon";
import { useOptionalToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n/locales";

import { wishlistCopy } from "../copy/wishlist";
import { shopHref } from "../routing/routes";
import { hasSignedInHint } from "../shared/action-client";
import { WISH_PARAM, readWishParam, wishReturnPath } from "./wish-param";
import { isSaved, type WishlistFailure } from "./wishlist-state";
import { setWishlisted, useWishlist } from "./wishlist-store";

interface WishlistHeartProps {
  locale: Locale;
  productId: number;
  /** The product's name, for the accessible label. */
  name: string;
  /** `save` / `saved` words (`dict.product`), shown beside the heart in the `inline` look. */
  labels: { save: string; saved: string };
  /**
   * `overlay`: a round chip over a product photo (cards); `inline`: a bordered button with the
   * word, beside Share on the product page.
   */
  variant?: "overlay" | "inline";
  className?: string;
}

function failureMessage(locale: Locale, failure: WishlistFailure): string {
  const copy = wishlistCopy[locale].errors;
  if (failure === "full") return copy.full(200);
  if (failure === "not_found") return copy.notFound;
  return copy.generic;
}

/**
 * The saved-products heart. Signed in, it flips at once and the request follows (a failure puts
 * it back and says why in a toast); signed out, it opens sign-in with `?wish=<id>` and the add is
 * replayed on the way back. `aria-pressed` carries the state; the hit area is 44 px.
 */
export function WishlistHeart({
  locale,
  productId,
  name,
  labels,
  variant = "overlay",
  className,
}: WishlistHeartProps) {
  const router = useRouter();
  const toast = useOptionalToast();
  const state = useWishlist();
  const saved = isSaved(state, productId);
  const [pop, setPop] = useState(0);

  const run = async (to: boolean | "toggle") => {
    const outcome = await setWishlisted(productId, to, locale);
    if (!outcome.ok) {
      toast?.({ title: failureMessage(locale, outcome.failure), tone: "danger" });
    } else if (outcome.changed && outcome.saved) {
      setPop((value) => value + 1);
    }
  };

  const onClick = () => {
    if (!hasSignedInHint()) {
      const back = wishReturnPath(window.location.pathname, window.location.search, productId);
      router.push(shopHref(locale, { kind: "signIn" }, { next: back }));
      return;
    }
    void run("toggle");
  };

  // Back from sign-in with `?wish={id}`: save the product the visitor tapped (once per page).
  useEffect(() => {
    if (!hasSignedInHint()) return;
    if (readWishParam(window.location.search) !== productId) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(WISH_PARAM);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    const timer = window.setTimeout(() => {
      void run(true);
    }, 0);
    return () => window.clearTimeout(timer);
    // `run` only reads stable module state and props; the replay must fire once per product.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const inline = variant === "inline";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={inline ? undefined : wishlistCopy[locale].heart.saveLabel(name)}
      data-pop={pop > 0 ? "" : undefined}
      className={cn(
        "gd-heart relative inline-flex items-center justify-center text-ink transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink",
        inline
          ? "h-14 gap-2.5 rounded-md border-[1.5px] border-line-strong bg-surface-raised px-5 text-[15px] font-bold hover:bg-surface"
          : "size-11 rounded-full",
        className,
      )}
    >
      <span
        className={cn(
          "relative flex items-center justify-center",
          !inline && "size-9 rounded-full border border-line bg-surface-raised/90 shadow-sm",
        )}
      >
        <span
          aria-hidden="true"
          key={`ring-${pop}`}
          className="gd-heart-ring pointer-events-none absolute inset-0 rounded-full border-2 border-gold"
        />
        <span key={`icon-${pop}`} className={cn("gd-heart-icon flex", saved && "text-gold-ink")}>
          <Icon name={saved ? "heart-filled" : "heart"} size={inline ? 22 : 19} />
        </span>
      </span>
      {inline ? <span>{saved ? labels.saved : labels.save}</span> : null}
    </button>
  );
}
