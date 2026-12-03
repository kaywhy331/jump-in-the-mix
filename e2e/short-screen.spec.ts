import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { test, expect, type Page, type Locator } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { applyRenderedTheme } from "./theme-fixture";
import { axeInPage } from "./axe-in-page";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
// Keep capture pixels equal to CSS pixels; the projects retain fine/coarse input.
test.use({ screenshot: "off", video: "off", trace: "off", deviceScaleFactor: 1 });
test.setTimeout(240_000);
let workspaceId: string, userId: string;
const token = randomUUID();
test.beforeAll(async () => {
  const suffix = randomUUID();
  const user = await prisma.user.create({ data: { email: `short-screen-${suffix}@example.com`, name: "Sheet fixture owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } }); userId = user.id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: user.id, slug: `short-screen-${suffix}`, name: "Sheet fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Sheet follow-up", channel: "SMS" } });
  const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, body: "A prepared estimate follow-up." } });
  const plan = await prisma.mix.create({ data: { workspaceId, name: "Sheet plan", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: { stepVersionId: version.id, dayOffset: 0, sortOrder: 1 } } }, include: { steps: true } });
  for (let index = 1; index <= 3; index++) {
    const contact = await prisma.contact.create({ data: { workspaceId, displayName: `Short screen person ${index}`, phones: { create: { phone: `+1555010100${index}`, normalized: `+1555010100${index}`, isPrimary: true } } } });
    await prisma.jump.create({ data: { workspaceId, contactId: contact.id, mixId: plan.id, mixStepId: plan.steps[0].id, stepVersionId: version.id, scheduledAt: new Date(Date.UTC(2026, 0, 1, 12, index)), reason: "Estimate follow-up", uniquenessKey: randomUUID(), templateSnapshot: {}, renderedSnapshot: { body: version.body } } });
  }
});
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

