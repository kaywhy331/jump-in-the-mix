import { expect, test, type Page } from "@playwright/test";
import { axeInPage } from "./axe-in-page";

async function readOnly(page: Page) {
  const demo = page.locator("main, nav, header");
  await expect(demo.locator("form,input,textarea,[contenteditable],a:not([href='/'])")).toHaveCount(0);
  await expect(demo.getByText(/settings|quick add|sign out|my account|billing/i)).toHaveCount(0);
  await expect(page.getByText("View only", { exact: true })).toBeVisible();
  expect((await page.context().cookies()).map(c => c.name)).not.toContain(process.env.AUTH_COOKIE_NAME ?? "jitm_session");
}

test("the homepage opens a fictional, view-only account with no session or actions", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "View demo account" })).toHaveAttribute("href", "/demo");
  const writes: string[] = [];
  page.on("request", request => {
    if (!["GET", "HEAD"].includes(request.method())) writes.push(new URL(request.url()).pathname);
  });
  await page.getByRole("link", { name: "Try the demo", exact: true }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page).toHaveTitle(/Alex’s demo account/);
  const nav = page.getByRole("navigation", { name: "Demo account" });
  await expect(nav.getByRole("button")).toHaveText(["Today", "Contacts", "Mixes"]);
  await readOnly(page);
  await expect(page.getByText(/Hi John, it’s Alex/)).toBeVisible();
  await page.getByRole("button", { name: /Sam Taylor/ }).click();
  await expect(page.getByText(/Hi Sam, it’s Alex/)).toBeVisible();
  await nav.getByText("Contacts").click();
  await expect(page.getByText("sam.taylor@example.invalid")).toBeVisible();
  await page.getByRole("button", { name: /Jordan Lee/ }).click();
  await expect(page.getByText("jordan.lee@example.invalid")).toBeVisible();
  await readOnly(page);
  await page.getByRole("button", { name: "View today’s draft" }).click();
  await expect(page.getByText(/Hi Jordan, it’s Alex/)).toBeVisible();
  await page.getByRole("button", { name: "See how this Mix works" }).click();
  await expect(page.getByText("First Name", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Email.*Tomorrow/ }).click();
  await expect(page.getByText(/Your quote from Alex/)).toBeVisible();
  await page.getByRole("button", { name: "John", exact: true }).click();
  await expect(page.getByText(/Hi John,\s+Any questions/)).toBeVisible();
  await page.getByRole("button", { name: /Call.*1 week/ }).click();
  await expect(page.getByText(/Ask John if now is a good time/)).toBeVisible();
  await readOnly(page);
  expect(writes).toEqual([]);
  await page.getByRole("link", { name: "Exit demo" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("old guided-demo bookmarks open the preview and never grant account access", async ({ page }) => {
  await page.goto("/jumps?demo=1");
  await expect(page).toHaveURL(/\/demo$/);
  await readOnly(page);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  const demo = page.getByRole("link", { name: "View demo account" });
  if (await demo.count()) {
    await expect(page.locator("#email")).toHaveValue("");
    await expect(page.locator("#password")).toHaveValue("");
    await demo.click();
    await expect(page).toHaveURL(/\/demo$/);
    await readOnly(page);
  }
});

test("demo sections work with keyboard navigation and keep text accessible", async ({ page }) => {
  await page.goto("/demo");
  const nav = page.getByRole("navigation", { name: "Demo account" });
  for (const label of ["Today", "Contacts", "Mixes"]) {
    await nav.getByRole("button", { name: label }).press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeFocused();
    expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  }
});
