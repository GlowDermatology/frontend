"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, useTransition } from "react";

import { CountPill } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { useCopy } from "@/lib/i18n/admin-context";

import {
  clearPending,
  getServerSnapshot,
  getSnapshot,
  offerServerCount,
  subscribe,
  type ActivityKind,
} from "./activity-watch";
import { shellCopy } from "./copy";
import { liveCopy } from "./live-copy";

/**
 * The sidebar pill of «Buyurtmalar» / «Qabullar»: the live feed's count once it answered, else the
 * server's render (a newer server count, e.g. after an action's refresh, wins until the next answer).
 */
export function LiveNavPill({ kind, initial }: { kind: ActivityKind; initial: number | null }) {
  const t = useCopy(shellCopy).navCount;
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => offerServerCount(kind, initial), [kind, initial]);
  const count = snapshot.counts[kind] ?? initial ?? 0;
  if (count === 0) return null;
  return (
    <>
      <CountPill className="gd-nav-count">{count}</CountPill>
      <span className="sr-only">{t[kind](count)}</span>
    </>
  );
}

/**
 * «N new · Show» at the top of the orders list / the appointments board. The list never refreshes
 * on its own (nobody loses their place or selection): the pill only appears while the feed knows
 * of newer items, and «Show» refreshes the route once and resets it. A freshly loaded list is
 * already current, so mounting clears it.
 */
export function NewItemsPill({ kind }: { kind: ActivityKind }) {
  const t = useCopy(liveCopy).activity;
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const { pending } = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const count = pending[kind];
  useEffect(() => clearPending(kind), [kind]);
  const region = kind === "orders" ? t.ordersRegion : t.appointmentsRegion;
  return (
    <>
      {/* Always rendered (out of the flow), so assistive tech has the live region before it fills. */}
      <p role="status" className="sr-only">
        {count > 0 ? `${region}: ${t.pill(count)}` : ""}
      </p>
      {count > 0 ? (
        <div className="sticky top-3 z-20 flex justify-center">
          <span className="flex items-center gap-1 rounded-full border border-line-strong bg-surface-raised py-1 pr-1 pl-4 text-label text-ink shadow-lg">
            <span className="tabular-nums">{t.pill(count)}</span>
            <span aria-hidden="true" className="text-ink-muted">
              ·
            </span>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                startTransition(() => router.refresh());
                clearPending(kind);
              }}
              className="flex h-8 items-center gap-1.5 rounded-full bg-gold px-3.5 text-label text-on-gold transition-colors duration-150 hover:brightness-[1.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink disabled:opacity-60"
            >
              <Icon
                name="refresh"
                size={16}
                className={refreshing ? "motion-safe:animate-spin" : ""}
              />
              {t.show}
            </button>
          </span>
        </div>
      ) : null}
    </>
  );
}
