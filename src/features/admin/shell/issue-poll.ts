import type { IssueAlert, IssueAlerts } from "@/domain/delivery-issue";
import { DELIVERY_ISSUE_KINDS } from "@/domain/order";

import { isLoginPage } from "../shared/export-download";
import type { PollOutcome } from "./poll-engine";

/**
 * The shell's 30 s poll of `/admin/delivery-issues/alerts` (Yandex Delivery plan §4): the request
 * and the checks of its answer. The loop itself (interval, backoff, hidden tab, ended session) is
 * the generic `poll-engine.ts`.
 */

export const ALERTS_PATH = "/admin/delivery-issues/alerts";

const isKind = (value: unknown): value is IssueAlert["kind"] =>
  DELIVERY_ISSUE_KINDS.some((kind) => kind === value);

/** The route's JSON, checked field by field (a stray answer never reaches the UI). */
export function parseAlerts(body: unknown): IssueAlerts | null {
  if (typeof body !== "object" || body === null) return null;
  const { open, urgent } = body as { open?: unknown; urgent?: unknown };
  if (typeof open !== "number" || !Number.isFinite(open) || open < 0) return null;
  if (!Array.isArray(urgent)) return null;
  const alerts: IssueAlert[] = [];
  for (const row of urgent as unknown[]) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    if (
      typeof r.id !== "number" ||
      typeof r.orderId !== "number" ||
      !isKind(r.kind) ||
      typeof r.code !== "string" ||
      typeof r.openedAt !== "string"
    ) {
      continue;
    }
    alerts.push({ id: r.id, orderId: r.orderId, kind: r.kind, code: r.code, openedAt: r.openedAt });
  }
  return { open: Math.floor(open), urgent: alerts };
}

export async function fetchIssueAlerts(
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<PollOutcome<IssueAlerts>> {
  let response: Response;
  try {
    response = await fetchImpl(ALERTS_PATH, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
  } catch {
    return { kind: "failed" };
  }
  if (response.status === 401 || (response.ok && isLoginPage(response))) return { kind: "expired" };
  if (!response.ok) return { kind: "failed" };
  try {
    const alerts = parseAlerts(await response.json());
    return alerts ? { kind: "ok", value: alerts } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}
