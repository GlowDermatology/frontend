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
 * The round button straddling the desktop sidebar's right border at the brand row's height (the
 * chevron points left while expanded and turns 180° on the rail) that collapses it to an icon rail
 * and back, plus the Ctrl/⌘+B shortcut (ignored while typing). It also keeps `<html data-sidebar>` in step with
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
        className="gd-edge-toggle absolute top-[38px] left-full z-30 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface-raised text-ink-muted shadow-sm transition-[box-shadow,color,scale] duration-200 before:absolute before:-inset-1 before:rounded-full before:content-[''] hover:text-ink hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink active:scale-95 motion-reduce:transition-none"
      >
        <Icon
          name="chevron-left"
          size={16}
          className={`transition-transform duration-200 motion-reduce:transition-none ${collapsed ? "rotate-180" : ""}`}
        />
      </button>
    </Tooltip>
  );
}
