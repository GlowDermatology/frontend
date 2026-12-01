/**
 * The analytics wire format shared by the browser queue (`track.ts`) and the same-origin route
 * handler (`/api/shop/events`). Pure, so both sides and the tests use one set of rules. They mirror
 * the collector's (customer API §2.17); the client applies them first so a dropped event never
 * leaves the page, and the route applies them again because its body is attacker-controlled.
 */

export const EVENT_NAMES = [
  "page_view",
  "search",
  "search_suggestion_click",
  "filter_apply",
  "product_view",
  "add_to_cart",
  "remove_from_cart",
  "wishlist_add",
  "wishlist_remove",
  "share",
  "checkout_start",
  "purchase",
  "booking_start",
  "booking_confirmed",
  "booking_rescheduled",
  "reorder",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export type PropValue = string | number | boolean | null;
export type EventProps = Record<string, PropValue>;

export interface AnalyticsEvent {
  name: EventName;
  /** ISO 8601. */
  occurred_at: string;
  /** `location.pathname`: never a query string. */
  path: string;
  product_id?: number;
  props?: EventProps;
}

export interface EventBatch {
  session_id: string;
  events: AnalyticsEvent[];
}

export const MAX_BATCH = 20;
export const MAX_PROPS = 20;
export const MAX_STRING = 200;
export const MAX_PATH = 300;
/** The route refuses bodies above this (a full batch is a few KB). */
export const MAX_BODY_BYTES = 16 * 1024;

const PROP_KEY = /^[a-z_]{1,40}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_LIKE = /@.*\./;
const PHONE_NOISE = /[\s+\-()[\]]/g;

export function isEventName(value: unknown): value is EventName {
  return typeof value === "string" && (EVENT_NAMES as readonly string[]).includes(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Seven or more digits once spaces, `+`, `-` and brackets are removed, or an e-mail address. */
export function looksPersonal(value: string): boolean {
  if (EMAIL_LIKE.test(value)) return true;
  return /\d{7,}/.test(value.replace(PHONE_NOISE, ""));
}

/**
 * The props the collector would accept: a flat object, at most 20 keys named `[a-z_]{1,40}`,
 * strings up to 200 characters, finite numbers, booleans and null. Invalid keys and values are
 * dropped one by one. `null` when a string value looks like a phone number or e-mail address
 * (the collector drops the whole event, so the caller does too).
 */
export function sanitizeProps(input: unknown): EventProps | null {
  const out: EventProps = {};
  if (typeof input !== "object" || input === null || Array.isArray(input)) return out;
  let count = 0;
  for (const [key, value] of Object.entries(input)) {
    if (count >= MAX_PROPS) break;
    if (!PROP_KEY.test(key)) continue;
    if (typeof value === "string") {
      if (value.length > MAX_STRING) continue;
      if (looksPersonal(value)) return null;
      out[key] = value;
    } else if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === "boolean" || value === null) {
      out[key] = value;
    } else {
      continue;
    }
    count += 1;
  }
  return out;
}

/** A path as the collector wants it: starts with `/`, at most 300 characters, no query or hash. */
export function cleanPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.split(/[?#]/, 1)[0] ?? "";
  if (!path.startsWith("/") || path.length > MAX_PATH || looksPersonal(path)) return null;
  return path;
}

function positiveInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value < 2 ** 53
    ? value
    : null;
}

/**
 * Builds one wire event, or `null` when it must not be sent. A numeric `product_id` prop moves to
 * the top-level field the collector indexes.
 */
export function buildEvent(
  name: string,
  props: unknown,
  path: string,
  now: number,
): AnalyticsEvent | null {
  if (!isEventName(name)) return null;
  const cleanedPath = cleanPath(path);
  if (!cleanedPath) return null;
  const clean = sanitizeProps(props);
  if (!clean) return null;
  const productId = positiveInt(clean.product_id);
  delete clean.product_id;
  const event: AnalyticsEvent = {
    name,
    occurred_at: new Date(now).toISOString(),
    path: cleanedPath,
  };
  if (productId !== null) event.product_id = productId;
  if (Object.keys(clean).length > 0) event.props = clean;
  return event;
}

/**
 * Validates a request body for the route: `session_id` a uuid, 1..20 events with a known name and
 * a clean path, props re-sanitised. Unknown names and personal data are filtered out rather than
 * failing the whole batch; `null` means the body is malformed (400).
 */
export function parseBatch(body: unknown): EventBatch | null {
  if (typeof body !== "object" || body === null) return null;
  const row = body as Record<string, unknown>;
  if (!isUuid(row.session_id)) return null;
  if (!Array.isArray(row.events) || row.events.length < 1 || row.events.length > MAX_BATCH) {
    return null;
  }
  const events: AnalyticsEvent[] = [];
  for (const item of row.events) {
    if (typeof item !== "object" || item === null) return null;
    const event = item as Record<string, unknown>;
    if (!isEventName(event.name)) continue;
    const path = cleanPath(event.path);
    if (!path) continue;
    const props = sanitizeProps(event.props);
    if (!props) continue;
    const parsed: AnalyticsEvent = {
      name: event.name,
      occurred_at:
        typeof event.occurred_at === "string" && !Number.isNaN(Date.parse(event.occurred_at))
          ? new Date(event.occurred_at).toISOString()
          : new Date().toISOString(),
      path,
    };
    const productId = positiveInt(event.product_id);
    if (productId !== null) parsed.product_id = productId;
    if (Object.keys(props).length > 0) parsed.props = props;
    events.push(parsed);
  }
  if (events.length === 0) return null;
  return { session_id: row.session_id, events };
}
