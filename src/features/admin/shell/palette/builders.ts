import type { AdminSearchResults } from "@/domain/admin-search";
import type { Workspace } from "@/data/auth/next-param";
import { LOCALES, type Locale } from "@/lib/i18n/locales";

import { shellCopy } from "../copy";
import { accessibleNavItems, type NavItem, type SpecialistNavItem } from "../nav-items";
import { liveCopy } from "../live-copy";
import type { PaletteEntry } from "./entries";
import { scopeAllows, type ParsedQuery } from "./query";
import { recentHref, type RecentEntry } from "./recent";

/**
 * Turns the palette's inputs (the pages the role may open, the actions, the server's answer, the
 * parsed query, the recent records) into localized `PaletteEntry` rows. Pure.
 */

export type PaletteTexts = (typeof liveCopy)["uz"]["palette"];

const labelsOf = (pick: (locale: Locale) => string): string[] => LOCALES.map(pick);

/** Every page the user may open — exactly the sidebar's (`accessibleNavItems`) — matched in all three languages. */
export function pageEntries(
  workspace: Workspace,
  isManager: boolean,
  locale: Locale,
  t: PaletteTexts,
): PaletteEntry[] {
  return accessibleNavItems(workspace, isManager).map((item) => {
    const label = (l: Locale) =>
      workspace === "specialist"
        ? shellCopy[l].specialistNav[(item as SpecialistNavItem).section]
        : shellCopy[l].nav[(item as NavItem).section as keyof (typeof shellCopy)["uz"]["nav"]];
    return {
      id: `page:${item.section}`,
      group: "pages",
      icon: item.icon,
      title: label(locale),
      hint: t.kinds.page,
      href: item.href,
      keywords: [...labelsOf(label), item.href.replace("/admin/", "")],
    };
  });
}

export interface ActionContext {
  workspace: Workspace;
  t: PaletteTexts;
  sidebarCollapsed: boolean;
}

/** The actions the role may run; each is matched by its name in all three languages. */
export function actionEntries({ workspace, t, sidebarCollapsed }: ActionContext): PaletteEntry[] {
  const names = (key: keyof PaletteTexts["actions"]) =>
    labelsOf((l) => liveCopy[l].palette.actions[key]);
  const make = (
    key: keyof PaletteTexts["actions"],
    rest: Pick<PaletteEntry, "icon" | "href" | "command">,
  ): PaletteEntry => ({
    id: `action:${key}`,
    group: "actions",
    title: t.actions[key],
    hint: t.kinds.action,
    keywords: names(key),
    ...rest,
  });
  const common: PaletteEntry[] = [
    make("toggleTheme", { icon: "moon", command: "toggle-theme" }),
    sidebarCollapsed
      ? make("expandSidebar", { icon: "sidebar-expand", command: "toggle-sidebar" })
      : make("collapseSidebar", { icon: "sidebar-collapse", command: "toggle-sidebar" }),
    make("signOut", { icon: "logout", command: "sign-out" }),
  ];
  if (workspace === "specialist") return common;
  return [
    make("newProduct", { icon: "plus", href: "/admin/products/new" }),
    make("newAppointment", { icon: "calendar", href: "/admin/appointments?new=1" }),
    make("newNotification", { icon: "bell", href: "/admin/notifications" }),
    make("exportOrders", { icon: "download", command: "export-orders" }),
    ...common,
  ];
}

/** The instant rows of a parsed query: «Open order #10248», «Search customers by phone». */
export function smartEntries(parsed: ParsedQuery, t: PaletteTexts): PaletteEntry[] {
  const rows: PaletteEntry[] = [];
  if (parsed.orderId !== null && scopeAllows(parsed.scope, "orders")) {
    rows.push({
      id: `smart:order:${parsed.orderId}`,
      group: "smart",
      icon: "receipt",
      title: t.smart.openOrder(parsed.orderId),
      hint: t.kinds.order,
      href: `/admin/orders/${parsed.orderId}`,
      recordTitle: t.result.order(parsed.orderId),
      record: { kind: "order", id: String(parsed.orderId) },
    });
  }
  if (parsed.phone !== null && scopeAllows(parsed.scope, "customers")) {
    rows.push({
      id: "smart:phone",
      group: "smart",
      icon: "phone",
      title: t.smart.searchPhone(parsed.phone),
      hint: t.kinds.customer,
      href: `/admin/customers?q=${encodeURIComponent(parsed.phone)}`,
    });
  }
  return rows;
}

