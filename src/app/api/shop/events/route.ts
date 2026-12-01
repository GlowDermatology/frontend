import { NextResponse, type NextRequest } from "next/server";

import { isApiError } from "@/data/api/errors";
import { customerFetchFrom } from "@/data/api/customer/client";
import { isAccessLive } from "@/data/auth/jwt";
import { isSameOriginRequest } from "@/data/auth/same-origin";
import { customerCookieNames } from "@/data/customer-auth/cookie-names";
import { isValidDeviceId } from "@/data/customer-auth/cookies";
import { MAX_BODY_BYTES, parseBatch, type EventBatch } from "@/lib/analytics/events";
import { serverEnv } from "@/lib/env.server";
import { parseAllowedOrigins } from "@/lib/origins";

/**
 * `POST /api/shop/events` `{ session_id, events: [1..20] }`: the storefront's first-party analytics
 * beacon (`src/lib/analytics/track.ts`). Same-origin only; the body is capped at 16 KB and
 * re-validated (`parseBatch`), then forwarded server to server to `POST api/v1/events/` with the
 * visitor's IP and user agent and, when the visitor is signed in, their access token (so the
 * events belong to the customer). The answer is 202 whatever the backend says (a lost analytics
 * batch is not the visitor's problem; failures are logged), 403 cross-origin, 400 for a bad body,
 * 413 for a large one. In mock mode the batch is accepted and discarded.
 */

const NO_STORE = { "Cache-Control": "no-store" } as const;

function reply(status: number, code: string, message: string) {
  return NextResponse.json({ code, message, errors: [] }, { status, headers: NO_STORE });
}

function accepted() {
  return new NextResponse(null, { status: 202, headers: NO_STORE });
}

async function forward(request: NextRequest, batch: EventBatch) {
  const names = customerCookieNames(serverEnv.cookieSecure());
  const access = request.cookies.get(names.access)?.value;
  const deviceId = request.cookies.get(names.deviceId)?.value;
  const device = isValidDeviceId(deviceId) ? { id: deviceId } : undefined;
  const call = (accessToken: string | undefined) =>
    customerFetchFrom("/api/v1/events/", {
      method: "POST",
      locale: "uz",
      requestHeaders: request.headers,
      device,
      accessToken,
      body: batch,
      timeoutMs: 4_000,
    });
  const token = access && isAccessLive(access, Date.now()) ? access : undefined;
  try {
    await call(token);
  } catch (error) {
    if (token && isApiError(error) && error.status === 401) {
      // A revoked session: the events still count, anonymously.
      await call(undefined);
      return;
    }
    throw error;
  }
}

export async function POST(request: NextRequest) {
  const sameOrigin = isSameOriginRequest({
    secFetchSite: request.headers.get("sec-fetch-site"),
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    requestHost: request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
    allowedOrigins: parseAllowedOrigins(process.env.GLOWDERMA_ALLOWED_ORIGINS),
  });
  if (!sameOrigin) return reply(403, "forbidden", "Cross-site request.");

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return reply(413, "payload_too_large", "Body too large.");
  let text: string;
  try {
    text = await request.text();
  } catch {
    return reply(400, "validation_error", "Invalid body.");
  }
  if (text.length > MAX_BODY_BYTES) return reply(413, "payload_too_large", "Body too large.");

  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Malformed JSON: answered below.
  }
  const batch = parseBatch(body);
  if (!batch) return reply(400, "validation_error", "Invalid events.");

  if (serverEnv.dataSource() === "mock") return accepted();
  try {
    await forward(request, batch);
  } catch (error) {
    console.error("[shop] analytics batch not delivered", isApiError(error) ? error.code : error);
  }
  return accepted();
}
