import type { AdminFormatter } from "@/lib/format";

import { deltaTone, type Delta, type DeltaDirection, type DeltaTone } from "./delta";
import type { DashboardInsightsCopy } from "./insights-copy";

/** What the change chip shows: the glyph's direction and tone, the text, and the full sentence. */
export interface DeltaView {
  direction: DeltaDirection;
  tone: DeltaTone;
  /** "12,5 %" / "1,2 p.p." / "—". */
  text: string;
  /** "up 12.5% vs previous 7 days": the hover title and the screen reader text. */
  label: string;
}

/**
 * `vs` is the already-worded comparison window ("vs previous 7 days"). A delta with no base is
 * a neutral dash whose label says why.
 */
export function deltaView(
  delta: Delta,
  vs: string,
  t: DashboardInsightsCopy["delta"],
  fmt: Pick<AdminFormatter, "percent">,
  lowerIsBetter = false,
): DeltaView {
  if (delta.direction === "none" || delta.value === null) {
    return { direction: "none", tone: "neutral", text: t.none, label: t.noBase };
  }
  // `percent` already carries the language's "%" ("12,5 %"); points drop it for "p.p.".
  const shown = fmt.percent(delta.value, 1);
  const text = delta.unit === "points" ? t.points(shown.replace(/[\s ]?%$/, "")) : shown;
  return {
    direction: delta.direction,
    tone: deltaTone(delta, lowerIsBetter),
    text,
    label: t.aria(delta.direction as "up" | "down" | "flat", text, vs),
  };
}

/** "vs yesterday" for one day, "vs previous N days" otherwise. */
export function versusLabel(days: number, t: DashboardInsightsCopy["delta"]): string {
  return days === 1 ? t.vsYesterday : t.vsDays(days);
}
