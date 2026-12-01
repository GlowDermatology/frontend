import { isUuid, type EventProps } from "./events";
import { createTracker, type Tracker, type TrackerEnv } from "./tracker";

/**
 * Analytics seam: `track("add_to_cart", { product_id: 4, quantity: 2 })`. First-party only: events
 * are queued in the browser and posted in small batches to this site's `/api/shop/events`, which
 * forwards them to the API. Nothing is sent when the visitor asked not to be tracked (Do Not
 * Track, Global Privacy Control), on the server, or for a name or prop the collector would refuse.
 * Props are flat and carry no personal data; the path is `location.pathname` (never the query).
 */
export type TrackProps = EventProps;

export const EVENTS_PATH = "/api/shop/events";
const SESSION_KEY = "gd_analytics_session";

let memorySession: string | null = null;

/** The anonymous per-visit id: `sessionStorage` (one per tab visit), memory when it is blocked. */
function browserSessionId(): string {
  try {
    const stored = window.sessionStorage.getItem(SESSION_KEY);
    if (isUuid(stored)) return stored;
    const fresh = crypto.randomUUID();
    window.sessionStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    memorySession ??= crypto.randomUUID();
    return memorySession;
  }
}

/** Do Not Track (`"1"`, or `"yes"` in older browsers) or Global Privacy Control. */
export function visitorOptedOut(nav: {
  doNotTrack?: string | null;
  globalPrivacyControl?: boolean;
}): boolean {
  return nav.doNotTrack === "1" || nav.doNotTrack === "yes" || nav.globalPrivacyControl === true;
}

function browserEnv(): TrackerEnv {
  return {
    now: () => Date.now(),
    path: () => window.location.pathname,
    sessionId: browserSessionId,
    optedOut: () => visitorOptedOut(navigator as Parameters<typeof visitorOptedOut>[0]),
    send: (batch, final) => {
      const body = JSON.stringify(batch);
      if (final && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(EVENTS_PATH, blob)) return true;
      }
      return fetch(EVENTS_PATH, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
        credentials: "same-origin",
      }).then(
        (response) => response.ok,
        () => false,
      );
    },
    setTimer: (callback, ms) => window.setTimeout(callback, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  };
}

let tracker: Tracker | null = null;

function instance(): Tracker {
  if (tracker) return tracker;
  const created = createTracker(browserEnv());
  tracker = created;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") created.flush(true);
  });
  window.addEventListener("pagehide", () => created.flush(true));
  return created;
}

export function track(name: string, props?: TrackProps): void {
  if (typeof window === "undefined") return;
  try {
    instance().track(name, props);
  } catch {
    // Analytics never breaks the page.
  }
}

const once = new Set<string>();

/** `track`, but at most once per `key` while this page stays open (a poll that sees "paid" twice). */
export function trackOnce(key: string, name: string, props?: TrackProps): void {
  if (once.has(key)) return;
  once.add(key);
  track(name, props);
}
