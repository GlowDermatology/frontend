"use client";

import { useEffect, useRef, useState } from "react";

import { applyHeroPicture, startHeroPicture } from "@/data/hero-slides.actions";
import { discardSceneJob, pollSceneJob } from "@/data/scenes.actions";
import type { AdminHeroSlide, HeroImageShape } from "@/domain/hero-admin";
import type { HeroPictureRequest } from "@/domain/hero-ai";
import { sceneView, type SceneJob, type SceneView } from "@/domain/scene";

import { createImportController, type ImportController } from "../products/import-controller";
import {
  discardSettled,
  forgetSceneJob,
  keepsSceneJob,
  rememberedSceneJob,
  rememberSceneJob,
} from "../products/scenes/use-scene-job";
import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";

/**
 * One picture's AI job of a slide (admin contract §2.22 «AI pictures»): start, poll (the shared job
 * poller, paused while the route is hidden), resume when the editor opens again by the job id kept
 * in sessionStorage per slide and shape, use the finished picture as the draft's, or discard it.
 */

export function heroPictureStoreKey(slideId: string, shape: HeroImageShape): string {
  return `gd-hero-picture:${slideId}:${shape}`;
}

export interface HeroPictureJobHook {
  job: SceneJob | null;
  view: SceneView;
  error: { message: string; code?: string; fieldErrors?: Record<string, string> } | null;
  /** Using or discarding the picture. */
  busy: "apply" | "discard" | null;
  start: (request: Omit<HeroPictureRequest, "slideId" | "shape">) => Promise<SceneJob | null>;
  /** «Shu rasmni ishlatish»: the slide with its new draft picture, or `null` when refused. */
  apply: () => Promise<AdminHeroSlide | null>;
  /** Discards a finished picture (nothing to do otherwise) and forgets the job. */
  discard: () => Promise<void>;
  reset: () => void;
}

export function useHeroPictureJob(
  slideId: string,
  shape: HeroImageShape,
  enabled: boolean,
): HeroPictureJobHook {
  const startKey = useIdempotencyKey();
  const applyKey = useIdempotencyKey();
  const discardKey = useIdempotencyKey();
  const [job, setJob] = useState<SceneJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState<HeroPictureJobHook["busy"]>(null);
  const [error, setError] = useState<HeroPictureJobHook["error"]>(null);
  const storeKey = heroPictureStoreKey(slideId, shape);
  const latest = useRef({ storeKey, slideId, shape });
  useEffect(() => {
    latest.current = { storeKey, slideId, shape };
  });

  const controllerRef = useRef<ImportController<SceneJob> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    controllerRef.current ??= createImportController<SceneJob>({
      fetchJob: (id) => runAction((csrf) => pollSceneJob(id, csrf)),
      onUpdate: (next) => {
        setJob(next);
        if (!keepsSceneJob(next)) forgetSceneJob(latest.current.storeKey);
      },
      onRetry: () => undefined,
      onError: (message) => {
        setJob(null);
        forgetSceneJob(latest.current.storeKey);
        setError({ message });
      },
    });
    const controller = controllerRef.current;
    controller.attach();
    const remembered = rememberedSceneJob(latest.current.storeKey);
    if (remembered && !controller.job) {
      void runAction((csrf) => pollSceneJob(remembered, csrf)).then((result) => {
        if (controller.job) return;
        const hero = result.ok ? result.data.hero : null;
        // Only this slide's picture of this shape: an id left by another job is forgotten.
        if (
          result.ok &&
          hero?.slideId === latest.current.slideId &&
          hero.shape === latest.current.shape &&
          keepsSceneJob(result.data)
        ) {
          controller.start(result.data);
          setJob(result.data);
        } else {
          forgetSceneJob(latest.current.storeKey);
        }
      });
    }
    return () => controller.detach();
  }, [enabled]);

  async function start(
    request: Omit<HeroPictureRequest, "slideId" | "shape">,
  ): Promise<SceneJob | null> {
    if (starting) return null;
    setStarting(true);
    setError(null);
    const result = startKey.settle(
      await runAction((csrf) =>
        startHeroPicture({ ...request, slideId, shape }, startKey.key, csrf),
      ),
    );
    setStarting(false);
    if (!result.ok) {
      setError({ message: result.error, code: result.code, fieldErrors: result.fieldErrors });
      return null;
    }
    rememberSceneJob(storeKey, result.data.id);
    controllerRef.current?.start(result.data);
    setJob(result.data);
    return result.data;
  }

  async function apply(): Promise<AdminHeroSlide | null> {
    const current = job;
    if (!current || busy) return null;
    setBusy("apply");
    setError(null);
    try {
      const result = applyKey.settle(
        await runAction((csrf) => applyHeroPicture(current.id, slideId, applyKey.key, csrf)),
      );
      if (!result.ok) {
        setError({ message: result.error, code: result.code });
        return null;
      }
      forgetSceneJob(storeKey);
      setJob(null);
      return result.data;
    } finally {
      setBusy(null);
    }
  }

  async function discard(): Promise<void> {
    const current = job;
    forgetSceneJob(storeKey);
    if (!current || current.state !== "succeeded" || current.outcome !== "pending") {
      setJob(null);
      return;
    }
    setBusy("discard");
    try {
      const result = discardKey.settle(
        await runAction((csrf) => discardSceneJob(current.id, discardKey.key, csrf)),
      );
      if (!discardSettled(result)) setError({ message: result.ok ? "" : result.error });
    } finally {
      setBusy(null);
      setJob(null);
    }
  }

  function reset() {
    forgetSceneJob(storeKey);
    setJob(null);
    setError(null);
  }

  return { job, view: sceneView(job, starting), error, busy, start, apply, discard, reset };
}
