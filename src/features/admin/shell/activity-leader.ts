import type { StorageLike } from "@/lib/storage/local-store";

/**
 * One poller across the tabs of the panel: the tab holding the lease polls the activity feed and
 * shares each answer over a `BroadcastChannel`; the others only listen. The lease is a
 * `localStorage` record `{id, until}` renewed by a heartbeat; a tab that closes (or hides) hands
 * it over, and a crashed leader's lease simply runs out.
 *
 * Pure: the storage, the clock and the heartbeat timer are injected.
 */

export const LEADER_KEY = "gd_admin_activity_leader";
export const CHANNEL_NAME = "gd-admin-activity";
export const HEARTBEAT_MS = 10_000;
export const LEASE_MS = 25_000;

export interface LeaderEnv {
  storage: Pick<StorageLike, "getItem" | "setItem" | "removeItem">;
  now: () => number;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
}

export interface Lease {
  id: string;
  until: number;
}

export function readLease(storage: LeaderEnv["storage"]): Lease | null {
  try {
    const raw = storage.getItem(LEADER_KEY);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { id, until } = value as { id?: unknown; until?: unknown };
    return typeof id === "string" && typeof until === "number" ? { id, until } : null;
  } catch {
    return null;
  }
}

export interface LeaderElection {
  /** Starts the heartbeat and tries to take the lease. */
  start: () => void;
  /** Stops the heartbeat and hands the lease over. */
  stop: () => void;
  /** Only a visible tab may lead: a tab that hides hands over, one that shows tries to take over. */
  setEligible: (eligible: boolean) => void;
  /** Call on a `storage` event (`key` of the event, `null` when storage was cleared). */
  onStorage: (key: string | null) => void;
  /** `pagehide`: hand the lease over now (the page may never run `stop()`). */
  release: () => void;
  isLeader: () => boolean;
}

export function createLeaderElection(options: {
  env: LeaderEnv;
  /** This tab's identity (unique per tab). */
  id: string;
  onChange: (leader: boolean) => void;
}): LeaderElection {
  const { env, id } = options;
  let leader = false;
  let eligible = true;
  let timer: unknown = null;

  const set = (next: boolean) => {
    if (next === leader) return;
    leader = next;
    options.onChange(next);
  };

  /** Takes the lease when it is free, expired or ours; false when another live tab holds it. */
  const claim = (): boolean => {
    const current = readLease(env.storage);
    if (current && current.id !== id && current.until > env.now()) return false;
    try {
      env.storage.setItem(LEADER_KEY, JSON.stringify({ id, until: env.now() + LEASE_MS }));
    } catch {
      return false;
    }
    // Two tabs may write at once: the one whose record survived leads.
    return readLease(env.storage)?.id === id;
  };

  const drop = () => {
    if (readLease(env.storage)?.id === id) {
      try {
        env.storage.removeItem(LEADER_KEY);
      } catch {
        // The lease then runs out by itself.
      }
    }
  };

  const evaluate = () => {
    if (!eligible) {
      if (leader) drop();
      set(false);
      return;
    }
    set(claim());
  };

  return {
    start() {
      if (timer === null) timer = env.setInterval(evaluate, HEARTBEAT_MS);
      evaluate();
    },
    stop() {
      if (timer !== null) env.clearInterval(timer);
      timer = null;
      if (leader) drop();
      set(false);
    },
    setEligible(next) {
      eligible = next;
      if (timer !== null) evaluate();
    },
    onStorage(key) {
      if (timer !== null && (key === null || key === LEADER_KEY)) evaluate();
    },
    release() {
      if (leader) drop();
      set(false);
    },
    isLeader: () => leader,
  };
}

/** A message on the channel: one activity answer, shared with the tabs that do not poll. */
export interface ActivityMessage {
  type: "activity";
  from: string;
  data: unknown;
}

export const isActivityMessage = (value: unknown): value is ActivityMessage =>
  typeof value === "object" &&
  value !== null &&
  (value as { type?: unknown }).type === "activity" &&
  typeof (value as { from?: unknown }).from === "string";
