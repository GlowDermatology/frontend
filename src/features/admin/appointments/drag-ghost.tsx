"use client";

import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/ui/button";
import { formatMinutes, tashkentStart } from "@/domain/appointment";
import { cn } from "@/lib/cn";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { appointmentsCopy } from "./copy";
import type { DragSession } from "./use-visit-drag";

interface DragGhostProps {
  session: DragSession | null;
  /** The column this ghost belongs to (it renders only when the target is there). */
  columnKey: string;
  top: number;
  height: number;
  /** The target specialist's name (day board), shown on the ghost and in the question. */
  specialistName?: string | null;
  /** The popover opens to the left (a column at the right edge of the board). */
  alignEnd?: boolean;
  /** The popover opens above (a ghost at the bottom of the board). */
  above?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * The preview of a dragged visit at its snapped position: the new time range (and the target
 * specialist), in the danger look with the reason when the drop would be refused. After a valid
 * drop it stays and carries the confirm popover (Enter confirms, Esc or a click elsewhere cancels).
 */
export function DragGhost({
  session,
  columnKey,
  top,
  height,
  specialistName,
  alignEnd,
  above,
  onConfirm,
  onCancel,
}: DragGhostProps) {
  const copy = useCopy(appointmentsCopy);
  const t = copy.drag;
  const fmt = useFormat();
  const titleId = useId();
  const popover = useRef<HTMLDivElement>(null);
  const confirming = session?.phase === "confirm" && session.target?.columnKey === columnKey;

  useEffect(() => {
    if (confirming) popover.current?.querySelector<HTMLElement>("button[data-confirm]")?.focus();
  }, [confirming]);

  useEffect(() => {
    if (!confirming) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    const onDown = (event: PointerEvent) => {
      if (!popover.current?.contains(event.target as Node)) onCancel();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [confirming, onCancel]);

  const target = session?.target;
  if (!session || !target || target.columnKey !== columnKey) return null;
  // The same slot is not an error: show nothing to confirm or warn about.
  if (target.noop) return null;

  const range = `${formatMinutes(target.from)}–${formatMinutes(Math.min(target.to, 24 * 60))}`;
  const when = fmt.weekdayShortDateTime(tashkentStart(target.date, target.time));
  const reason = target.reason && target.reason !== "same" ? t.reasons[target.reason] : null;

  return (
    <li
      data-drag-ghost
      className="pointer-events-none absolute inset-x-1 z-20 list-none"
      style={{ top, height }}
    >
      <div
        aria-hidden="true"
        className={cn(
          "flex size-full flex-col overflow-hidden rounded-sm border-2 px-2 py-1 text-caption font-bold text-ink",
          target.valid
            ? "border-dashed border-gold-ink bg-gold-soft/80"
            : "border-danger bg-danger-soft/90",
        )}
      >
        <span className="tabular-nums">{range}</span>
        {specialistName && <span className="truncate font-semibold">{specialistName}</span>}
        {reason && <span className="font-semibold text-ink">{reason}</span>}
      </div>
      {confirming && (
        <div
          ref={popover}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          className={cn(
            "pointer-events-auto absolute z-30 w-64 max-w-[calc(100vw-2rem)] rounded-md border border-line-strong bg-surface-raised p-3 shadow-lg",
            above ? "bottom-full mb-1.5" : "top-full mt-1.5",
            alignEnd ? "right-0" : "left-0",
          )}
        >
          <p id={titleId} className="m-0 text-body-sm font-bold text-ink">
            {t.confirmTitle(when, specialistName ?? null)}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={onCancel}>
              {t.cancel}
            </Button>
            <Button size="sm" data-confirm onClick={onConfirm}>
              {t.confirm}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
