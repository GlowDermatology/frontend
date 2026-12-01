import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_BATCH, type EventBatch } from "./events";
import { visitorOptedOut } from "./track";
import { FLUSH_AT, FLUSH_INTERVAL_MS, createTracker, type TrackerEnv } from "./tracker";

function setup(overrides: Partial<TrackerEnv> = {}) {
  const sent: Array<{ batch: EventBatch; final: boolean }> = [];
  const env: TrackerEnv = {
    now: () => Date.now(),
    path: () => "/katalog",
    sessionId: () => "123e4567-e89b-42d3-a456-426614174000",
    optedOut: () => false,
    send: (batch, final) => {
      sent.push({ batch, final });
      return true;
    },
    setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    ...overrides,
  };
  return { tracker: createTracker(env), sent };
}

describe("the event queue", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("flushes five seconds after the first event", () => {
    const { tracker, sent } = setup();
    tracker.track("page_view");
    vi.advanceTimersByTime(FLUSH_INTERVAL_MS - 1);
    expect(sent).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.batch.events).toHaveLength(1);
    expect(sent[0]?.final).toBe(false);
    expect(tracker.size()).toBe(0);
  });

  it("flushes at ten events without waiting", () => {
    const { tracker, sent } = setup();
    for (let index = 0; index < FLUSH_AT; index += 1) tracker.track("page_view");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.batch.events).toHaveLength(FLUSH_AT);
  });

  it("sends the rest on a final flush (page hide)", () => {
    const { tracker, sent } = setup();
    tracker.track("search", { query: "krem" });
    tracker.flush(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.final).toBe(true);
    expect(sent[0]?.batch.events[0]?.props).toEqual({ query: "krem" });
  });

  it("never sends more than 20 events in a batch, even after a failed send", async () => {
    let ok = false;
    const sizes: number[] = [];
    const { tracker } = setup({
      send: (batch) => {
        sizes.push(batch.events.length);
        return Promise.resolve(ok);
      },
    });
    for (let index = 0; index < FLUSH_AT; index += 1) tracker.track("page_view");
    await vi.advanceTimersByTimeAsync(0);
    expect(tracker.size()).toBe(FLUSH_AT);
    ok = true;
    for (let index = 0; index < FLUSH_AT - 1; index += 1) tracker.track("page_view");
    tracker.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes.every((size) => size <= MAX_BATCH)).toBe(true);
    expect(tracker.size()).toBe(0);
  });

  it("sends nothing and keeps nothing when the visitor opted out", () => {
    const { tracker, sent } = setup({ optedOut: () => true });
    tracker.track("page_view");
    vi.advanceTimersByTime(FLUSH_INTERVAL_MS * 2);
    expect(sent).toHaveLength(0);
    expect(tracker.size()).toBe(0);
  });

  it("drops invalid events and personal data before queueing", () => {
    const { tracker } = setup();
    tracker.track("not_a_name");
    tracker.track("search", { query: "+998901234567" });
    expect(tracker.size()).toBe(0);
  });

  it("puts a failed batch back for a later flush", async () => {
    let ok = false;
    const sent: EventBatch[] = [];
    const { tracker } = setup({
      send: (batch) => {
        sent.push(batch);
        return Promise.resolve(ok);
      },
    });
    tracker.track("page_view");
    tracker.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(tracker.size()).toBe(1);
    ok = true;
    await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 3);
    expect(sent).toHaveLength(2);
    expect(tracker.size()).toBe(0);
  });
});

describe("visitorOptedOut", () => {
  it("honours Do Not Track and Global Privacy Control", () => {
    expect(visitorOptedOut({ doNotTrack: "1" })).toBe(true);
    expect(visitorOptedOut({ doNotTrack: "yes" })).toBe(true);
    expect(visitorOptedOut({ globalPrivacyControl: true })).toBe(true);
    expect(visitorOptedOut({ doNotTrack: "0" })).toBe(false);
    expect(visitorOptedOut({ doNotTrack: null })).toBe(false);
  });
});
