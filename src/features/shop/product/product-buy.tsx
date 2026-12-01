"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";

import { Icon } from "@/components/ui/icon";
import { useOptionalToast } from "@/components/ui/toast";
import { track } from "@/lib/analytics/track";
import type { Locale } from "@/lib/i18n/locales";

import { AddToCart, type AddToCartState } from "../components/add-to-cart";
import { clampQuantity } from "../components/quantity";
import { QuantityStepper } from "../components/quantity-stepper";
import { WishlistHeart } from "../wishlist/wishlist-heart";
import { shareProduct, type ShareEnv } from "./share";

export interface ProductBuyLabels {
  add: string;
  soldOut: string;
  salesOff: string;
  save: string;
  saved: string;
  share: string;
  linkCopied: string;
  shareFailed: string;
  quantity: string;
  decreaseQuantity: string;
  increaseQuantity: string;
  stickyLabel: string;
}

interface ProductBuyProps {
  locale: Locale;
  productId: number;
  name: string;
  /** This product page's path (the sign-in page's `next`). */
  productPath: string;
  /** Canonical absolute URL, no query: what Share sends. */
  url: string;
  /** One line for the share sheet's text. */
  shareText: string;
  state: AddToCartState;
  maxQuantity: number;
  /** Price as shown ("184 000 so'm"), for the sticky bar. */
  priceLabel: string;
  /** A small optimisable photo for the sticky bar, or `null`. */
  thumb: string | null;
  labels: ProductBuyLabels;
}

/** Below the shop's `nav` breakpoint (72rem), where the sticky bar lives. */
const BELOW_NAV = "(max-width: 71.99rem)";

function subscribeBelowNav(onChange: () => void) {
  const query = window.matchMedia(BELOW_NAV);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const belowNavNow = () => window.matchMedia(BELOW_NAV).matches;

/**
 * The sticky bar's frame (fixed to the bottom, above the page, below dialogs and toasts): the
 * product, its quantity stepper and the add button. It keeps the device's bottom safe area
 * clear and slides up unless the visitor prefers less motion.
 */
export function StickyBar({
  barRef,
  label,
  name,
  priceLabel,
  thumb,
  stepper,
  action,
}: {
  barRef?: Ref<HTMLDivElement>;
  label: string;
  name: string;
  priceLabel: string;
  thumb: string | null;
  stepper: ReactNode;
  action: ReactNode;
}) {
  return (
    <div
      ref={barRef}
      role="region"
      aria-label={label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-lg backdrop-blur-md motion-safe:animate-rise-in"
    >
      <div className="mx-auto flex max-w-page flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 basis-full items-center gap-3 sm:flex-1 sm:basis-0">
          {thumb ? (
            <Image
              src={thumb}
              alt=""
              width={44}
              height={44}
              className="size-11 shrink-0 rounded-sm object-cover"
            />
          ) : null}
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-label text-ink">{name}</span>
            <span className="text-body-sm text-ink-muted tabular-nums">{priceLabel}</span>
          </div>
        </div>
        {stepper}
        <div className="min-w-0 flex-1 sm:flex-none sm:basis-44">{action}</div>
      </div>
    </div>
  );
}

/**
 * The buy area of the product page: the quantity picker, "Add to cart", Share and the saved
 * heart. On small screens a bar with the same controls slides up from the bottom while the main
 * block is out of view (hidden when the product cannot be bought). Quantity lives here, so the
 * bar and the block always agree.
 */
export function ProductBuy({
  locale,
  productId,
  name,
  productPath,
  url,
  shareText,
  state,
  maxQuantity,
  priceLabel,
  thumb,
  labels,
}: ProductBuyProps) {
  const toast = useOptionalToast();
  const [quantity, setQuantity] = useState(1);
  const blockRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [blockVisible, setBlockVisible] = useState(true);
  const compactScreen = useSyncExternalStore(subscribeBelowNav, belowNavNow, () => false);
  const available = state === "available";
  const value = clampQuantity(quantity, maxQuantity);
  const showBar = available && compactScreen && !blockVisible;

  useEffect(() => {
    const block = blockRef.current;
    if (!block || !available || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setBlockVisible(entry.isIntersecting);
    });
    observer.observe(block);
    return () => observer.disconnect();
  }, [available]);

  // Keep the page's end clear of the bar while it is up, so the footer is never covered.
  useEffect(() => {
    const bar = barRef.current;
    if (!showBar || !bar) return;
    const body = document.body;
    const reserve = () => {
      body.style.paddingBottom = `${bar.offsetHeight}px`;
    };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      body.style.paddingBottom = "";
    };
  }, [showBar]);

  const share = async () => {
    const env: ShareEnv = {
      share: typeof navigator.share === "function" ? (data) => navigator.share(data) : undefined,
      canShare:
        typeof navigator.canShare === "function" ? (data) => navigator.canShare(data) : undefined,
      writeText: navigator.clipboard ? (text) => navigator.clipboard.writeText(text) : undefined,
    };
    const result = await shareProduct(env, { title: name, text: shareText, url });
    if (result === "shared" || result === "copied") {
      track("share", { product_id: productId, method: result });
    }
    if (result === "copied") toast?.({ title: labels.linkCopied });
    else if (result === "failed") toast?.({ title: labels.shareFailed, tone: "danger" });
  };

  const stepperLabels = {
    group: `${labels.quantity}: ${name}`,
    decrease: `${name}: ${labels.decreaseQuantity}`,
    increase: `${name}: ${labels.increaseQuantity}`,
  };
  const addLabels = { add: labels.add, soldOut: labels.soldOut, salesOff: labels.salesOff };
  const secondary =
    "inline-flex h-14 items-center justify-center gap-2.5 rounded-md border-[1.5px] border-line-strong bg-surface-raised px-5 text-[15px] font-bold text-ink transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink";

  return (
    <div className="flex flex-col gap-4">
      <div ref={blockRef} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        {available ? (
          <QuantityStepper
            value={value}
            max={maxQuantity}
            onChange={setQuantity}
            labels={stepperLabels}
            className="h-14 self-start"
          />
        ) : null}
        <AddToCart
          locale={locale}
          productId={productId}
          productPath={productPath}
          state={state}
          quantity={value}
          maxQuantity={maxQuantity}
          onQuantityRestored={setQuantity}
          labels={addLabels}
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void share()} className={secondary}>
          <Icon name="share" size={20} />
          {labels.share}
        </button>
        <WishlistHeart
          locale={locale}
          productId={productId}
          name={name}
          labels={{ save: labels.save, saved: labels.saved }}
          variant="inline"
        />
      </div>

      {showBar ? (
        <StickyBar
          barRef={barRef}
          label={labels.stickyLabel}
          name={name}
          priceLabel={priceLabel}
          thumb={thumb}
          stepper={
            <QuantityStepper
              value={value}
              max={maxQuantity}
              onChange={setQuantity}
              labels={stepperLabels}
            />
          }
          action={
            <AddToCart
              locale={locale}
              productId={productId}
              productPath={productPath}
              state={state}
              quantity={value}
              maxQuantity={maxQuantity}
              feedbackMode="toast"
              compact
              labels={addLabels}
            />
          }
        />
      ) : null}
    </div>
  );
}
