import { productDisplayName } from "@/domain/product";
import type { AdminSearchResults } from "@/domain/admin-search";
import { searchKey } from "@/lib/search";

import { PRODUCTS } from "./catalog";
import { MOCK_SPECIALISTS } from "./clinic";
import { CUSTOMERS } from "./people";
import { ORDER_SUMMARIES } from "./orders";

/**
 * The demo's `admin/search/`: the same server-side reading as the API (`#123` or up to 7 digits is
 * an order number, 7 or more digits a phone, anything else a name), over the fixtures, five rows
 * per kind. Phones are masked like the API's `phone_masked`.
 */

const PER_KIND = 5;

/** `+998901234567` → `+998 ** *** 45 67`. */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 4) return "***";
  return `+${digits.slice(0, 3)} ** *** ${digits.slice(-4, -2)} ${digits.slice(-2)}`;
}

export function mockAdminSearch(q: string): AdminSearchResults {
  const term = q.trim();
  const digits = term.replace(/[\s\-()+#]/g, "");
  const numeric = /^\d+$/.test(digits);
  const orderId = /^#?\d{1,7}$/.test(term.replace(/\s/g, "")) ? digits : null;
  const phone = numeric && digits.length >= 7 ? digits : null;
  const key = searchKey(term);

  return {
    orders: ORDER_SUMMARIES.filter((order) =>
      orderId !== null
        ? String(order.id).includes(orderId)
        : phone !== null
          ? order.customer.phone.includes(phone)
          : searchKey(order.customer.name).includes(key),
    )
      .slice(0, PER_KIND)
      .map((order) => ({
        id: order.id,
        status: order.status,
        total: order.total,
        customerName: order.customer.name,
        createdAt: order.createdAt,
      })),
    customers: CUSTOMERS.filter((customer) =>
      phone !== null
        ? customer.phone.includes(phone)
        : orderId === null && searchKey(customer.name).includes(key),
    )
      .slice(0, PER_KIND)
      .map((customer) => ({
        id: customer.id,
        name: customer.name,
        phoneMasked: maskPhone(customer.phone),
        ordersCount: ORDER_SUMMARIES.filter((order) => order.customer.id === customer.id).length,
      })),
    products:
      orderId !== null || phone !== null
        ? []
        : PRODUCTS.filter((product) =>
            searchKey(
              `${productDisplayName(product)} ${product.billzName} ${product.billzId}`,
            ).includes(key),
          )
            .slice(0, PER_KIND)
            .map((product) => ({
              id: product.id,
              name: productDisplayName(product),
              sku: product.billzId,
              price: product.price,
              thumbnailUrl: product.mainImageUrl ?? null,
              status: product.status,
            })),
    specialists:
      orderId !== null || phone !== null
        ? []
        : MOCK_SPECIALISTS.filter((specialist) => searchKey(specialist.name).includes(key))
            .slice(0, PER_KIND)
            .map((specialist) => ({
              id: specialist.id,
              name: specialist.name,
              slug: specialist.slug,
            })),
  };
}
