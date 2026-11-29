"use client";

import { useEffect, useRef, useState } from "react";

import { useToast } from "@/components/ui/toast";
import { acceptAssistantJob, pollAssistantJob } from "@/data/assistant.actions";
import { startHeroText } from "@/data/hero-slides.actions";
import {
  isAssistantJobActive,
  isAwaitingReview,
  type AssistantJob,
  type AssistantKeyNote,
  type AssistantSuggestion,
} from "@/domain/assistant";
import type { HeroLanguage } from "@/domain/hero-admin";
import {
  applyHeroSuggestions,
  defaultHeroChoices,
  heroTextCurrent,
  type HeroTextPart,
  type HeroTextValues,
} from "@/domain/hero-ai";
import { useCopy } from "@/lib/i18n/admin-context";

import { createImportController, type ImportController } from "../products/import-controller";
import { runAction } from "../shared/action-client";
import { useIdempotencyKey } from "../shared/idempotency";
import { heroSlidesCopy } from "./copy";

/** What a start may narrow: «write again» for one part, one language, or one part in one language. */
export interface HeroTextScope {
  languages?: HeroLanguage[];
  parts?: HeroTextPart[];
}

/** A suggestion waiting in the review, with the job that made it (each job is accepted on its own). */
export interface ReviewEntry {
  jobId: string;
  suggestion: AssistantSuggestion;
}

export interface HeroTextAi {
  /** A job is starting or running. */
  running: boolean;
  /** A start or a job that failed: the server's message (its 409s say what to do). */
  error: string | null;
  /** The review is on screen. */
  reviewing: boolean;
  /** Suggestions are waiting (the review may be closed). */
  pending: boolean;
  entries: Readonly<Record<string, ReviewEntry>>;
  /** Keys that came back without a suggestion, and why. */
  notes: Readonly<Record<string, AssistantKeyNote>>;
  chosen: ReadonlySet<string>;
  /** The form's values when the review last opened or changed: its «now» column. */
  values: HeroTextValues;
  start: (scope?: HeroTextScope) => void;
  toggle: (key: string, on: boolean) => void;
  openReview: () => void;
  /** Hides the review; the suggestions stay until they are applied or dismissed. */
  closeReview: () => void;
  /** Writes the chosen suggestions into the form and records the choice; nothing is saved. */
  apply: () => Promise<void>;
  /** Drops every suggestion (recorded as none accepted). */
  dismiss: () => Promise<void>;
}

const storeKey = (slideId: string) => `gd_hero_text_job:${slideId}`;

