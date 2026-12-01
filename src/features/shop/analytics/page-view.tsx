"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { track } from "@/lib/analytics/track";

/**
 * One `page_view` per pathname change of the storefront (the first render included). A tiny
 * island that renders nothing; the path sent is `location.pathname`, never the query.
 */
export function PageView() {
  const pathname = usePathname();
  useEffect(() => {
    track("page_view");
  }, [pathname]);
  return null;
}
