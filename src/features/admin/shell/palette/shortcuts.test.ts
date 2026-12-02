import { describe, expect, it } from "vitest";

import { paletteKey, type KeyLike } from "./shortcuts";

const key = (name: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key: name,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe("paletteKey", () => {
  it("Ctrl/⌘+K toggles, even while typing", () => {
    expect(paletteKey(key("k", { ctrlKey: true }), false)).toBe("toggle");
    expect(paletteKey(key("K", { metaKey: true }), true)).toBe("toggle");
  });

  it("other chords are not ours", () => {
    expect(paletteKey(key("b", { ctrlKey: true }), false)).toBeNull();
    expect(paletteKey(key("k", { ctrlKey: true, shiftKey: true }), false)).toBeNull();
    expect(paletteKey(key("k", { ctrlKey: true, altKey: true }), false)).toBeNull();
  });

  it("/ opens only when not typing and without modifiers", () => {
    expect(paletteKey(key("/"), false)).toBe("open");
    expect(paletteKey(key("/"), true)).toBeNull();
    expect(paletteKey(key("/", { ctrlKey: true }), false)).toBeNull();
    expect(paletteKey(key("k"), false)).toBeNull();
  });
});
