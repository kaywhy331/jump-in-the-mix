import { expect, test, type Page } from "@playwright/test";
import { axeInPage } from "./axe-in-page";

async function expectAnswer(page: Page, id: string) {
  const answer = page.locator(`details#${id}`);
  await expect(answer).toHaveAttribute("open", "");
  await expect(answer.locator("p")).toBeVisible();
  await expect(answer.locator("summary")).toBeFocused();
  await expect(answer.locator("summary")).toBeInViewport({ ratio: 1 });
}

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme });

    test("arrival opens, reveals and focuses the answer; native toggles still work", async ({ page }, testInfo) => {
      await page.goto("/faq#your-data");
      await expectAnswer(page, "your-data");
      await expect(page.locator(".public-faq details[open]")).toHaveCount(1);
      await page.screenshot({ path: testInfo.outputPath(`faq-${theme}.png`), fullPage: true });
      expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
      await page.keyboard.press("Enter");
      await expect(page.locator("#your-data")).not.toHaveAttribute("open", "");
      await page.keyboard.press("Space");
      await expectAnswer(page, "your-data");
      await page.locator("#replies summary").click();
      await expect(page.locator("#replies")).toHaveAttribute("open", "");
      await expect(page.locator("#your-data")).toHaveAttribute("open", "");
    });

    test("an in-page cost link and hash history reveal the requested answers", async ({ page }) => {
      await page.goto("/faq#your-data");
      await expectAnswer(page, "your-data");
      // Synthetic ordinary anchor exercises a real browser hash navigation.
      await page.evaluate(() => {
        const link = document.createElement("a");
        link.href = "#cost";
        link.textContent = "Synthetic cost link";
        document.querySelector("main")!.prepend(link);
      });
      await page.getByRole("link", { name: "Synthetic cost link" }).click();
      await expect(page).toHaveURL(/\/faq#cost$/);
      await expectAnswer(page, "cost");
      await expect(page.locator("#your-data")).toHaveAttribute("open", "");
      await page.keyboard.press("Enter");
      await expect(page.locator("#cost")).not.toHaveAttribute("open", "");
      // Clicking the same fragment again must work even without hashchange.
      await page.getByRole("link", { name: "Synthetic cost link" }).click();
      await expectAnswer(page, "cost");
      await page.goBack();
      await expectAnswer(page, "your-data");
      await page.goForward();
      await expectAnswer(page, "cost");
      await page.evaluate(() => { location.hash = "replies"; });
      await expectAnswer(page, "replies");
    });

    test("the first FAQ answer link works from a fragment-free URL", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("link", { name: "Questions", exact: true }).first().click();
      await expect(page).toHaveURL(/\/faq$/);
      await expect(page.locator(".public-faq details[open]")).toHaveCount(0);
      await page.locator(".public-footer").getByRole("link", { name: "Your data", exact: true }).click();
      await expect(page).toHaveURL(/\/faq#your-data$/);
      await expectAnswer(page, "your-data");
    });

    test("Next links work on the same page and when arriving from another route", async ({ page }) => {
      await page.goto("/faq#your-data");
      await expectAnswer(page, "your-data");
      await page.keyboard.press("Enter");
      await page.locator(".public-footer").getByRole("link", { name: "Your data", exact: true }).click();
      await expect(page).toHaveURL(/\/faq#your-data$/);
      await expectAnswer(page, "your-data");
      await page.goto("/pricing");
      await page.locator(".public-footer").getByRole("link", { name: "Your data", exact: true }).click();
      await expect(page).toHaveURL(/\/faq#your-data$/);
      await expectAnswer(page, "your-data");
    });

    test("unknown, malformed and non-disclosure hashes keep native behavior", async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      for (const hash of ["", "#missing-answer", "#%E0%A4%A", "#demo"]) {
        await page.goto(`/faq${hash}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator(".public-faq details[open]")).toHaveCount(0);
        await expect(page.locator(".public-faq summary:focus")).toHaveCount(0);
      }
      await page.locator(".public-skip-link").focus();
      await page.keyboard.press("Enter");
      await expect(page.locator("main")).toBeFocused();
      await expect(page.locator(".public-faq details[open]")).toHaveCount(0);
      expect(errors).toEqual([]);
      await page.goto("/faq#%79our-data");
      await expectAnswer(page, "your-data");
    });
  });
}

test("FAQ answers are server-rendered and disclosures work without JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  try {
    await page.goto("/faq");
    await expect(page.locator("#your-data p")).toContainText("export your data or delete your account");
    await page.locator("#your-data summary").click();
    await expect(page.locator("#your-data p")).toBeVisible();
  } finally {
    await context.close();
  }
});
