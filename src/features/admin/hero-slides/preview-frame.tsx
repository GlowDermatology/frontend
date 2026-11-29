"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { homeActionAccent, homeActionStyles } from "@/components/brand/home-actions";
import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { gutter } from "@/features/landing/components/primitives";
import { homeCopy } from "@/features/shop/copy/home";
import { HeroSlideView } from "@/features/shop/home/hero/hero-slide";
import { slidePrice } from "@/features/shop/home/hero/slide-price";
import { stockState } from "@/domain/shop";
import { cn } from "@/lib/cn";

import { isPreviewState, type PreviewReport, type PreviewState } from "./preview-protocol";

/**
 * The page inside the editor's preview `<iframe>`: the storefront's own slide (`HeroSlideView`, the
 * `.gd-hero-*` CSS, the storefront fonts) drawn from the state the editor posts. The frame is as wide
 * as the device it stands for, so the storefront's viewport rules and `<picture>` sources apply as on
 * the website. Nothing in it can be used: the buttons look like the storefront's and do nothing.
 */
export function HeroPreviewFrame() {
  const [state, setState] = useState<PreviewState | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = window.parent;
    if (editor === window) return;
    const report = (message: PreviewReport) => editor.postMessage(message, window.location.origin);
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== editor) return;
      if (isPreviewState(event.data)) setState(event.data);
    };
    window.addEventListener("message", onMessage);
    // The editor sizes the frame to the slide: the document itself never scrolls.
    document.documentElement.style.overflow = "hidden";
    report({ type: "gd-hero-preview:ready" });
    const node = box.current;
    const observer =
      node && typeof ResizeObserver === "function"
        ? new ResizeObserver(() =>
            report({ type: "gd-hero-preview:size", height: Math.ceil(node.offsetHeight) }),
          )
        : null;
    if (node) observer?.observe(node);
    return () => {
      window.removeEventListener("message", onMessage);
      observer?.disconnect();
    };
  }, []);

  // The storefront keys its dark palette on `<html data-customer-web data-theme>`.
  const theme = state?.theme;
  useEffect(() => {
    if (!theme) return;
    const root = document.documentElement;
    const apply = () => {
      root.dataset.customerWeb = "";
      root.dataset.theme = theme;
    };
    apply();
    // The admin document's own theme sync runs on these; the preview's choice comes after it.
    document.addEventListener("visibilitychange", apply);
    const observer = new MutationObserver(() => {
      if (root.dataset.theme !== theme) apply();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      document.removeEventListener("visibilitychange", apply);
      observer.disconnect();
    };
  }, [theme]);

  const copy = state ? homeCopy[state.locale] : null;
  const buyable = state
    ? stockState(state.slide.product.available, state.slide.product.inStock) !== "out_of_stock"
    : false;

  return (
    <div
      ref={box}
      inert
      data-hero-preview={state ? "ready" : "waiting"}
      data-theme={state?.theme}
      lang={state?.locale}
      className={cn("gd-shop", state?.gutter && cn(gutter, "py-4"))}
    >
      {state && copy ? (
        <div
          style={
            (state.aspect ? { "--gd-hero-aspect": state.aspect } : undefined) as
              CSSProperties | undefined
          }
          className="relative overflow-hidden rounded-lg"
        >
          <HeroSlideView
            slide={state.slide}
            index={0}
            href={null}
            price={slidePrice(state.slide, state.locale, true, null)}
            actions={
              <>
                {buyable ? (
                  <div className="gd-hero-cart">
                    <div className="flex flex-col gap-3">
                      {/* The storefront's compact «add to cart» button, exactly; it does nothing here. */}
                      <button
                        type="button"
                        tabIndex={-1}
                        className={buttonStyles({
                          size: "xl",
                          lift: true,
                          className: homeActionStyles({ compact: true, className: "w-full" }),
                        })}
                      >
                        <Icon name="bag" size={17} className={homeActionAccent} />
                        {copy.card.addShort}
                      </button>
                    </div>
                  </div>
                ) : null}
                <span data-primary={buyable ? undefined : ""} className="gd-hero-details">
                  {copy.card.details}
                  {buyable ? null : <Icon name="arrow-right" size={16} />}
                </span>
              </>
            }
          />
        </div>
      ) : null}
    </div>
  );
}
