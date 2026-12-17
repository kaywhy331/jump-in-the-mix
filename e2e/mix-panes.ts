import { expect, type Page } from "@playwright/test";

const PANES = { Mixes: "library", Beats: "beats", Details: "details" } as const;

/**
 * Below 1200px the Mix library shows one pane at a time (JITM-07 §2.19). The list comes first; choosing a Mix opens its
 * Beats, with the pane row above them: the way back to the list, Beats and Details.
 */
export async function openMixPane(page: Page, name: keyof typeof PANES) {
  if (page.viewportSize()!.width >= 1200) return;
  const shell = page.locator(".mix-library-shell"), panels = page.getByRole("navigation", { name: "Mix workspace panels", exact: true });
  // A press before React attaches is undone by the first render, so press again until the pane stays open.
  await expect(async () => {
    const current = await shell.getAttribute("data-mobile-pane");
    if (current !== PANES[name]) {
      if (name === "Mixes") await panels.getByRole("button", { name: /^(Mixes|List)$/ }).click({ timeout: 2_000 });
      else if (current === "library") await page.locator(".mix-library-item").first().click({ timeout: 2_000 });
      if (name === "Details") await panels.getByRole("button", { name, exact: true }).click({ timeout: 2_000 });
      else if (name === "Beats" && current === "details") await panels.getByRole("button", { name, exact: true }).click({ timeout: 2_000 });
    }
    await expect(shell).toHaveAttribute("data-mobile-pane", PANES[name], { timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
}

/** Every way to add lives behind the one Add button (JITM-07 §2.18): open it on a Mix or Mega-Mix page. */
export async function addSheet(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Add a Mix", exact: true });
  await expect(async () => {
    if (!(await sheet.isVisible())) await page.getByRole("button", { name: "Add a Mix", exact: true }).click({ timeout: 2_000 });
    await expect(sheet).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 30_000 });
  return sheet;
}

/** Favorites is one of the library's filters. */
export async function showFavorites(page: Page, filter: "Filter Mixes" | "Filter ready-made Mixes") {
  await page.getByRole("button", { name: filter, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: filter, exact: true });
  await sheet.getByRole("checkbox", { name: "Favorites only", exact: true }).check();
  await sheet.getByRole("button", { name: "Apply filters", exact: true }).click();
}
