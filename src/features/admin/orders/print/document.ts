import { itemsSubtotal, promoSubtotal, type Order } from "@/domain/order";

/**
 * The numbers of the printable order documents, pure: line totals, the invoice's total rows and
 * the packing slip's unit count. Money is the order's own integer so‘m; nothing here recomputes
 * what the server charged (`total` is printed as given, `reconciles` only says whether the rows
 * above it add up to it).
 */

export const PRINT_DOCS = ["invoice", "packing"] as const;
export type PrintDoc = (typeof PRINT_DOCS)[number];

/** `?doc=` → the document; anything else is the invoice. */
export function parsePrintDoc(value: string | string[] | undefined): PrintDoc {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "packing" ? "packing" : "invoice";
}

/** Where a document of an order lives. */
export function printHref(orderId: number, doc: PrintDoc): string {
  return `/admin/orders/${orderId}/print?doc=${doc}`;
}

export interface InvoiceLine {
  name: string;
  billzId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  promo: boolean;
}

export type InvoiceTotalKind = "items" | "promo" | "delivery" | "cashback" | "total";

export interface InvoiceTotalRow {
  kind: InvoiceTotalKind;
  /** Signed: the cashback discount is negative. */
  amount: number;
}

export interface Invoice {
  lines: InvoiceLine[];
  totals: InvoiceTotalRow[];
  /** Whether items + delivery - cashback equals the printed total. */
  reconciles: boolean;
}

export function buildInvoice(
  order: Pick<Order, "items" | "fulfilment" | "deliveryFee" | "cashbackUsed" | "total">,
): Invoice {
  const lines = order.items.map((item) => ({
    name: item.name,
    billzId: item.billzId,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    lineTotal: item.unitPrice * item.quantity,
    promo: item.promo,
  }));
  const subtotal = itemsSubtotal(order.items);
  const promo = promoSubtotal(order.items);
  const delivery = order.fulfilment === "delivery" ? order.deliveryFee : 0;
  const totals: InvoiceTotalRow[] = [{ kind: "items", amount: subtotal }];
  if (promo > 0) totals.push({ kind: "promo", amount: promo });
  if (order.fulfilment === "delivery") totals.push({ kind: "delivery", amount: delivery });
  if (order.cashbackUsed > 0) totals.push({ kind: "cashback", amount: -order.cashbackUsed });
  totals.push({ kind: "total", amount: order.total });
  return {
    lines,
    totals,
    reconciles: subtotal + delivery - order.cashbackUsed === order.total,
  };
}

export interface PackingLine {
  name: string;
  /** The Billz id, which is the SKU the shelves are labelled with. */
  sku: string;
  quantity: number;
}

export interface PackingSlip {
  lines: PackingLine[];
  /** Σ quantity: how many pieces go in the parcel. */
  units: number;
}

export function buildPackingSlip(order: Pick<Order, "items">): PackingSlip {
  const lines = order.items.map((item) => ({
    name: item.name,
    sku: item.billzId,
    quantity: item.quantity,
  }));
  return { lines, units: lines.reduce((sum, line) => sum + line.quantity, 0) };
}
