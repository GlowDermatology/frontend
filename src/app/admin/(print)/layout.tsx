import type { ReactNode } from "react";

/**
 * Shell-less admin pages meant for paper (the order invoice and packing slip): no sidebar, header
 * or providers, only the document the admin root layout gives every page. Each page enforces the
 * staff session itself, exactly like `(panel)` does through its pages' data boundaries.
 */
export default function PrintLayout({ children }: { children: ReactNode }) {
  return children;
}
