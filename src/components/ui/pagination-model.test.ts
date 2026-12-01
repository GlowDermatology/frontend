import type { Route } from "next";
import { describe, expect, it } from "vitest";

import {
  buildPaginationModel,
  fillPageHref,
  pageHrefTemplate,
  pageItems,
  pageRange,
  parseGoToPage,
  resolvePaginationText,
  type PaginationLabels,
} from "./pagination-model";

const hrefFor = (page: number, size?: number): Route =>
  `/list?${size ? `size=${size}&` : ""}${page > 1 ? `page=${page}` : ""}` as Route;

describe("pageItems", () => {
  it("lists every page up to seven", () => {
    expect(pageItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(1, 1)).toEqual([1]);
  });
  it("puts gaps between distant pages", () => {
    expect(pageItems(1, 129)).toEqual([1, 2, 3, "gap", 129]);
    expect(pageItems(5, 129)).toEqual([1, "gap", 4, 5, 6, "gap", 129]);
    expect(pageItems(129, 129)).toEqual([1, "gap", 127, 128, 129]);
  });
});

describe("pageRange", () => {
  it("computes the shown rows", () => {
    expect(pageRange(2, 20, 312)).toEqual({ from: 21, to: 40 });
    expect(pageRange(16, 20, 312)).toEqual({ from: 301, to: 312 });
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0 });
  });
});

describe("parseGoToPage", () => {
  it("accepts whole numbers in range", () => {
    expect(parseGoToPage("7", 16)).toEqual({ ok: true, page: 7 });
    expect(parseGoToPage(" 16 ", 16)).toEqual({ ok: true, page: 16 });
    expect(parseGoToPage("1", 16)).toEqual({ ok: true, page: 1 });
  });
  it("rejects everything else", () => {
    for (const bad of ["", "0", "17", "-1", "1.5", "abc", "1e2", "99999999999"]) {
      expect(parseGoToPage(bad, 16)).toEqual({ ok: false });
    }
  });
});

describe("page href template", () => {
  it("fills any page into the list URL", () => {
    const template = pageHrefTemplate(hrefFor);
    expect(fillPageHref(template, 42)).toBe("/list?page=42");
    expect(fillPageHref(template, 1)).toBe("/list?page=1");
  });
});

describe("buildPaginationModel", () => {
  it("builds links, items and size choices", () => {
    const model = buildPaginationModel({
      page: 2,
      pageCount: 10,
      hrefFor,
      pageSize: 20,
      sizes: [20, 50],
    });
    expect(model.first).toBe("/list?");
    expect(model.previous).toBe("/list?");
    expect(model.next).toBe("/list?page=3");
    expect(model.last).toBe("/list?page=10");
    expect(model.sizes).toEqual([
      { size: 20, href: "/list?size=20&" },
      { size: 50, href: "/list?size=50&" },
    ]);
  });
  it("has no first/previous on page 1, no next/last on the last page", () => {
    const a = buildPaginationModel({ page: 1, pageCount: 3, hrefFor });
    expect(a.first).toBeNull();
    expect(a.previous).toBeNull();
    const b = buildPaginationModel({ page: 3, pageCount: 3, hrefFor });
    expect(b.next).toBeNull();
    expect(b.last).toBeNull();
  });
  it("hides the size menu without a choice", () => {
    expect(buildPaginationModel({ page: 1, pageCount: 3, hrefFor, sizes: [20] }).sizes).toEqual([]);
    expect(buildPaginationModel({ page: 1, pageCount: 3, hrefFor }).sizes).toEqual([]);
  });
  it("treats an empty list as one page", () => {
    expect(buildPaginationModel({ page: 1, pageCount: 0, hrefFor }).pageCount).toBe(1);
  });
});

describe("resolvePaginationText", () => {
  const labels: PaginationLabels = {
    nav: "Pages",
    first: "First",
    previous: "Previous",
    next: "Next",
    last: "Last",
    page: (n) => `Page ${n}`,
    pageOf: (n, t) => `Page ${n} of ${t}`,
    firstPageReason: "first",
    lastPageReason: "last",
    pageSize: "Rows per page",
    rows: (n) => `${n} rows`,
    goTo: "Go to page",
    goToSubmit: "Go",
    goToInvalid: (n) => `Enter 1 to ${n}`,
  };
  it("evaluates the function labels for the model", () => {
    const model = buildPaginationModel({
      page: 2,
      pageCount: 4,
      hrefFor,
      pageSize: 20,
      sizes: [20, 50],
    });
    const text = resolvePaginationText(labels, model);
    expect(text.pageOf).toBe("Page 2 of 4");
    expect(text.goToInvalid).toBe("Enter 1 to 4");
    expect(text.pageNames[3]).toBe("Page 3");
    expect(text.sizeNames).toEqual({ 20: "20 rows", 50: "50 rows" });
  });
  it("names the current size even without a size choice", () => {
    const model = buildPaginationModel({
      page: 1,
      pageCount: 1,
      hrefFor,
      pageSize: 12,
      sizes: [12],
    });
    expect(resolvePaginationText(labels, model).sizeNames).toEqual({ 12: "12 rows" });
  });
});
