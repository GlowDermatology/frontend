import type { Metadata } from "next";

import { WishlistPage, wishlistMetadata } from "@/features/shop/pages/private/wishlist";

/** The saved products (private). */
export function generateMetadata(): Promise<Metadata> {
  return wishlistMetadata("uz");
}

export default function Page({ searchParams }: PageProps<"/saqlanganlar">) {
  return <WishlistPage locale={"uz"} searchParams={searchParams} />;
}
