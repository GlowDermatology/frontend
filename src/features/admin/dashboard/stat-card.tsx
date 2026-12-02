import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

import type { DeltaView } from "./delta-view";
import { Sparkline } from "./sparkline";

interface StatCardProps {
  icon: IconName;
  label: string;
  value: ReactNode;
  note: ReactNode;
  /** The whole card becomes a link (e.g. to the sold-out products list). */
  href?: Route;
  alert?: boolean;
  /** Change against the previous period (see `deltaView`). */
  delta?: DeltaView;
  /** A tiny trend line of the period's buckets. */
  spark?: { values: ReadonlyArray<number>; label: string };
}

const cardClass =
  "flex flex-col gap-2 rounded-lg bg-surface-raised p-5 shadow-sm text-ink no-underline";

const GLYPH = { up: "▲", down: "▼", flat: "▬", none: "—" } as const;

/**
 * The change chip: the arrow carries the direction and the status colour, the number stays in
 * ink (text never wears a status colour). A screen reader gets the whole sentence instead of
 * the glyphs; the same sentence is the hover title.
 */
export function DeltaChip({ delta }: { delta: DeltaView }) {
  return (
    <span
      title={delta.label}
      className="inline-flex items-center gap-1 text-caption font-bold text-ink tabular-nums"
    >
      <span aria-hidden="true" className="inline-flex items-center gap-1">
        <span
          className={cn(
            "text-[10px] leading-none",
            delta.tone === "good" && "text-success",
            delta.tone === "bad" && "text-danger",
            delta.tone === "neutral" && "text-ink-muted",
          )}
        >
          {GLYPH[delta.direction]}
        </span>
        {delta.text}
      </span>
      <span className="sr-only">{delta.label}</span>
    </span>
  );
}

export function StatCard({ icon, label, value, note, href, alert, delta, spark }: StatCardProps) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-body-sm font-semibold text-ink-muted">
        <Icon name={icon} size={18} className={alert ? "text-danger" : "text-gold-ink"} />
        {label}
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="text-[28px] leading-[34px] font-extrabold tracking-[-0.01em] text-ink tabular-nums">
          {value}
        </span>
        {spark && <Sparkline values={spark.values} label={spark.label} />}
      </span>
      {delta && <DeltaChip delta={delta} />}
      <span className="text-caption text-ink-muted">{note}</span>
    </>
  );
  return href ? (
    <Link href={href} className={cn(cardClass, "transition-shadow duration-150 hover:shadow-lg")}>
      {body}
    </Link>
  ) : (
    <div className={cardClass}>{body}</div>
  );
}
