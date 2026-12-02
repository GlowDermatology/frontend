import type { NextRequest } from "next/server";

import { searchAdmin } from "@/data/admin-search";
import { SEARCH_MAX_LENGTH } from "@/domain/admin-search";
import { liveCopy } from "@/features/admin/shell/live-copy";
import { copyFor } from "@/lib/i18n/admin-locale";

/**
 * The command palette's search: `?q=` (2–64 characters) → `{orders, customers, products,
 * specialists}`, at most five of each. A GET route handler rather than a Server Action, so a fast
 * typist's requests can be aborted and never queue behind the admin's own saves. Session-checked
 * like `delivery-issues/alerts`: 401 without a session, 403 for a specialist, 429 when the API
 * throttled the search, 502 when it failed; a term too short to search answers nothing. Never cached.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, SEARCH_MAX_LENGTH * 2);
  const outcome = await searchAdmin(q, request.signal);
  const headers = { "Cache-Control": "no-store" };
  if (outcome.ok) return Response.json(outcome.results, { headers });
  const t = (await copyFor(liveCopy)).palette;
  const code =
    outcome.status === 401
      ? "not_authenticated"
      : outcome.status === 403
        ? "forbidden"
        : outcome.status === 429
          ? "throttled"
          : "bad_gateway";
  return Response.json(
    { code, message: t.failed, errors: [] },
    { status: outcome.status, headers },
  );
}
