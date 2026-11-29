import { describe, expect, it } from "vitest";

import {
  applyHeroSuggestions,
  defaultHeroChoices,
  heroKeyValue,
  heroTextCurrent,
  heroTextTargets,
  parseHeroKey,
  type HeroTextValues,
} from "./hero-ai";

const empty: HeroTextValues = {
  headline: { uz: "", ru: "", en: "" },
  subtitle: { uz: "", ru: "", en: "" },
  badge: { uz: "", ru: "", en: "" },
  benefits: [],
};

const filled: HeroTextValues = {
  headline: { uz: "Toza teri", ru: "", en: "" },
  subtitle: { uz: "", ru: "", en: "" },
  badge: { uz: "Yangi", ru: "", en: "" },
  benefits: [{ icon: "leaf", text: { uz: "Namlaydi", ru: "", en: "" } }],
};

const s = (key: string, suggested: string, warnings: string[] = []) => ({
  key,
  suggested,
  warnings: warnings as never[],
});

describe("hero keys", () => {
  it("parses texts and icons, and nothing else", () => {
    expect(parseHeroKey("hero.ru.benefit2")).toEqual({
      kind: "text",
      language: "ru",
      part: "benefit2",
    });
    expect(parseHeroKey("hero.icon.3")).toEqual({ kind: "icon", benefit: 3 });
    expect(parseHeroKey("hero.icon.4")).toBeNull();
    expect(parseHeroKey("hero.de.headline")).toBeNull();
    expect(parseHeroKey("texts.uz.name")).toBeNull();
  });

  it("reads the form's value of a key", () => {
    expect(heroKeyValue(filled, "hero.uz.headline")).toBe("Toza teri");
    expect(heroKeyValue(filled, "hero.uz.benefit1")).toBe("Namlaydi");
    expect(heroKeyValue(filled, "hero.uz.benefit2")).toBe("");
    expect(heroKeyValue(filled, "hero.icon.1")).toBe("leaf");
    expect(heroKeyValue(filled, "hero.icon.2")).toBe("");
  });

  it("builds `current` for every text key and the icons that exist", () => {
    const current = heroTextCurrent(filled);
    expect(Object.keys(current)).toHaveLength(19);
    expect(current["hero.uz.headline"]).toBe("Toza teri");
    expect(current["hero.en.benefit3"]).toBe("");
    expect(current["hero.icon.1"]).toBe("leaf");
    expect(current).not.toHaveProperty("hero.icon.2");
    const long = { ...empty, badge: { uz: "x".repeat(40), ru: "", en: "" } };
    expect(heroTextCurrent(long)["hero.uz.badge"]).toHaveLength(24);
  });

  it("lists a request's keys: each part per language, then one icon per benefit", () => {
    expect(heroTextTargets(["ru"], ["headline", "benefit2"])).toEqual([
      "hero.ru.headline",
      "hero.ru.benefit2",
      "hero.icon.2",
    ]);
    expect(heroTextTargets()).toHaveLength(21);
  });
});

describe("defaultHeroChoices", () => {
  it("pre-selects only into empty fields and never an unsupported claim", () => {
    const suggestions = [
      s("hero.uz.headline", "Yangi sarlavha"),
      s("hero.ru.headline", "Заголовок"),
      s("hero.uz.subtitle", "Gipoallergen", ["unsupported_claim"]),
      s("hero.en.subtitle", "Daily care", ["unverified_number"]),
      s("hero.uz.benefit1", "Boshqa matn"),
      s("hero.uz.benefit2", "Yangi afzallik"),
      s("hero.icon.1", "sun"),
      s("hero.icon.2", "moon"),
    ];
    expect(defaultHeroChoices(suggestions, filled)).toEqual([
      "hero.ru.headline",
      "hero.en.subtitle",
      "hero.uz.benefit2",
      "hero.icon.2",
    ]);
  });
});

