import { Suspense, type ReactNode } from "react";

import { ToastProvider } from "@/components/ui/toast";
import { AdminLocaleProvider } from "@/lib/i18n/admin-context";
import type { Locale } from "@/lib/i18n/locales";

import { ShopSessionProvider } from "../account/session-context";
import { PageView } from "../analytics/page-view";
import { getShopDictionary } from "../content";
import { WishlistSync } from "../wishlist/wishlist-sync";
import { ShopFooter } from "./shop-footer";
import { ShopHeader } from "./shop-header";

export const MAIN_ID = "main";

/**
 * Skip link, header, `<main>` and footer around every storefront page, inside
 * the client provider of the header's signed-in summary (name and badges). It also mounts the
 * toasts; the shared UI kit reads its language from the locale provider, which the shop sets here
 * too (the name is historical: it is the kit's language context).
 */
export function ShopChrome({
  locale,
  children,
  top,
}: {
  locale: Locale;
  children: ReactNode;
  /** Above the sticky header, scrolled away with the page (the home's ticker). */
  top?: ReactNode;
}) {
  const dict = getShopDictionary(locale);
  return (
    <ShopSessionProvider locale={locale}>
      <AdminLocaleProvider locale={locale}>
        <ToastProvider>
          <div className="gd-shop flex min-h-dvh flex-col bg-surface text-ink">
            <a
              href={`#${MAIN_ID}`}
              className="sr-only z-50 rounded-md bg-ink px-4 py-3 text-label text-surface focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
              {dict.skipLink}
            </a>
            <Suspense fallback={null}>
              <PageView />
            </Suspense>
            <WishlistSync locale={locale} />
            {top}
            <ShopHeader locale={locale} dict={dict} />
            {/* At least a viewport tall: the footer starts below the fold, so a
            streamed body taller than its fallback never pushes visible
            content (CLS, U5). */}
            <main id={MAIN_ID} tabIndex={-1} className="min-h-svh flex-1 focus:outline-none">
              {children}
            </main>
            <ShopFooter locale={locale} dict={dict} />
          </div>
        </ToastProvider>
      </AdminLocaleProvider>
    </ShopSessionProvider>
  );
}
