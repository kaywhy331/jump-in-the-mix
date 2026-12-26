import { expect, type Page } from "@playwright/test";

/** Opens a folded part of a page by its summary text. Does nothing when it is already open. */
export async function openSection(page: Page, summary: string) {
  const details = page.locator("details").filter({ has: page.locator(":scope > summary", { hasText: summary }) }).last();
  // A press before React attaches is undone by the first render, so press again until it stays open.
  await expect(async () => {
    if (!await details.evaluate(element => (element as HTMLDetailsElement).open)) await details.locator(":scope > summary").click({ timeout: 2_000 });
    await expect(details).toHaveAttribute("open", "", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}
