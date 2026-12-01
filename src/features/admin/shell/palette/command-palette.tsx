"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

import { Dialog } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import type { Workspace } from "@/data/auth/next-param";
import { orderLabelsCopy } from "@/domain/copy/orders";
import { cn } from "@/lib/cn";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";
import { useLocalStore } from "@/lib/storage/local-store";
import { currentResolvedTheme, setThemeChoice } from "@/lib/theme/theme-store";

import { browserActionEnv, currentPath, refreshSession } from "../../shared/action-client";
import { sharedCopy } from "../../shared/copy";
import { readCsrfCookie } from "../../shared/csrf";
import { fetchExport } from "../../shared/export-download";
import { liveCopy } from "../live-copy";
import { isTypingTarget } from "../sidebar-state";
import { applySidebarAttribute, sidebarStore } from "../sidebar-store";
import { toggledSidebarState } from "../sidebar-state";
import {
  actionEntries,
  pageEntries,
  recentEntries,
  searchRows,
  serverEntries,
  smartEntries,
  type PaletteTexts,
} from "./builders";
import { buildSections, flatten, moveActive, type EntryGroup, type PaletteEntry } from "./entries";
import { parseQuery } from "./query";
import { recordRecent, recentStore } from "./recent";
import { clearSessionData } from "./session-data";
import { AdminSearchController, createSearchFetcher } from "./search-controller";
import { isApplePlatform, paletteKey } from "./shortcuts";

const noSubscribe = () => () => undefined;

/** ⌘K on Apple platforms, Ctrl K elsewhere; the server (and hydration) renders Ctrl K. */
function useShortcutLabel(t: PaletteTexts): string {
  const apple = useSyncExternalStore(noSubscribe, isApplePlatform, () => false);
  return apple ? t.kbdMac : t.kbdWindows;
}

/**
 * The header's trigger, styled like the search field it replaces, plus the palette it opens:
 * Ctrl/⌘+K anywhere, or `/` outside a field. The dialog's body is mounted only while it is open,
 * so a closed palette costs a button and a key listener.
 */
