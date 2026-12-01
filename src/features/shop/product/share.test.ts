import { describe, expect, it, vi } from "vitest";

import { canonicalUrl, shareMethod, shareProduct } from "./share";

const data = {
  title: "Serum",
  text: "Glow",
  url: "https://glowderma.uz/mahsulotlar/serum?utm=x#a",
};

describe("shareMethod", () => {
  it("uses the share sheet when the browser has one", () => {
    expect(shareMethod({ share: async () => {} }, data)).toBe("share");
  });

  it("falls back to the clipboard without it, or when canShare refuses", () => {
    expect(shareMethod({}, data)).toBe("copy");
    expect(shareMethod({ share: async () => {}, canShare: () => false }, data)).toBe("copy");
  });
});

describe("shareProduct", () => {
  it("shares the canonical URL without the query", async () => {
    const share = vi.fn(async () => {});
    expect(await shareProduct({ share }, data)).toBe("shared");
    expect(share).toHaveBeenCalledWith({ ...data, url: "https://glowderma.uz/mahsulotlar/serum" });
  });

  it("treats a closed share sheet as a choice", async () => {
    const abort = Object.assign(new Error("closed"), { name: "AbortError" });
    const writeText = vi.fn(async () => {});
    const result = await shareProduct({ share: () => Promise.reject(abort), writeText }, data);
    expect(result).toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link when there is no share sheet or it fails otherwise", async () => {
    const writeText = vi.fn(async () => {});
    expect(await shareProduct({ writeText }, data)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith("https://glowderma.uz/mahsulotlar/serum");
    const failing = { share: () => Promise.reject(new Error("nope")), writeText };
    expect(await shareProduct(failing, data)).toBe("copied");
  });

  it("reports a failure when nothing works", async () => {
    expect(await shareProduct({}, data)).toBe("failed");
    expect(await shareProduct({ writeText: () => Promise.reject(new Error("denied")) }, data)).toBe(
      "failed",
    );
  });
});

describe("canonicalUrl", () => {
  it("drops query and hash", () => {
    expect(canonicalUrl("https://x.uz/a?b=1#c")).toBe("https://x.uz/a");
  });
});
