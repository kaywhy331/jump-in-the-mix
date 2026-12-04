import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { createPendingJumpFixture, removePendingJumpFixture } from "./pending-jump-fixture";
import { applyRenderedTheme } from "./theme-fixture";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off" });

const token = randomUUID();
const tokenHash = createHash("sha256").update(token).digest("hex");
let jumpId: string;

test.beforeAll(async () => {
  jumpId = await createPendingJumpFixture("Review action bounds fixture");
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: "demo_workspace" } });
  await prisma.session.create({ data: { userId: workspace.ownerId, tokenHash, expiresAt: new Date(Date.now() + 3_600_000) } });
});

test.beforeEach(async ({ context }) => {
  await prisma.jump.update({ where: { id: jumpId }, data: { status: "PENDING", completedAt: null, completionMethod: null, scheduledAt: new Date("2020-01-01T12:00:00Z") } });
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});

test.afterAll(async () => {
  if (jumpId) await removePendingJumpFixture(jumpId);
  await prisma.session.deleteMany({ where: { tokenHash } });
});

// Dock entry, navigation rail, header actions, full rail and context-column boundaries.
const viewports = [
  ...[320, 390, 767, 768, 769, 900, 901, 1199, 1200, 1201, 1279, 1280, 1440, 1599, 1600, 1601, 1811, 1812, 1813, 1920, 2560, 3440]
    .map(width => ({ width, height: 1000 })),
  { width: 844, height: 390 },
  { width: 1280, height: 480 },
  { width: 1280, height: 481 }
];

function gateNextStep(page: Page) {
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  return page.route(`**/api/mix-workflow?jumpId=${jumpId}`, async route => {
    await response;
    await route.fulfill({ json: { decisions: [] } });
  }).then(() => release);
}

async function expectDecisionLayout(review: Locator, width: number, height: number, headerHeight: number, state: string, testInfo: TestInfo) {
  const a = (await review.getByRole("button", { name: "Snooze", exact: true }).boundingBox())!;
  const b = (await review.getByRole("button", { name: "Skip Beat", exact: true }).boundingBox())!;
  const header = (await review.locator(":scope > .sheet-panel > .sheet-header").boundingBox())!;
  const intersection = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  await testInfo.attach(`decision-${state}-${width}`, { body: JSON.stringify({ width, height, header, snooze: a, skip: b, intersection }), contentType: "application/json" });
  expect(intersection).toBe(0);
  for (const bounds of [a, b]) {
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
  }
  expect(b.y >= a.y + a.height || (Math.abs(a.y - b.y) < 1 && b.x >= a.x + a.width)).toBe(true);
  // Decision fields must not enlarge the heading.
  expect(header.height).toBe(headerHeight);
  const message = (await review.getByRole("textbox", { name: "Your message", exact: true }).boundingBox())!;
  // Fractional document cases retain their rounded native media-query width.
  if (Math.round(width) >= 1200 && height >= 481) {
    expect(Math.max(a.y + a.height, b.y + b.height)).toBeLessThanOrEqual(message.y);
  } else {
    expect(Math.min(a.y, b.y)).toBeGreaterThanOrEqual(message.y + message.height);
  }
}

