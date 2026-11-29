import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

/**
 * The landing's hero carousel against a running frontend and a seeded backend (at least two slides):
 * one slide shows and the others are inert, the arrows, dots, ← / → and a swipe change it, it moves on
 * by itself and «pause» stops it, nothing moves under reduced motion, only the shown slide's pictures
 * are downloaded, and the frame keeps its shape at every width without widening the page.
 */

const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const hero = (page: Page) => page.locator("[data-hero]");
const active = (page: Page) => hero(page).locator(".gd-hero-item[data-active]");
const dots = (page: Page) => hero(page).locator(".gd-hero-dot");

async function open(page: Page, path = "/ru") {
  await page.goto(path);
  await expect(hero(page)).toBeVisible();
  const count = await dots(page).count();
  test.skip(count < 2, "the seed has fewer than two hero slides");
  return count;
}

async function position(page: Page): Promise<number> {
  return hero(page)
    .locator(".gd-hero-item")
    .evaluateAll((items) => items.findIndex((item) => item.hasAttribute("data-active")));
}

test.describe("still (reduced motion)", () => {
  test.use({ reducedMotion: "reduce" });

  test("one slide shows; arrows, dots and the keyboard change it", async ({ page }) => {
    const count = await open(page);
    await expect(hero(page)).toHaveAttribute("aria-roledescription", "carousel");
    await expect(hero(page).locator(".gd-hero-item")).toHaveCount(count);
    await expect(active(page)).toHaveCount(1);
    expect(await position(page)).toBe(0);

    // The other slides can be neither focused nor read.
    const hidden = hero(page).locator(".gd-hero-item:not([data-active])");
    for (const item of await hidden.all()) {
      await expect(item).toHaveAttribute("inert", "");
      await expect(item).toHaveAttribute("aria-hidden", "true");
    }
    await expect(hero(page).getByRole("link")).toHaveCount(
      await active(page).getByRole("link").count(),
    );

    await hero(page).getByRole("button", { name: "Следующий слайд" }).click();
    expect(await position(page)).toBe(1);
    await expect(dots(page).nth(1)).toHaveAttribute("aria-current", "true");
    await hero(page).getByRole("button", { name: "Предыдущий слайд" }).click();
    await hero(page).getByRole("button", { name: "Предыдущий слайд" }).click();
    expect(await position(page)).toBe(count - 1); // wraps

    await dots(page).first().click();
    expect(await position(page)).toBe(0);
    await page.keyboard.press("ArrowRight");
    expect(await position(page)).toBe(1);
    await page.keyboard.press("ArrowLeft");
    expect(await position(page)).toBe(0);

    // Nothing moves on its own, so there is nothing to pause.
    await expect(hero(page).locator(".gd-hero-pause")).toBeHidden();
    await page.waitForTimeout(1500);
    expect(await position(page)).toBe(0);
  });

  test("a slide names its product, price and actions, and passes axe", async ({ page }) => {
    await open(page);
    const slide = active(page);
    await expect(slide.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(slide.locator(".gd-hero-price")).toHaveText(/\d[\d\s ]*сум/);
    const details = slide.getByRole("link", { name: "Подробнее" });
    await expect(details).toHaveAttribute("href", /\/ru\/products\//);

    await page.addScriptTag({ content: AXE_SOURCE });
    const violations = await page.evaluate(async () => {
      const result = await (
        window as unknown as {
          axe: {
            run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string }> }>;
          };
        }
      ).axe.run("[data-hero]", {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
        // Text over a photograph: axe cannot measure it; the veil is checked by eye in review.
        rules: { "color-contrast": { enabled: false } },
      });
      return result.violations.map((violation) => violation.id);
    });
    expect(violations).toEqual([]);
  });

  test("only the shown slide's pictures are downloaded", async ({ page }) => {
    const count = await open(page);
    test.skip(count < 3, "needs three slides");
    const pictures = () => hero(page).locator(".gd-hero-media img").count();
    const first = await active(page).locator(".gd-hero-media img").count();
    expect(first).toBeGreaterThan(0);
    // The last slide has not been shown and is not next: it has no picture yet.
    await expect(
      hero(page).locator(".gd-hero-item").last().locator(".gd-hero-media img"),
    ).toHaveCount(0);
    const before = await pictures();
    await dots(page).last().click();
    await expect(active(page).locator(".gd-hero-media img").first()).toBeVisible();
    expect(await pictures()).toBeGreaterThan(before);
  });

  for (const width of [320, 390, 600, 820, 1024, 1152, 1440, 1920]) {
    test(`the frame keeps its shape at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page);
      const slide = active(page).locator(".gd-hero-slide");
      const box = (await slide.boundingBox())!;
      if (width >= 600)
        expect(box.width / box.height).toBeCloseTo(3 / 2, 1); // one column and beside the headline
      else {
        const media = (await slide.locator(".gd-hero-media").boundingBox())!;
        expect(media.width / media.height).toBeCloseTo(4 / 5, 1); // the phone picture
      }
      // The content fits its frame and the carousel does not widen the page.
      const fits = await slide.locator(".gd-hero-content").evaluate((content) => {
        const stage = content.closest(".gd-hero-stage")!.getBoundingClientRect();
        return [...content.querySelectorAll("*")].every((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width === 0 || (rect.left >= stage.left - 1 && rect.right <= stage.right + 1);
        });
      });
      expect(fits).toBe(true);
      const section = (await hero(page).boundingBox())!;
      expect(section.x).toBeGreaterThanOrEqual(0);
      expect(section.x + section.width).toBeLessThanOrEqual(width); // nothing hangs outside the frame
      // The arrows are on the picture, beside the counter.
      const stage = (await hero(page).locator(".gd-hero-stage").boundingBox())!;
      for (const name of ["Предыдущий слайд", "Следующий слайд"]) {
        const arrow = (await hero(page).getByRole("button", { name }).boundingBox())!;
        expect(arrow.x).toBeGreaterThanOrEqual(stage.x);
        expect(arrow.x + arrow.width).toBeLessThanOrEqual(stage.x + stage.width);
      }
      if (width >= 1152) {
        // Beside the headline the carousel starts at the headline's top edge, and on a 768 px high
        // screen its purchase actions are in the first view.
        const title = (await page.locator("#hero-title").boundingBox())!;
        expect(Math.abs(title.y - stage.y)).toBeLessThanOrEqual(12);
        const actions = (await active(page).locator(".gd-hero-actions").boundingBox())!;
        expect(actions.y + actions.height).toBeLessThanOrEqual(768);
      }
    });
  }
});

test.describe("moving", () => {
  test("it moves on by itself, «pause» stops it and «play» resumes", async ({ page }) => {
    await open(page);
    // Shorten the interval so the test does not wait seven seconds per slide.
    await hero(page).evaluate((section) =>
      (section as HTMLElement).style.setProperty("--gd-hero-interval", "0.9s"),
    );
    await page.mouse.move(0, 0);
    await dots(page).first().click(); // restart the first slide's fill with the short interval
    await page
      .locator("h1")
      .first()
      .click({ position: { x: 2, y: 2 } }); // no keyboard focus inside
    await expect.poll(() => position(page), { timeout: 5000 }).toBeGreaterThan(0);

    const pause = hero(page).getByRole("button", { name: "Остановить прокрутку" });
    await pause.click();
    await expect(hero(page)).toHaveAttribute("data-paused", "");
    const stopped = await position(page);
    await page.waitForTimeout(2200);
    expect(await position(page)).toBe(stopped);
    await expect(hero(page).locator(".gd-hero-list")).toHaveAttribute("aria-live", "polite");

    await hero(page).getByRole("button", { name: "Продолжить прокрутку" }).click();
    await page
      .locator("h1")
      .first()
      .click({ position: { x: 2, y: 2 } });
    await page.mouse.move(0, 0);
    await expect.poll(() => position(page), { timeout: 5000 }).not.toBe(stopped);
  });

  test("a swipe changes the slide on a touch screen", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await open(page);
    const stage = hero(page).locator(".gd-hero-stage");
    await stage.scrollIntoViewIfNeeded();
    const box = (await stage.boundingBox())!;
    const swipe = (from: number, to: number) =>
      stage.evaluate(
        (node, [x0, x1, y]) => {
          const fire = (type: string, x: number) =>
            node.dispatchEvent(
              new PointerEvent(type, {
                bubbles: true,
                pointerType: "touch",
                clientX: x,
                clientY: y,
              }),
            );
          fire("pointerdown", x0!);
          fire("pointerup", x1!);
        },
        [box.x + box.width * from, box.x + box.width * to, box.y + 120],
      );
    await swipe(0.8, 0.2);
    expect(await position(page)).toBe(1);
    await swipe(0.2, 0.8);
    expect(await position(page)).toBe(0);
    await swipe(0.5, 0.55); // too short: a tap, not a swipe
    expect(await position(page)).toBe(0);
    await context.close();
  });
});
