import type { Metadata } from "next";

import { WishlistPage, wishlistMetadata } from "@/features/shop/pages/private/wishlist";
import { intlLocaleFrom } from "@/features/shop/routing/intl-locale";

/** The saved products (private). */
export function generateMetadata({ params }: PageProps<"/[locale]/wishlist">): Promise<Metadata> {
  return wishlistMetadata(intlLocaleFrom(params));
}

export default function Page({ params, searchParams }: PageProps<"/[locale]/wishlist">) {
  return <WishlistPage locale={intlLocaleFrom(params)} searchParams={searchParams} />;
}
