import Link from "next/link";

import { themeCopy } from "@/components/brand/copy";
import { ThemeMenu } from "@/components/ui/theme-control";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n/locales";

import type { ShopDictionary } from "../content";
import { shopPath } from "../routing/routes";
import { AccountLink, CartLink, HeaderSearch, InboxLink, ShopMenu } from "./header-islands";
import { LanguageLinks } from "./language-switcher";
import { gutter, textLink } from "./layout-primitives";

/**
 * Storefront header: static (prerendered into every page's shell), with
 * small client islands for the product search (a field; an icon on phones),
 * the account menu (sign-in / sign-up or the private sections, and the
 * language list with flags), the cart and inbox links and the small-screen
 * menu (links, the same language list and the theme switch). It sticks to
 * the top of the viewport; from the `nav` width the theme menu sits in the
 * row (below it, the small-screen menu carries the theme switch).
 */
const themeTrigger =
  "flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-raised text-ink transition-colors duration-150 hover:bg-gold-soft data-[state=open]:bg-gold-soft";

export function ShopHeader({ locale, dict }: { locale: Locale; dict: ShopDictionary }) {
  const links = [
    { href: shopPath(locale, { kind: "catalog" }), label: dict.header.catalog },
    { href: shopPath(locale, { kind: "specialists" }), label: dict.header.specialists },
    { href: shopPath(locale, { kind: "services" }), label: dict.header.services },
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md backdrop-saturate-150">
      <div
        className={cn(
          // Under 360 px the logo and four 44 px buttons need every pixel: a tighter gap and logo.
          "mx-auto flex max-w-page items-center justify-between gap-4 py-3.5 max-[359px]:gap-2",
          gutter,
        )}
      >
        <Link
          href={shopPath(locale, { kind: "home" })}
          aria-label={dict.header.home}
          className={cn(
            "font-serif text-[clamp(24px,3vw,30px)] leading-9 font-semibold tracking-[-0.01em] whitespace-nowrap text-ink max-[359px]:text-[19px]",
            textLink,
          )}
        >
          Glow Derma
        </Link>

        <nav aria-label={dict.header.navLabel} className="hidden nav:block">
          <ul className="m-0 flex list-none items-center gap-9 p-0 text-[15px] font-semibold">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={cn("whitespace-nowrap text-ink", textLink)}>
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-1 max-[359px]:gap-0 sm:gap-2">
          <HeaderSearch
            action={shopPath(locale, { kind: "catalog" })}
            label={dict.header.searchLabel}
            placeholder={dict.header.searchPlaceholder}
            submitLabel={dict.header.search}
            openLabel={dict.header.searchOpen}
            closeLabel={dict.header.searchClose}
          />
          <div className="hidden nav:flex">
            <ThemeMenu labels={themeCopy[locale]} triggerClassName={themeTrigger} />
          </div>
          <InboxLink locale={locale} />
          <AccountLink locale={locale} />
          <CartLink locale={locale} label={dict.header.cart} />
          <ShopMenu
            links={links}
            openLabel={dict.header.menuOpen}
            closeLabel={dict.header.menuClose}
            language={<LanguageLinks current={locale} label={dict.header.languageLabel} />}
            theme={themeCopy[locale]}
          />
        </div>
      </div>
    </header>
  );
}
