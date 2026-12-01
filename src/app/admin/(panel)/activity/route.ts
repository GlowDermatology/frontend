import type { NextRequest } from "next/server";

import { getActivity } from "@/data/admin-activity";
import { liveCopy } from "@/features/admin/shell/live-copy";
import { copyFor } from "@/lib/i18n/admin-locale";

/**
 * The shell's live feed (30 s while a tab is visible): `{ordersProcessing, appointmentsPending,
 * deliveryIssuesOpen, latestOrder, latestAppointment, newOrders, newAppointments, generatedAt}`,
 * with `?since=<iso>` for what is new. A GET route handler rather than a Server Action, like
 * `delivery-issues/alerts`: it never queues behind the admin's own actions, and the proxy renews a
 * lapsing session on the way. 401 without a session (the poll stops), 502 when the API failed (the
 * poll backs off). A specialist gets their own appointments only (the API scopes them). Never cached.
 */
export async function GET(request: NextRequest) {
  const since = request.nextUrl.searchParams.get("since") ?? "";
  const result = await getActivity(Number.isNaN(Date.parse(since)) ? undefined : since);
  const headers = { "Cache-Control": "no-store" };
  if (result.ok) return Response.json(result.activity, { headers });
  const t = (await copyFor(liveCopy)).activity;
  return Response.json(
    result.status === 401
      ? { code: "not_authenticated", message: t.notAuthenticated, errors: [] }
      : { code: "bad_gateway", message: t.badGateway, errors: [] },
    { status: result.status, headers },
  );
}
