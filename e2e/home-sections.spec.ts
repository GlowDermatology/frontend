import { readFileSync } from "node:fs";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { toast, watchPage } from "./helpers";

/**
 * The admin «Bosh sahifa» (admin contract §2.21) against the live stack: every landing section is
 * automatic until staff fill it by hand; a save shows on the website at once (the action
 * revalidates the storefront's `shop:home`), a pick customers could not see is refused with its
 * name, and «Avtomatik» brings a section back. Every section is left automatic again, so the specs
 * that check the landing's layout see it as before.
 */

const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const card = (page: Page, key: string) => page.locator(`[data-home-section="${key}"]`);

async function axeViolations(page: Page, selector: string) {
  await page.addScriptTag({ content: AXE_SOURCE });
  return page.evaluate(async (scope) => {
    const result = await (
      window as unknown as {
        axe: {
          run: (
            context: unknown,
            options: unknown,
          ) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: unknown }> }> }>;
        };
      }
    ).axe.run(document.querySelector(scope), {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    return result.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) }));
  }, selector);
}

async function openPage(page: Page) {
  await page.goto("/admin/home");
  await expect(page.getByRole("heading", { level: 1, name: "Bosh sahifa" })).toBeVisible();
}

async function mode(section: Locator, value: "Avtomatik" | "Qo‘lda") {
  await section.getByRole("radio", { name: value }).click();
}

async function save(page: Page, section: Locator, message: string) {
  await section.getByRole("button", { name: "Saqlash" }).click();
  await expect(toast(page, message)).toBeVisible({ timeout: 20_000 });
}

/** Leaves every section automatic (the state the other specs expect). */
async function restoreAutomatic(page: Page) {
  await openPage(page);
  for (const key of ["spotlight", "new", "promo", "bestsellers", "categories", "specialists"]) {
    const section = card(page, key);
    if ((await section.getByText("Qo‘lda tanlangan").count()) === 0) continue;
    await mode(section, "Avtomatik");
    await section.getByRole("button", { name: "Saqlash" }).click();
    await expect(section.getByText("Qo‘lda tanlangan")).toHaveCount(0, { timeout: 20_000 });
  }
}

test.afterEach(async ({ page }) => {
  await restoreAutomatic(page);
});

