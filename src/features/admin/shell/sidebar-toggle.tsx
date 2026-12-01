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
 * The button in the desktop sidebar's brand row (← while expanded, → on the rail) that collapses it to an icon rail and back, plus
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
        className="gd-brand-toggle flex size-9 items-center justify-center rounded-md text-ink-muted hover:bg-gold-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink"
      >
        <Icon name={collapsed ? "chevrons-right" : "chevrons-left"} size={20} />
      </button>
    </Tooltip>
  );
}
