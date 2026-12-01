"use client";

import Image from "next/image";
import Link from "next/link";
import { useId } from "react";

import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

import { Container } from "../components/layout-primitives";
import { clearRecentProducts, useRecentlyViewed } from "../recent/recently-viewed";
import { shopPath } from "../routing/routes";

interface RecentRailProps {
  locale: Locale;
  /** The product page being shown: it is not "recently viewed" there. */
  excludeId?: number;
  title: string;
  clear: string;
  clearLabel: string;
  /** Spacing and border of the section on this page. */
  className?: string;
  /** Wrap the section in the page `Container` (the home page has none around its sections). */
  contained?: boolean;
}

/**
 * "Recently viewed": a row of the products this browser opened lately, newest first, with a
 * "Clear" button. A client island that reads local storage, so the server renders nothing and the
 * rail fades in after hydration (no space is reserved, so nothing below it jumps on load; it
 * pushes content down only after the visitor has begun reading). Hidden when empty.
 */
export function RecentRail({
  locale,
  excludeId,
  title,
  clear,
  clearLabel,
  className,
  contained = false,
}: RecentRailProps) {
  const titleId = useId();
  const rows = useRecentlyViewed().filter((row) => row.id !== excludeId);
  if (rows.length === 0) return null;
  const section = (
    <section
      aria-labelledby={titleId}
      className={cn("flex animate-rise-in flex-col gap-6 border-t border-line", className)}
    >
      <div className="flex items-end justify-between gap-4 pt-[clamp(32px,4vw,56px)]">
        <h2 id={titleId} className="m-0 font-serif text-headline-sm font-semibold text-ink">
          {title}
        </h2>
        <button
          type="button"
          onClick={clearRecentProducts}
          aria-label={clearLabel}
          className="inline-flex h-11 items-center rounded-full px-3 text-label text-ink-muted underline-offset-4 hover:text-ink hover:underline"
        >
          {clear}
        </button>
      </div>
      <ul className="m-0 -mx-1 flex [scrollbar-width:thin] list-none gap-4 overflow-x-auto px-1 pb-2">
        {rows.map((row) => (
          <li key={row.id} className="w-36 shrink-0 sm:w-44">
            <Link
              href={shopPath(locale, { kind: "product", slug: row.slug })}
              className="group flex flex-col gap-2 text-ink no-underline"
            >
              <span className="relative block aspect-product overflow-hidden rounded-md bg-image-well">
                {row.image ? (
                  <Image
                    src={row.image}
                    alt=""
                    fill
                    sizes="176px"
                    className="object-cover media-dim"
                  />
                ) : null}
              </span>
              <span className="line-clamp-2 text-body-sm text-pretty">{row.name}</span>
              <span className="text-label tabular-nums">{formatPrice(row.price, locale)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
  return contained ? <Container>{section}</Container> : section;
}
