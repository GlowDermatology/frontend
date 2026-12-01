"use client";

import Link from "next/link";
import type { Route } from "next";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/**
 * The screen-only bar above the document (hidden by the print stylesheet): «Chop etish» opens the
 * browser's print dialog, the other link goes back to the order. The words come from the server
 * page (this route has no locale provider).
 */
export function PrintToolbar({
  backHref,
  labels,
}: {
  backHref: Route;
  labels: { print: string; back: string; hint: string };
}) {
  return (
    <div className="gd-print-toolbar mx-auto mb-4 flex w-full max-w-[820px] flex-wrap items-center gap-3">
      <Link href={backHref} className={buttonStyles({ variant: "ghost" })}>
        <Icon name="chevron-left" size={18} />
        {labels.back}
      </Link>
      <span className="flex-1" />
      <span className="text-body-sm text-ink-muted">{labels.hint}</span>
      <button type="button" onClick={() => window.print()} className={buttonStyles()}>
        <Icon name="receipt" size={18} />
        {labels.print}
      </button>
    </div>
  );
}
