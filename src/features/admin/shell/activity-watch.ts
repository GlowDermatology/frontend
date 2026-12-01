import type { Activity } from "@/domain/activity";
import type { Workspace } from "@/data/auth/next-param";

import {
  fetchActivity,
  INITIAL_ACTIVITY_STATE,
  parseActivity,
  planActivity,
  type ActivityState,
  type ActivityToastPlan,
} from "./activity-model";
import {
  CHANNEL_NAME,
  createLeaderElection,
  isActivityMessage,
  type LeaderElection,
} from "./activity-leader";
import { chimeIfEnabled, unlockAudioOnFirstGesture } from "./activity-sound";
import { offerLiveCount } from "./issue-watch";
import { browserPollEnv, POLL_INTERVAL_MS, startPoll } from "./poll-engine";

/**
 * The page-wide state of the live feed (client only): the sidebar counts and the «N new» counters
 * of the orders list and the appointments board. One poll for the whole panel, however many tabs
 * are open: the tab holding the leader lease polls `/admin/activity` every 30 s while it is
 * visible and shares every answer over a `BroadcastChannel`; the others only listen. Without
 * `BroadcastChannel` every tab polls for itself. The module outlives client navigations.
 */

export type ActivityKind = "orders" | "appointments";

export interface ActivitySnapshot {
  /** The feed's counts; `null` until the first answer (the islands show the server's). */
  counts: { orders: number | null; appointments: number | null };
  /** New since the page showed its list: reset by «Show». */
  pending: { orders: number; appointments: number };
}

const EMPTY: ActivitySnapshot = {
  counts: { orders: null, appointments: null },
  pending: { orders: 0, appointments: 0 },
};

let snapshot: ActivitySnapshot = EMPTY;
let state: ActivityState = INITIAL_ACTIVITY_STATE;
let lastResultAt: number | null = null;
const listeners = new Set<() => void>();

function publish(next: ActivitySnapshot) {
  if (
    next.counts.orders === snapshot.counts.orders &&
    next.counts.appointments === snapshot.counts.appointments &&
    next.pending.orders === snapshot.pending.orders &&
    next.pending.appointments === snapshot.pending.appointments
  ) {
    return;
  }
  snapshot = next;
  for (const listener of listeners) listener();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): ActivitySnapshot {
  return snapshot;
}

export function getServerSnapshot(): ActivitySnapshot {
  return EMPTY;
}

/**
 * A count the server rendered (a navigation, or the refresh after an action): newer than the last
 * answer's, so it is shown until the next one.
 */
export function offerServerCount(kind: ActivityKind, count: number | null) {
  const current = snapshot.counts[kind];
  if (count === null || current === null || count === current) return;
  publish({ ...snapshot, counts: { ...snapshot.counts, [kind]: count } });
}

/** «Show» was used (or the list was loaded fresh): nothing new any more. */
export function clearPending(kind: ActivityKind) {
  if (snapshot.pending[kind] === 0) return;
  publish({ ...snapshot, pending: { ...snapshot.pending, [kind]: 0 } });
}

export interface ActivityHandlers {
  workspace: Workspace;
  /** Shows the toasts of one answer (the island knows the language and the toaster). */
  onToasts: (plans: ActivityToastPlan[]) => void;
}

let handlers: ActivityHandlers | null = null;

/** Applies one answer: the counts, the counters, the toasts and the chime. */
export function ingest(activity: Activity, visible: boolean) {
  const plan = planActivity(state, activity, { orders: handlers?.workspace !== "specialist" });
  state = plan.state;
  lastResultAt = Date.now();
  publish({
    counts: { orders: activity.ordersProcessing, appointments: activity.appointmentsPending },
    pending: {
      orders: snapshot.pending.orders + plan.pending.orders,
      appointments: snapshot.pending.appointments + plan.pending.appointments,
    },
  });
  if (handlers?.workspace !== "specialist") offerLiveCount(activity.deliveryIssuesOpen);
  if (plan.toasts.length > 0) {
    handlers?.onToasts(plan.toasts);
    chimeIfEnabled(visible);
  }
}

let attached = 0;
let teardown: (() => void) | null = null;

const newTabId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

function start(): () => void {
  const env = browserPollEnv();
  const tabId = newTabId();
  // Without storage (blocked) or BroadcastChannel there is no way to agree on a leader: this tab polls.
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  const channel =
    storage && typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
  let stopPoll: (() => void) | null = null;
  let election: LeaderElection | null = null;
  const stopAudio = unlockAudioOnFirstGesture();

  const beginPolling = () => {
    if (stopPoll) return;
    const since = lastResultAt === null ? POLL_INTERVAL_MS : env.now() - lastResultAt;
    stopPoll = startPoll<Activity>({
      env,
      firstDelayMs: lastResultAt === null ? 0 : Math.max(0, POLL_INTERVAL_MS - since),
      load: () => fetchActivity(state.since),
      onResult: (activity) => {
        ingest(activity, document.visibilityState === "visible");
        channel?.postMessage({ type: "activity", from: tabId, data: activity });
      },
      onExpired: () => {
        stopPoll = null;
      },
    });
  };
  const endPolling = () => {
    stopPoll?.();
    stopPoll = null;
  };

  const cleanups: Array<() => void> = [stopAudio];
  if (channel && storage) {
    election = createLeaderElection({
      id: tabId,
      env: {
        storage,
        now: () => Date.now(),
        setInterval: (fn, ms) => window.setInterval(fn, ms),
        clearInterval: (handle) => window.clearInterval(handle as number),
      },
      onChange: (leader) => (leader ? beginPolling() : endPolling()),
    });
    const leaderElection = election;
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (!isActivityMessage(event.data) || event.data.from === tabId) return;
      const activity = parseActivity(event.data.data);
      if (activity) ingest(activity, document.visibilityState === "visible");
    };
    const onStorage = (event: StorageEvent) => leaderElection.onStorage(event.key);
    const onVisibility = () => leaderElection.setEligible(document.visibilityState === "visible");
    const onPageHide = () => leaderElection.release();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    cleanups.push(() => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      leaderElection.stop();
      channel.close();
    });
    leaderElection.setEligible(document.visibilityState === "visible");
    leaderElection.start();
  } else {
    beginPolling();
  }
  cleanups.push(endPolling);
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}

/**
 * Attaches the island that shows toasts (one per panel): the first attach starts the feed, the
 * last detach stops it. Returns the detach.
 */
export function attach(next: ActivityHandlers): () => void {
  attached += 1;
  handlers = next;
  teardown ??= start();
  return () => {
    attached -= 1;
    if (attached > 0) return;
    handlers = null;
    teardown?.();
    teardown = null;
  };
}
