import { SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH } from "@/domain/admin-search";

/**
 * What the palette's input means, decided on the client before the server answers.
 *
 * - `>` shows actions only; `o:` `c:` `p:` `s:` restrict the results to orders, customers,
 *   products or specialists (the rest of the text is the search term);
 * - `#10248` or `10248` (up to 7 digits) is an order number: «Open order #10248» comes first;
 * - `+998 90 123 45 67` or any 7+ digits is a phone number: «Search customers by phone».
 *   Exactly 7 digits are both (the server reads them as an order number first, like this does).
 */

export type PaletteScope = "all" | "orders" | "customers" | "products" | "specialists" | "actions";

export interface ParsedQuery {
  /** The text after the prefix, trimmed. */
  term: string;
  scope: PaletteScope;
  /** An order number to open, when the term is one. */
  orderId: number | null;
  /** The phone's digits (national or international, no spaces), when the term is one. */
  phone: string | null;
  /** What to ask the server (`admin/search/`), or `null` when it should not be asked. */
  serverTerm: string | null;
}

const PREFIXES: Readonly<Record<string, PaletteScope>> = {
  o: "orders",
  c: "customers",
  p: "products",
  s: "specialists",
};

const ORDER_NUMBER = /^#\s*(\d{1,7})$|^(\d{1,7})$/;
const PHONE = /^\+?\d{7,15}$/;

export function parseQuery(raw: string): ParsedQuery {
  let text = raw.trim();
  let scope: PaletteScope = "all";
  if (text.startsWith(">")) {
    return {
      term: text.slice(1).trim(),
      scope: "actions",
      orderId: null,
      phone: null,
      serverTerm: null,
    };
  }
  const prefix = /^([ocps]):\s*/i.exec(text);
  if (prefix) {
    scope = PREFIXES[prefix[1]!.toLowerCase()] ?? "all";
    text = text.slice(prefix[0].length).trim();
  }
  const orderMatch = ORDER_NUMBER.exec(text);
  const orderId = orderMatch ? Number(orderMatch[1] ?? orderMatch[2]) : null;
  const compact = text.replace(/[\s\-()]/g, "");
  const phone = PHONE.test(compact) && !(text.startsWith("#") && orderMatch) ? compact : null;
  const searchable = text.length >= SEARCH_MIN_LENGTH;
  return {
    term: text,
    scope,
    orderId: orderId !== null && orderId > 0 ? orderId : null,
    phone,
    serverTerm: searchable ? text.slice(0, SEARCH_MAX_LENGTH) : null,
  };
}

/** Whether the scope shows entities of `kind` (`all` shows every kind). */
export function scopeAllows(
  scope: PaletteScope,
  kind: "orders" | "customers" | "products" | "specialists",
): boolean {
  return scope === "all" || scope === kind;
}

/** The cache key of a term: case and spacing do not make a new request. */
export function termKey(term: string): string {
  return term.trim().replace(/\s+/g, " ").toLowerCase();
}
