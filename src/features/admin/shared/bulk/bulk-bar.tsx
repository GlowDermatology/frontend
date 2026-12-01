"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useCopy } from "@/lib/i18n/admin-context";

import { sharedCopy } from "../copy";
import { useSelection } from "./selection-context";

/**
 * The floating bar over the bottom of the page while rows are selected: «N selected», «Clear» and
 * the list's own actions (`children`). Fixed and centred, it slides up (`gd-bulk-bar`; no motion
 * under `prefers-reduced-motion`) and wraps on a phone.
 */
export function BulkBar({ children }: { children: ReactNode }) {
  const t = useCopy(sharedCopy).bulk;
  const { selected, clear } = useSelection();
  if (selected.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3 sm:px-4">
      <section
        aria-label={t.barLabel}
        className="gd-bulk-bar pointer-events-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-surface-raised px-4 py-3 shadow-lg"
      >
        <p role="status" className="m-0 text-label font-bold text-ink tabular-nums">
          {t.selected(selected.length)}
        </p>
        <Button variant="ghost" size="sm" onClick={clear}>
          <Icon name="close" size={16} />
          {t.clear}
        </Button>
        <span aria-hidden="true" className="hidden h-6 w-px bg-line sm:block" />
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </section>
    </div>
  );
}