const sizes = [
  { width: 844, height: 390 }, { width: 844, height: 400 },
  { width: 844, height: 479 }, { width: 844, height: 480 }, { width: 844, height: 481 },
  { width: 667, height: 375 },
  { width: 932, height: 430 },
  { width: 844, height: 900 }, { width: 320, height: 390 },
  { width: 390, height: 844 }, { width: 1440, height: 390 },
  { width: 767, height: 480 }, { width: 768, height: 480 },
  { width: 767, height: 481 }, { width: 768, height: 481 },
  { width: 900, height: 390 }, { width: 901, height: 390 },
  { width: 1199, height: 390 }, { width: 1200, height: 390 },
  { width: 1599, height: 390 }, { width: 1600, height: 390 },
  { width: 1440, height: 900 }, { width: 2560, height: 1440 }
];
async function capture(page: Page, surface: string, theme: string, project: string) {
  if (process.env.SHORT_SCREEN_CAPTURE !== "1") return;
  const size = page.viewportSize()!;
  const directory = ".artifacts/short-screen/screenshots";
  await mkdir(directory, { recursive: true });
  const path = `${directory}/${project}-${surface}-${theme}-${size.width}x${size.height}`;
  await page.screenshot({ path: `${path}.png` });
  const rendered = await page.evaluate(() => ({ route: location.pathname, width: innerWidth, height: innerHeight,
    deviceScaleFactor: devicePixelRatio, coarsePointer: matchMedia("(pointer: coarse)").matches,
    hover: matchMedia("(hover: hover)").matches, rootTextSize: getComputedStyle(document.documentElement).fontSize,
    modalCount: document.querySelectorAll("dialog:modal").length }));
  await writeFile(`${path}.json`, JSON.stringify({ surface, theme, project, ...rendered }, null, 2));
}
async function reachable(control: Locator) {
  // Resizing an already-focused field does not initiate a new browser scroll.
  // Leave and return by keyboard to exercise the user's route back to it.
  if (await control.evaluate(el => el === document.activeElement)) {
    await control.press("Shift+Tab");
    await control.page().keyboard.press("Tab");
  }
  await control.focus();
  await expect(control).toBeFocused();
  expect(await control.evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return y >= 0 && y < innerHeight && el.contains(document.elementFromPoint(x, y));
  })).toBe(true);
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
}
async function orientation(page: Page, expectedTitle?: string) {
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveCount(1);
  await expect(page).toHaveTitle(`${expectedTitle ?? await heading.innerText()} | Jump in the Mix`);
  const skip = page.getByRole("link", { name: "Skip to content", exact: true });
  await skip.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
}
async function auditShortScreen(page: Page) {
  const violations = (await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations;
  expect(violations).toEqual([]);
}
async function enlargedText(page: Page, field: Locator, surface: string, project: string) {
  for (const theme of ["light", "dark"] as const) {
    await applyRenderedTheme(page, theme, { width: 844, height: 390 });
    const normalTextSize = await field.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    // Chromium can update the root before inherited text and resize observers.
    // Focus the enlarged layout, not the field's old, pre-reflow position.
    await expect(page.locator("html")).toHaveCSS("font-size", "32px");
    await expect(field).toHaveCSS("font-size", `${normalTextSize * 2}px`);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await reachable(field);
    await noOverflow(page);
    await capture(page, `${surface}-200percent`, theme, project);
    await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
    await expect(field).toHaveCSS("font-size", `${normalTextSize}px`);
  }
}

for (const size of [{ width: 932, height: 430 }, { width: 1440, height: 390 }]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Today review targets stay at least 44px at ${size.width}x${size.height} in ${theme}`, async ({ page }, info) => {
      await page.setViewportSize(size);
      await page.goto("/jumps");
      await expect(page.getByRole("heading", { level: 1, name: "Today", exact: true })).toBeVisible();
      await applyRenderedTheme(page, theme, size);
      expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(info.project.name === "mobile-chromium");
      await page.getByRole("button", { name: "Review message for Short screen person 2", exact: true }).click();
      const review = page.locator(".follow-up-review-sheet[open]");
      await expect.poll(() => review.evaluate(el => el.matches(":modal"))).toBe(true);
      const measurements = [];
      for (const name of ["Copy", "Mark sent for Short screen person 2", "Snooze", "Skip Beat"]) {
        const button = review.getByRole("button", { name, exact: true });
        await reachable(button);
        const bounds = await button.boundingBox();
        measurements.push({ name, width: bounds!.width, height: bounds!.height });
        expect.soft(bounds!.width, `${name} width`).toBeGreaterThanOrEqual(44);
        expect.soft(bounds!.height, `${name} height`).toBeGreaterThanOrEqual(44);
      }
      await noOverflow(page);
      await capture(page, "today-review-targets", theme, info.project.name);
      await info.attach("review-target-sizes", { body: JSON.stringify(measurements, null, 2), contentType: "application/json" });
    });
  }
}

test("Today uses one modal on short screens and retains drafts and nested focus across the boundary", async ({ page }, info) => {
  await page.setViewportSize(sizes[0]);
  await page.goto("/jumps");
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
  // Account readiness can precede the streamed route's loading fallback.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Today");
  await orientation(page);
  await expect(page.locator(".follow-up-review-sheet[open]")).toHaveCount(0);
  await expect(page.locator(".today-page")).toHaveCSS("grid-template-columns", "none");
  const trigger = page.getByRole("button", { name: "Review message for Short screen person 2", exact: true });
  await trigger.focus(); await page.keyboard.press("Enter");
  const review = page.locator(".follow-up-review-sheet[open]");
  const draft = review.getByRole("textbox", { name: "Your message", exact: true });
  await expect.poll(() => review.evaluate(el => el.matches(":modal") && el.contains(document.activeElement))).toBe(true);
  await draft.fill("Keep this unsent short-screen draft.");
  for (const theme of ["light", "dark"] as const) for (const size of sizes) {
    await applyRenderedTheme(page, theme, size);
    await expect(draft).toHaveValue("Keep this unsent short-screen draft.");
    await expect(review).toHaveCount(1);
    const modal = size.height <= 480 || size.width < 768;
    await expect.poll(() => review.evaluate(el => el.matches(":modal"))).toBe(modal);
    await reachable(draft);
    if (modal) {
      for (let n = 0; n < 30; n++) {
        await page.keyboard.press("Tab");
        const focus = await review.evaluate(el => ({ inside: el.contains(document.activeElement),
          documentFocused: document.hasFocus(), tag: document.activeElement?.tagName,
          id: document.activeElement?.id, modal: el.matches(":modal") }));
        if (!focus.inside) {
          // Native dialogs permit Tab to the browser chrome, never to an inert
          // background control. The next Tab must return inside this dialog.
          expect(focus, JSON.stringify({ size, theme, ...focus })).toMatchObject({ documentFocused: false, tag: "BODY", modal: true });
          await page.keyboard.press("Tab");
          expect(await review.evaluate(el => el.contains(document.activeElement))).toBe(true);
        }
      }
    }
    await noOverflow(page);
    await review.locator(":scope > .sheet-panel").evaluate(el => { el.scrollTop = 0; });
    await page.evaluate(() => scrollTo(0, 0));
    await capture(page, "today-review", theme, info.project.name);
    if (size.width === 844 && size.height === 390) await auditShortScreen(page);
  }
  await enlargedText(page, draft, "today-review", info.project.name);
  await page.setViewportSize({ width: 844, height: 481 });
  await review.getByRole("button", { name: "Snooze", exact: true }).click();
  const nested = page.getByRole("dialog", { name: "Snooze follow-up", exact: true });
  for (const height of [480, 481, 390]) {
    await page.setViewportSize({ width: 844, height });
    await expect.poll(() => nested.evaluate(el => el.matches(":modal") && el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Tab");
    expect(await nested.evaluate(el => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(review.getByRole("button", { name: "Snooze", exact: true })).toBeFocused();
  await expect(draft).toHaveValue("Keep this unsent short-screen draft.");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(page.locator(".mobile-nav")).toHaveCSS("position", "static");
  await reachable(page.locator(".mobile-nav").getByRole("link", { name: "Contacts", exact: true }));
});

test("Add contact keeps fields and navigation reachable without losing entries on resize", async ({ page }, info) => {
  await page.goto("/contacts/new");
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
  const name = page.getByRole("textbox", { name: "First name", exact: true });
  // Existing route wording differs: title "Add contact", H1 "Add a contact".
  // This responsive patch preserves both; the discrepancy remains in its review.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a contact");
  await orientation(page, "Add contact");
  await name.fill("Synthetic short screen contact");
  for (const theme of ["light", "dark"] as const) for (const size of sizes) {
    await applyRenderedTheme(page, theme, size);
    await expect(name).toHaveValue("Synthetic short screen contact");
    await reachable(name);
    await expect(page.locator(".save-bar")).toHaveCSS("position", size.height <= 480 ? "static" : "sticky");
    if (size.height <= 480 && size.width <= 900) {
      await expect(page.locator(".mobile-app-header")).toBeHidden();
      await expect(page.locator(".mobile-nav")).toHaveCSS("position", "static");
      await page.evaluate(() => scrollTo(0, 0));
      if (size.width === 844) {
        const bounds = await name.boundingBox();
        expect(bounds!.y + bounds!.height).toBeLessThan(size.height);
      }
    }
    if (size.height > 480 && size.width <= 900) await expect(page.locator(".mobile-nav")).toHaveCSS("position", "fixed");
    await noOverflow(page);
    await page.evaluate(() => scrollTo(0, 0));
    await capture(page, "add-contact", theme, info.project.name);
    if (size.width === 844 && size.height === 390) await auditShortScreen(page);
    await reachable(page.locator(".save-bar").getByRole("button"));
  }
  await enlargedText(page, name, "add-contact", info.project.name);
});

test("staff readiness and save bars scroll with the draft on short screens", async ({ page, context }, info) => {
  test.skip(process.env.AUTH_REQUIRE_ADMIN_MFA !== "true", "Requires the isolated MFA-enabled staff server.");
  const staff = await prisma.user.create({ data: { name: "Short screen editor", email: `short-editor-${randomUUID()}@example.test`, emailVerifiedAt: new Date(), staffMembership: { create: { role: "OWNER" } } } });
  const staffToken = randomUUID();
  try {
    const session = await prisma.session.create({ data: { userId: staff.id, tokenHash: createHash("sha256").update(staffToken).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
    await prisma.adminMfaCredential.create({ data: { userId: staff.id, enabledAt: new Date(), secretCiphertext: "short-screen-fixture" } });
    await prisma.adminMfaSession.create({ data: { userId: staff.id, sessionId: session.id, expiresAt: session.expiresAt } });
    await context.addCookies([{ name: "jitm_session", value: staffToken, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
    await page.goto("/admin/templates/new");
    await orientation(page);
    const title = page.getByRole("textbox", { name: "Title", exact: true });
    await title.fill("Synthetic short screen Mix");
    for (const theme of ["light", "dark"] as const) for (const size of sizes) {
      await applyRenderedTheme(page, theme, size);
      await expect(title).toHaveValue("Synthetic short screen Mix");
      await expect(page.locator(".admin-draft-readiness")).toHaveCSS("position", size.height <= 480 ? "static" : "sticky");
      // Ordinary narrow staff layouts already use a scrolling save bar.
      await expect(page.locator(".admin-save-bar")).toHaveCSS("position", size.height <= 480 || size.width <= 760 ? "static" : "sticky");
      if (size.height <= 480) await expect(page.locator(".admin-sidebar")).toHaveCSS("position", "static");
      await reachable(title);
      await noOverflow(page);
      await capture(page, "staff-editor", theme, info.project.name);
      if (size.width === 844 && size.height === 390) await auditShortScreen(page);
      await reachable(page.getByRole("textbox", { name: "Reason for draft change", exact: true }));
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Save draft for review", exact: true })).toBeFocused();
    }
    await enlargedText(page, title, "staff-editor", info.project.name);
  } finally {
    await prisma.adminMfaSession.deleteMany({ where: { userId: staff.id } });
    await prisma.adminMfaCredential.deleteMany({ where: { userId: staff.id } });
    await prisma.user.deleteMany({ where: { id: staff.id } });
  }
});
