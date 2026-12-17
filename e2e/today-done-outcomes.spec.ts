import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ timezoneId: "UTC", serviceWorkers: "block", trace: "off", video: "off", screenshot: "off" });

let workspaceId: string, userId: string;
const token = randomUUID();
const suffix = randomUUID();
const jumpIds: string[] = [];
const fixtureNow = new Date();
const scheduledAt = new Date("2026-01-01T09:00:00.000Z");

test.beforeAll(async () => {
  userId = (await prisma.user.create({ data: { email: `done-${suffix}@example.test`, name: "Sample owner", passwordHash: "fixture-only", emailVerifiedAt: fixtureNow } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `done-${suffix}`, name: "Sample business", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(fixtureNow.getTime() + 3_600_000) } });
  for (const [index, channel] of (["PHONE_CALL", "SMS"] as const).entries()) {
    const contact = await prisma.contact.create({ data: { workspaceId, displayName: index === 0 ? "Sample Caller" : "Sample Recipient", phones: { create: { phone: `+1415555010${index}`, normalized: `+1415555010${index}`, isPrimary: true } } } });
    const template = await prisma.stepTemplate.create({ data: { workspaceId, name: index === 0 ? "Questions call" : "Check-in text", channel } });
    const content = { body: channel === "SMS" ? "Checking in about your estimate." : null, script: channel === "PHONE_CALL" ? "Ask about the estimate." : null };
    const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, ...content } });
    const mix = await prisma.mix.create({ data: { workspaceId, name: "Sample plan", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: [{ stepVersionId: version.id, dayOffset: 0, sortOrder: 1 }, { stepVersionId: version.id, dayOffset: 7, sortOrder: 2 }] } }, include: { steps: true } });
    const id = `${suffix}-done-${index}`; jumpIds.push(id);
    await prisma.jump.create({ data: { id, workspaceId, contactId: contact.id, mixId: mix.id, mixStepId: mix.steps.find(step => step.sortOrder === 1)!.id, stepVersionId: version.id, scheduledAt, baseScheduledAt: scheduledAt, status: "PENDING", reason: "Sample follow-up", uniquenessKey: id, templateSnapshot: { ...content, channel, originalLocalDate: "2026-01-01", timezone: "UTC" }, renderedSnapshot: content } });
  }
});

test.beforeEach(async ({ context, page }) => {
  await prisma.jump.updateMany({ where: { id: { in: jumpIds } }, data: { status: "PENDING", completedAt: null, completionMethod: null } });
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
  await page.clock.setFixedTime(fixtureNow);
});

test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

const done = (page: Page) => page.locator("details.today-queue-group:not([data-today-section])");
const count = (page: Page) => done(page).locator(":scope > summary > span");
async function ready(page: Page) { await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", ""); }

async function record(page: Page, name: string) {
  const review = page.locator(".follow-up-review-sheet[open]");
  if (name === "Skip Beat") {
    await review.getByRole("button", { name: "Later", exact: true }).click();
    await page.getByRole("dialog", { name: "Do this later", exact: true }).getByRole("button", { name, exact: true }).click();
  } else {
    await review.getByRole("button", { name, exact: true }).click();
  }
  const decisions = page.getByRole("group", { name: "Record journey outcome" });
  await expect(decisions.or(page.locator("[data-follow-up-undo]")).first()).toBeVisible();
  if (await decisions.isVisible()) await decisions.getByRole("button", { name: "Save outcome", exact: true }).click();
}

for (const theme of ["light", "dark"] as const) {
  test(`a skipped call stays distinct and its recorded time remains editable in ${theme}`, async ({ page }, testInfo) => {
    await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
    await page.goto("/jumps"); await ready(page);
    await expect(count(page)).toHaveText("0");
    await page.getByRole("button", { name: "Review call for Sample Caller", exact: true }).click();
    await record(page, "Skip Beat");
    await expect.poll(async () => (await prisma.jump.findUniqueOrThrow({ where: { id: jumpIds[0] } })).status).toBe("SKIPPED");
    await expect(count(page)).toHaveText("0");
    await page.reload(); await ready(page);
    await page.keyboard.press("Escape");
    if ((await done(page).getAttribute("open")) === null) await done(page).locator("summary").click();
    const row = done(page).locator(`#jump-${jumpIds[0]}`);
    await expect(row).toBeVisible();
    await expect(count(page)).toHaveText("0");
    await page.screenshot({ path: testInfo.outputPath(`done-${theme}.png`), fullPage: true, mask: [page.getByText(/Sample Caller|Sample Recipient|Sample owner|Sample business|\+1555010700/)] });
    const stamp = row.getByRole("button", { name: /^Skipped .+\. Change the time$/ });
    await expect(stamp).toBeVisible();
    await expect(stamp).toContainText("Skipped");
    await expect(stamp.locator("svg")).toHaveCount(0);
    await expect(stamp).toHaveClass("text-button jump-done-note");
    await stamp.focus(); await page.keyboard.press("Enter");
    const input = row.getByLabel("Skipped time", { exact: true });
    const changed = fixtureNow.toISOString().slice(0, 10) + "T00:01";
    await input.fill(changed);
    await row.getByRole("button", { name: "Save", exact: true }).click();
    await expect(stamp).toBeVisible();
    await expect.poll(async () => (await prisma.jump.findUniqueOrThrow({ where: { id: jumpIds[0] } })).completedAt?.toISOString()).toBe(`${changed}:00.000Z`);
    await page.reload(); await ready(page); await page.keyboard.press("Escape");
    if ((await done(page).getAttribute("open")) === null) await done(page).locator("summary").click();
    await expect(stamp).toContainText("12:01 AM");
  });
}

test("a message the owner marks sent names that outcome in Done and phone calls support editing notes and direct outcomes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/jumps?channel=PHONE_CALL"); await ready(page);
  await page.getByRole("button", { name: "Review call for Sample Caller", exact: true }).click();
  const review = page.locator(".follow-up-review-sheet[open]");
  await expect(review.locator(".review-send-hint")).toContainText("(415) 555-0100");
  await review.getByRole("button", { name: "Edit call notes", exact: true }).click();
  const notes = review.getByRole("textbox", { name: "Call notes", exact: true });
  await notes.fill("Updated call script before dialing.");
  await expect(review.locator("[data-draft-status='saved']")).toBeVisible();
  await review.getByRole("button", { name: "Done editing", exact: true }).click();
  await expect(review.locator(".prepared-call-notes")).toContainText("Updated call script before dialing.");

  await review.getByRole("button", { name: "Call outcome for Sample Caller", exact: true }).click();
  const outcomeSheet = page.getByRole("dialog", { name: "Call outcome for Sample Caller", exact: true });
  await outcomeSheet.getByRole("button", { name: "Left voicemail for Sample Caller", exact: true }).click();
  await expect(count(page)).toHaveText("1");

  await page.goto("/jumps?channel=SMS"); await ready(page);
  await page.getByRole("button", { name: "Review message for Sample Recipient", exact: true }).click();
  await record(page, "Mark sent for Sample Recipient");
  await expect(count(page)).toHaveText("2");
  await page.reload(); await ready(page); await page.keyboard.press("Escape");
  if ((await done(page).getAttribute("open")) === null) await done(page).locator("summary").click();
  const stamp = done(page).getByRole("button", { name: /^Sent .+\. Change the time$/ });
  await expect(stamp).toBeVisible();
  await expect(stamp).toContainText("Sent");
  await expect(stamp.locator("svg")).toHaveCount(1);
  await stamp.click();
  await expect(done(page).getByLabel("Sent time", { exact: true })).toBeVisible();
});

