/**
 * The shell's polling engine, generic over what it loads (the delivery issue alerts, the activity
 * feed): one request per interval while the tab is visible; a failed read keeps the last values and
 * backs off (×2 up to 5 minutes, back to the interval after a success); an ended session (401, or
 * the login page a redirect chain ends on) stops the poll — the next page load signs in again.
 * Pure: the load, the timers and the visibility source are injected.
 */

export const POLL_INTERVAL_MS = 30_000;
export const MAX_BACKOFF_MS = 5 * 60_000;

export type PollOutcome<T> = { kind: "ok"; value: T } | { kind: "expired" } | { kind: "failed" };

/** The next wait after `failures` failures in a row: 30 s → 60 s → 120 s → … → 5 min. */
export function backoff(failures: number, interval: number = POLL_INTERVAL_MS): number {
  if (failures <= 0) return interval;
  return Math.min(MAX_BACKOFF_MS, interval * 2 ** failures);
}

export interface PollEnv {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
  /** Whether the tab is hidden (no requests then). */
  hidden: () => boolean;
  /** Calls `fn` when the tab becomes visible again; returns the unsubscribe. */
  onVisible: (fn: () => void) => () => void;
}

export interface PollOptions<T> {
  load: () => Promise<PollOutcome<T>>;
  onResult: (value: T) => void;
  /** The session ended: the poll has stopped. */
  onExpired?: () => void;
  env: PollEnv;
  /** Wait before the first request (a recent poll of an earlier page counts). */
  firstDelayMs?: number;
  intervalMs?: number;
}

/**
 * Starts the loop; returns `stop()`. One request at a time; a hidden tab
 * defers the request until it is visible again (then polls at once). Every
 * scheduled wait is cleared by `stop()`.
 */
export function startPoll<T>(options: PollOptions<T>): () => void {
  const { env, load } = options;
  const interval = options.intervalMs ?? POLL_INTERVAL_MS;
  let stopped = false;
  let timer: unknown = null;
  let failures = 0;
  let inFlight = false;
  let deferred = false;
  let unsubscribe: (() => void) | null = null;

  const schedule = (ms: number) => {
    if (stopped) return;
    if (timer !== null) env.clearTimeout(timer);
    timer = env.setTimeout(() => {
      timer = null;
      void tick();
    }, ms);
  };

  const tick = async () => {
    if (stopped || inFlight) return;
    if (env.hidden()) {
      deferred = true;
      return;
    }
    inFlight = true;
    const outcome = await load().catch((): PollOutcome<T> => ({ kind: "failed" }));
    inFlight = false;
    if (stopped) return;
    if (outcome.kind === "expired") {
      stop();
      options.onExpired?.();
      return;
    }
    if (outcome.kind === "ok") {
      failures = 0;
      options.onResult(outcome.value);
      schedule(interval);
      return;
    }
    failures += 1;
    schedule(backoff(failures, interval));
  };

  unsubscribe = env.onVisible(() => {
    if (deferred && !stopped) {
      deferred = false;
      void tick();
    }
  });

  function stop() {
    stopped = true;
    if (timer !== null) env.clearTimeout(timer);
    timer = null;
    unsubscribe?.();
    unsubscribe = null;
  }

  schedule(Math.max(0, options.firstDelayMs ?? 0));
  return stop;
}

/** The real timers and the document's visibility. */
export function browserPollEnv(): PollEnv {
  return {
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (handle) => window.clearTimeout(handle as number),
    now: () => Date.now(),
    hidden: () => document.visibilityState === "hidden",
    onVisible: (fn) => {
      const listener = () => {
        if (document.visibilityState === "visible") fn();
      };
      document.addEventListener("visibilitychange", listener);
      return () => document.removeEventListener("visibilitychange", listener);
    },
  };
}
