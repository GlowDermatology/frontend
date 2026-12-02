"use client";

import { useEffect } from "react";

import { useCopy } from "@/lib/i18n/admin-context";

import { liveCopy } from "../live-copy";
import { recordRecent, type RecentKind } from "./recent";

/**
 * Remembers the record this detail page shows in the palette's «Recently opened» (a visit through
 * a list or a link counts, not only one made from the palette). Renders nothing. An order is
 * named by its number in the admin language, so it passes no title.
 */
export function RecordVisit({
  kind,
  id,
  title,
  subtitle,
}: {
  kind: RecentKind;
  id: string;
  title?: string;
  subtitle?: string;
}) {
  const orderTitle = useCopy(liveCopy).palette.result.order;
  const shown = kind === "order" ? orderTitle(Number(id)) : (title ?? id);
  useEffect(() => {
    recordRecent({ kind, id, title: shown, ...(subtitle ? { subtitle } : {}) });
  }, [kind, id, shown, subtitle]);
  return null;
}
