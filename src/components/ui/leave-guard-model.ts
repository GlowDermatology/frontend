/** The parts of a click the guard looks at (a `MouseEvent` fits). */
export interface ClickLike {
  defaultPrevented: boolean;
  /** 0 = primary. */
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** The parts of an `<a>` the guard looks at; `href` is the resolved (absolute) one, like `a.href`. */
export interface AnchorLike {
  href: string;
  target: string;
  download: boolean;
}

/**
 * Whether a click on a link is an in-app navigation the unsaved-changes guard must stop: a plain
 * primary click on a same-origin link to another page. Modified clicks (new tab / window), middle
 * clicks, `target="_blank"` (any target other than the window itself), downloads, other origins
 * or protocols, hash-only jumps and links to the page we are on are left alone.
 */
export function shouldInterceptNavigation(
  event: ClickLike,
  anchor: AnchorLike,
  currentUrl: string,
): boolean {
  if (event.defaultPrevented) return false;
  if (event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (anchor.download) return false;
  if (anchor.target !== "" && anchor.target !== "_self") return false;
  let target: URL;
  let current: URL;
  try {
    target = new URL(anchor.href, currentUrl);
    current = new URL(currentUrl);
  } catch {
    return false;
  }
  if (target.origin !== current.origin) return false;
  // Same page (with or without a hash): a hash-only jump or a link to where we already are.
  if (target.pathname === current.pathname && target.search === current.search) return false;
  return true;
}

/** The in-app target of a link: path, query and hash, for `router.push`. */
export function internalHref(anchorHref: string): string {
  const url = new URL(anchorHref);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Marks the history entry the back-button trap pushes. */
export const GUARD_STATE_KEY = "__gdLeaveGuard";

/**
 * Resolves once the back-button trap's sentinel entry is gone from the history (or after
 * `timeoutMs`). The trap drops it asynchronously (`history.back()`) a render after the form stops
 * being dirty, so a programmatic navigation right after a save (`router.replace` to the new
 * record) must wait for it: replacing the sentinel entry and then stepping back would land on the
 * old URL.
 */
export function waitForGuardRelease(
  options: {
    readState?: () => unknown;
    intervalMs?: number;
    timeoutMs?: number;
  } = {},
): Promise<void> {
  const {
    readState = () => (typeof window === "undefined" ? null : window.history.state),
    intervalMs = 16,
    timeoutMs = 1000,
  } = options;
  const engaged = () => {
    const state = readState();
    return typeof state === "object" && state !== null && GUARD_STATE_KEY in state;
  };
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (!engaged() || Date.now() - started >= timeoutMs) resolve();
      else setTimeout(check, intervalMs);
    };
    check();
  });
}
