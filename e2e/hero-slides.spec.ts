import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { toast, watchPage } from "./helpers";

/**
 * «Karusel slaydlari» (admin contract §2.22) against the live stack: a slide is made for a product,
 * gets its 5:4 picture through the cropper and its headline, and the editor's preview (the storefront's
 * own slide in a frame) follows the form as it is typed. Published, it is on the landing at once (the
 * action revalidates the storefront's `shop:home`); an edit stays in the draft until it is published
 * again, «bekor qilish» takes the draft back, «saytdan olish» removes it from the landing. Every slide
 * made here is archived and deleted again, also when a step fails.
 */

const AXE_SOURCE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

/** Ids of the slides this run made (read from the editor), for the clean-up. */
const made = new Set<string>();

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

/** A plain RGB PNG (a soft gradient), built here so the spec needs no fixture file. */
function png(width: number, height: number): Buffer {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data: Buffer) => {
    let c = 0xffffffff;
    for (const byte of data) c = table[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([size, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x += 1) {
    const shade = Math.round((x / width) * 60);
    row.set([200 - shade, 170 - shade, 140 - shade], 1 + x * 3);
  }
  const pixels = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const editor = (page: Page) => page.getByRole("dialog", { name: "Slaydni tahrirlash" });
const preview = (page: Page) => editor(page).frameLocator("[data-slide-preview-frame]");
const row = (page: Page, id: string) => page.locator(`tr[data-slide="${id}"]`);

async function openList(page: Page) {
  await page.goto("/admin/home/slides");
  await expect(page.getByRole("heading", { level: 1, name: "Karusel slaydlari" })).toBeVisible();
}

/** «Yangi slayd» for the first product matching `term`; the editor opens. Returns the slide's id. */
async function createSlide(page: Page, term: string): Promise<string> {
  await page.getByRole("button", { name: "Yangi slayd" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Yangi slayd" });
  await dialog.getByRole("combobox", { name: "Mahsulot qidirish" }).fill(term);
  await dialog.getByRole("option").first().click();
  await dialog.getByRole("radio", { name: /^Klinik/ }).check({ force: true });
  expect(await axeViolations(page, '[role="dialog"]')).toEqual([]);
  await dialog.getByRole("button", { name: "Yaratish va tahrirlash" }).click();
  await expect(toast(page, "Slayd yaratildi")).toBeVisible({ timeout: 20_000 });
  await expect(editor(page)).toBeVisible();
  const id = await editor(page).locator("[data-slide-id]").getAttribute("data-slide-id");
  expect(id).toMatch(/^\d+$/);
  made.add(id!);
  return id!;
}

async function rowAction(page: Page, slide: Locator, name: string) {
  await slide.getByRole("button", { name: /— amallar$/ }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

/** Archives and deletes what this run made, whatever state a failed step left it in. */
async function cleanUp(page: Page) {
  for (const id of made) {
    await openList(page);
    const working = row(page, id);
    if ((await working.count()) > 0) {
      if ((await working.getByText("E’lon qilingan", { exact: true }).count()) > 0) {
        await rowAction(page, working, "Saytdan olish");
        await expect(working.getByText("Qoralama", { exact: true })).toBeVisible({
          timeout: 20_000,
        });
      }
      await rowAction(page, working, "Arxivlash");
      await expect(working).toHaveCount(0, { timeout: 20_000 });
    }
    await page.getByRole("radio", { name: /^Arxiv/ }).check({ force: true });
    const archived = row(page, id);
    if ((await archived.count()) > 0) {
      await archived.getByRole("button", { name: /— o‘chirish$/ }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "O‘chirish" }).click();
      await expect(archived).toHaveCount(0, { timeout: 20_000 });
    }
    made.delete(id);
  }
}

test.afterEach(async ({ page }) => {
  await cleanUp(page);
});

test("a slide from draft to the landing and back: picture, headline, preview, publish, discard", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const watch = watchPage(page);
  const stamp = Date.now() % 100000;
  const headline = `Sinov slaydi ${stamp}`;
  const edited = `Yangi matn ${stamp}`;

  // «Bosh sahifa» leads here, and says what the spotlight is for now.
  await page.goto("/admin/home");
  await expect(page.locator("[data-spotlight-note]")).toContainText("karusel slaydlari");
  await page.getByRole("link", { name: "Karusel slaydlari" }).click();
  await expect(page).toHaveURL(/\/admin\/home\/slides$/);
  await expect(page.getByRole("heading", { level: 1, name: "Karusel slaydlari" })).toBeVisible();
  expect(await axeViolations(page, "main")).toEqual([]);

  const id = await createSlide(page, "serum");
  const dialog = editor(page);
  await expect(dialog.locator("[data-slide-status]")).toHaveAttribute("data-slide-status", "draft");
  // The preview is the storefront's slide in the layout picked, before anything is written.
  await expect(preview(page).locator("[data-hero-slide]")).toHaveAttribute(
    "data-layout",
    "clinical",
  );

  // The headline shows in the preview as it is typed, before any save.
  await dialog.getByLabel("Sarlavha (O‘zbekcha)").fill(headline);
  await expect(preview(page).locator(".gd-hero-headline")).toHaveText(headline);
  await expect(dialog.getByText("Saqlanmagan o‘zgarishlar", { exact: true })).toBeVisible();
  // A picture: any photo, then the 5:4 cropper; it is stored at once, and the unsaved text stays.
  await dialog
    .locator('[data-picture-input="desktop"]')
    .setInputFiles({ name: "slayd.png", mimeType: "image/png", buffer: png(1800, 1300) });
  const cropper = page.getByRole("dialog", { name: "5:4 kesimni tanlang" });
  const frame = cropper.getByRole("group", { name: "5:4 kesim" });
  await expect(frame).toBeVisible();
  const box = (await frame.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(5 / 4, 1);
  const before = await frame.getAttribute("data-crop");
  await frame.focus();
  await page.keyboard.press("+");
  await page.keyboard.press("ArrowRight");
  await expect(frame).not.toHaveAttribute("data-crop", before!);
  expect(await axeViolations(page, '[data-crop-dialog="desktop"]')).toEqual([]);
  await cropper.getByRole("button", { name: "Yuklash" }).click();
  await expect(toast(page, "Rasm saqlandi")).toBeVisible({ timeout: 30_000 });
  await expect(cropper).toBeHidden();
  await expect(dialog.locator('[data-picture="desktop"] [data-picture-current]')).toBeVisible();
  await expect(preview(page).locator(".gd-hero-picture img")).toBeVisible();

  await expect(dialog.getByLabel("Sarlavha (O‘zbekcha)")).toHaveValue(headline);
  await expect(dialog.getByText("Saqlanmagan o‘zgarishlar", { exact: true })).toBeVisible();
  // The devices change the frame's own width, so the storefront's rules apply.
  await dialog.getByRole("radio", { name: "Telefon" }).check({ force: true });
  await expect
    .poll(() =>
      preview(page)
        .locator("html")
        .evaluate((node) => node.clientWidth),
    )
    .toBe(390);
  await dialog.getByRole("radio", { name: "Kompyuter" }).check({ force: true });
  await expect
    .poll(() =>
      preview(page)
        .locator("html")
        .evaluate((node) => node.clientWidth),
    )
    .toBe(696);
  expect(await axeViolations(page, '[role="dialog"]')).toEqual([]);

  // The window is the slide's own: it is saved with the draft and applies at once.
  const ends = dialog.getByRole("textbox", { name: "Tugashi" });
  await ends.fill("31.12.2031 18:00");
  await ends.press("Tab");
  await dialog.getByRole("button", { name: "Saqlash" }).click();
  await expect(toast(page, "Qoralama saqlandi")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByText("Saqlanmagan o‘zgarishlar", { exact: true })).toHaveCount(0);

  await dialog.getByRole("button", { name: "E’lon qilish", exact: true }).click();
  await expect(toast(page, "Slayd e’lon qilindi")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.locator("[data-slide-status]")).toHaveAttribute(
    "data-slide-status",
    "published",
  );

  // On the landing at once (the slide is in the carousel, shown or waiting its turn).
  const site = await page.context().newPage();
  const onSite = (text: string) =>
    site.locator("[data-hero] .gd-hero-headline").filter({ hasText: text });
  await site.goto("/");
  await expect(onSite(headline)).toHaveCount(1);

  // An edit is the draft's until it is published again.
  await dialog.getByLabel("Sarlavha (O‘zbekcha)").fill(edited);
  await dialog.getByRole("button", { name: "Saqlash" }).click();
  await expect(toast(page, "Qoralama saqlandi").last()).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByText("E’lon qilinmagan o‘zgarishlar bor")).toBeVisible();
  await expect(preview(page).locator(".gd-hero-headline")).toHaveText(edited);
  await site.reload();
  await expect(onSite(headline)).toHaveCount(1);
  await expect(onSite(edited)).toHaveCount(0);
  // The preview can show what the website shows.
  await dialog.getByRole("radio", { name: "Saytdagi" }).check({ force: true });
  await expect(preview(page).locator(".gd-hero-headline")).toHaveText(headline);
  await dialog.getByRole("radio", { name: "Qoralama" }).check({ force: true });

  // «Bekor qilish»: the draft is the live copy again.
  await dialog.getByRole("button", { name: "O‘zgarishlarni bekor qilish" }).click();
  await page
    .getByRole("alertdialog", { name: "O‘zgarishlar bekor qilinsinmi?" })
    .getByRole("button", { name: "Bekor qilish" })
    .click();
  await expect(toast(page, "O‘zgarishlar bekor qilindi")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.getByLabel("Sarlavha (O‘zbekcha)")).toHaveValue(headline);
  await expect(dialog.getByText("E’lon qilinmagan o‘zgarishlar bor")).toHaveCount(0);

  // «Saytdan olish»: off the landing, the draft kept.
  await dialog.getByRole("button", { name: "Saytdan olish" }).click();
  await expect(toast(page, "Slayd saytdan olindi")).toBeVisible({ timeout: 20_000 });
  await expect(dialog.locator("[data-slide-status]")).toHaveAttribute("data-slide-status", "draft");
  await site.reload();
  await expect(site.locator("[data-hero]")).toBeVisible();
  await expect(onSite(headline)).toHaveCount(0);
  await site.close();

  // Back in the list: archive, then delete from the archive.
  await dialog.getByRole("button", { name: "Yopish" }).click();
  await expect(dialog).toBeHidden();
  const listed = row(page, id);
  await expect(listed).toContainText(headline);
  await expect(listed.getByText("Qoralama", { exact: true })).toBeVisible();
  await expect(listed).toContainText(/… → 31-dek/);
  await rowAction(page, listed, "Arxivlash");
  await expect(toast(page, "Slayd arxivlandi")).toBeVisible({ timeout: 20_000 });
  await expect(listed).toHaveCount(0);
  await page.getByRole("radio", { name: /^Arxiv/ }).check({ force: true });
  const archived = row(page, id);
  await expect(archived).toContainText(headline);
  await archived.getByRole("button", { name: `«${headline}» — o‘chirish` }).click();
  await page
    .getByRole("alertdialog", { name: `«${headline}» o‘chirilsinmi?` })
    .getByRole("button", { name: "O‘chirish" })
    .click();
  await expect(toast(page, "Slayd o‘chirildi")).toBeVisible({ timeout: 20_000 });
  await expect(archived).toHaveCount(0);
  made.delete(id);
  watch.assertClean();
});

test("publishing an unfinished draft is refused under the picture and the headline", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openList(page);
  await createSlide(page, "serum");
  const dialog = editor(page);
  await dialog.getByRole("button", { name: "E’lon qilish", exact: true }).click();
  // The server's refusals, each under its own field, and both in the summary.
  const picture = dialog.locator('[data-picture="desktop"]');
  await expect(picture.getByRole("alert")).toBeVisible({ timeout: 20_000 });
  await expect(picture).toHaveAttribute("data-invalid", "true");
  const headline = dialog.locator('[data-field="headline.uz"]');
  await expect(headline).toHaveAttribute("data-invalid", "true");
  await expect(dialog.getByLabel("Sarlavha (O‘zbekcha)")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.locator("[data-slide-status]")).toHaveAttribute("data-slide-status", "draft");

  // A photo too small for the 5:4 crop is refused before any upload.
  await dialog
    .locator('[data-picture-input="desktop"]')
    .setInputFiles({ name: "kichik.png", mimeType: "image/png", buffer: png(900, 700) });
  await expect(picture.getByRole("alert")).toContainText("Rasm kichik");
  await expect(page.getByRole("dialog", { name: "5:4 kesimni tanlang" })).toHaveCount(0);

  // An end before the start is refused under «Tugashi».
  await dialog.getByLabel("Sarlavha (O‘zbekcha)").fill("Vaqt sinovi");
  const starts = dialog.getByRole("textbox", { name: "Boshlanishi" });
  await starts.fill("10.01.2031 10:00");
  await starts.press("Tab");
  const ends = dialog.getByRole("textbox", { name: "Tugashi" });
  await ends.fill("09.01.2031 10:00");
  await ends.press("Tab");
  await dialog.getByRole("button", { name: "Saqlash" }).click();
  await expect(dialog.locator('[data-field="endsAt"]')).toContainText(
    "Tugash vaqti boshlanish vaqtidan keyin bo‘lsin.",
  );

  // Closing with unsaved text asks first.
  await dialog.getByRole("button", { name: "Yopish" }).click();
  const leave = page.getByRole("alertdialog", { name: "Saqlanmagan o‘zgarishlar bor" });
  await leave.getByRole("button", { name: "Saqlamasdan yopish" }).click();
  await expect(dialog).toBeHidden();
});
