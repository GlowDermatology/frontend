import { describe, expect, it } from "vitest";

import type { AdminSearchResults } from "@/domain/admin-search";

import { liveCopy } from "../live-copy";
import { accessibleNavItems, canManageStaff, NAV_ITEMS, SPECIALIST_NAV_ITEMS } from "../nav-items";
import {
  actionEntries,
  pageEntries,
  recentEntries,
  searchRows,
  serverEntries,
  smartEntries,
} from "./builders";
import { buildSections, flatten, matchScore, moveActive, rankEntries } from "./entries";
import { parseQuery } from "./query";

const t = liveCopy.en.palette;
const tUz = liveCopy.uz.palette;

const SERVER: AdminSearchResults = {
  orders: [
    { id: 10248, status: "processing", total: 450_000, customerName: "Dilnoza", createdAt: "" },
  ],
  customers: [
    { id: "7", name: "Dilnoza Karimova", phoneMasked: "+998 ** *** 45 67", ordersCount: 3 },
  ],
  products: [
    {
      id: "p1",
      name: "Dilnoza serum",
      sku: "SKU-1",
      price: 90_000,
      thumbnailUrl: null,
      status: "active",
    },
  ],
  specialists: [{ id: "3", name: "Dr. Dilnoza", slug: "dilnoza" }],
};

function sectionsFor(
  raw: string,
  options: { server?: AdminSearchResults; workspace?: "admin" | "specialist" } = {},
) {
  const workspace = options.workspace ?? "admin";
  const parsed = parseQuery(raw);
  const admin = workspace === "admin";
  const server =
    options.server && admin
      ? serverEntries(options.server, { t, money: (v) => `${v} UZS`, status: (s) => s })
      : { orders: [], customers: [], products: [], specialists: [] };
  return buildSections({
    parsed,
    pages: pageEntries(workspace, true, "en", t),
    actions: actionEntries({ workspace, t, sidebarCollapsed: false }),
    recent: admin
      ? recentEntries(
          [
            { kind: "order", id: "10240", title: "Order No. 10240" },
            { kind: "customer", id: "9", title: "Aziz" },
          ],
          t,
        )
      : [],
    smart: admin ? smartEntries(parsed, t) : [],
    searchRows: admin ? searchRows(parsed, t) : [],
    server,
  });
}

const groups = (sections: ReturnType<typeof sectionsFor>) => sections.map((s) => s.group);

describe("role filtering of the pages", () => {
  it("a non-manager does not get the manager-only pages; a manager does", () => {
    expect(accessibleNavItems("admin", false).some((i) => i.section === "staff")).toBe(false);
    expect(accessibleNavItems("admin", true).some((i) => i.section === "staff")).toBe(true);
    expect(accessibleNavItems("admin", false)).toHaveLength(
      NAV_ITEMS.filter((i) => !i.managerOnly).length,
    );
  });

  it("the specialist workspace lists only its own pages, whatever the manager flag", () => {
    expect(accessibleNavItems("specialist", true)).toEqual(SPECIALIST_NAV_ITEMS);
    const pages = pageEntries("specialist", true, "en", t).map((p) => p.href);
    expect(pages).toEqual(SPECIALIST_NAV_ITEMS.map((i) => i.href));
    expect(pages).not.toContain("/admin/orders");
  });

  it("the palette lists exactly the sidebar's pages for the role", () => {
    const palette = pageEntries("admin", false, "en", t).map((p) => p.href);
    expect(palette).toEqual(accessibleNavItems("admin", false).map((i) => i.href));
  });

  it("canManageStaff follows the manager and superuser flags", () => {
    expect(canManageStaff({ is_manager: true })).toBe(true);
    expect(canManageStaff({ is_superuser: true })).toBe(true);
    expect(canManageStaff({})).toBe(false);
  });

  it("a specialist's actions are theme, sidebar and sign-out only", () => {
    const ids = actionEntries({ workspace: "specialist", t, sidebarCollapsed: false }).map(
      (a) => a.id,
    );
    expect(ids).toEqual(["action:toggleTheme", "action:collapseSidebar", "action:signOut"]);
    const admin = actionEntries({ workspace: "admin", t, sidebarCollapsed: true }).map((a) => a.id);
    expect(admin).toContain("action:newProduct");
    expect(admin).toContain("action:expandSidebar");
    expect(admin).not.toContain("action:collapseSidebar");
  });
});

describe("local ranking", () => {
  it("matches a page by its name in any language and shows the current language's", () => {
    const pages = pageEntries("admin", true, "en", t);
    const byUzbek = rankEntries(pages, "buyurt").map((r) => r.entry.title);
    expect(byUzbek[0]).toBe("Orders");
    const byRussian = rankEntries(pages, "заказ").map((r) => r.entry.title);
    expect(byRussian[0]).toBe("Orders");
    expect(
      rankEntries(pageEntries("admin", true, "ru", liveCopy.ru.palette), "buyurt")[0]?.entry.title,
    ).toBe("Заказы");
  });

  it("ignores Uzbek apostrophes and case", () => {
    const pages = pageEntries("admin", true, "uz", tUz);
    expect(rankEntries(pages, "TOLOVLAR")[0]?.entry.title).toBe("To‘lovlar");
    expect(rankEntries(pages, "to'lov")[0]?.entry.title).toBe("To‘lovlar");
  });

  it("scores exact over prefix over word-start over substring, and drops non-matches", () => {
    expect(matchScore("Orders", "orders")).toBe(100);
    expect(matchScore("Orders list", "ord")).toBe(80);
    expect(matchScore("New order", "ord")).toBe(60);
    expect(matchScore("Reorder", "ord")).toBe(40);
    expect(matchScore("Orders", "xyz")).toBe(0);
    expect(matchScore("Delivery issues", "issues deli")).toBeGreaterThan(0);
  });

  it("keeps the order of equal scores", () => {
    const pages = pageEntries("admin", true, "en", t);
    const all = rankEntries(pages, "");
    expect(all.map((r) => r.entry.id)).toEqual(pages.map((p) => p.id));
  });

  it("moveActive wraps around", () => {
    expect(moveActive(0, -1, 3)).toBe(2);
    expect(moveActive(2, 1, 3)).toBe(0);
    expect(moveActive(0, 1, 0)).toBe(0);
  });
});

