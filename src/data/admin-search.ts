import "server-only";

import {
  EMPTY_SEARCH,
  SEARCH_MAX_LENGTH,
  SEARCH_MIN_LENGTH,
  type AdminSearchOutcome,
} from "@/domain/admin-search";

import { apiAdminSearch } from "./api/admin-live";
import { isApiError } from "./api/errors";
import type { ApiAdminSearch } from "./api/types";
import { getMe, verifyStaff } from "./auth";
import { mockAdminSearch } from "./mock/admin-search";
import { dataSource } from "./source";

/**
 * The command palette's read seam (`GET admin/search/?q=`, operation `admin_search`, 2–64
 * characters, own throttle): at most five orders, customers, products and specialists. A
 * specialist has no use for it (their own pages only), so they are refused here rather than
 * trusting the client to hide the sections.
 */

const toNumber = (value: number | string) => (typeof value === "number" ? value : Number(value));

export function mapAdminSearch(data: ApiAdminSearch) {
  return {
    orders: data.orders.map((order) => ({
      id: order.id,
      status: order.status,
      total: toNumber(order.total),
      customerName: order.customer_name,
      createdAt: order.created_at,
    })),
    customers: data.customers.map((customer) => ({
      id: String(customer.id),
      name: customer.name,
      phoneMasked: customer.phone_masked,
      ordersCount: customer.orders_count ?? null,
    })),
    products: data.products.map((product) => ({
      id: String(product.id),
      name: product.name,
      sku: product.sku,
      price: toNumber(product.price),
      thumbnailUrl: product.main_image_thumbnail_url,
      status: product.status,
    })),
    specialists: data.specialists.map((specialist) => ({
      id: String(specialist.id),
      name: specialist.name,
      slug: specialist.slug,
    })),
  };
}

/** 401 without a session, 403 for a specialist, 429 when throttled, 502 when the API failed. */
export async function searchAdmin(q: string, signal?: AbortSignal): Promise<AdminSearchOutcome> {
  const session = await verifyStaff();
  if (!session.ok) return { ok: false, status: 401 };
  const me = await getMe();
  if (me?.role === "specialist") return { ok: false, status: 403 };
  const term = q.trim().slice(0, SEARCH_MAX_LENGTH);
  if (term.length < SEARCH_MIN_LENGTH) return { ok: true, results: EMPTY_SEARCH };
  if ((await dataSource()) === "api" && session.mode === "api") {
    try {
      const { data } = await apiAdminSearch(session.token, term, signal);
      return { ok: true, results: mapAdminSearch(data) };
    } catch (error) {
      if (isApiError(error) && error.status === 401) return { ok: false, status: 401 };
      if (isApiError(error) && error.status === 429) return { ok: false, status: 429 };
      if (isApiError(error)) return { ok: false, status: 502 };
      throw error;
    }
  }
  return { ok: true, results: mockAdminSearch(term) };
}
