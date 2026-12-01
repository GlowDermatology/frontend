import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AttributeMultiSelect } from "../products/attribute-multi-select";
import { productsCopy } from "../products/copy";
import { AttributesTableHead } from "./attributes-table";
import { attributesCopy } from "./copy";

/** Render smoke of the attributes table header and of the product editor's multi-select. */
describe("AttributesTableHead", () => {
  it.each(["uz", "ru", "en"] as const)("renders every column in %s", (locale) => {
    const t = attributesCopy[locale].list;
    const html = renderToStaticMarkup(
      createElement("table", null, createElement(AttributesTableHead, { t })),
    );
    for (const label of [t.order, t.name, t.slug, t.products, t.status, t.actions]) {
      expect(html).toContain(label);
    }
    expect(html.match(/<th /g)).toHaveLength(6);
    expect(html).toContain('scope="col"');
  });

  it("has a name, a footer and a tab label for each kind in every language", () => {
    for (const locale of ["uz", "ru", "en"] as const) {
      for (const kind of ["brands", "skin-types", "concerns"] as const) {
        const k = attributesCopy[locale].kinds[kind];
        expect(k.tab).not.toBe("");
        expect(k.eyebrow("3")).toContain("3");
        expect(k.footer).not.toBe("");
      }
    }
  });
});

describe("AttributeMultiSelect", () => {
  const t = productsCopy.en.editor.attributes;
  const options = [
    {
      id: 1,
      slug: "dry",
      name: { uz: "Quruq", ru: "", en: "" },
      position: 0,
      isActive: true,
      productCount: 0,
    },
    {
      id: 2,
      slug: "oily",
      name: { uz: "Yog‘li", ru: "", en: "" },
      position: 1,
      isActive: false,
      productCount: 0,
    },
  ];
  const texts = {
    label: t.skinTypes,
    pick: t.pick,
    none: t.none,
    noOptions: t.noOptions,
    allPicked: t.allPicked,
    inactive: t.inactive,
    unknown: t.unknown,
    limit: t.limit("20"),
    remove: t.remove,
  };
  const render = (value: number[]) =>
    renderToStaticMarkup(
      createElement(AttributeMultiSelect, { options, value, onChange: () => {}, texts }),
    );

  it("shows chosen values as removable chips, an inactive one with its badge", () => {
    const html = render([1, 2]);
    expect(html).toContain("Quruq");
    expect(html).toContain("Yog‘li");
    expect(html).toContain(t.inactive);
    expect(html).toContain(t.remove("Quruq"));
  });

  it("says nothing is chosen, and keeps a chip for an id the list no longer knows", () => {
    expect(render([])).toContain(t.none);
    expect(render([99])).toContain(t.unknown);
  });
});
