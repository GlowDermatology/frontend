/**
 * The desktop sidebar's expanded / collapsed preference, pure and dependency-free: shared by the
 * inline head script (which sets `<html data-sidebar>` before the first paint), the client store
 * and the keyboard shortcut. The value lives in `localStorage` under `SIDEBAR_KEY`, in the envelope
 * `createLocalStore` writes (`{ v, data }`), so it survives browser restarts.
 */

export const SIDEBAR_KEY = "gd_admin_sidebar";
export const SIDEBAR_VERSION = 1;

export const SIDEBAR_STATES = ["expanded", "collapsed"] as const;
export type SidebarState = (typeof SIDEBAR_STATES)[number];

/** The aside's width in px per state; `globals.css` (`--gd-aside-w`, `.gd-main`) mirrors it. */
export const SIDEBAR_WIDTH: Record<SidebarState, number> = { expanded: 248, collapsed: 76 };
/** The page column's base cap (px) at the expanded width. */
export const MAIN_MAX_WIDTH = 1280;

/** The page column's max width: the cap grows by exactly the width the aside gives up. */
export function mainMaxWidth(state: SidebarState): number {
  return MAIN_MAX_WIDTH + SIDEBAR_WIDTH.expanded - SIDEBAR_WIDTH[state];
}

/** A stored value as a state, or `undefined` when it is not one (the store then uses its fallback). */
export function parseSidebarState(value: unknown): SidebarState | undefined {
  return value === "expanded" || value === "collapsed" ? value : undefined;
}

export function toggledSidebarState(state: SidebarState): SidebarState {
  return state === "collapsed" ? "expanded" : "collapsed";
}

/**
 * The inline head script: marks `<html data-sidebar="collapsed">` while the HTML is parsed, so the
 * first paint already has the narrow rail (no flash of the wide sidebar). Reads the same envelope
 * the store writes; any failure (blocked storage, corrupt value) leaves the default.
 */
export function buildSidebarScript(key: string = SIDEBAR_KEY, version: number = SIDEBAR_VERSION) {
  return (
    `(function(){try{var r=localStorage.getItem(${JSON.stringify(key)});` +
    `if(!r)return;var e=JSON.parse(r);` +
    `if(e&&e.v===${version}&&e.data==="collapsed")document.documentElement.dataset.sidebar="collapsed";` +
    `}catch(_){}})();`
  );
}

export const SIDEBAR_SCRIPT = buildSidebarScript();

/** The slice of a keyboard event the shortcut needs. */
export interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
}

/** Ctrl+B (⌘+B on a Mac), without other modifiers. */
export function isSidebarShortcut(event: ShortcutEvent): boolean {
  return (
    event.key.toLowerCase() === "b" &&
    (event.ctrlKey || event.metaKey) &&
    !(event.ctrlKey && event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    !event.isComposing
  );
}

/** The slice of an element the typing check needs. */
export interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
}

/** Whether keyboard input is going into a text field (the shortcut must not steal it). */
export function isTypingTarget(target: TargetLike | null): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}
