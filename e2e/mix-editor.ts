import { expect, type Page } from "@playwright/test";

/** The Mix editor shows one section at a time: Name and start, Audience or Beats. Opens the named one. */
export async function openMixSection(page: Page, name: "start" | "audience" | "beats") {
  const section = page.locator(`details[data-mix-panel="${name}"]`);
  // A press before React attaches is undone by the first render, so press again until the section stays open.
  await expect(async () => {
    if (!await section.evaluate(element => (element as HTMLDetailsElement).open)) await section.locator(":scope > summary").click({ timeout: 2_000 });
    await expect(section).toHaveAttribute("open", "", { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}