export function CommandPalette({
  workspace,
  isManager,
}: {
  workspace: Workspace;
  isManager: boolean;
}) {
  const t = useCopy(liveCopy).palette;
  const shortcut = useShortcutLabel(t);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const typing = isTypingTarget(event.target as HTMLElement | null);
      const action = paletteKey(event, typing);
      if (action === null) return;
      // A `/` must not open the palette on top of another dialog; the chord may.
      if (action === "open" && document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        return;
      }
      event.preventDefault();
      setOpen((current) => (action === "toggle" ? !current : true));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.triggerLabel}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-11 max-w-[480px] min-w-0 flex-[1_1_120px] items-center gap-2.5 rounded-md border border-line-strong bg-surface-raised px-3.5 text-left text-ink-muted transition-colors duration-150 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink sm:basis-[280px]"
      >
        <Icon name="search" size={18} className="shrink-0" />
        <span className="min-w-0 flex-1 truncate text-[14px] leading-5">{t.placeholder}</span>
        <kbd
          aria-hidden="true"
          className="hidden shrink-0 rounded-sm border border-line-strong px-1.5 py-0.5 font-sans text-[11px] leading-4 font-semibold sm:inline-block"
        >
          {shortcut}
        </kbd>
      </button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={<span className="sr-only">{t.title}</span>}
        className="max-w-[640px] max-sm:inset-0 max-sm:top-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-full max-sm:max-w-none max-sm:rounded-none"
        bodyClassName="gap-0 p-0"
      >
        <PaletteBody workspace={workspace} isManager={isManager} onClose={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

/** The trigger's static twin while the role streams in (same box, nothing to press yet). */
export function CommandPaletteFallback() {
  const t = useCopy(liveCopy).palette;
  return (
    <span
      aria-hidden="true"
      className="flex h-11 max-w-[480px] min-w-0 flex-[1_1_120px] items-center gap-2.5 rounded-md border border-line-strong bg-surface-raised px-3.5 text-ink-muted sm:basis-[280px]"
    >
      <Icon name="search" size={18} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate text-[14px] leading-5">{t.placeholder}</span>
      <kbd className="hidden shrink-0 rounded-sm border border-line-strong px-1.5 py-0.5 font-sans text-[11px] leading-4 font-semibold sm:inline-block">
        {t.kbdWindows}
      </kbd>
    </span>
  );
}

function PaletteBody({
  workspace,
  isManager,
  onClose,
}: {
  workspace: Workspace;
  isManager: boolean;
  onClose: () => void;
}) {
  const t = useCopy(liveCopy).palette;
  const locale = useAdminLocale();
  const fmt = useFormat();
  const statuses = useCopy(orderLabelsCopy).status as Record<string, string>;
  const router = useRouter();
  const toast = useToast();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [controller] = useState(() => new AdminSearchController(createSearchFetcher()));
  const search = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );
  const recent = useLocalStore(recentStore);
  const collapsed = useLocalStore(sidebarStore) === "collapsed";
  const formRef = useRef<HTMLFormElement>(null);
  const csrfRef = useRef<HTMLInputElement>(null);
  const exporting = useRef(false);

  useEffect(() => () => controller.dispose(), [controller]);

  const parsed = parseQuery(query);
  // Only the admin workspace has records to search; a specialist gets their own pages and actions.
  const canSearch = workspace === "admin";
  const asking = canSearch ? parsed.serverTerm : null;
  const serverRows = serverEntries(search.results, {
    t,
    money: fmt.som,
    status: (status) => statuses[status] ?? status,
  });
  const none = { orders: [], customers: [], products: [], specialists: [] };
  const sections = buildSections({
    parsed,
    pages: pageEntries(workspace, isManager, locale, t),
    actions: actionEntries({ workspace, t, sidebarCollapsed: collapsed }),
    recent: canSearch ? recentEntries(recent, t) : [],
    smart: canSearch ? smartEntries(parsed, t) : [],
    searchRows: canSearch ? searchRows(parsed, t) : [],
    server: asking === null ? none : serverRows,
  });
  const flat = flatten(sections);
  const activeIndex = flat.length === 0 ? -1 : Math.min(active, flat.length - 1);
  const activeEntry = activeIndex >= 0 ? flat[activeIndex] : undefined;
  const optionId = (entry: PaletteEntry) => `${listId}-${entry.id}`;

  useEffect(() => {
    if (!activeEntry) return;
    document.getElementById(`${listId}-${activeEntry.id}`)?.scrollIntoView({ block: "nearest" });
  }, [activeEntry, listId]);

  const onChange = (value: string) => {
    setQuery(value);
    setActive(0);
    controller.input(canSearch ? parseQuery(value).serverTerm : null);
  };

  const runExport = async () => {
    if (exporting.current) return;
    exporting.current = true;
    const failed = sharedCopy[locale].export;
    try {
      // From the orders list the export keeps its filters; elsewhere it is every order.
      const here = new URLSearchParams(window.location.search);
      const onList = window.location.pathname === "/admin/orders";
      const params = new URLSearchParams();
      if (onList) {
        for (const [key, value] of here)
          if (key !== "page" && key !== "size") params.set(key, value);
      }
      params.set("format", "csv");
      const url = `/admin/orders/export?${params.toString()}`;
      let result = await fetchExport(url, undefined, locale);
      if (!result.ok && result.status === 401) {
        const env = browserActionEnv();
        if (await refreshSession(env)) result = await fetchExport(url, undefined, locale);
        if (!result.ok && result.status === 401) {
          env.location.assign(`/admin/login?next=${encodeURIComponent(currentPath(env.location))}`);
          return;
        }
      }
      if (!result.ok) {
        const throttled = result.status === 429;
        toast({
          tone: throttled ? "warning" : "danger",
          title: throttled ? failed.throttledTitle : failed.failedTitle,
          description: result.message,
        });
        return;
      }
      const objectUrl = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = result.filename;
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } finally {
      exporting.current = false;
    }
  };

  const choose = (entry: PaletteEntry, newTab: boolean) => {
    if (entry.record) {
      recordRecent({
        kind: entry.record.kind,
        id: entry.record.id,
        title: entry.recordTitle ?? entry.title,
        ...(entry.subtitle ? { subtitle: entry.subtitle } : {}),
      });
    }
    if (entry.command) {
      switch (entry.command) {
        case "toggle-theme":
          setThemeChoice(currentResolvedTheme() === "dark" ? "light" : "dark");
          break;
        case "toggle-sidebar": {
          const next = toggledSidebarState(sidebarStore.get());
          sidebarStore.set(next);
          applySidebarAttribute(next);
          break;
        }
        case "export-orders":
          void runExport();
          break;
        case "sign-out":
          // The recent records are this browser's, not the account's: they go with the session.
          clearSessionData();
          if (csrfRef.current) csrfRef.current.value = readCsrfCookie();
          formRef.current?.requestSubmit();
          return;
      }
      onClose();
      return;
    }
    if (!entry.href) return;
    if (newTab) window.open(entry.href, "_blank", "noopener,noreferrer");
    else router.push(entry.href as Route);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive(
        moveActive(Math.max(activeIndex, 0), event.key === "ArrowDown" ? 1 : -1, flat.length),
      );
    } else if (event.key === "Home" && flat.length > 0 && event.ctrlKey) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "Enter" && activeEntry) {
      event.preventDefault();
      choose(activeEntry, event.ctrlKey || event.metaKey);
    }
  };

  const status =
    search.status === "unavailable" && asking !== null
      ? t.failed
      : search.status === "loading" && asking !== null
        ? t.searching
        : flat.length === 0
          ? t.noResults
          : t.count(flat.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Icon name="search" size={20} className="shrink-0 text-ink-muted" />
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label={t.inputLabel}
          {...(activeEntry ? { "aria-activedescendant": optionId(activeEntry) } : {})}
          value={query}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onCompositionStart={() => controller.compositionStart()}
          onCompositionEnd={(event) => {
            controller.compositionEnd(
              canSearch ? parseQuery(event.currentTarget.value).serverTerm : null,
            );
          }}
          placeholder={t.inputPlaceholder}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={200}
          className="h-14 min-w-0 flex-1 bg-transparent text-body text-ink placeholder:text-ink-muted focus-visible:outline-none"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-gold-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
        >
          <Icon name="close" size={20} />
        </button>
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>

      <div
        id={listId}
        role="listbox"
        aria-label={t.listLabel}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:max-h-[min(56dvh,460px)] sm:flex-none"
      >
        {sections.map((section) => (
          <Group
            key={section.group}
            group={section.group}
            label={t.groups[section.group]}
            entries={section.entries}
            idFor={optionId}
            activeId={activeEntry?.id}
            onActive={(entry) => setActive(flat.indexOf(entry))}
            onChoose={choose}
          />
        ))}
        {asking !== null && search.status === "loading" && (
          <p className="m-0 flex items-center gap-2 px-3 py-2.5 text-body-sm text-ink-muted">
            <Icon name="refresh" size={16} className="motion-safe:animate-spin" />
            {t.searching}
          </p>
        )}
        {asking !== null && search.status === "unavailable" && (
          <div className="flex items-center gap-3 px-3 py-2.5">
            <p className="m-0 flex-1 text-body-sm text-danger">{t.failed}</p>
            <button
              type="button"
              onClick={() => controller.retry()}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line-strong px-3 text-label text-ink hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
            >
              <Icon name="refresh" size={16} />
              {t.retry}
            </button>
          </div>
        )}
        {flat.length === 0 && search.status !== "loading" && search.status !== "unavailable" && (
          <p className="m-0 px-3 py-8 text-center text-body-sm text-ink-muted">{t.noResults}</p>
        )}
      </div>

      <p className="m-0 hidden border-t border-line px-4 py-2.5 text-caption text-ink-muted sm:block">
        {t.keys}
      </p>

      <form ref={formRef} method="post" action="/admin/auth/logout" hidden>
        <input ref={csrfRef} type="hidden" name="csrf" defaultValue="" />
        <input type="hidden" name="scope" value="current" />
      </form>
    </div>
  );
}

