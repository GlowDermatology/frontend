/**
 * The command palette's server search (`GET admin/search/?q=`): at most five rows per kind.
 * Camel-cased by the data seam; the browser reads the route's JSON as exactly this shape.
 */

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 64;

export interface SearchOrder {
  id: number;
  status: string;
  total: number;
  customerName: string;
  createdAt: string;
}

export interface SearchCustomer {
  id: string;
  name: string;
  /** Only the last digits are readable (`+998 ** *** 12 34`). */
  phoneMasked: string;
  ordersCount: number | null;
}

export interface SearchProduct {
  id: string;
  name: string;
  sku: string;
  price: number;
  thumbnailUrl: string | null;
  status: string;
}

export interface SearchSpecialist {
  id: string;
  name: string;
  slug: string;
}

export interface AdminSearchResults {
  orders: SearchOrder[];
  customers: SearchCustomer[];
  products: SearchProduct[];
  specialists: SearchSpecialist[];
}

export const EMPTY_SEARCH: AdminSearchResults = {
  orders: [],
  customers: [],
  products: [],
  specialists: [],
};

export type AdminSearchOutcome =
  { ok: true; results: AdminSearchResults } | { ok: false; status: 401 | 403 | 429 | 502 };
