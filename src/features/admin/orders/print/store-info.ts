import "server-only";

import { storefrontEnabled } from "@/data/shop/mode";
import { getSettings } from "@/data/shop/catalog";
import type { Locale } from "@/lib/i18n/locales";

/**
 * What the printed documents may say about the seller: the public store details the storefront
 * already shows (`settings/public`: pickup address, phones, website). Nothing else is known to
 * the panel (no legal entity, tax id or bank details), so nothing else is printed. Demo mode has
 * no storefront data: `null`, and the documents carry only the brand.
 */
export interface StoreInfo {
  address: string | null;
  phone: string | null;
  supportPhone: string | null;
  website: string | null;
}

export async function getStoreInfo(locale: Locale): Promise<StoreInfo | null> {
  try {
    if (!(await storefrontEnabled())) return null;
    const settings = await getSettings(locale);
    return {
      address: settings.pickupAddress.trim() || null,
      phone: settings.storePhone,
      supportPhone: settings.supportPhone,
      website: settings.websiteUrl,
    };
  } catch {
    // The documents never wait on, or fail with, the storefront's settings.
    return null;
  }
}
