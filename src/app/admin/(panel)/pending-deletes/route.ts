import { NextResponse, type NextRequest } from "next/server";

import { cookieNames } from "@/data/auth/cookie-names";
import { csrfMatches } from "@/data/auth/csrf";
import { isSameOriginRequest } from "@/data/auth/same-origin";
import {
  deletePendingAttribute,
  deletePendingBanner,
  deletePendingCategory,
  deletePendingCustomerTag,
} from "@/data/pending-deletes";
import { parseBeaconBody } from "@/features/admin/shared/pending-delete";
import { serverEnv } from "@/lib/env.server";
import { parseAllowedOrigins } from "@/lib/origins";

/**
 * `POST /admin/pending-deletes`: the deletes of banners and categories whose undo window was
 * still open when the tab closed (the `pagehide` beacon of `usePendingDelete`). A beacon cannot
 * set headers, so the double-submit token travels in the body. Same defences as `POST
 * /admin/auth/logout`, all required: the request is same-origin (fetch metadata, Origin and
 * Referer), the body's token matches the `gd_csrf` cookie, and each delete re-verifies the staff
 * session and the token (`guardAction`). The answer is empty: the page is already gone. A refusal
 * (a category that still has products, a lapsed session) leaves the row where it is.
 */

const NO_STORE = { "Cache-Control": "no-store" } as const;

const reply = (status: number) => new NextResponse(null, { status, headers: NO_STORE });

export async function POST(request: NextRequest) {
  const sameOrigin = isSameOriginRequest({
    secFetchSite: request.headers.get("sec-fetch-site"),
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    requestHost: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
    allowedOrigins: parseAllowedOrigins(process.env.GLOWDERMA_ALLOWED_ORIGINS),
  });
  if (!sameOrigin) return reply(403);

  const body = parseBeaconBody(await request.text());
  if (!body) return reply(400);

  const names = cookieNames(serverEnv.cookieSecure());
  if (!csrfMatches(request.cookies.get(names.csrf)?.value, body.csrf)) return reply(403);

  for (const item of body.items) {
    if (item.kind === "banner") await deletePendingBanner(item.id, body.csrf);
    else if (item.kind === "category") await deletePendingCategory(item.id, body.csrf);
    else if (item.kind === "customer-tag") await deletePendingCustomerTag(item.id, body.csrf);
    else await deletePendingAttribute(item.kind, item.id, body.csrf);
  }
  return reply(204);
}
