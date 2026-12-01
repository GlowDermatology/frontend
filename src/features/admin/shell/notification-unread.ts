import { useEffect, useState } from "react";

/** The `localStorage` key holding the last notification activity this staff member has seen. */
export function notificationSeenKey(staffId: string | undefined): string | null {
  return staffId ? `gd-admin-notification-activity:${staffId}` : null;
}

/**
 * Whether the activity marker is newer than the one the staff member last saw. `seen` is
 * `undefined` until storage has been read (no dot before then, so the server HTML and the first
 * client render agree).
 */
export function isNotificationUnread({
  storageKey,
  activity,
  seen,
  viewing,
}: {
  storageKey: string | null;
  activity: string | null | undefined;
  seen: string | undefined;
  viewing: boolean;
}): boolean {
  return Boolean(storageKey && activity && seen !== undefined && seen !== activity && !viewing);
}

/**
 * Tracks unseen notification activity: opening the notifications page stores the current marker
 * as seen; any other tab's change is picked up through the `storage` event. Storage can be
 * blocked, in which case nothing is ever unread.
 */
export function useNotificationUnread(
  staffId: string | undefined,
  activity: string | null | undefined,
  viewing: boolean,
): boolean {
  const storageKey = notificationSeenKey(staffId);
  const [seen, setSeen] = useState<string>();
  useEffect(() => {
    if (!storageKey || !activity) return;
    const sync = () => {
      try {
        setSeen(localStorage.getItem(storageKey) ?? "");
      } catch {
        // Storage can be blocked. The dot is simply not shown.
      }
    };
    try {
      if (viewing) localStorage.setItem(storageKey, activity);
    } catch {
      // Storage is optional.
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storageKey, activity, viewing]);
  return isNotificationUnread({ storageKey, activity, seen, viewing });
}
