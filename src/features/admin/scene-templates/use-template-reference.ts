"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { makeTemplateReference } from "@/data/scene-templates.actions";

import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { useSceneJobWatch } from "./use-scene-job-watch";

/**
 * «Tavsifdan yaratish» of the template editor: starts the job making a template's reference from
 * its text, watches it, and refreshes the route when it is done so every card shows the new
 * picture. `onDone` gets the outcome (the toast is the caller's).
 */
export function useTemplateReference(onDone: (ok: boolean, message?: string) => void) {
  const router = useRouter();
  const key = useIdempotencyKey();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watch = useSceneJobWatch((job, message) => {
    setRunning(false);
    if (job?.state === "succeeded") {
      router.refresh();
      onDone(true);
      return;
    }
    const reason = job?.error?.message ?? message ?? null;
    setError(reason);
    onDone(false, reason ?? undefined);
  });

  async function start(templateId: string) {
    if (running) return;
    setError(null);
    setRunning(true);
    const result = key.settle(
      await runAction((csrf) => makeTemplateReference(templateId, key.key, csrf)),
    );
    if (!result.ok) {
      setRunning(false);
      setError(result.error);
      return;
    }
    watch(result.data);
  }

  return { running, error, start };
}
