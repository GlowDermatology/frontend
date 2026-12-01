/**
 * The product page's Share button, with the browser injected (pure; unit-tested): the native share
 * sheet when the browser has one, else the canonical link goes to the clipboard.
 */

export interface ShareData {
  title: string;
  text: string;
  url: string;
}

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>;
  /** `navigator.canShare`, when the browser has it. */
  canShare?: (data: ShareData) => boolean;
  writeText?: (text: string) => Promise<void>;
}

export type ShareResult = "shared" | "copied" | "cancelled" | "failed";

/** Which route to take: the sheet when `share` exists (and `canShare` agrees), else the clipboard. */
export function shareMethod(env: ShareEnv, data: ShareData): "share" | "copy" {
  if (typeof env.share !== "function") return "copy";
  if (typeof env.canShare === "function" && !env.canShare(data)) return "copy";
  return "share";
}

function isAbort(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

/** The canonical link: no query string, no hash. */
export function canonicalUrl(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? url;
}

export async function shareProduct(env: ShareEnv, input: ShareData): Promise<ShareResult> {
  const data = { ...input, url: canonicalUrl(input.url) };
  if (shareMethod(env, data) === "share") {
    try {
      await env.share?.(data);
      return "shared";
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (isAbort(error)) return "cancelled";
      // Any other refusal falls through to the clipboard.
    }
  }
  try {
    if (!env.writeText) return "failed";
    await env.writeText(data.url);
    return "copied";
  } catch {
    return "failed";
  }
}
