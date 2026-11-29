"use client";

import { useId } from "react";

import { HERO_LAYOUTS, type HeroLayout } from "@/domain/hero";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";

import { heroSlidesCopy } from "./copy";

/**
 * A small drawing of a layout in the slide's 5:4 frame: bars where the text sits, a bottle where the
 * picture keeps the product. Decorative: the card's name and note say the same in words.
 */
function LayoutSketch({ layout }: { layout: HeroLayout }) {
  const right = layout === "editorial_right";
  const centred = layout === "spotlight";
  const textX = right ? 28 : 5;
  const productX = centred ? 19 : right ? 8 : 31;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 50 40"
      className="block w-full rounded-sm bg-gold-soft text-ink"
    >
      <rect
        x={productX}
        y={centred ? 4 : 9}
        width="12"
        height={centred ? 17 : 22}
        rx="2.5"
        fill="currentColor"
        opacity="0.28"
      />
      {centred ? (
        <>
          <rect x="11" y="25" width="28" height="3.2" rx="1.6" fill="currentColor" opacity="0.85" />
          <rect x="16" y="30.5" width="18" height="2" rx="1" fill="currentColor" opacity="0.45" />
          <rect
            x="20"
            y="34.5"
            width="10"
            height="2.6"
            rx="1.3"
            fill="currentColor"
            opacity="0.7"
          />
        </>
      ) : (
        <>
          {layout === "clinical" ? (
            <rect x={textX} y="9" width="7" height="1" fill="currentColor" opacity="0.7" />
          ) : null}
          <rect
            x={textX}
            y="12.5"
            width="17"
            height={layout === "clinical" ? 2.6 : 3.4}
            rx={layout === "clinical" ? 0.4 : 1.7}
            fill="currentColor"
            opacity="0.85"
          />
          <rect
            x={textX}
            y="17.5"
            width="12"
            height={layout === "clinical" ? 2.6 : 3.4}
            rx={layout === "clinical" ? 0.4 : 1.7}
            fill="currentColor"
            opacity="0.85"
          />
          <rect
            x={textX}
            y="23.5"
            width="15"
            height="2"
            rx="1"
            fill="currentColor"
            opacity="0.45"
          />
          <rect
            x={textX}
            y="30"
            width="9"
            height="3.4"
            rx="1.7"
            fill="currentColor"
            opacity="0.7"
          />
        </>
      )}
    </svg>
  );
}

/**
 * The four layouts as radio cards (native radios: the arrow keys move between them), each with its
 * drawing, name and a line about where the text and the product go.
 */
export function LayoutPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: HeroLayout;
  onChange: (layout: HeroLayout) => void;
  disabled?: boolean;
}) {
  const t = useCopy(heroSlidesCopy).layout;
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset
      className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
      aria-describedby={hintId}
      data-field="layout"
    >
      <legend className="mb-2 p-0 text-label text-ink">{t.label}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {HERO_LAYOUTS.map((layout) => (
          <label
            key={layout}
            data-layout-option={layout}
            className={cn(
              "relative flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-md border-[1.5px] border-line bg-surface-raised p-2 transition-colors duration-150",
              "hover:border-line-strong has-[:checked]:border-ink has-[:checked]:bg-surface has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold-ink",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              type="radio"
              name={name}
              value={layout}
              checked={value === layout}
              disabled={disabled}
              onChange={() => onChange(layout)}
              className="sr-only"
            />
            <LayoutSketch layout={layout} />
            <span className="text-body-sm font-bold break-words text-ink">{t.names[layout]}</span>
            <span className="text-caption font-normal break-words text-ink-muted">
              {t.notes[layout]}
            </span>
          </label>
        ))}
      </div>
      <p id={hintId} className="m-0 text-body-sm text-ink-muted">
        {t.hint}
      </p>
    </fieldset>
  );
}
