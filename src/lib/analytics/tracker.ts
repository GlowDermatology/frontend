import { MAX_BATCH, buildEvent, type AnalyticsEvent, type EventBatch } from "./events";

/**
 * The browser-side event queue, with every browser dependency injected so it is a plain object in
 * tests. `track()` (`track.ts`) wires it to `window`, `navigator` and `sessionStorage`.
 */

export const FLUSH_INTERVAL_MS = 5_000;
export const FLUSH_AT = 10;
/** Events kept while the network is unreachable; older ones are dropped first. */
export const QUEUE_LIMIT = 100;

export interface TrackerEnv {
  /** Epoch ms. */
  now: () => number;
  /** `location.pathname`. */
  path: () => string;
  /** Anonymous per-visit uuid. */
  sessionId: () => string;
  /** Do Not Track / Global Privacy Control. */
  optedOut: () => boolean;
  /** Sends a batch; `final` is a page-hide flush (beacon). Resolves `false` when it did not go. */
  send: (batch: EventBatch, final: boolean) => boolean | Promise<boolean>;
  setTimer: (callback: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

export interface Tracker {
  track: (name: string, props?: unknown) => void;
  /** Sends everything queued now (the page is going away when `final`). */
  flush: (final?: boolean) => void;
  size: () => number;
}

export function createTracker(env: TrackerEnv): Tracker {
  let queue: AnalyticsEvent[] = [];
  let timer: unknown = null;

  const stopTimer = () => {
    if (timer !== null) env.clearTimer(timer);
    timer = null;
  };

  const requeue = (events: AnalyticsEvent[]) => {
    queue = [...events, ...queue].slice(-QUEUE_LIMIT);
    // A failed send is retried after a longer pause, not in a tight loop.
    if (timer === null) timer = env.setTimer(() => flush(), FLUSH_INTERVAL_MS * 3);
  };

  function flush(final = false) {
    stopTimer();
    if (queue.length === 0) return;
    if (env.optedOut()) {
      queue = [];
      return;
    }
    const sessionId = env.sessionId();
    while (queue.length > 0) {
      const events = queue.splice(0, MAX_BATCH);
      const batch: EventBatch = { session_id: sessionId, events };
      void Promise.resolve(env.send(batch, final)).then(
        (ok) => {
          if (!ok && !final) requeue(events);
        },
        () => {
          if (!final) requeue(events);
        },
      );
    }
  }

  const track = (name: string, props?: unknown) => {
    if (env.optedOut()) return;
    const event = buildEvent(name, props, env.path(), env.now());
    if (!event) return;
    queue.push(event);
    if (queue.length > QUEUE_LIMIT) queue = queue.slice(-QUEUE_LIMIT);
    if (queue.length >= FLUSH_AT) {
      flush();
      return;
    }
    if (timer === null) timer = env.setTimer(() => flush(), FLUSH_INTERVAL_MS);
  };

  return { track, flush, size: () => queue.length };
}
