/**
 * The keys that open the palette: Ctrl/⌘+K anywhere (even while typing: it is the palette's own
 * chord), and `/` when the focus is not in a field. Pure, so it is unit-tested.
 */

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export type PaletteKey = "toggle" | "open" | null;

export function paletteKey(event: KeyLike, typing: boolean): PaletteKey {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
    return event.key.toLowerCase() === "k" ? "toggle" : null;
  }
  if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !typing) {
    return "open";
  }
  return null;
}

/** Whether the platform is Apple's (⌘K instead of Ctrl K). Read in the browser only. */
export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = data?.platform ?? navigator.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}
