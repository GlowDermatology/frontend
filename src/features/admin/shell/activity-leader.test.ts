import { describe, expect, it, vi } from "vitest";

import {
  createLeaderElection,
  HEARTBEAT_MS,
  isActivityMessage,
  LEADER_KEY,
  LEASE_MS,
  readLease,
  type LeaderEnv,
} from "./activity-leader";

/** One storage and one clock shared by every tab, as in a browser; timers run by `advance`. */
function world() {
  const data = new Map<string, string>();
  let now = 1_000_000;
  const intervals = new Map<
    number,
    { every: number; next: number; fn: () => void; owner: number }
  >();
  let nextId = 1;
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
  const tab = (owner: number): LeaderEnv => ({
    storage,
    now: () => now,
    setInterval: (fn, every) => {
      const id = nextId++;
      intervals.set(id, { every, next: now + every, fn, owner });
      return id;
    },
    clearInterval: (handle) => void intervals.delete(handle as number),
  });
  return {
    data,
    tab,
    advance(ms: number) {
      const until = now + ms;
      for (;;) {
        const due = [...intervals.values()]
          .filter((i) => i.next <= until)
          .sort((a, b) => a.next - b.next)[0];
        if (!due) break;
        now = due.next;
        due.next += due.every;
        due.fn();
      }
      now = until;
    },
    /** A crashed tab: its heartbeat stops, the lease stays until it expires. */
    crash(owner: number) {
      for (const [id, i] of intervals) if (i.owner === owner) intervals.delete(id);
    },
  };
}

const tabOf = (w: ReturnType<typeof world>, owner: number) => {
  const onChange = vi.fn();
  const election = createLeaderElection({ env: w.tab(owner), id: `tab-${owner}`, onChange });
  return { election, onChange };
};

describe("leader election", () => {
  it("the first tab leads; the second follows", () => {
    const w = world();
    const a = tabOf(w, 1);
    const b = tabOf(w, 2);
    a.election.start();
    b.election.start();
    expect(a.election.isLeader()).toBe(true);
    expect(b.election.isLeader()).toBe(false);
    expect(a.onChange).toHaveBeenCalledWith(true);
    expect(b.onChange).not.toHaveBeenCalled();
    expect(readLease(w.tab(0).storage)?.id).toBe("tab-1");
  });

  it("the heartbeat renews the lease, so a follower never takes it from a live leader", () => {
    const w = world();
    const a = tabOf(w, 1);
    const b = tabOf(w, 2);
    a.election.start();
    b.election.start();
    w.advance(LEASE_MS * 4);
    expect(a.election.isLeader()).toBe(true);
    expect(b.election.isLeader()).toBe(false);
  });

  it("a crashed leader's lease runs out and a follower takes over within the lease plus a beat", () => {
    const w = world();
    const a = tabOf(w, 1);
    const b = tabOf(w, 2);
    a.election.start();
    b.election.start();
    w.crash(1);
    w.advance(LEASE_MS - 1);
    expect(b.election.isLeader()).toBe(false);
    w.advance(HEARTBEAT_MS);
    expect(b.election.isLeader()).toBe(true);
  });

  it("hands over at once on a storage event when the leader releases (pagehide)", () => {
    const w = world();
    const a = tabOf(w, 1);
    const b = tabOf(w, 2);
    a.election.start();
    b.election.start();
    a.election.release();
    expect(a.election.isLeader()).toBe(false);
    expect(w.data.has(LEADER_KEY)).toBe(false);
    b.election.onStorage(LEADER_KEY);
    expect(b.election.isLeader()).toBe(true);
  });

  it("ignores storage events of other keys", () => {
    const w = world();
    const a = tabOf(w, 1);
    a.election.start();
    a.election.release();
    a.election.onStorage("something_else");
    expect(a.election.isLeader()).toBe(false);
  });

  it("a hidden tab does not lead: it hands over, and takes the lease again when shown", () => {
    const w = world();
    const a = tabOf(w, 1);
    const b = tabOf(w, 2);
    a.election.start();
    b.election.start();
    a.election.setEligible(false);
    expect(a.election.isLeader()).toBe(false);
    b.election.onStorage(LEADER_KEY);
    expect(b.election.isLeader()).toBe(true);
    // The hidden tab stays out even if the lease is free.
    b.election.setEligible(false);
    a.election.onStorage(LEADER_KEY);
    expect(a.election.isLeader()).toBe(false);
    a.election.setEligible(true);
    expect(a.election.isLeader()).toBe(true);
  });

  it("a leader that finds another live lease steps down", () => {
    const w = world();
    const a = tabOf(w, 1);
    a.election.start();
    w.data.set(LEADER_KEY, JSON.stringify({ id: "tab-9", until: 1_000_000 + LEASE_MS }));
    a.election.onStorage(LEADER_KEY);
    expect(a.election.isLeader()).toBe(false);
    expect(a.onChange).toHaveBeenLastCalledWith(false);
  });

  it("stop() hands the lease over and clears the heartbeat", () => {
    const w = world();
    const a = tabOf(w, 1);
    a.election.start();
    a.election.stop();
    expect(w.data.has(LEADER_KEY)).toBe(false);
    w.advance(HEARTBEAT_MS * 3);
    expect(a.election.isLeader()).toBe(false);
  });

  it("survives a broken storage and a garbled lease", () => {
    const w = world();
    w.data.set(LEADER_KEY, "not json");
    const a = tabOf(w, 1);
    a.election.start();
    expect(a.election.isLeader()).toBe(true);
    const broken = createLeaderElection({
      id: "x",
      onChange: vi.fn(),
      env: {
        ...w.tab(3),
        storage: {
          getItem: () => {
            throw new Error("blocked");
          },
          setItem: () => {
            throw new Error("blocked");
          },
          removeItem: () => {
            throw new Error("blocked");
          },
        },
      },
    });
    broken.start();
    expect(broken.isLeader()).toBe(false);
  });
});

describe("isActivityMessage", () => {
  it("accepts the channel's message and nothing else", () => {
    expect(isActivityMessage({ type: "activity", from: "a", data: {} })).toBe(true);
    expect(isActivityMessage({ type: "other", from: "a" })).toBe(false);
    expect(isActivityMessage({ type: "activity" })).toBe(false);
    expect(isActivityMessage(null)).toBe(false);
  });
});
