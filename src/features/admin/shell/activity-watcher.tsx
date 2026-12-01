"use client";

import { useEffect } from "react";

import { useToast } from "@/components/ui/toast";
import type { Workspace } from "@/data/auth/next-param";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { activityToast } from "./activity-toast";
import { attach } from "./activity-watch";
import { liveCopy } from "./live-copy";

/**
 * Mounted once in the header: starts the live feed for the panel (one poll across tabs, see
 * `activity-watch.ts`) and shows its toasts in the admin language. Renders nothing.
 */
export function ActivityWatcher({ workspace }: { workspace: Workspace }) {
  const toast = useToast();
  const texts = useCopy(liveCopy).activity;
  const fmt = useFormat();
  useEffect(
    () =>
      attach({
        workspace,
        onToasts: (plans) => {
          for (const plan of plans) toast(activityToast(plan, texts, fmt.som, workspace));
        },
      }),
    [toast, texts, fmt, workspace],
  );
  return null;
}
