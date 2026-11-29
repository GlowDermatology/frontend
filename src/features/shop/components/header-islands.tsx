"use client";

import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { themeCopy } from "@/components/brand/copy";
import { Icon, type IconName } from "@/components/ui/icon";
import { menuContentClass, menuItemClass, menuSeparatorClass } from "@/components/ui/menu";
import { ThemeSegments, type ThemeLabels } from "@/components/ui/theme-control";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/i18n/locales";

import type { AccountSection } from "../account/account-shell";
import { useShopSession } from "../account/session-context";
import { commonCopy } from "../copy/common";
import { shopHref, shopPath } from "../routing/routes";
import { readShopCsrf } from "../shared/action-client";
import { LanguageMenuSub } from "./language-switcher";

/**
 * The header's client code: the account menu (reads the readable signed-in
 * hint, so the header stays static and cacheable), the cart and inbox links
 * with their badges (`ShopSessionProvider`) and the small-screen menu.
 */

const iconLink =
  "relative inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-gold-soft data-[state=open]:bg-gold-soft";

const badgeClass =
  "absolute top-1 right-1 min-w-[18px] rounded-full bg-gold px-1 text-center text-[11px] leading-[18px] font-extrabold text-on-gold tabular-nums";

/**
 * The account menu, for everyone: a visitor gets «Kirish» and «Ro‘yxatdan o‘tish»; a signed-in
 * customer (the readable hint cookie) the name, the private sections and «Chiqish» (a same-origin
 * POST to the logout route with the csrf token, which clears the session cookies and returns to
 * the home page). Both end with the «Til · O‘zbekcha ›» row (a submenu of flags, the same page in
 * each language) and the «Mavzu» row (light · dark · like the device; the menu stays open).
 */