describe("applyHeroSuggestions", () => {
  const suggestions = [
    s("hero.uz.headline", "[fake] hero.uz.headline"),
    s("hero.ru.headline", "Заголовок"),
    s("hero.uz.badge", "Xit"),
    s("hero.uz.benefit1", "Bir"),
    s("hero.ru.benefit1", "Один"),
    s("hero.ru.benefit2", "Два"),
    s("hero.uz.benefit3", "Uch"),
    s("hero.icon.1", "sparkles"),
    s("hero.icon.2", "sun"),
    s("hero.icon.3", "moon"),
  ];

  it("writes the chosen texts and leaves the rest of the form alone", () => {
    const { values, applied } = applyHeroSuggestions(filled, suggestions, [
      "hero.ru.headline",
      "hero.uz.badge",
    ]);
    expect(values.headline).toEqual({ uz: "Toza teri", ru: "Заголовок", en: "" });
    expect(values.badge.uz).toBe("Xit");
    expect(values.benefits).toEqual(filled.benefits);
    expect(applied).toEqual(["hero.uz.badge", "hero.ru.headline"]);
    // The input is not changed.
    expect(filled.headline.ru).toBe("");
  });

  it("adds a benefit with its icon only when it gets an Uzbek text", () => {
    const all = suggestions.map((entry) => entry.key);
    const { values, applied } = applyHeroSuggestions(empty, suggestions, all);
    expect(values.benefits).toEqual([
      { icon: "sparkles", text: { uz: "Bir", ru: "Один", en: "" } },
      // benefit 2 has only a Russian text: not added; benefit 3 moves up, without a gap.
      { icon: "moon", text: { uz: "Uch", ru: "", en: "" } },
    ]);
    expect(applied).not.toContain("hero.ru.benefit2");
    expect(applied).not.toContain("hero.icon.2");
    expect(applied).toEqual(
      expect.arrayContaining([
        "hero.uz.benefit1",
        "hero.ru.benefit1",
        "hero.icon.1",
        "hero.icon.3",
      ]),
    );
  });

  it("gives a new benefit the suggested icon even when the icon was not ticked", () => {
    const { values, applied } = applyHeroSuggestions(empty, suggestions, ["hero.uz.benefit1"]);
    expect(values.benefits).toEqual([{ icon: "sparkles", text: { uz: "Bir", ru: "", en: "" } }]);
    expect(applied).toEqual(["hero.uz.benefit1"]);
  });

  it("changes an existing benefit's translation or icon without needing a new Uzbek text", () => {
    const { values, applied } = applyHeroSuggestions(filled, suggestions, [
      "hero.ru.benefit1",
      "hero.icon.1",
      "hero.icon.2",
    ]);
    expect(values.benefits).toEqual([
      { icon: "sparkles", text: { uz: "Namlaydi", ru: "Один", en: "" } },
    ]);
    expect(applied).toEqual(["hero.ru.benefit1", "hero.icon.1"]);
  });

  it("ignores an unknown icon, an empty suggestion and keys that were not suggested", () => {
    const odd = [
      s("hero.uz.headline", "  "),
      s("hero.icon.1", "rocket"),
      s("hero.uz.benefit1", "Bir"),
    ];
    const { values, applied } = applyHeroSuggestions(empty, odd, [
      "hero.uz.headline",
      "hero.icon.1",
      "hero.uz.benefit1",
      "hero.en.badge",
    ]);
    expect(values.headline.uz).toBe("");
    expect(values.benefits).toEqual([{ icon: "droplet", text: { uz: "Bir", ru: "", en: "" } }]);
    expect(applied).toEqual(["hero.uz.benefit1"]);
  });

  it("clips a text to its field's limit", () => {
    const { values } = applyHeroSuggestions(
      empty,
      [s("hero.uz.badge", "x".repeat(40))],
      ["hero.uz.badge"],
    );
    expect(values.badge.uz).toHaveLength(24);
  });
});