for (const { width, height } of viewports) {
  for (const theme of ["light", "dark"] as const) {
    test(`Today review actions at 200% text: ${width}px ${height}px ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height });
      const releaseNextStep = await gateNextStep(page);
      await page.goto(`/jumps?range=all&jump=${jumpId}`);
      await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
      const review = page.locator(`#jump-${jumpId} .follow-up-review-sheet[open]`);
      await expect(review).toBeVisible();
      const snooze = review.getByRole("button", { name: "Snooze", exact: true });
      const skip = review.getByRole("button", { name: "Skip Beat", exact: true });
      const originalFontSize = await snooze.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
      // Text-only scaling: keep CSS viewport and media-query layout widths unchanged.
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await applyRenderedTheme(page, theme);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => innerWidth)).toBe(width);
      expect(await snooze.evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBeCloseTo(originalFontSize * 2, 1);
      expect(await review.evaluate(element => element.matches(":modal"))).toBe(width < 768 || height < 481);

      await expect(snooze).toHaveCount(1);
      await expect(skip).toHaveCount(1);
      const a = (await snooze.boundingBox())!;
      const b = (await skip.boundingBox())!;
      const overlap = { width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)), height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)) };
      await testInfo.attach("button-bounds", { body: JSON.stringify({ width, height, theme, snooze: a, skip: b, overlap }, null, 2), contentType: "application/json" });
      await page.screenshot({ path: `.artifacts/uir737-01/${testInfo.project.name}-${width}-${height}-${theme}-text200.png`, fullPage: true });
      expect(overlap.width * overlap.height, `Snooze and Skip Beat intersect: ${JSON.stringify({ a, b, overlap })}`).toBe(0);
      for (const bounds of [a, b]) {
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
      }
      const message = (await review.getByRole("textbox", { name: "Your message", exact: true }).boundingBox())!;
      if (width >= 1200 && height >= 481) {
        expect(Math.max(a.y + a.height, b.y + b.height)).toBeLessThanOrEqual(message.y);
      } else {
        expect(Math.min(a.y, b.y)).toBeGreaterThanOrEqual(message.y + message.height);
      }
      // The first action stays before the second, also when the flex row wraps.
      expect(b.y >= a.y + a.height || (Math.abs(a.y - b.y) < 1 && b.x >= a.x + a.width)).toBe(true);
      const headerHeight = (await review.locator(":scope > .sheet-panel > .sheet-header").boundingBox())!.height;
      await skip.click();
      const decisions = review.getByRole("group", { name: "Record journey outcome", exact: true });
      await expect(decisions).toBeVisible();
      await expect(decisions.getByRole("status")).toContainText("Checking the next step");
      const save = decisions.getByRole("button", { name: "Save outcome", exact: true });
      await expect(save).toBeDisabled();
      await expectDecisionLayout(review, width, height, headerHeight, "loading", testInfo);
      await page.screenshot({ path: `.artifacts/uir737-01/${testInfo.project.name}-${width}-${height}-${theme}-loading-text200.png`, fullPage: true });
      await decisions.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(decisions).not.toBeVisible();
      await skip.click();
      await expect(save).toBeDisabled();
      releaseNextStep();
      await expect(save).toBeEnabled();
      await expectDecisionLayout(review, width, height, headerHeight, "ready", testInfo);
      await save.click({ trial: true });
      await page.screenshot({ path: `.artifacts/uir737-01/${testInfo.project.name}-${width}-${height}-${theme}-ready-text200.png`, fullPage: true });
      await decisions.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(decisions).not.toBeVisible();
      await snooze.click();
      const popup = page.getByRole("dialog", { name: "Snooze follow-up", exact: true });
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      // Native close queues focus restoration; settle it before the next key,
      // as in sheet-interactions.spec.ts's closeSheet helper.
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(popup).not.toBeVisible();
      await expect(snooze).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(skip).toBeFocused();
      expect(await skip.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
      await page.keyboard.press("Enter");
      await expect.poll(async () => (await prisma.jump.findUniqueOrThrow({ where: { id: jumpId } })).status).toBe("SKIPPED");
    });
  }
}

for (const theme of ["light", "dark"] as const) {
  test(`Today keeps the same controls and draft through placement changes: ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/jumps?range=all&jump=${jumpId}`);
    await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
    const review = page.locator(`#jump-${jumpId} .follow-up-review-sheet[open]`);
    const draft = review.getByRole("textbox", { name: "Your message", exact: true });
    await draft.fill("Retain this synthetic draft through a resize.");
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await applyRenderedTheme(page, theme);
    const snooze = review.getByRole("button", { name: "Snooze", exact: true });
    const skip = review.getByRole("button", { name: "Skip Beat", exact: true });
    const originalSnooze = (await snooze.elementHandle())!;
    const originalSkip = (await skip.elementHandle())!;
    for (const viewport of [{ width: 767, height: 1000 }, { width: 768, height: 1000 }, { width: 1199, height: 1000 }, { width: 1200, height: 1000 }, { width: 1600, height: 1000 }, { width: 1280, height: 480 }, { width: 1280, height: 481 }]) {
      await page.setViewportSize(viewport);
      await expect.poll(() => review.evaluate(element => element.matches(":modal"))).toBe(viewport.width < 768 || viewport.height < 481);
      expect(await snooze.evaluate((element, original) => element === original, originalSnooze)).toBe(true);
      expect(await skip.evaluate((element, original) => element === original, originalSkip)).toBe(true);
      await expect(draft).toHaveValue("Retain this synthetic draft through a resize.");
      await snooze.click();
      const popup = page.getByRole("dialog", { name: "Snooze follow-up", exact: true });
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await expect(popup).not.toBeVisible();
      await expect(snooze).toBeFocused();
    }
  });
}