export function AccountLink({ locale }: { locale: Locale }) {
  const { summary, signedInHint } = useShopSession();
  const copy = commonCopy[locale];
  const formRef = useRef<HTMLFormElement>(null);
  const csrfRef = useRef<HTMLInputElement>(null);
  const signedIn = signedInHint && summary?.signedIn !== false;

  // Signed-in devices («sessions») are a security setting: they are reached from the account pages.
  const items: ReadonlyArray<{ kind: AccountSection; label: string; icon: IconName }> = [
    { kind: "orders", label: copy.nav.orders, icon: "receipt" },
    { kind: "appointments", label: copy.nav.appointments, icon: "calendar" },
    { kind: "cashback", label: copy.nav.cashback, icon: "coins" },
    { kind: "account", label: copy.nav.account, icon: "sliders" },
  ];
  const unread = signedIn && summary?.signedIn ? summary.unread : 0;
  const itemClass = menuItemClass;
  const separator = <DropdownMenu.Separator className={menuSeparatorClass} />;
  const menuLabel = signedIn ? copy.header.menuLabel : copy.header.guestMenuLabel;
  // The trigger says when messages wait; opening the menu marks nothing as read.
  const label = unread > 0 ? `${menuLabel}. ${copy.header.inboxUnread(unread)}` : menuLabel;

  return (
    <>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger
          aria-label={label}
          title={signedIn ? copy.header.signedIn : menuLabel}
          className={iconLink}
        >
          <Icon name="user" size={22} />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              data-unread-dot=""
              className="absolute top-2 right-2 size-2.5 rounded-full bg-gold ring-2 ring-surface"
            />
          ) : null}
        </DropdownMenu.Trigger>
        {/* In a portal: the header is its own stacking context (`relative z-20`), so a menu
            inside it could open under the page below (the home hero's image took its clicks). */}
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            aria-label={menuLabel}
            className={cn(menuContentClass, "min-w-[280px]")}
          >
            {signedIn ? (
              <>
                <DropdownMenu.Label className="px-3 pt-2 pb-2.5">
                  <span className="block text-overline text-ink-muted uppercase">
                    {copy.header.signedIn}
                  </span>
                  <span className="mt-1 block truncate font-serif text-[22px] leading-7 font-semibold">
                    {summary?.name ? copy.header.greeting(summary.name) : copy.eyebrow}
                  </span>
                </DropdownMenu.Label>
                {separator}
                <DropdownMenu.Item asChild className={itemClass}>
                  <Link
                    href={shopPath(locale, { kind: "inbox" })}
                    prefetch={false}
                    aria-label={unread > 0 ? copy.header.inboxUnread(unread) : copy.header.inbox}
                  >
                    <Icon name="bell" size={18} className="text-ink-muted" />
                    {copy.header.inbox}
                    {unread > 0 ? (
                      <span
                        aria-hidden="true"
                        className="ml-auto min-w-[22px] rounded-full bg-gold px-1.5 text-center text-[12px] leading-[22px] font-extrabold text-on-gold tabular-nums"
                      >
                        {unread > 99 ? "99+" : unread}
                      </span>
                    ) : null}
                  </Link>
                </DropdownMenu.Item>
                {items.map((item) => (
                  <DropdownMenu.Item key={item.kind} asChild className={itemClass}>
                    <Link href={shopPath(locale, { kind: item.kind })}>
                      <Icon name={item.icon} size={18} className="text-ink-muted" />
                      {item.label}
                    </Link>
                  </DropdownMenu.Item>
                ))}
              </>
            ) : (
              <>
                <DropdownMenu.Label className="px-3 pt-2 pb-2 text-overline text-ink-muted uppercase">
                  {copy.eyebrow}
                </DropdownMenu.Label>
                <DropdownMenu.Item asChild className={itemClass}>
                  <Link href={shopPath(locale, { kind: "signIn" })} prefetch={false}>
                    <Icon name="user" size={18} className="text-ink-muted" />
                    {copy.header.signIn}
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={itemClass}>
                  <Link
                    href={shopHref(locale, { kind: "signIn" }, { mode: "signup" })}
                    prefetch={false}
                  >
                    <Icon name="plus" size={18} className="text-ink-muted" />
                    {copy.header.signUp}
                  </Link>
                </DropdownMenu.Item>
              </>
            )}
            {separator}
            <LanguageMenuSub current={locale} label={copy.header.language} />
            <ThemeSegments labels={themeCopy[locale]} />
            {signedIn ? (
              <>
                {separator}
                <DropdownMenu.Item
                  className={itemClass}
                  onSelect={() => {
                    if (csrfRef.current) csrfRef.current.value = readShopCsrf();
                    formRef.current?.requestSubmit();
                  }}
                >
                  <Icon name="logout" size={18} className="text-ink-muted" />
                  {copy.header.signOut}
                </DropdownMenu.Item>
              </>
            ) : null}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      {signedIn ? (
        <form ref={formRef} method="post" action="/api/shop/auth/logout" hidden>
          <input ref={csrfRef} type="hidden" name="csrf" defaultValue="" />
          <input type="hidden" name="next" value={shopPath(locale, { kind: "home" })} />
        </form>
      ) : null}
    </>
  );
}

/** The header's cart quantity (signed-in customers); `null` = unknown, no badge. */
export function useCartCount(): number | null {
  const { summary } = useShopSession();
  return summary?.signedIn ? summary.cartQuantity : null;
}