test("the page lists every section, automatic, in the landing's order", async ({ page }) => {
  const watch = watchPage(page);
  await openPage(page);
  const keys = await page
    .locator("[data-home-section]")
    .evaluateAll((cards) => cards.map((node) => node.getAttribute("data-home-section")));
  expect(keys).toEqual(["spotlight", "new", "promo", "bestsellers", "categories", "specialists"]);
  for (const key of keys) {
    await expect(card(page, key!).getByText("Avtomatik", { exact: true }).first()).toBeVisible();
  }
  // The sidebar leads here.
  await expect(page.getByRole("link", { name: "Bosh sahifa" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(await axeViolations(page, "main")).toEqual([]);
  watch.assertClean();
});

test("a hand-filled carousel shows on the website at once, in its order", async ({ page }) => {
  await openPage(page);
  const section = card(page, "spotlight");
  await mode(section, "Qo‘lda");
  const rows = section.locator("[data-pick-list] [data-pick]");
  // «Qo‘lda» starts from what the website shows now.
  const count = await rows.count();
  expect(count).toBeGreaterThan(1);
  const second = (await rows.nth(1).locator("span.truncate").textContent())!.trim();
  await section.getByRole("button", { name: `«${second}» yuqoriga` }).click();
  await expect(rows.first()).toContainText(second);
  expect(await axeViolations(page, '[data-home-section="spotlight"]')).toEqual([]);
  await save(page, section, "«Asosiy karusel» saqlandi");
  await expect(section.getByText("Qo‘lda tanlangan")).toBeVisible();

  await page.goto("/");
  // The hero shows the picks unless staff published promotional slides, which come first («Karusel
  // slaydlari»); then the picks are what it falls back to.
  const hero = page.locator("[data-hero]");
  await expect(hero).toBeVisible();
  if ((await hero.locator('[data-hero-slide][data-media="picture"]').count()) === 0) {
    const first = hero.locator(".gd-hero-item").first();
    await expect(first.getByRole("link", { name: second })).toBeVisible();
  }
});

test("picked categories replace «Nimadan boshlaymiz?», in their order", async ({ page }) => {
  await openPage(page);
  const section = card(page, "categories");
  await mode(section, "Qo‘lda");
  const rows = section.locator("[data-pick-list] [data-pick]");
  while ((await rows.count()) > 2) {
    const name = (await rows.last().locator("span.truncate").textContent())!.trim();
    await section.getByRole("button", { name: `«${name}» — olib tashlash` }).click();
  }
  const names = await rows.locator("span.truncate").allTextContents();
  await section.getByRole("button", { name: `«${names[1]!.trim()}» yuqoriga` }).click();
  await save(page, section, "«Nimadan boshlaymiz?» saqlandi");

  await page.goto("/");
  const shown = page.locator('section[aria-labelledby="categories-title"] ul > li');
  await expect(shown).toHaveCount(2);
  await expect(shown.first()).toContainText(names[1]!.trim());
  await expect(shown.last()).toContainText(names[0]!.trim());
});

test("a product off promo is refused for «Aksiyada», with its name", async ({ page }) => {
  await openPage(page);
  const promo = card(page, "promo");
  await mode(promo, "Qo‘lda");
  // Make room: a full list offers no picker.
  const picked = promo.locator("[data-pick-list] [data-pick]");
  while ((await picked.count()) > 1) {
    const name = (await picked.last().locator("span.truncate").textContent())!.trim();
    await promo.getByRole("button", { name: `«${name}» — olib tashlash` }).click();
  }
  // The newest products are a safe pick of a product that is not on promo.
  const fresh = card(page, "new").locator("[data-automatic-list] li");
  const candidates = await fresh.evaluateAll((items) =>
    items.map((item) => item.getAttribute("title")),
  );
  const promoNames = await promo.locator("[data-pick] span.truncate").allTextContents();
  const notOnPromo = candidates.find((name) => name && !promoNames.some((n) => n.trim() === name));
  test.skip(!notOnPromo, "every new product is on promo in this database");
  await promo.getByRole("combobox", { name: "Mahsulot qidirish" }).fill(notOnPromo!.slice(0, 20));
  await promo
    .getByRole("option", { name: new RegExp(notOnPromo!.slice(0, 20)) })
    .first()
    .click();
  await promo.getByRole("button", { name: "Saqlash" }).click();
  await expect(promo.locator("[data-section-error]")).toContainText("aksiyada emas.");
  await expect(toast(page, "Saqlanmadi")).toBeVisible();
});

test("saving one section keeps another section's unsaved edits", async ({ page }) => {
  await openPage(page);
  const categories = card(page, "categories");
  await mode(categories, "Qo‘lda");
  const rows = categories.locator("[data-pick-list] [data-pick]");
  const before = await rows.count();
  expect(before).toBeGreaterThan(1);
  const last = (await rows.last().locator("span.truncate").textContent())!.trim();
  await categories.getByRole("button", { name: `«${last}» — olib tashlash` }).click();
  await expect(rows).toHaveCount(before - 1);

  const spotlight = card(page, "spotlight");
  await mode(spotlight, "Qo‘lda");
  await save(page, spotlight, "«Asosiy karusel» saqlandi");
  await expect(spotlight.getByText("Qo‘lda tanlangan")).toBeVisible();

  // The refresh after that save did not reset the other card.
  await expect(categories.getByRole("radio", { name: "Qo‘lda" })).toBeChecked();
  await expect(rows).toHaveCount(before - 1);
  await expect(categories.getByRole("button", { name: "Bekor qilish" })).toBeVisible();
});