function session(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

const store = {
  get: (slideId: string) => {
    try {
      return session()?.getItem(storeKey(slideId)) ?? null;
    } catch {
      return null;
    }
  },
  set: (slideId: string, jobId: string) => {
    try {
      session()?.setItem(storeKey(slideId), jobId);
    } catch {
      // Storage full or blocked: the job is simply not resumed after a reload.
    }
  },
  drop: (slideId: string) => {
    try {
      session()?.removeItem(storeKey(slideId));
    } catch {
      // ignore
    }
  },
};

/**
 * «AI bilan yozish» of the slide editor (admin contract §2.22): starts an assistant job of mode `hero`
 * with the form's current values, polls it (the shared job poller: paused while the route is hidden,
 * resumed by the job id kept in sessionStorage per slide), and holds the suggestions for the review.
 * «Write again» starts a narrower job whose answers replace the same keys in the review, so several
 * jobs may be waiting: each key remembers its job, and applying accepts every job with the keys that
 * really went into the form. The slide is never written here: the person saves the form.
 */
export function useHeroTextAi({
  slideId,
  enabled,
  getValues,
  setValues,
}: {
  slideId: string;
  enabled: boolean;
  /** The form's texts and benefits as they are now. */
  getValues: () => HeroTextValues;
  /** Puts new texts and benefits into the form (dirty, validated). */
  setValues: (values: HeroTextValues) => void;
}): HeroTextAi {
  const copy = useCopy(heroSlidesCopy).ai.text;
  const toast = useToast();
  const startKey = useIdempotencyKey();
  const [job, setJob] = useState<AssistantJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<Record<string, ReviewEntry>>({});
  const [notes, setNotes] = useState<Record<string, AssistantKeyNote>>({});
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [values, setSnapshot] = useState<HeroTextValues>(getValues);
  const [reviewing, setReviewing] = useState(false);
  /** Finished jobs whose review is still open: accepted (with what was taken) when it closes. */
  const waiting = useRef(new Set<string>());

  /** A finished job's answers into the review: they replace the same keys of an earlier job. */
  const receive = (finished: AssistantJob) => {
    const now = getValues();
    const suggestions = finished.result?.suggestions ?? [];
    const answered = new Set([
      ...finished.keys,
      ...suggestions.map((suggestion) => suggestion.key),
      ...(finished.result?.notes.keys ?? []).map((note) => note.key),
    ]);
    waiting.current.add(finished.id);
    setSnapshot(now);
    setEntries((current) => {
      const next = Object.fromEntries(
        Object.entries(current).filter(([key]) => !answered.has(key)),
      );
      for (const suggestion of suggestions) {
        next[suggestion.key] = { jobId: finished.id, suggestion };
      }
      return next;
    });
    setNotes((current) => {
      const next = Object.fromEntries(
        Object.entries(current).filter(([key]) => !answered.has(key)),
      );
      for (const note of finished.result?.notes.keys ?? []) next[note.key] ??= note;
      return next;
    });
    setChosen((current) => {
      const next = new Set([...current].filter((key) => !answered.has(key)));
      for (const key of defaultHeroChoices(suggestions, now)) next.add(key);
      return next;
    });
    setReviewing(true);
  };

  // What the controller's callbacks call (they outlive renders): this render's functions.
  const latest = useRef({ receive, slideId, failed: copy.failed });
  useEffect(() => {
    latest.current = { receive, slideId, failed: copy.failed };
  });

  const controllerRef = useRef<ImportController<AssistantJob> | null>(null);
  useEffect(() => {
    if (!enabled) return;
    controllerRef.current ??= createImportController<AssistantJob>({
      fetchJob: (id) => runAction((csrf) => pollAssistantJob(id, csrf)),
      timeoutMessage: () => latest.current.failed,
      onUpdate: (next) => {
        if (isAssistantJobActive(next)) {
          setJob(next);
          return;
        }
        setJob(null);
        store.drop(latest.current.slideId);
        if (isAwaitingReview(next)) latest.current.receive(next);
        else if (next.state === "failed") setError(next.error?.message || latest.current.failed);
      },
      onRetry: () => undefined,
      onError: (message) => {
        setJob(null);
        store.drop(latest.current.slideId);
        setError(message);
      },
    });
    const controller = controllerRef.current;
    controller.attach();
    // A job started before a reload or a closed editor: resume it once.
    const remembered = store.get(latest.current.slideId);
    if (remembered && !controller.job) {
      void runAction((csrf) => pollAssistantJob(remembered, csrf)).then((result) => {
        if (controller.job) return;
        if (
          result.ok &&
          result.data.mode === "hero" &&
          (isAssistantJobActive(result.data) || isAwaitingReview(result.data))
        ) {
          controller.start(result.data);
        } else store.drop(latest.current.slideId);
      });
    }
    return () => controller.detach();
  }, [enabled]);

  const running = starting || (job !== null && isAssistantJobActive(job));

  const start = (scope: HeroTextScope = {}) => {
    if (running) return;
    setStarting(true);
    setError(null);
    void (async () => {
      const result = startKey.settle(
        await runAction((csrf) =>
          startHeroText(
            slideId,
            {
              languages: scope.languages ?? [],
              parts: scope.parts ?? [],
              current: heroTextCurrent(getValues()),
            },
            startKey.key,
            csrf,
          ),
        ),
      );
      setStarting(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      store.set(slideId, result.data.id);
      setJob(result.data);
      controllerRef.current?.start(result.data);
    })();
  };

  /** Records, per job, which of its suggestions went into the form (a repeat's 409 is ignored). */
  const settle = async (applied: ReadonlyArray<string>) => {
    const taken = new Set(applied);
    const jobs = [...waiting.current];
    waiting.current.clear();
    await Promise.all(
      jobs.map((id) => {
        const keys = Object.entries(entries)
          .filter(([key, entry]) => entry.jobId === id && taken.has(key))
          .map(([key]) => key);
        return runAction((csrf) => acceptAssistantJob(id, keys, csrf));
      }),
    );
  };

  const clear = () => {
    setEntries({});
    setNotes({});
    setChosen(new Set());
    setReviewing(false);
  };

  const apply = async () => {
    const result = applyHeroSuggestions(
      getValues(),
      Object.values(entries).map((entry) => entry.suggestion),
      chosen,
    );
    setValues(result.values);
    clear();
    toast({
      tone: "success",
      title: copy.review.applied(result.applied.length),
      description: copy.review.appliedLead,
    });
    await settle(result.applied);
  };

  const dismiss = async () => {
    clear();
    await settle([]);
  };

  return {
    running,
    error,
    reviewing,
    pending: Object.keys(entries).length > 0 || Object.keys(notes).length > 0,
    entries,
    notes,
    chosen,
    values,
    start,
    toggle: (key, on) =>
      setChosen((current) => {
        const next = new Set(current);
        if (on) next.add(key);
        else next.delete(key);
        return next;
      }),
    openReview: () => {
      setSnapshot(getValues());
      setReviewing(true);
    },
    closeReview: () => setReviewing(false),
    apply,
    dismiss,
  };
}