export function CartLink({ locale, label }: { locale: Locale; label: string }) {
  const count = useCartCount();
  const name = count ? commonCopy[locale].header.cartWith(count) : label;
  return (
    <Link
      href={shopPath(locale, { kind: "cart" })}
      prefetch={false}
      aria-label={name}
      title={label}
      className={iconLink}
    >
      <Icon name="bag" size={22} />
      {count ? (
        <span aria-hidden="true" className={badgeClass}>
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

interface MenuProps {
  links: ReadonlyArray<{ href: string; label: string }>;
  openLabel: string;
  closeLabel: string;
  /** The language list (flags), at the foot of the panel, like the account menu's section. */
  language?: ReactNode;
  /** The theme switch's texts (`themeCopy[locale]`): a «Mavzu» row under the languages. */
  theme?: ThemeLabels;
}

/** Disclosure menu below the `nav` breakpoint, where the inline links do not fit. */
export function ShopMenu({ links, openLabel, closeLabel, language, theme }: MenuProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="nav:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? closeLabel : openLabel}
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-gold-soft aria-expanded:bg-gold-soft"
      >
        <Icon name={open ? "close" : "menu"} size={20} />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className={cn(
          "absolute inset-x-0 top-full z-30 border-b border-line bg-surface shadow-lg",
          open && "animate-pop-in",
        )}
      >
        <ul className="m-0 mx-auto flex max-w-page list-none flex-col px-[clamp(16px,4vw,48px)] py-2">
          {links.map((link) => (
            <li key={link.href} className="border-b border-line last:border-b-0">
              <a
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center justify-between text-[16px] font-semibold text-ink no-underline hover:text-gold-ink"
              >
                {link.label}
                <Icon name="arrow-right" size={18} className="text-gold-ink" />
              </a>
            </li>
          ))}
        </ul>
        {language || theme ? (
          <div className="mx-auto flex max-w-page flex-col gap-4 border-t border-line px-[clamp(16px,4vw,48px)] pt-3 pb-4">
            {language}
            {theme ? (
              <div data-theme-row="" className="flex flex-wrap items-center justify-between gap-3">
                <p aria-hidden="true" className="m-0 text-overline text-ink-muted uppercase">
                  {theme.label}
                </p>
                <ThemeSegments variant="standalone" labels={theme} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

interface SearchProps {
  /** The catalog's path (the form submits `GET {action}?q=`). */
  action: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  openLabel: string;
  closeLabel: string;
}

function SearchForm({
  action,
  label,
  placeholder,
  submitLabel,
  autoFocus,
  className,
}: Omit<SearchProps, "openLabel" | "closeLabel"> & { autoFocus?: boolean; className?: string }) {
  return (
    <form
      role="search"
      aria-label={label}
      action={action}
      method="get"
      className={cn("relative flex", className)}
    >
      <label className="flex h-11 w-full min-w-0 items-center gap-2 rounded-full border border-line bg-surface-raised pr-1 pl-4 text-ink-muted shadow-sm transition-[border-color,box-shadow] duration-150 focus-within:border-gold focus-within:shadow-[0_0_0_3px_var(--gd-gold-soft)] hover:border-line-strong">
        <span className="sr-only">{label}</span>
        <input
          type="search"
          name="q"
          maxLength={100}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          autoFocus={autoFocus}
          className="h-10 min-w-0 flex-1 bg-transparent text-[14px] leading-5 text-ink placeholder:text-ink-muted focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="submit"
          aria-label={submitLabel}
          title={submitLabel}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-ink"
        >
          <Icon name="search" size={19} />
        </button>
      </label>
    </form>
  );
}

/**
 * The header's product search (DESIGN §F): a field submitting `GET` to the catalog's `q` from
 * 600 px; on phones an icon that opens the same field in a panel under the header (Escape or a
 * click outside closes it and returns focus to the icon).
 */
export function HeaderSearch(props: SearchProps) {
  const { openLabel, closeLabel, ...form } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <SearchForm {...form} className="hidden w-[clamp(180px,22vw,300px)] sm:flex" />
      <div ref={rootRef} className="sm:hidden">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? closeLabel : openLabel}
          onClick={() => setOpen((value) => !value)}
          className={iconLink}
          data-state={open ? "open" : "closed"}
        >
          <Icon name={open ? "close" : "search"} size={22} />
        </button>
        <div
          id={panelId}
          hidden={!open}
          className={cn(
            "absolute inset-x-0 top-full z-30 border-b border-line bg-surface px-4 py-3 shadow-lg",
            open && "animate-pop-in",
          )}
        >
          {open ? <SearchForm {...form} autoFocus /> : null}
        </div>
      </div>
    </>
  );
}
