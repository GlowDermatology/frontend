"use client";

import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";

import { cn } from "@/lib/cn";

import { Icon } from "./icon";

export type CheckedState = boolean | "indeterminate";

interface CheckboxProps extends Omit<
  ComponentProps<typeof CheckboxPrimitive.Root>,
  "checked" | "onCheckedChange" | "children" | "value"
> {
  checked: CheckedState;
  onCheckedChange: (checked: boolean) => void;
  /** Visible text beside the box; clicking it toggles. Without it pass `aria-label`. */
  label?: ReactNode;
  /** Class of the whole row (box + label). */
  className?: string;
}

/**
 * Radix checkbox in the site's tokens. The 20px box sits in a 44px hit area (WCAG 2.5.8 target
 * size), shows a gold fill with a check, or a dash while `"indeterminate"`, and has the same
 * focus ring as the other controls. Controlled: `checked` is `boolean | "indeterminate"`;
 * `onCheckedChange` receives the next boolean (an indeterminate box becomes checked).
 */
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  className,
  id,
  ...rest
}: CheckboxProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const box = (
    <CheckboxPrimitive.Root
      {...rest}
      id={inputId}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next === true)}
      className={cn(
        "group flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md outline-none",
        "disabled:cursor-not-allowed disabled:opacity-60",
        label === undefined && className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-5 items-center justify-center rounded-[5px] border border-line-strong bg-surface-raised text-on-gold transition-colors duration-150",
          "group-hover:border-gold-ink group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-gold-ink",
          "group-data-[state=checked]:border-gold group-data-[state=checked]:bg-gold",
          "group-data-[state=indeterminate]:border-gold group-data-[state=indeterminate]:bg-gold",
        )}
      >
        <CheckboxPrimitive.Indicator className="flex items-center justify-center">
          <Icon
            name={checked === "indeterminate" ? "minus" : "check"}
            size={14}
            strokeWidth={2.4}
          />
        </CheckboxPrimitive.Indicator>
      </span>
    </CheckboxPrimitive.Root>
  );
  if (label === undefined) return box;
  return (
    <div className={cn("flex items-center", className)}>
      {box}
      <label htmlFor={inputId} className="cursor-pointer py-2 pr-2 text-label text-ink select-none">
        {label}
      </label>
    </div>
  );
}