function Group({
  group,
  label,
  entries,
  idFor,
  activeId,
  onActive,
  onChoose,
}: {
  group: EntryGroup;
  label: string;
  entries: PaletteEntry[];
  idFor: (entry: PaletteEntry) => string;
  activeId: string | undefined;
  onActive: (entry: PaletteEntry) => void;
  onChoose: (entry: PaletteEntry, newTab: boolean) => void;
}) {
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} data-group={group} className="pb-1">
      <div
        id={headingId}
        role="presentation"
        className="px-3 pt-2 pb-1 text-overline text-ink-muted uppercase"
      >
        {label}
      </div>
      {entries.map((entry) => {
        const selected = entry.id === activeId;
        return (
          <div
            key={entry.id}
            id={idFor(entry)}
            role="option"
            aria-selected={selected}
            onMouseMove={() => {
              if (!selected) onActive(entry);
            }}
            onClick={(event: MouseEvent<HTMLDivElement>) =>
              onChoose(entry, event.ctrlKey || event.metaKey)
            }
            className={cn(
              "flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-3 py-2",
              selected && "bg-gold-soft",
            )}
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-surface text-ink-muted">
              <Icon name={entry.icon} size={18} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-label text-ink">{entry.title}</span>
              {entry.subtitle ? (
                <span className="truncate text-caption text-ink-muted">{entry.subtitle}</span>
              ) : null}
            </span>
            {entry.hint ? (
              <span className="shrink-0 pl-2 text-caption text-ink-muted tabular-nums">
                {entry.hint}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
