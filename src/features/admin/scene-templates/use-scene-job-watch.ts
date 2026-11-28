"use client";

import { useCallback, useEffect, useRef } from "react";

import { pollSceneJob } from "@/data/scenes.actions";
import type { SceneJob } from "@/domain/scene";

import { createImportController, type ImportController } from "../products/import-controller";
import { runAction } from "../shared/action-client";

/**
 * Watches one scene job of the template editor (the shared job poller, paused while the route
 * is hidden) until it ends: `onFinish(job)` once it succeeded or failed, `onFinish(null,
 * message)` when it could not be read. Returns `watch(job)`, which hands over a started job.
 */
export function useSceneJobWatch(onFinish: (job: SceneJob | null, message?: string) => void) {
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  });
  const controller = useRef<ImportController<SceneJob> | null>(null);

  useEffect(() => {
    controller.current ??= createImportController<SceneJob>({
      fetchJob: (id) => runAction((csrf) => pollSceneJob(id, csrf)),
      onUpdate: (job) => {
        if (job.state === "succeeded" || job.state === "failed") finish.current(job);
      },
      onRetry: () => undefined,
      onError: (message) => finish.current(null, message),
    });
    const current = controller.current;
    current.attach();
    return () => current.detach();
  }, []);

  return useCallback((job: SceneJob) => controller.current?.start(job), []);
}
