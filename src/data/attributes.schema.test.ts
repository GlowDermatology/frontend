import { describe, expect, it } from "vitest";

import { attributeSchemas, EMPTY_ATTRIBUTE } from "./attributes.schema";

const valid = {
  slug: "la-roche-posay",
  name: { uz: "La Roche-Posay", ru: "", en: "" },
  isActive: true,
};

describe("attribute schemas", () => {
  const { form, edit, slug, kind } = attributeSchemas.en;

  it("accepts a brand with only the Uzbek name", () => {
    expect(form.safeParse(valid).success).toBe(true);
  });

  it("refuses an empty form", () => {
    expect(form.safeParse(EMPTY_ATTRIBUTE).success).toBe(false);
  });

  it("requires the Uzbek name (2-60) and caps the others at 60", () => {
    expect(form.safeParse({ ...valid, name: { ...valid.name, uz: "A" } }).success).toBe(false);
    expect(form.safeParse({ ...valid, name: { ...valid.name, ru: "x".repeat(61) } }).success).toBe(
      false,
    );
    expect(form.safeParse({ ...valid, name: { ...valid.name, en: "x".repeat(60) } }).success).toBe(
      true,
    );
  });

  it("refuses a bad or reserved slug", () => {
    for (const bad of ["a", "Upper", "has space", "x".repeat(41), "order", "none"]) {
      expect(form.safeParse({ ...valid, slug: bad }).success, bad).toBe(false);
    }
    expect(slug.safeParse("order").success).toBe(false);
    expect(slug.safeParse("oily").success).toBe(true);
  });

  it("edits everything but the slug", () => {
    expect(edit.safeParse({ name: valid.name, isActive: false }).success).toBe(true);
    expect("slug" in edit.shape).toBe(false);
  });

  it("knows the three kinds only", () => {
    expect(kind.safeParse("brands").success).toBe(true);
    expect(kind.safeParse("skin-types").success).toBe(true);
    expect(kind.safeParse("concerns").success).toBe(true);
    expect(kind.safeParse("categories").success).toBe(false);
  });

  it("words the refusals in each admin language", () => {
    const messages = (locale: "uz" | "ru") => {
      const result = attributeSchemas[locale].form.safeParse(EMPTY_ATTRIBUTE);
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(messages("uz").length).toBeGreaterThan(0);
    expect(messages("uz")).not.toEqual(messages("ru"));
  });
});