/** «Search orders / customers / products for “…”»: opens the list page filtered by the term. */
export function searchRows(parsed: ParsedQuery, t: PaletteTexts): PaletteEntry[] {
  if (parsed.term === "" || parsed.scope === "actions") return [];
  const q = encodeURIComponent(parsed.term);
  const rows: PaletteEntry[] = [];
  if (scopeAllows(parsed.scope, "orders")) {
    rows.push({
      id: "search:orders",
      group: "search",
      icon: "receipt",
      title: t.smart.searchOrders(parsed.term),
      href: `/admin/orders?q=${q}`,
    });
  }
  if (scopeAllows(parsed.scope, "customers") && parsed.phone === null) {
    rows.push({
      id: "search:customers",
      group: "search",
      icon: "users",
      title: t.smart.searchCustomers(parsed.term),
      href: `/admin/customers?q=${q}`,
    });
  }
  if (scopeAllows(parsed.scope, "products")) {
    rows.push({
      id: "search:products",
      group: "search",
      icon: "bag",
      title: t.smart.searchProducts(parsed.term),
      href: `/admin/products?q=${q}`,
    });
  }
  return rows;
}

export interface ServerContext {
  t: PaletteTexts;
  /** `1 128 000 so‘m` in the admin language. */
  money: (value: number) => string;
  /** The order status's name in the admin language (the raw status when unknown). */
  status: (status: string) => string;
}

const RECORD_KIND = {
  orders: "order",
  customers: "customer",
  products: "product",
  specialists: "specialist",
} as const;

/** The server's answer as rows: icon, title, subtitle (status / masked phone / SKU) and a right-aligned hint. */
export function serverEntries(
  results: AdminSearchResults,
  { t, money, status }: ServerContext,
): Record<"orders" | "customers" | "products" | "specialists", PaletteEntry[]> {
  return {
    orders: results.orders.map((order) => ({
      id: `order:${order.id}`,
      group: "orders",
      icon: "receipt",
      title: t.result.order(order.id),
      subtitle: [order.customerName, status(order.status)].filter(Boolean).join(" · "),
      hint: money(order.total),
      href: `/admin/orders/${order.id}`,
      record: { kind: RECORD_KIND.orders, id: String(order.id) },
    })),
    customers: results.customers.map((customer) => ({
      id: `customer:${customer.id}`,
      group: "customers",
      icon: "user",
      title: customer.name,
      subtitle: customer.phoneMasked,
      ...(customer.ordersCount !== null
        ? { hint: t.result.ordersCount(customer.ordersCount) }
        : {}),
      href: `/admin/customers/${encodeURIComponent(customer.id)}`,
      record: { kind: RECORD_KIND.customers, id: customer.id },
    })),
    products: results.products.map((product) => ({
      id: `product:${product.id}`,
      group: "products",
      icon: "bag",
      title: product.name,
      subtitle: product.sku,
      hint: money(product.price),
      href: `/admin/products/${encodeURIComponent(product.id)}`,
      record: { kind: RECORD_KIND.products, id: product.id },
    })),
    specialists: results.specialists.map((specialist) => ({
      id: `specialist:${specialist.id}`,
      group: "specialists",
      icon: "sparkle",
      title: specialist.name,
      subtitle: specialist.slug,
      href: `/admin/specialists/${encodeURIComponent(specialist.id)}`,
      record: { kind: RECORD_KIND.specialists, id: specialist.id },
    })),
  };
}

const RECENT_ICON = {
  order: "receipt",
  customer: "user",
  product: "bag",
  specialist: "sparkle",
} as const;

/** The recent records as rows, each hinting its kind. */
export function recentEntries(list: ReadonlyArray<RecentEntry>, t: PaletteTexts): PaletteEntry[] {
  return list.map((entry) => ({
    id: `recent:${entry.kind}:${entry.id}`,
    group: "recent",
    icon: RECENT_ICON[entry.kind],
    title: entry.title,
    ...(entry.subtitle ? { subtitle: entry.subtitle } : {}),
    hint: t.kinds[entry.kind],
    href: recentHref(entry),
    record: { kind: entry.kind, id: entry.id },
  }));
}
