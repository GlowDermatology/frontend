import type { Route } from "next";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { getShopDictionary } from "../content";
import { SearchBox } from "./search-box";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/form", () => ({
  default: ({ action, children, ...rest }: { action: string; children: ReactNode }) =>
    createElement("form", { action, ...rest }, children),
}));

describe("SearchBox hero variant", () => {
  it("renders a GET form with the field, the icon and the gold submit button", () => {
    const dict = getShopDictionary("uz");
    const html = renderToStaticMarkup(
      createElement(SearchBox, {
        locale: "uz",
        action: "/uz/catalog" as Route,
        variant: "hero",
        label: "Qidirish",
        placeholder: "Mahsulot",
        submitLabel: "Qidirish",
        copy: dict.search,
      }),
    );
    expect(html).toContain('role="search"');
    expect(html).toContain('name="q"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain("bg-gold");
    expect(html).toContain('type="submit"');
    expect(html).not.toContain('role="listbox"');
  });
});
