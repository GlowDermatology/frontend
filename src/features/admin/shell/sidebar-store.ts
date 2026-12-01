"use client";

import { createLocalStore } from "@/lib/storage/local-store";

import {
  SIDEBAR_KEY,
  SIDEBAR_VERSION,
  parseSidebarState,
  type SidebarState,
} from "./sidebar-state";

/** The desktop sidebar preference (`localStorage`, survives restarts). */
export const sidebarStore = createLocalStore<SidebarState>(SIDEBAR_KEY, {
  version: SIDEBAR_VERSION,
  validate: parseSidebarState,
  fallback: "expanded",
});

/** Mirrors the state onto `<html data-sidebar>`, which the CSS (and the head script) key on. */
export function applySidebarAttribute(state: SidebarState) {
  if (typeof document === "undefined") return;
  if (state === "collapsed") document.documentElement.dataset.sidebar = "collapsed";
  else delete document.documentElement.dataset.sidebar;
}
