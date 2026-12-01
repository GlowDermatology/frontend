"use client";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

import { clampQuantity } from "./quantity";

export interface QuantityStepperLabels {
  /** The group's accessible name ("Quantity: Serum"). */
  group: string;
  decrease: string;
  increase: string;
}

interface QuantityStepperProps {
  value: number;
  /** The most the line can hold; the stepper never goes above it (nor above `value` itself). */
  max: number;
  onChange: (quantity: number) => void;
  labels: QuantityStepperLabels;
  /** Both buttons off (a request is in flight). */
  busy?: boolean;
  /** Only the increase button off (the server said the line is at its limit or has a problem). */
  lockIncrease?: boolean;
  className?: string;
}

const BUTTON =
  "flex size-10 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-gold-soft disabled:cursor-not-allowed disabled:text-line-strong disabled:hover:bg-transparent";

/**
 * The quantity stepper shared by the cart's lines and the product page: round 40 px buttons around
 * a live count (`<output>`), 1 as the floor. The cart passes the absolute quantity to the API on
 * every step; the product page keeps it local until "Add".
 */
export function QuantityStepper({
  value,
  max,
  onChange,
  labels,
  busy = false,
  lockIncrease = false,
  className,
}: QuantityStepperProps) {
  const ceiling = Math.max(max, value);
  return (
    <div
      role="group"
      aria-label={labels.group}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-line-strong bg-surface-raised p-0.5",
        className,
      )}
    >
      <button
        type="button"
        className={BUTTON}
        aria-label={labels.decrease}
        disabled={busy || value <= 1}
        onClick={() => onChange(clampQuantity(value - 1, ceiling))}
      >
        <Icon name="minus" size={18} />
      </button>
      <output aria-live="polite" className="min-w-8 text-center text-label tabular-nums">
        {value}
      </output>
      <button
        type="button"
        className={BUTTON}
        aria-label={labels.increase}
        disabled={busy || value >= ceiling || lockIncrease}
        onClick={() => onChange(clampQuantity(value + 1, ceiling))}
      >
        <Icon name="plus" size={18} />
      </button>
    </div>
  );
}
