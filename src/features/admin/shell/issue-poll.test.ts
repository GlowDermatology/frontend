import { describe, expect, it, vi } from "vitest";

import { ALERTS_PATH, fetchIssueAlerts, parseAlerts } from "./issue-poll";

describe("fetchIssueAlerts", () => {
  const json = (body: unknown, init: ResponseInit = {}) =>
    new Response(JSON.stringify(body), {
      headers: { "content-type": "application/json" },
      ...init,
    });

  it("reads the route's JSON with the session cookie, uncached", async () => {
    const fetchImpl = vi.fn(async () =>
      json({
        open: 3,
        urgent: [
          {
            id: 5,
            orderId: 10240,
            kind: "incident",
            code: "staff_report",
            openedAt: "2026-11-15T10:00:00+05:00",
          },
          { id: 6, orderId: 10241, kind: "brand_new", code: "x", openedAt: "" },
          "junk",
        ],
      }),
    );
    expect(await fetchIssueAlerts(fetchImpl as unknown as typeof fetch)).toEqual({
      kind: "ok",
      value: {
        open: 3,
        urgent: [
          {
            id: 5,
            orderId: 10240,
            kind: "incident",
            code: "staff_report",
            openedAt: "2026-11-15T10:00:00+05:00",
          },
        ],
      },
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      ALERTS_PATH,
      expect.objectContaining({ credentials: "same-origin", cache: "no-store" }),
    );
  });

  it("stops on a 401 or the login page a redirect chain ends on", async () => {
    expect(await fetchIssueAlerts((async () => json({}, { status: 401 })) as never)).toEqual({
      kind: "expired",
    });
    const login = new Response("<html></html>", { headers: { "content-type": "text/html" } });
    expect(await fetchIssueAlerts((async () => login) as never)).toEqual({ kind: "expired" });
  });

  it("reports a failure for a 502, a network error or an unexpected body", async () => {
    expect(await fetchIssueAlerts((async () => json({}, { status: 502 })) as never)).toEqual({
      kind: "failed",
    });
    expect(
      await fetchIssueAlerts((async () => {
        throw new TypeError("offline");
      }) as never),
    ).toEqual({ kind: "failed" });
    expect(await fetchIssueAlerts((async () => json({ open: "3" })) as never)).toEqual({
      kind: "failed",
    });
    expect(parseAlerts({ open: -1, urgent: [] })).toBeNull();
    expect(parseAlerts({ open: 1, urgent: {} })).toBeNull();
    expect(parseAlerts(null)).toBeNull();
  });
});
