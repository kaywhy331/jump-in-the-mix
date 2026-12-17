import { expect, type Page } from "@playwright/test";

/** Below 1200px Journey shows one pane at a time and opens on People (JITM-07 §2.20): open its Mixes. */
export async function openMixes(page: Page) {
  if (page.viewportSize()!.width >= 1200) return;
  const mixes = page.getByRole("navigation", { name: "Journey workspace panels", exact: true }).getByRole("button", { name: "Mixes", exact: true });
  // A press before React attaches does nothing, so press again until the pane opens.
  await expect(mixes).toBeVisible();
  // A chosen person already shows theirs, scrolled to the first Mix; pressing the tab again would scroll it away.
  if (await mixes.getAttribute("aria-pressed") === "true") return;
  await expect(async () => { await mixes.click(); await expect(mixes).toHaveAttribute("aria-pressed", "true", { timeout: 1_000 }); }).toPass();
}

/** Below 768px the counts, the views and the Journey numbers wait behind Options (JITM-07 §2.20): open it. */
export async function openMapOptions(page: Page) {
  const archived = page.getByLabel("Include archived", { exact: true });
  await expect(async () => {
    if (!(await archived.isVisible())) await page.getByRole("button", { name: "Map options", exact: true }).click();
    await expect(archived).toBeVisible({ timeout: 1_000 });
  }).toPass();
}

/** Shows the Mixes as a map or a list, from whichever pane Journey opened on. */
export async function showJourneyAs(page: Page, name: "Map" | "List") {
  await openMixes(page);
  if (page.viewportSize()!.width < 768) await openMapOptions(page);
  await page.getByRole("group", { name: "Show the journey as" }).getByRole("button", { name, exact: true }).click();
}
