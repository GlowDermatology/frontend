"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { homeActionAccent, homeActionStyles } from "@/components/brand/home-actions";
import { Button, buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useOptionalToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { useIdempotencyKey } from "@/lib/actions/idempotency";
import { track } from "@/lib/analytics/track";
import type { Locale } from "@/lib/i18n/locales";

import { useShopSession } from "../account/session-context";
import { addToCart } from "../cart/cart-seam";
import { ordersCopy } from "../copy/orders";
import { shopHref, shopPath } from "../routing/routes";
import { hasSignedInHint } from "../shared/action-client";
import { QUANTITY_HARD_MAX, addReturnPath, clampQuantity, parseQtyParam } from "./quantity";

export type AddToCartState = "available" | "sold_out" | "sales_off";

interface AddToCartProps {
  locale: Locale;
  productId: number;
  /** This product page, for the sign-in page's `next`. */
  productPath: string;
  state: AddToCartState;
  compact?: boolean;
  /** How many to add (the product page's picker); 1 when omitted. */
  quantity?: number;
  /** The most one line can hold, to clamp a `?qty=` replay; the API's cap when omitted. */
  maxQuantity?: number;
  /** A replayed `?qty=` tells the picker what it restored. */
  onQuantityRestored?: (quantity: number) => void;
  /** `toast`: the result is a toast, not the inline card (the sticky bar has no room for it). */
  feedbackMode?: "inline" | "toast";
  labels: { add: string; soldOut: string; salesOff: string };
}

type Feedback =
  | { kind: "added"; lineQuantity: number; maxReached: boolean }
  | { kind: "error"; message: string }
  | null;

/**
 * "Savatga qo‘shish" — the product page's client island: `POST cart/items/`
 * with one idempotency key per tap (`cart-seam.ts`). A visitor without a
 * session goes to sign in and comes back here; a success updates the
 * header's bag badge and offers the way to the cart.
 */
export function AddToCart({
  locale,
  productId,
  productPath,
  state,
  labels,
  compact = false,
  quantity = 1,
  maxQuantity = QUANTITY_HARD_MAX,
  onQuantityRestored,
  feedbackMode = "inline",
}: AddToCartProps) {
  const router = useRouter();
  const toast = useOptionalToast();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const key = useIdempotencyKey();
  const { setCartQuantity } = useShopSession();
  const copy = ordersCopy[locale].addToCart;
  const viaToast = feedbackMode === "toast" && toast !== null;

  const onClick = (override?: number) => {
    const wanted = clampQuantity(override ?? quantity, maxQuantity);
    setFeedback(null);
    startTransition(async () => {
      const outcome = await addToCart({
        locale,
        productId,
        quantity: wanted,
        idempotencyKey: key.key,
      });
      if (outcome.kind === "added") {
        key.renew();
        track("add_to_cart", { product_id: productId, quantity: wanted });
        setCartQuantity(outcome.cartQuantity);
        if (viaToast) {
          toast({
            title: copy.added,
            description: copy.inCart(outcome.lineQuantity),
            action: { label: copy.viewCart, href: shopPath(locale, { kind: "cart" }) },
          });
          return;
        }
        setFeedback({
          kind: "added",
          lineQuantity: outcome.lineQuantity,
          maxReached: outcome.maxReached,
        });
        return;
      }
      if (outcome.kind === "unavailable") {
        if (outcome.code === "idempotency_key_reused") key.renew();
        if (viaToast) toast({ title: outcome.message, tone: "danger" });
        else setFeedback({ kind: "error", message: outcome.message });
        return;
      }
      // Signed out: sign in, then come back here and add it (`?add=` replays the intent).
      const back = addReturnPath(productPath, productId, wanted);
      router.push(shopHref(locale, { kind: "signIn" }, { next: back }));
    });
  };

  const onClickRef = useRef(onClick);
  const restoredRef = useRef(onQuantityRestored);
  useEffect(() => {
    onClickRef.current = onClick;
    restoredRef.current = onQuantityRestored;
  });

  // Back from sign-in with `?add={id}&qty={n}`: add what the visitor asked for.
  useEffect(() => {
    if (compact || state !== "available") return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("add") !== String(productId) || !hasSignedInHint()) return;
    const restored = parseQtyParam(url.searchParams.get("qty"), maxQuantity);
    url.searchParams.delete("add");
    url.searchParams.delete("qty");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    restoredRef.current?.(restored);
    const timer = window.setTimeout(() => onClickRef.current(restored), 0);
    return () => window.clearTimeout(timer);
  }, [compact, state, productId, maxQuantity]);

  const compactButton = homeActionStyles({ compact: true, className: "w-full" });
  if (state !== "available") {
    return (
      <div className="flex flex-col gap-3">
        <Button
          size="xl"
          disabled
          className={compact ? compactButton : "w-full sm:w-auto sm:min-w-[280px]"}
        >
          {labels.soldOut}
        </Button>
        {state === "sales_off" ? (
          <p className="m-0 max-w-[420px] text-body-sm text-ink-muted">{labels.salesOff}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        size="xl"
        lift
        onClick={() => onClick()}
        disabled={pending}
        aria-busy={pending || undefined}
        className={compact ? compactButton : "w-full gap-2.5 sm:w-auto sm:min-w-[280px]"}
      >
        <Icon
          name="bag"
          size={compact ? 17 : 20}
          className={compact ? homeActionAccent : undefined}
        />
        {labels.add}
      </Button>
      <div role="status" className={cn(compact && !feedback ? "sr-only" : "min-h-5")}>
        {feedback?.kind === "added" ? (
          <div className="flex animate-rise-in flex-col gap-2 rounded-md border border-line bg-surface-raised p-4 sm:max-w-[420px]">
            <p className="m-0 flex items-center gap-2 text-label text-ink">
              <span className="flex size-6 items-center justify-center rounded-full bg-success-soft text-success">
                <Icon name="check" size={14} strokeWidth={2.2} />
              </span>
              {copy.added}
              <span className="font-normal text-ink-muted">
                · {copy.inCart(feedback.lineQuantity)}
              </span>
            </p>
            {feedback.maxReached ? (
              <p className="m-0 text-body-sm text-ink-muted">{copy.maxReached}</p>
            ) : null}
            <Link
              href={shopPath(locale, { kind: "cart" })}
              className={buttonStyles({
                variant: "secondary",
                size: "sm",
                className: "self-start",
              })}
            >
              {copy.viewCart}
              <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        ) : feedback?.kind === "error" ? (
          <p className="m-0 text-body-sm font-semibold text-danger-strong">{feedback.message}</p>
        ) : null}
      </div>
    </div>
  );
}