describe("buildSections", () => {
  it("empty query: Recent, then the top pages, then the actions", () => {
    const sections = sectionsFor("");
    expect(groups(sections)).toEqual(["recent", "pages", "actions"]);
    expect(sections[1]?.entries).toHaveLength(6);
    expect(sections[2]?.entries.length).toBeGreaterThan(0);
  });

  it("empty query in the specialist workspace has no recent records", () => {
    expect(groups(sectionsFor("", { workspace: "specialist" }))).toEqual(["pages", "actions"]);
  });

  it("> shows actions only, filtered by what follows", () => {
    const all = sectionsFor(">");
    expect(groups(all)).toEqual(["actions"]);
    const theme = sectionsFor(">theme");
    expect(flatten(theme).map((e) => e.id)).toEqual(["action:toggleTheme"]);
    expect(groups(sectionsFor(">zzzz"))).toEqual([]);
  });

  it("an order number puts «Open order» first, then the server's rows", () => {
    const sections = sectionsFor("#10248", { server: SERVER });
    const first = flatten(sections)[0]!;
    expect(first.id).toBe("smart:order:10248");
    expect(first.href).toBe("/admin/orders/10248");
    expect(first.title).toBe("Open order #10248");
    expect(first.recordTitle).toBe("Order #10248");
  });

  it("a phone adds «Search customers by phone» before the server answers", () => {
    const sections = sectionsFor("+998 90 123 45 67");
    expect(sections[0]?.group).toBe("smart");
    expect(sections[0]?.entries[0]).toMatchObject({
      id: "smart:phone",
      href: "/admin/customers?q=%2B998901234567",
    });
  });

  it("a name lists the server's rows by kind, then «search in» rows, then weaker pages", () => {
    const sections = sectionsFor("dilnoza", { server: SERVER });
    expect(groups(sections)).toEqual(["orders", "customers", "products", "specialists", "search"]);
    const search = sections.find((s) => s.group === "search")!;
    expect(search.entries.map((e) => e.href)).toEqual([
      "/admin/orders?q=dilnoza",
      "/admin/customers?q=dilnoza",
      "/admin/products?q=dilnoza",
    ]);
  });

  it("instant rows exist before the server answers (loading)", () => {
    expect(groups(sectionsFor("dilnoza"))).toEqual(["search"]);
  });

  it("a page whose name starts with the term goes before the server's rows", () => {
    const sections = sectionsFor("orde", { server: SERVER });
    expect(sections[0]?.group).toBe("pages");
    expect(sections[0]?.entries[0]?.title).toBe("Orders");
  });

  it("a prefix restricts the kinds and drops pages and actions", () => {
    const sections = sectionsFor("c:dilnoza", { server: SERVER });
    expect(groups(sections)).toEqual(["customers", "search"]);
    expect(sections[1]?.entries.map((e) => e.id)).toEqual(["search:customers"]);
  });

  it("a bare prefix lists the recent records of that kind", () => {
    expect(flatten(sectionsFor("o:")).map((e) => e.id)).toEqual(["recent:order:10240"]);
    expect(flatten(sectionsFor("c:")).map((e) => e.id)).toEqual(["recent:customer:9"]);
  });

  it("the specialist workspace gets pages and actions only, never record sections", () => {
    const sections = sectionsFor("orders", { workspace: "specialist", server: SERVER });
    expect(groups(sections).filter((g) => g !== "pages" && g !== "actions")).toEqual([]);
  });

  it("server rows carry icon, title, subtitle and a right-aligned hint", () => {
    const rows = serverEntries(SERVER, { t, money: (v) => `${v} UZS`, status: () => "Processing" });
    expect(rows.orders[0]).toMatchObject({
      title: "Order #10248",
      subtitle: "Dilnoza · Processing",
      hint: "450000 UZS",
      href: "/admin/orders/10248",
    });
    expect(rows.customers[0]).toMatchObject({
      subtitle: "+998 ** *** 45 67",
      hint: "3 orders",
      href: "/admin/customers/7",
    });
    expect(rows.products[0]).toMatchObject({ subtitle: "SKU-1", hint: "90000 UZS" });
    expect(rows.specialists[0]).toMatchObject({
      subtitle: "dilnoza",
      href: "/admin/specialists/3",
    });
  });
});

describe("the New appointment action", () => {
  it("opens the board with the booking dialog parameter", () => {
    const action = actionEntries({ workspace: "admin", t, sidebarCollapsed: false }).find(
      (a) => a.id === "action:newAppointment",
    );
    expect(action?.href).toBe("/admin/appointments?new=1");
  });
});
