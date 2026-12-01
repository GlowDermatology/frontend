"use client";

import { usePathname } from "next/navigation";

import { useCopy } from "@/lib/i18n/admin-context";

import { shellCopy } from "./copy";
import { useNotificationUnread } from "./notification-unread";

/**
 * The unseen-notifications dot on the sidebar's Notifications row. Carries `gd-nav-count`, so the
 * collapsed rail moves it onto the icon (CSS) and the link's tooltip reads its text.
 */
export function NotificationDot({
  staffId,
  activity,
}: {
  staffId: string | undefined;
  activity: string | null;
}) {
  const t = useCopy(shellCopy).user;
  const viewing = usePathname() === "/admin/notifications";
  const unread = useNotificationUnread(staffId, activity, viewing);
  if (!unread) return null;
  return (
    <span className="gd-nav-count size-2 shrink-0 rounded-full bg-danger-strong">
      <span className="sr-only">{t.unreadNotifications}</span>
    </span>
  );
}
