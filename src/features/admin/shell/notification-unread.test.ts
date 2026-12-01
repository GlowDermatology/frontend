import { describe, expect, it } from "vitest";

import { isNotificationUnread, notificationSeenKey } from "./notification-unread";

const base = { storageKey: "k", activity: "a2", seen: "a1", viewing: false };

describe("notification unread dot", () => {
  it("keys the seen marker per staff member", () => {
    expect(notificationSeenKey("7")).toBe("gd-admin-notification-activity:7");
    expect(notificationSeenKey(undefined)).toBeNull();
  });

  it("is unread only when the marker changed since it was last seen", () => {
    expect(isNotificationUnread(base)).toBe(true);
    expect(isNotificationUnread({ ...base, seen: "a2" })).toBe(false);
    expect(isNotificationUnread({ ...base, seen: "" })).toBe(true);
  });

  it("shows nothing before storage is read, without activity or a key, or while viewing", () => {
    expect(isNotificationUnread({ ...base, seen: undefined })).toBe(false);
    expect(isNotificationUnread({ ...base, activity: null })).toBe(false);
    expect(isNotificationUnread({ ...base, storageKey: null })).toBe(false);
    expect(isNotificationUnread({ ...base, viewing: true })).toBe(false);
  });
});
