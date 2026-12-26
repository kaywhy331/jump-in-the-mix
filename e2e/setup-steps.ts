import { expect, type Page } from "@playwright/test";

const STEPS = ["Who to follow up with", "Your business", "The follow-up"] as const;

/** Setup asks one thing at a time (JITM-09 §2.20): press Continue until the named step is on screen. */
export async function setupStep(page: Page, name: "Your business" | "The follow-up") {
  for (const [index, step] of STEPS.entries()) {
    if (!index || index > STEPS.indexOf(name)) continue;
    const before = page.getByRole("group", { name: STEPS[index - 1], exact: true }), now = page.getByRole("group", { name: step, exact: true });
    // A press before React attaches does nothing, so press again until the step opens.
    await expect(async () => {
      if (await before.isVisible()) await page.getByRole("button", { name: index === 1 ? "Set up business details" : "Review first follow-up", exact: true }).click();
      if (step === name || await now.isVisible()) await expect(now).toBeVisible({ timeout: 1_000 });
    }).toPass();
  }
}
