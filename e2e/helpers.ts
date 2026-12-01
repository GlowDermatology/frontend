import { expect, type Locator, type Page } from "@playwright/test";

import { adminCredentials, BASE_URL } from "./env";

/** Signs in through the login form and waits until the admin shell is shown. */
export async function signIn(
  page: Page,
  password = adminCredentials().password,
  email = adminCredentials().email,
): Promise<void> {
  await page.goto("/admin/login");
  // Mock mode has no sessions: the sign-in page sends the open admin on (ai-assistant.spec.ts).
  const field = page.getByLabel("Email");
  await Promise.race([
    field.waitFor(),
    page.waitForURL((url) => !url.pathname.startsWith("/admin/login")),
  ]);
  if (!new URL(page.url()).pathname.startsWith("/admin/login")) return;
  await field.fill(email);
  await page.getByLabel("Parol").fill(password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/admin\/login/);
}

/**
 * Collects uncaught page errors and 5xx responses of the app's own origin
 * while a test runs; `assertClean()` fails the test if any occurred.
 * `ignorePaths` names app paths whose 5xx a spec expects (e.g. the shell's
 * delivery-issue poll against a backend without the queue).
 */
export function watchPage(
  page: Page,
  options: { ignorePaths?: ReadonlyArray<string> } = {},
): { assertClean: () => void } {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  const origin = new URL(BASE_URL).origin;
  const ignored = new Set(options.ignorePaths ?? []);
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (response.status() >= 500 && url.origin === origin && !ignored.has(url.pathname)) {
      problems.push(`${response.status()} ${url.pathname}`);
    }
  });
  return { assertClean: () => expect(problems).toEqual([]) };
}

/** The visible page heading (hidden Activity routes keep stale headings in the DOM). */
export function heading(page: Page) {
  return page.locator("h1:visible").first();
}

/**
 * Orders of the seed's design screens (dashboard, list, №10248 detail, the
 * BTS failure of №10250): the mutating specs leave them alone so the design
 * numbers survive a run.
 */
export const DESIGN_ORDER_IDS: ReadonlySet<number> = new Set([10248, 10249, 10250, 10251, 10252]);

/**
 * A toast by its title (or any text in it). Every toast carries `data-toast` (and `data-tone`:
 * success / info / warning / danger), wherever it is shown: successes and notes in the polite
 * `role="status"` region, warnings and failures in the assertive `role="alert"` region.
 */
export function toast(page: Page, title: string | RegExp) {
  return page.locator("[data-toast]").filter({ hasText: title });
}

/**
 * Ids of the orders a list URL shows on its first page, newest first,
 * without the design orders; `hasText` keeps the rows that contain it (e.g.
 * the provider "Payme"). An empty list answers `[]`.
 */
export async function listedOrderIds(
  page: Page,
  href: string,
  hasText?: string | RegExp,
): Promise<number[]> {
  await page.goto(href);
  await expect(heading(page)).toHaveText("Buyurtmalar");
  // Rows carry `data-order-id`: the first cell is the bulk-select checkbox, not the number.
  const rows = page.locator("table tbody tr[data-order-id]");
  await expect(rows.first().or(page.getByText("Buyurtma topilmadi"))).toBeVisible();
  const matching = hasText === undefined ? rows : rows.filter({ hasText });
  const ids: number[] = [];
  for (const attribute of await matching.evaluateAll((trs) =>
    trs.map((tr) => tr.getAttribute("data-order-id") ?? ""),
  )) {
    const id = Number(attribute);
    if (Number.isInteger(id) && !DESIGN_ORDER_IDS.has(id)) ids.push(id);
  }
  return ids;
}

/**
 * Cancels the order through its detail screen with `reason` (the dialog's
 * own key, as an admin would) and waits until the screen shows it cancelled.
 */
export async function cancelOrderThroughUi(page: Page, id: number, reason: string): Promise<void> {
  await page.goto(`/admin/orders/${id}`);
  await expect(heading(page)).toHaveText(`Buyurtma №${id}`);
  await page.getByRole("button", { name: "Bekor qilish" }).click();
  const dialog = page.getByRole("alertdialog", { name: `Buyurtma №${id} ni bekor qilasizmi?` });
  await dialog.getByLabel("Sabab (majburiy)").fill(reason);
  await dialog.getByRole("button", { name: "Buyurtmani bekor qilish" }).click();
  await expect(dialog).toBeHidden();
  await expect(toast(page, "Buyurtma bekor qilindi")).toBeVisible();
}

/**
 * Banners and categories are deleted after an 8 s undo window: the row hides at once, the DELETE
 * goes out when the toast ends. Waits for that, then (outside the demo, whose data is not
 * persisted) checks the row is still gone after a reload.
 */
export async function settleDeferredDelete(
  page: Page,
  title: string | RegExp,
  row: Locator,
  demo: boolean,
): Promise<void> {
  await expect(toast(page, title)).toBeHidden({ timeout: 20_000 });
  if (demo) return;
  await page.reload();
  await expect(row).toHaveCount(0);
}
