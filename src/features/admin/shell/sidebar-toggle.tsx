"use client";

import { useEffect } from "react";

import { Icon } from "@/components/ui/icon";
import { Tooltip } from "@/components/ui/tooltip";
import { useCopy } from "@/lib/i18n/admin-context";
import { useLocalStore } from "@/lib/storage/local-store";

import { shellCopy } from "./copy";
import { isSidebarShortcut, isTypingTarget, toggledSidebarState } from "./sidebar-state";
import { applySidebarAttribute, sidebarStore } from "./sidebar-store";

export const SIDEBAR_ID = "admin-sidebar";

function toggleSidebar() {
  const next = toggledSidebarState(sidebarStore.get());
  sidebarStore.set(next);
  applySidebarAttribute(next);
}

/**
 * The button at the bottom of the desktop sidebar that collapses it to an icon rail and back, plus
 * the Ctrl/⌘+B shortcut (ignored while typing). It also keeps `<html data-sidebar>` in step with
 * the store when another tab changes it; the first paint is handled by the inline head script, so
 * nothing here runs before hydration.
 */
export function SidebarToggle() {
  const t = useCopy(shellCopy).sidebar;
  const collapsed = useLocalStore(sidebarStore) === "collapsed";

  useEffect(() => sidebarStore.subscribe(() => applySidebarAttribute(sidebarStore.get())), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isSidebarShortcut(event)) return;
      if (isTypingTarget(event.target as HTMLElement | null)) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const label = collapsed ? t.expand : t.collapse;
  return (
    <Tooltip content={`${label} (${t.shortcut})`} side="right">
      <button
        type="button"
        onClick={toggleSidebar}
        aria-expanded={!collapsed}
        aria-controls={SIDEBAR_ID}
        aria-label={label}
        className="gd-nav-link flex h-10 w-full items-center gap-3 rounded-md px-3 text-left text-label font-semibold text-ink-muted transition-colors duration-150 hover:bg-gold-soft hover:text-ink"
      >
        <Icon
          name={collapsed ? "sidebar-expand" : "sidebar-collapse"}
          size={20}
          className="shrink-0"
        />
        <span aria-hidden="true" className="gd-rail-fade min-w-0 flex-1 truncate">
          {t.collapse}
        </span>
      </button>
    </Tooltip>
  );
}
