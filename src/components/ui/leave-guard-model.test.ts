import { describe, expect, it } from "vitest";

import {
  GUARD_STATE_KEY,
  internalHref,
  shouldInterceptNavigation,
  type AnchorLike,
  type ClickLike,
  waitForGuardRelease,
} from "./leave-guard-model";

const base: ClickLike = {
  defaultPrevented: false,
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
};
const link = (href: string, extra: Partial<AnchorLike> = {}): AnchorLike => ({
  href,
  target: "",
  download: false,
  ...extra,
});
const here = "https://shop.test/admin/products/1?tab=a";

describe("shouldInterceptNavigation", () => {
  it("intercepts a plain same-origin link to another page", () => {
    expect(shouldInterceptNavigation(base, link("https://shop.test/admin/orders"), here)).toBe(
      true,
    );
    expect(shouldInterceptNavigation(base, link("https://shop.test/admin/products/1"), here)).toBe(
      true,
    );
  });

  it("ignores modified, middle, and already-handled clicks", () => {
    const to = link("https://shop.test/admin/orders");
    for (const e of [
      { ...base, metaKey: true },
      { ...base, ctrlKey: true },
      { ...base, shiftKey: true },
      { ...base, altKey: true },
      { ...base, button: 1 },
      { ...base, defaultPrevented: true },
    ]) {
      expect(shouldInterceptNavigation(e, to, here)).toBe(false);
    }
  });

  it("ignores new-tab targets and downloads but not _self", () => {
    expect(
      shouldInterceptNavigation(base, link("https://shop.test/x", { target: "_blank" }), here),
    ).toBe(false);
    expect(
      shouldInterceptNavigation(base, link("https://shop.test/x", { download: true }), here),
    ).toBe(false);
    expect(
      shouldInterceptNavigation(base, link("https://shop.test/x", { target: "_self" }), here),
    ).toBe(true);
  });

  it("ignores other origins and protocols", () => {
    expect(shouldInterceptNavigation(base, link("https://other.test/x"), here)).toBe(false);
    expect(shouldInterceptNavigation(base, link("mailto:a@b.c"), here)).toBe(false);
    expect(shouldInterceptNavigation(base, link("tel:+998"), here)).toBe(false);
  });

  it("ignores hash-only and same-URL links", () => {
    expect(
      shouldInterceptNavigation(base, link("https://shop.test/admin/products/1?tab=a#x"), here),
    ).toBe(false);
    expect(shouldInterceptNavigation(base, link(here), here)).toBe(false);
  });

  it("treats a different query as another page", () => {
    expect(
      shouldInterceptNavigation(base, link("https://shop.test/admin/products/1?tab=b"), here),
    ).toBe(true);
  });
});

describe("internalHref", () => {
  it("keeps path, query and hash", () => {
    expect(internalHref("https://shop.test/a/b?x=1#h")).toBe("/a/b?x=1#h");
  });
});

describe("waitForGuardRelease", () => {
  it("resolves at once when the sentinel is not on the stack", async () => {
    await expect(waitForGuardRelease({ readState: () => ({}) })).resolves.toBeUndefined();
    await expect(waitForGuardRelease({ readState: () => null })).resolves.toBeUndefined();
  });

  it("waits until the sentinel is gone", async () => {
    let calls = 0;
    const readState = () => (++calls < 4 ? { [GUARD_STATE_KEY]: true } : {});
    await waitForGuardRelease({ readState, intervalMs: 1 });
    expect(calls).toBe(4);
  });

  it("gives up after the timeout", async () => {
    await expect(
      waitForGuardRelease({
        readState: () => ({ [GUARD_STATE_KEY]: true }),
        intervalMs: 1,
        timeoutMs: 20,
      }),
    ).resolves.toBeUndefined();
  });
});
