"use client";

import { useEffect } from "react";

import { track } from "@/lib/analytics/track";

import { recordRecentProduct } from "../recent/recently-viewed";

/**
 * Renders nothing: once per mount of a product page it reports `product_view` and puts the
 * product first in the recently viewed list (this browser only).
 */
export function ProductView({
  id,
  slug,
  name,
  price,
  image,
}: {
  id: number;
  slug: string;
  name: string;
  price: number;
  /** A next/image-allowed URL, or `null`. */
  image: string | null;
}) {
  useEffect(() => {
    track("product_view", { product_id: id });
    recordRecentProduct({ id, slug, name, price, image });
  }, [id, slug, name, price, image]);
  return null;
}