test.describe("fractional review widths", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`Today review actions keep disjoint bounds at fractional widths: ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 768, height: 1000 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      const releaseNextStep = await gateNextStep(page);
      await page.goto(`/jumps?range=all&jump=${jumpId}`);
      await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
      const review = page.locator(`#jump-${jumpId} .follow-up-review-sheet[open]`);
      await expect(review).toBeVisible();
      const snooze = review.getByRole("button", { name: "Snooze", exact: true });
      const skip = review.getByRole("button", { name: "Skip Beat", exact: true });
      const originalFontSize = await snooze.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await applyRenderedTheme(page, theme);
      await page.evaluate(() => document.fonts.ready);
      const headerHeights = new Map<number, number>();
      for (const width of [767.5, 768.5, 1199.5, 1200.5, 1279.5, 1599.5, 1600.5, 1811.5, 1812.5]) {
        // Constrain the live top-level document, so the real Today containing
        // blocks receive the half pixel. Chromium's viewport/media queries stay
        // integer-sized; this is fractional layout evidence, not fractional MQs.
        await page.setViewportSize({ width: Math.round(width), height: 1000 });
        await page.locator("html").evaluate((element, width) => { element.style.width = `${width}px`; }, width);
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect((await page.locator("html").boundingBox())!.width).toBe(width);
        const effectiveWidth = await page.evaluate(() => innerWidth);
        expect(effectiveWidth).toBe(Math.round(width));
        expect(await snooze.evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBeCloseTo(originalFontSize * 2, 1);
        expect(await review.evaluate(element => element.matches(":modal"))).toBe(effectiveWidth < 768);
        await expect(snooze).toHaveCount(1);
        await expect(skip).toHaveCount(1);
        const bounds = await review.getByRole("button", { name: /^(Snooze|Skip Beat)$/ }).evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON()));
        expect(bounds).toHaveLength(2);
        const [a, b] = bounds;
        const intersection = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        expect(intersection).toBe(0);
        for (const box of bounds) {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(effectiveWidth);
          expect(box.right).toBeLessThanOrEqual(width);
        }
        expect(b.top >= a.bottom || (Math.abs(a.top - b.top) < 1 && b.left >= a.right)).toBe(true);
        const layout = await page.locator(".today-page").evaluate(element => element.getBoundingClientRect().toJSON());
        const reviewLayout = await review.evaluate(element => element.getBoundingClientRect().toJSON());
        // Prove the fractional constraint reaches the product's containing blocks,
        // rather than merely measuring a fractional box outside the application.
        expect(layout.width % 1).toBe(0.5);
        expect(reviewLayout.width % 1).not.toBe(0);
        await testInfo.attach(`fractional-${width}`, { body: JSON.stringify({ width, effectiveWidth, theme, layout, reviewLayout, bounds, intersection }), contentType: "application/json" });
        await page.screenshot({ path: `.artifacts/uir737-01/${testInfo.project.name}-${width}-1000-${theme}-text200.png`, fullPage: true });
        const headerHeight = (await review.locator(":scope > .sheet-panel > .sheet-header").boundingBox())!.height;
        headerHeights.set(width, headerHeight);
        await skip.click();
        const decisions = review.getByRole("group", { name: "Record journey outcome", exact: true });
        await expect(decisions.getByRole("button", { name: "Save outcome", exact: true })).toBeDisabled();
        await expectDecisionLayout(review, width, 1000, headerHeight, "fractional-loading", testInfo);
        await decisions.getByRole("button", { name: "Cancel", exact: true }).click();
      }
      await skip.click();
      releaseNextStep();
      const decisions = review.getByRole("group", { name: "Record journey outcome", exact: true });
      const save = decisions.getByRole("button", { name: "Save outcome", exact: true });
      await expect(save).toBeEnabled();
      for (const [width, headerHeight] of headerHeights) {
        await page.setViewportSize({ width: Math.round(width), height: 1000 });
        await page.locator("html").evaluate((element, width) => { element.style.width = `${width}px`; }, width);
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        await expectDecisionLayout(review, width, 1000, headerHeight, "fractional-ready", testInfo);
        await save.click({ trial: true });
      }
      await decisions.getByRole("button", { name: "Cancel", exact: true }).click();
    });
  }
});
