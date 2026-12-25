import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { workflowJson } from "../src/lib/mix-workflow";
import { emptyWorkflow, emptyWorkflowState, type WorkflowDefinition } from "../src/lib/mix-workflow-types";

// D-06 (UXD-03): on a touch screen wider than 900px, Journey's "Choose a person" stayed a 102×20 text link.
// JITM-10 §2.1: under a coarse pointer, and at 900px and below, it is a 44px target; a fine pointer above 900px keeps it compact.
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", serviceWorkers: "block" });
let workspaceId: string, userId: string;
const token = randomUUID(), at = "2026-11-01T09:30:00Z";
test.beforeAll(async () => {
  userId = (await prisma.user.create({ data: { email: `chooser-${randomUUID()}@example.test`, name: "Chooser owner", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, name: "Chooser fixture", slug: randomUUID(), members: { create: { userId, role: "OWNER" } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "America/Los_Angeles", locale: "en-US" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600000) } });
  const contactId = (await prisma.contact.create({ data: { workspaceId, displayName: "Casey Fixture" } })).id;
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Estimate follow-through", status: "ACTIVE", triggerMode: "MANUAL_START" } });
  const definition: WorkflowDefinition = { ...emptyWorkflow(), revision: 1, mixes: [] }, state = emptyWorkflowState();
  state.runs = [{ id: "run", mixId: mix.id, status: "ACTIVE", startedAt: at, completedAt: null, parentTransitionId: null, legacy: false }];
  await prisma.mixWorkflowInstance.create({ data: { workspaceId, contactId, admissionKey: randomUUID(), label: "Kitchen estimate", definition: workflowJson(definition), state: workflowJson(state) } });
});
test.afterAll(async () => { if (workspaceId) await prisma.workspace.delete({ where: { id: workspaceId } }); if (userId) await prisma.user.delete({ where: { id: userId } }); });
test.beforeEach(async ({ context }) => { await context.addCookies([{ name: "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, sameSite: "Strict" }]); });

const picker = (page: Page) => page.getByRole("region", { name: "Journey people", exact: true });

/** Opens Journey at the width and returns its "Choose a person"; below 1200px it lives in the Details panel. */
async function chooser(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/journey?tools=progress", { waitUntil: "networkidle" });
  // The account check reveals the page; a press before then lands on inert content.
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 30_000 });
  const panes = page.getByRole("navigation", { name: "Journey workspace panels", exact: true });
  if (await panes.isVisible()) {
    const details = panes.getByRole("button", { name: "Details", exact: true });
    await details.click(); await expect(details).toHaveAttribute("aria-pressed", "true");
  }
  return page.getByRole("button", { name: "Choose a person", exact: true });
}

/** Centres the control without animation, then measures its box and whether a press at the middle of its top and bottom edges lands on it. */
async function target(button: Locator) {
  return button.evaluate(el => {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    const { left, top, bottom, width, height } = el.getBoundingClientRect();
    return { box: { width, height }, edgesHit: [top + 1, bottom - 1].every(y => el.contains(document.elementFromPoint(left + width / 2, y))) };
  });
}

async function expectPickerOpen(page: Page) {
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole("heading", { level: 2 })).toBeFocused();
  await expect(picker(page).getByRole("button", { name: "View Casey Fixture's journey", exact: true })).toBeVisible();
}

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const width of [390, 900, 901, 1024, 1199, 1200, 1699, 1700, 1920]) test(`${width}px: Choose a person is a 44px target and a tap opens the person picker`, async ({ page }) => {
    const button = await chooser(page, width);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const { box, edgesHit } = await target(button);
    expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
    expect(edgesHit).toBe(true);
    await button.tap();
    await expectPickerOpen(page);
  });
});

test.describe("with a fine pointer", () => {
  test.use({ hasTouch: false, isMobile: false });
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-chromium", "Fine pointers run once, in the desktop project."); });
  test("900px: Choose a person is a 44px target, as on every pointer at this width", async ({ page }) => {
    const button = await chooser(page, 900);
    const { box, edgesHit } = await target(button);
    expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
    expect(edgesHit).toBe(true);
    await button.click();
    await expectPickerOpen(page);
  });
  for (const width of [901, 1440]) test(`${width}px: Choose a person is a 44px target that a click or Enter opens`, async ({ page }) => {
    let button = await chooser(page, width);
    expect(await page.evaluate(() => matchMedia("(pointer: fine)").matches)).toBe(true);
    expect((await target(button)).box.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expectPickerOpen(page);
    button = await chooser(page, width);
    await button.focus(); await page.keyboard.press("Enter");
    await expectPickerOpen(page);
  });
});
