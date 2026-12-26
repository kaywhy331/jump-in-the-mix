import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { applyRenderedTheme } from "./theme-fixture";
import { axeInPage } from "./axe-in-page";

// One person's follow-ups due the same day share one card on Today, which names the other one ("also due") and offers
// to skip the earlier one; each keeps its own review, outcome and Undo (D71, JITM-09 §2.82). Rows say the reason, then
// the Mix (TDY-02), and the first card isn't clipped on a phone (ACC-06).
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", actionTimeout: 15_000 });
test.setTimeout(120_000);
let workspaceId: string, userId: string, midnight: Date;
const token = randomUUID();
const suffix = randomUUID();
const body = "Hi, checking in about your estimate.";
const id = { oscar: `${suffix}-oscar`, gwenText: `${suffix}-gwen-text`, pat: `${suffix}-pat`, gwenCall: `${suffix}-gwen-call`, una: `${suffix}-una` };
const all = Object.values(id);
const snapshot = (scheduledAt: Date, channel: "SMS" | "PHONE_CALL") => ({ subject: null, body: channel === "SMS" ? body : null, script: channel === "SMS" ? null : "Ask how the estimate looks.", channel, originalLocalDate: scheduledAt.toISOString().slice(0, 10), timezone: "UTC" });
test.beforeAll(async () => {
  userId = (await prisma.user.create({ data: { email: `today-people-${suffix}@example.com`, name: "People owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `today-people-${suffix}`, name: "People fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  const text = await prisma.stepVersion.create({ data: { stepTemplate: { create: { workspaceId, name: "Check in", channel: "SMS" } }, version: 1, body } });
  const call = await prisma.stepVersion.create({ data: { stepTemplate: { create: { workspaceId, name: "Call", channel: "PHONE_CALL" } }, version: 1, script: "Ask how the estimate looks." } });
  // Three Beats, so recording the first two leaves the Mix running and Today doesn't ask what's next.
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Estimate follow-up", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: [{ stepVersionId: text.id, dayOffset: 0, sortOrder: 1 }, { stepVersionId: call.id, dayOffset: 2, sortOrder: 2 }, { stepVersionId: text.id, dayOffset: 9, sortOrder: 3 }] } }, include: { steps: true } });
  const oneTime = await prisma.mix.create({ data: { workspaceId, name: "One-time follow-ups", status: "ARCHIVED", triggerMode: "MANUAL_START", source: "ONE_TIME", steps: { create: { stepVersionId: text.id, dayOffset: 0, sortOrder: 1, isActive: false } } }, include: { steps: true } });
  const step = (order: number) => mix.steps.find(item => item.sortOrder === order)!;
  midnight = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
  const person = async (displayName: string, index: number) => (await prisma.contact.create({ data: { workspaceId, displayName, phones: { create: { phone: `+1555010${3200 + index}`, normalized: `+1555010${3200 + index}`, isPrimary: true } } } })).id;
  const [oscar, gwen, pat, una] = [await person("Oscar Overdue", 0), await person("Gwen Group", 1), await person("Pat Single", 2), await person("Una Once", 3)];
  const followUp = (jumpId: string, contactId: string, minutes: number, reason: string, mixStep: { id: string; stepVersionId: string }, mixId = mix.id) => {
    const scheduledAt = new Date(midnight.getTime() + minutes * 60_000);
    const channel = mixStep.stepVersionId === call.id ? "PHONE_CALL" : "SMS";
    return prisma.jump.create({ data: { id: jumpId, workspaceId, contactId, mixId, mixStepId: mixStep.id, stepVersionId: mixStep.stepVersionId, scheduledAt, baseScheduledAt: scheduledAt, status: "PENDING", reason, uniquenessKey: jumpId, templateSnapshot: snapshot(scheduledAt, channel), renderedSnapshot: { subject: null, body: channel === "SMS" ? body : null, script: channel === "SMS" ? null : "Ask how the estimate looks." } } });
  };
  // In due order: Oscar two days overdue, Gwen's text one day overdue, Pat, Gwen's call and Una later today.
  await followUp(id.oscar, oscar, -2 * 1440, "Check in", step(1));
  await followUp(id.gwenText, gwen, -1440, "Referral follow-up", step(1));
  await followUp(id.pat, pat, 1, "Check in", step(1));
  await followUp(id.gwenCall, gwen, 2, "Estimate follow-up", step(2));
  await followUp(id.una, una, 3, "Bring the paint samples", oneTime.steps[0], oneTime.id);
});
test.beforeEach(async ({ context }) => {
  // The fixture's "today" is the UTC day it was made on.
  test.skip(new Date().toISOString().slice(0, 10) !== midnight.toISOString().slice(0, 10) || Date.now() > midnight.getTime() + 86_400_000 - 10 * 60_000, "Too close to midnight UTC.");
  await prisma.jump.updateMany({ where: { id: { in: all } }, data: { status: "PENDING", completedAt: null, completionMethod: null } });
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});
async function ready(page: Page) { await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 60_000 }); }
const headline = (page: Page) => page.locator(".today-page-header p").first();
const sectionCount = (page: Page, section: "overdue" | "today") => page.locator(`[data-today-section="${section}"] .section-label span`);
const gwen = (page: Page) => page.locator('[data-today-section="today"]').getByRole("group", { name: "Gwen Group", exact: true });
const card = (page: Page, jumpId: string) => page.locator(`[data-jump-workflow="${jumpId}"]:not([data-follow-up-undo])`);
/** A follow-up's card in a section. A person's card is a named group only while it holds two follow-ups. */
const cardIn = (page: Page, section: "overdue" | "today", jumpId: string) => page.locator(`[data-today-section="${section}"] [data-jump-workflow="${jumpId}"]:not([data-follow-up-undo])`);
const openReview = (page: Page) => page.locator(".follow-up-review-sheet[open]");
const status = async (jumpId: string) => (await prisma.jump.findUniqueOrThrow({ where: { id: jumpId } })).status;
const metaParts = (scope: Locator) => scope.locator(".jump-meta > span").allTextContents();
/** Waits `count` animation frames. Today opens the next review two frames after an outcome, and it mounts a frame later. */
const frames = (page: Page, count: number) => page.evaluate(left => new Promise<void>(resolve => { const step = (n: number) => n ? requestAnimationFrame(() => step(n - 1)) : resolve(); step(left); }), count);

/** Keep a DOM identity and keyboard focus marker: reopening a replacement sheet is not a retained review. */
async function keepGwensReview(page: Page) {
  await card(page, id.gwenText).getByRole("button", { name: /^Review message for Gwen Group/ }).click();
  const review = card(page, id.gwenText).locator(".follow-up-review-sheet[open]");
  await expect(review).toBeVisible();
  await review.evaluate(element => element.setAttribute("data-kept-review", ""));
  await review.getByRole("button", { name: "Close Follow up with Gwen Group", exact: true }).focus();
  return review;
}

async function refreshToday(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("jitm:workflow-updated")));
}

test("an arriving follow-up keeps an overdue review in place, with fresh counts, until it closes (B-20)", async ({ page }) => {
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "CANCELED" } });
  await page.goto("/jumps"); await ready(page);
  await keepGwensReview(page);
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "PENDING" } });
  await refreshToday(page);
  await expect(cardIn(page, "overdue", id.gwenCall)).toBeAttached();
  const review = cardIn(page, "overdue", id.gwenText).locator(".follow-up-review-sheet[open][data-kept-review]");
  await expect(review).toBeVisible();
  await expect(review.getByRole("button", { name: "Close Follow up with Gwen Group", exact: true })).toBeFocused();
  await expect(sectionCount(page, "overdue")).toHaveText("3");
  await expect(sectionCount(page, "today")).toHaveText("2");
  await expect(headline(page)).toHaveText("5 follow-ups need your attention · 2 overdue.");
  await review.getByRole("button", { name: "Close Follow up with Gwen Group", exact: true }).click();
  await expect(cardIn(page, "today", id.gwenText)).toBeVisible();
  await expect(openReview(page)).toHaveCount(0);
  await expect(card(page, id.gwenText).getByRole("button", { name: /^Review message for Gwen Group/ })).toBeFocused();
  await expect(sectionCount(page, "overdue")).toHaveText("1");
  await expect(sectionCount(page, "today")).toHaveText("4");
  // An explicit review still opens after the pin was released.
  await card(page, id.gwenText).getByRole("button", { name: /^Review message for Gwen Group/ }).click();
  await expect(openReview(page)).toBeVisible();
});

test("contact recorded elsewhere and then undone never reparents the open review (PLC-01)", async ({ page }) => {
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "CANCELED" } });
  await page.goto("/jumps"); await ready(page);
  await keepGwensReview(page);
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "DONE", completedAt: new Date(midnight.getTime() + 60_000), completionMethod: "manual" } });
  await refreshToday(page);
  await expect(card(page, id.gwenText).locator(".jump-contacted-today")).toHaveText("Contacted today at 12:01 AM");
  await expect(cardIn(page, "overdue", id.gwenText).locator(".follow-up-review-sheet[open][data-kept-review]")).toBeVisible();
  await expect(sectionCount(page, "overdue")).toHaveText("2");
  await expect(sectionCount(page, "today")).toHaveText("2");
  await openReview(page).getByRole("button", { name: "Close Follow up with Gwen Group", exact: true }).click();
  await expect(cardIn(page, "today", id.gwenText)).toBeVisible();
  await keepGwensReview(page);
  // Undoing the contact elsewhere returns the later follow-up to pending; cancel it here to model a different page
  // whose only remaining card for this person is the overdue one (PLC-01 b).
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "CANCELED", completedAt: null, completionMethod: null } });
  await refreshToday(page);
  await expect(card(page, id.gwenText).locator(".jump-contacted-today")).toHaveCount(0);
  await expect(cardIn(page, "today", id.gwenText).locator(".follow-up-review-sheet[open][data-kept-review]")).toBeVisible();
  await expect(sectionCount(page, "overdue")).toHaveText("1");
  await expect(sectionCount(page, "today")).toHaveText("3");
});

test("recording an outcome from a held review releases it and keeps the next review, counts and Undo working", async ({ page }) => {
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "CANCELED" } });
  await page.goto("/jumps"); await ready(page);
  await keepGwensReview(page);
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "PENDING" } });
  await refreshToday(page);
  await expect(cardIn(page, "overdue", id.gwenCall)).toBeAttached();
  await record(page, openReview(page).getByRole("button", { name: "Mark sent for Gwen Group", exact: true }), id.gwenText);
  await expect.poll(() => status(id.gwenText)).toBe("DONE");
  await expect(cardIn(page, "today", id.gwenCall).locator(".follow-up-review-sheet[open]")).toBeVisible();
  await expect(sectionCount(page, "overdue")).toHaveText("1");
  await expect(sectionCount(page, "today")).toHaveText("3");
  await expect(headline(page)).toHaveText("4 follow-ups need your attention · 1 overdue.");
  await page.locator(`[data-follow-up-undo][data-jump-workflow="${id.gwenText}"]`).getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => status(id.gwenText)).toBe("PENDING");
  await expect(sectionCount(page, "today")).toHaveText("4");
  await expect(headline(page)).toHaveText("5 follow-ups need your attention · 2 overdue.");
});

for (const change of ["skipped", "no answer", "wrong number", "snoozed"] as const) {
  test(`a later follow-up ${change} elsewhere leaves the earlier review open under Today (PLC-01)`, async ({ page }) => {
    await page.goto("/jumps"); await ready(page);
    await keepGwensReview(page);
    const scheduledAt = new Date(midnight.getTime() + 2 * 60_000);
    try {
      await prisma.jump.update({ where: { id: id.gwenCall }, data: change === "snoozed"
        ? { scheduledAt: new Date(midnight.getTime() + 2 * 86_400_000) }
        : { status: change === "skipped" ? "SKIPPED" : "DONE", completedAt: new Date(midnight.getTime() + 60_000), completionMethod: change === "skipped" ? "manual" : `outcome:${change === "no answer" ? "no_answer" : "wrong_number"}` } });
      await refreshToday(page);
      await expect(page.locator(`[data-today-section="today"] [data-jump-workflow="${id.gwenCall}"]`)).toHaveCount(0);
      const review = cardIn(page, "today", id.gwenText).locator(".follow-up-review-sheet[open][data-kept-review]");
      await expect(review).toBeVisible();
      await expect(review.getByRole("button", { name: "Close Follow up with Gwen Group", exact: true })).toBeFocused();
      await expect(sectionCount(page, "overdue")).toHaveText("1");
      await expect(sectionCount(page, "today")).toHaveText("3");
      await expect(headline(page)).toHaveText("4 follow-ups need your attention · 2 overdue.");
      await review.getByRole("button", { name: "Close Follow up with Gwen Group", exact: true }).click();
      await expect(cardIn(page, "overdue", id.gwenText)).toBeVisible();
      await expect(openReview(page)).toHaveCount(0);
      await expect(sectionCount(page, "overdue")).toHaveText("2");
      await expect(sectionCount(page, "today")).toHaveText("2");
    } finally {
      await prisma.jump.update({ where: { id: id.gwenCall }, data: { scheduledAt } });
    }
  });
}
/** Records an outcome. A tap before the review has checked the Mix's next step asks to save once it has (existing). */
async function record(page: Page, button: Locator, jumpId: string) {
  await button.click();
  const decisions = page.getByRole("group", { name: "Record journey outcome" });
  const recorded = page.locator(`[data-follow-up-undo][data-jump-workflow="${jumpId}"], [data-mix-end]`);
  await expect(decisions.or(recorded).first()).toBeVisible();
  if (await decisions.isVisible()) await decisions.getByRole("button", { name: "Save outcome", exact: true }).click();
}

test("one person's follow-ups due today share one card under Today, led by the earlier one", async ({ page }) => {
  await page.goto("/jumps"); await ready(page);
  const group = gwen(page);
  await expect(group.locator("[data-jump-workflow]")).toHaveCount(2);
  const [lead, also] = [card(page, id.gwenText), card(page, id.gwenCall)];
  // The earlier text leads, with its own overdue label; the call follows as an "Also due" row with its own review.
  await expect(lead.getByRole("heading", { name: "Gwen Group" })).toBeVisible();
  await expect(lead.locator(".due-pill")).toHaveText("1 day overdue");
  await expect(also.locator(".jump-also-due-row")).toHaveText("Also due: Call at 12:02 AM");
  await expect(also.getByRole("heading", { name: "Gwen Group" })).toBeHidden();
  await expect(also.locator(".jump-person-avatar")).toBeHidden();
  await expect(lead.getByRole("button", { name: "Review message for Gwen Group: Text, 1 day overdue", exact: true })).toBeVisible();
  await expect(also.getByRole("button", { name: "Review call for Gwen Group: Call at 12:02 AM", exact: true })).toBeVisible();
  await expect(lead.getByRole("button", { name: "Skip this text for Gwen Group", exact: true })).toBeVisible();
  await expect(also.getByRole("button", { name: /^Skip this/ })).toBeHidden();
  // Each control names its own follow-up, so no two on the card share a name (JITM-10 §2.14).
  expect(await group.locator("button:visible").evaluateAll(buttons => buttons.map(button => button.getAttribute("aria-label")))).toEqual([
    "Skip this text for Gwen Group", "Review message for Gwen Group: Text, 1 day overdue", "More options for Gwen Group: Text, 1 day overdue",
    "Review call for Gwen Group: Call at 12:02 AM", "More options for Gwen Group: Call at 12:02 AM"
  ]);
  // Measure the row targets themselves. Each review and options button needs its own hit area.
  const boxes = await Promise.all([lead.getByRole("button", { name: /^Review message/ }), lead.getByRole("button", { name: /^More options/ }), also.getByRole("button", { name: /^Review call/ }), also.getByRole("button", { name: /^More options/ })].map(part => part.boundingBox()));
  const overlap = boxes.some((a, i) => boxes.slice(i + 1).some(b => a!.x < b!.x + b!.width && b!.x < a!.x + a!.width && a!.y < b!.y + b!.height && b!.y < a!.y + a!.height));
  expect(overlap, JSON.stringify(boxes)).toBe(false);
  // Sections count what they show; the header counts every overdue follow-up, Gwen's text included.
  await expect(sectionCount(page, "overdue")).toHaveText("1");
  await expect(sectionCount(page, "today")).toHaveText("4");
  await expect(headline(page)).toHaveText("5 follow-ups need your attention · 2 overdue.");
  // People with one follow-up due keep their own cards, in due order.
  await expect(page.locator('[data-today-section="overdue"] [data-jump-workflow]')).toHaveCount(1);
  await expect(page.locator('[data-today-section="today"] .jump-person-group')).toHaveCount(3);
  await expect(page.locator('[data-today-section="today"] .jump-person-group').first()).toHaveAttribute("aria-label", "Gwen Group");
});

test("skipping the earlier one leaves the later one in place as the person's card, until Undo", async ({ page }) => {
  await page.goto("/jumps"); await ready(page);
  await record(page, card(page, id.gwenText).getByRole("button", { name: "Skip this text for Gwen Group", exact: true }), id.gwenText);
  await expect.poll(() => status(id.gwenText)).toBe("SKIPPED");
  const call = card(page, id.gwenCall);
  // A quick action from the list opens no review (D70); the call now leads Gwen's card, under Today, with its heading.
  // The list reads again at once (D99), and a card with one follow-up is no group, so it's found by its section.
  await expect(cardIn(page, "today", id.gwenCall)).toBeVisible();
  await expect(page.locator(`[data-today-section] [data-jump-workflow="${id.gwenText}"]:not([data-follow-up-undo])`)).toHaveCount(0);
  await expect(cardIn(page, "today", id.gwenCall).locator(".follow-up-review-sheet[open]")).toHaveCount(0);
  await expect(call.getByRole("heading", { name: "Gwen Group" })).toBeVisible();
  await expect(call.locator(".jump-also-due-row")).toBeHidden();
  await expect(call.getByRole("button", { name: /^Skip this/ })).toHaveCount(0);
  await expect(sectionCount(page, "today")).toHaveText("3");
  await expect(headline(page)).toHaveText("4 follow-ups need your attention · 1 overdue.");
  expect(await status(id.gwenCall)).toBe("PENDING");
  // Undo puts the text back at the front of Gwen's card.
  await page.locator(`[data-follow-up-undo][data-jump-workflow="${id.gwenText}"]`).getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => status(id.gwenText)).toBe("PENDING");
  await expect(gwen(page).locator("[data-jump-workflow]")).toHaveCount(2);
  await expect(card(page, id.gwenCall).locator(".jump-also-due-row")).toBeVisible();
  await expect(headline(page)).toHaveText("5 follow-ups need your attention · 2 overdue.");
});

/** Presses Enter on an outcome control; one pressed before the review has checked the Mix's next step asks to save first. */
async function pressOutcome(page: Page, button: Locator, jumpId: string) {
  await button.focus();
  await page.keyboard.press("Enter");
  const decisions = page.getByRole("group", { name: "Record journey outcome" });
  const recorded = page.locator(`[data-follow-up-undo][data-jump-workflow="${jumpId}"]`);
  await expect(decisions.or(recorded).first()).toBeVisible();
  if (await decisions.isVisible()) { await decisions.getByRole("button", { name: "Save outcome", exact: true }).focus(); await page.keyboard.press("Enter"); }
  await expect.poll(() => status(jumpId)).not.toBe("PENDING");
}

test("a quick action from the list keeps focus: on the person's next row, or else on the Undo", async ({ page }) => {
  await page.goto("/jumps"); await ready(page);
  await pressOutcome(page, card(page, id.gwenText).getByRole("button", { name: "Skip this text for Gwen Group", exact: true }), id.gwenText);
  await expect(card(page, id.gwenCall).getByRole("button", { name: /^Review call for Gwen Group/ })).toBeFocused();
  // Pat has nothing else due, so Mark done under "•••" leaves focus on its Undo.
  await card(page, id.pat).getByRole("button", { name: "More options for Pat Single", exact: true }).focus();
  await page.keyboard.press("Enter");
  await card(page, id.pat).locator(".later-more > summary").click();
  await pressOutcome(page, page.getByRole("button", { name: "Mark done for Pat Single", exact: true }), id.pat);
  await expect(page.locator(`[data-follow-up-undo][data-jump-workflow="${id.pat}"]`).getByRole("button", { name: "Undo", exact: true })).toBeFocused();
});

test.describe("on a phone", () => {
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "mobile-chromium", "The phone review is a modal sheet."); });

  test("each review names the other follow-up, and recording the earlier one opens the later one's review", async ({ page }) => {
    await page.goto("/jumps"); await ready(page);
    await card(page, id.gwenText).getByRole("button", { name: "Review message for Gwen Group: Text, 1 day overdue", exact: true }).click();
    await expect(openReview(page).locator(".review-also-due")).toHaveText("Also due: Call at 12:02 AM.");
    // D99 reads Today after this saved outcome. Match a read started after its response, so an earlier read cannot
    // satisfy the wait. The card's server-derived timestamp proves that read was applied before checking the review (D98).
    const todayRead = page.waitForResponse(response => new URL(response.url()).pathname === `/api/jumps/${id.gwenText}/outcome`
      && response.request().method() === "POST").then(async () => {
      const request = await page.waitForRequest(request => new URL(request.url()).pathname === "/jumps" && request.method() === "GET");
      const response = await request.response();
      expect(response?.status()).toBe(200);
      await expect(card(page, id.gwenCall).locator(".jump-contacted-today")).toHaveText(/^Contacted today at \d{1,2}:\d{2}\s?[AP]M$/);
    });
    await record(page, openReview(page).getByRole("button", { name: "Mark sent for Gwen Group", exact: true }), id.gwenText);
    // The call's own review opens next (D70). With the text recorded it names nothing else as due, and says Gwen was
    // contacted today (D98).
    const callReview = card(page, id.gwenCall).locator(".follow-up-review-sheet[open]");
    await expect(callReview).toBeVisible();
    await todayRead;
    await expect(callReview.locator(".review-also-due")).toHaveText([/^Contacted today at \d{1,2}:\d{2}\s?[AP]M$/]);
    await expect(callReview.locator(`[data-follow-up-undo][data-jump-workflow="${id.gwenText}"]`)).toBeVisible();
    expect(await status(id.gwenCall)).toBe("PENDING");
  });

  test("recording the later one first never opens the earlier one next", async ({ page }) => {
    await prisma.jump.updateMany({ where: { id: { in: [id.oscar, id.pat, id.una] } }, data: { status: "DONE", completedAt: new Date(), completionMethod: "manual" } });
    await page.goto("/jumps"); await ready(page);
    await card(page, id.gwenCall).getByRole("button", { name: "Review call for Gwen Group: Call at 12:02 AM", exact: true }).click();
    await expect(openReview(page).locator(".review-also-due")).toHaveText("Also due: Text, 1 day overdue.");
    await record(page, openReview(page).getByRole("button", { name: "Mark done for Gwen Group", exact: true }), id.gwenCall);
    // Gwen's text was passed over by recording the call; it leads her card again, with its review closed.
    await expect(page.locator(`[data-follow-up-undo][data-jump-workflow="${id.gwenCall}"]`)).toBeVisible();
    await expect(card(page, id.gwenText).getByRole("heading", { name: "Gwen Group" })).toBeVisible();
    await frames(page, 6);
    await expect(openReview(page)).toHaveCount(0);
    expect(await status(id.gwenText)).toBe("PENDING");
    // She was contacted today, so her text says so and keeps its skip offer (D98). The list reads again at once (D99): the
    // read says when, and keeps her card under Today, where it was (LIV-01).
    const text = card(page, id.gwenText);
    await expect(text.locator(".jump-also-due-row").filter({ hasText: /^Contacted today at \d{1,2}:\d{2} [AP]M$/ })).toBeVisible();
    await expect(cardIn(page, "today", id.gwenText)).toBeVisible();
    await expect(text.getByRole("button", { name: "Skip this text for Gwen Group", exact: true })).toBeVisible();
    await page.reload(); await ready(page);
    await expect(text.locator(".jump-also-due-row").filter({ hasText: /^Contacted today at \d{1,2}:\d{2} [AP]M$/ })).toBeVisible();
    await expect(text.getByRole("button", { name: "Skip this text for Gwen Group", exact: true })).toBeVisible();
    await text.getByRole("button", { name: "Review message for Gwen Group", exact: true }).click();
    await expect(openReview(page).locator(".review-also-due").filter({ hasText: /^Contacted today at / })).toBeVisible();
  });

  for (const width of [320, 390]) {
    test(`at ${width}px the first card and its Review sit inside the screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/jumps"); await ready(page);
      await expect(page.getByRole("button", { name: "Review message for Oscar Overdue", exact: true })).toBeVisible();
      // Measured in one step once the list has settled: the card inside the page, which clips what crosses its sides,
      // and so inside the screen; its Review inside the card and reachable at its right edge.
      await expect.poll(() => page.evaluate(screen => {
        const card = document.querySelector(".jump-card.next-follow-up");
        const review = card?.querySelector("[data-review-trigger]");
        const sheet = document.querySelector(".today-page");
        if (!card || !review || !sheet) return "missing";
        const box = card.getBoundingClientRect(), button = review.getBoundingClientRect(), bounds = sheet.getBoundingClientRect();
        if (!box.width) return "not shown";
        const hit = document.elementFromPoint(button.right - 2, button.top + button.height / 2);
        return box.left >= bounds.left && box.right <= bounds.right && bounds.left >= 0 && bounds.right <= screen && button.right <= box.right && Boolean(hit && review.contains(hit)) ? "inside" : `outside ${JSON.stringify([bounds.left, box.left, box.right, bounds.right, button.right])}`;
      }, width)).toBe("inside");
    });
  }
});

test.describe("on a wider screen", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "The docked review shows from 768px.");
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("recording the later one as done leaves the earlier one's docked review open and in place, under Today (D99)", async ({ page }) => {
    // With Oscar done, Gwen's text is Next up, so its review opens docked.
    await prisma.jump.update({ where: { id: id.oscar }, data: { status: "DONE", completedAt: new Date(), completionMethod: "manual" } });
    await page.goto("/jumps"); await ready(page);
    const review = card(page, id.gwenText).locator(".follow-up-review-sheet[open]");
    await expect(review).toBeVisible();
    await review.evaluate(element => element.setAttribute("data-kept", ""));
    // Her call, marked done from its "•••" options: a quick action, so focus goes to her text's row (D70).
    await card(page, id.gwenCall).getByRole("button", { name: "More options for Gwen Group: Call at 12:02 AM", exact: true }).click();
    await card(page, id.gwenCall).locator(".later-more > summary").click();
    await record(page, card(page, id.gwenCall).getByRole("button", { name: "Mark done for Gwen Group", exact: true }), id.gwenCall);
    const trigger = card(page, id.gwenText).getByRole("button", { name: /^Review message for Gwen Group/ });
    await expect(trigger).toBeFocused();
    await trigger.evaluate(element => element.setAttribute("data-had-focus", ""));
    // The list reads again at once (D99). The read says when she was contacted and keeps her card under Today, so the
    // same review stays open, and focus stays where it was (LIV-01).
    await expect(card(page, id.gwenText).locator(".jump-contacted-today")).toHaveText(/^Contacted today at \d{1,2}:\d{2} [AP]M$/);
    await expect(cardIn(page, "today", id.gwenText).locator(".follow-up-review-sheet[open][data-kept]")).toBeVisible();
    await expect(page.locator("[data-had-focus]")).toBeFocused();
    expect(await status(id.gwenText)).toBe("PENDING");
  });
});

test("a person contacted today stays under Today, except in the view of overdue follow-ups only (D99, PLC-02)", async ({ page }) => {
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { status: "DONE", completedAt: new Date(), completionMethod: "manual" } });
  await page.goto("/jumps"); await ready(page);
  await expect(cardIn(page, "today", id.gwenText)).toBeVisible();
  // "Review overdue" lists overdue follow-ups only, so nothing there goes under a "Today" heading.
  await page.goto("/jumps?range=all&status=pending&priority=overdue&view=compact"); await ready(page);
  await expect(cardIn(page, "overdue", id.gwenText)).toBeVisible();
  await expect(cardIn(page, "overdue", id.oscar)).toBeVisible();
  await expect(page.locator('[data-today-section="today"]')).toHaveCount(0);
});

test("a call with no answer or a wrong number doesn't count as contacting the person today (D98, TDY-01)", async ({ page }) => {
  await page.goto("/jumps"); await ready(page);
  // Back from the phone app, the owner records that Gwen's call wasn't answered.
  await page.evaluate(({ jumpId, contactName }) => {
    const scope = document.querySelector<HTMLElement>("[data-browser-scope]")!.dataset.browserScope!;
    const detail = { scope, jumpId, contactName, channel: "PHONE_CALL", openedAt: Date.now() };
    sessionStorage.setItem(`jitm:private:${scope}:opened-jump`, JSON.stringify(detail));
    window.dispatchEvent(new CustomEvent("jitm:jump-opened", { detail }));
  }, { jumpId: id.gwenCall, contactName: "Gwen Group" });
  await page.getByLabel("Finish follow-up with Gwen Group").filter({ visible: true }).getByRole("button", { name: "No answer", exact: true }).click();
  await expect.poll(async () => (await prisma.jump.findUniqueOrThrow({ where: { id: id.gwenCall } })).completionMethod).toBe("outcome:no_answer");
  const text = card(page, id.gwenText);
  const contacted = text.locator(".jump-also-due-row").filter({ hasText: /^Contacted today/ });
  await frames(page, 6);
  await expect(text).toBeVisible();
  await expect(contacted).toHaveCount(0);
  // A fresh read says the same, and so does a wrong number; a connected call counts.
  await page.reload(); await ready(page);
  await expect(text).toBeVisible();
  await expect(contacted).toHaveCount(0);
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { completionMethod: "outcome:wrong_number" } });
  await page.reload(); await ready(page);
  await expect(text).toBeVisible();
  await expect(contacted).toHaveCount(0);
  await prisma.jump.update({ where: { id: id.gwenCall }, data: { completionMethod: "outcome:connected" } });
  await page.reload(); await ready(page);
  await expect(text.locator(".jump-also-due-row").filter({ hasText: /^Contacted today at \d{1,2}:\d{2} [AP]M$/ })).toBeVisible();
});

test("a row says the reason, then the Mix, on one line; a one-time follow-up never names its hidden Mix", async ({ page }) => {
  await page.goto("/jumps"); await ready(page);
  const lead = card(page, id.gwenText);
  expect(await metaParts(lead)).toEqual(["Referral follow-up", "Estimate follow-up"]);
  await expect(lead.locator(".jump-task-line")).toHaveText("Text · Beat: Check in");
  await expect(card(page, id.gwenCall).locator(".jump-task-line")).toHaveText("Call · Beat: Call");
  expect(await lead.locator(".jump-meta > span").nth(1).evaluate(element => getComputedStyle(element, "::before").content)).toBe('" · "');
  expect(await lead.locator(".jump-meta").evaluate(element => getComputedStyle(element).whiteSpace)).toBe("nowrap");
  expect(await metaParts(card(page, id.pat))).toEqual(["Check in", "Estimate follow-up"]);
  await expect(card(page, id.pat).locator(".jump-task-line")).toHaveText("Text · Beat: Check in");
  expect(await metaParts(card(page, id.una))).toEqual(["Bring the paint samples"]);
  await expect(card(page, id.una).locator(".jump-task-line")).toHaveText("Text · One-time follow-up");
  await expect(page.getByText("One-time follow-ups")).toHaveCount(0);
  // The review gives the reason under the Mix name; a one-time follow-up's review leads with its reason.
  await lead.getByRole("button", { name: "Review message for Gwen Group: Text, 1 day overdue", exact: true }).click();
  await expect(openReview(page).locator(".review-mix-name")).toHaveText("Estimate follow-up");
  await expect(openReview(page).locator(".review-reason")).toHaveText("Referral follow-up");
  await page.keyboard.press("Escape");
  await expect(card(page, id.gwenText).locator(".follow-up-review-sheet[open]")).toHaveCount(0);
  await card(page, id.una).getByRole("button", { name: "Review message for Una Once", exact: true }).click();
  const unaReview = card(page, id.una).locator(".follow-up-review-sheet[open]");
  await expect(unaReview.locator(".review-mix-name")).toHaveText("Bring the paint samples");
  await expect(unaReview.locator(".review-reason")).toHaveCount(0);
});

test("work categories and real task lines remain usable at 320px with 200% text", async ({ page }, testInfo) => {
  const contactId = (await prisma.jump.findUniqueOrThrow({ where: { id: id.gwenText }, select: { contactId: true } })).contactId;
  const commitment = await prisma.contactRelationshipState.create({ data: { workspaceId, contactId, nextCommitmentAt: new Date(midnight.getTime() - 86_400_000) } });
  const appointment = await prisma.calendarEntry.create({ data: { workspaceId, contactId, kind: "MEETING", title: "Estimate visit", startsAt: new Date(midnight.getTime() + 2 * 86_400_000), endsAt: new Date(midnight.getTime() + 2 * 86_400_000 + 3_600_000), timezone: "UTC" } });
  try {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/jumps"); await ready(page);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    // Wait for the resized layout before sending Enter to the progress disclosure.
    await page.evaluate(() => document.fonts.ready);
    await frames(page, 2);
    const progress = page.locator(".today-progress summary");
    await progress.focus();
    await expect(progress).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".today-progress")).toHaveAttribute("open", "");
    const categories = page.getByRole("list", { name: "Work categories" });
    await expect(categories.locator("li")).toHaveText(["Overdue · 2", "Due today · 3", "Needs your input · 1", "Upcoming · 1"]);
    expect((await categories.boundingBox())!.width).toBeGreaterThan(240);
    await expect(gwen(page)).toHaveCount(1);
    const attention = page.locator("#needs-your-input .contact-method-row");
    await expect(attention).toContainText("Gwen Group");
    await expect(attention).toContainText("Review commitment · Your next commitment · Check the commitment you saved.");
    await expect(attention).toContainText("1 day late");
    await expect(page.locator('[data-today-section="upcoming"]')).toContainText("View appointment · Estimate visit");
    const done = page.locator("details.today-queue-group").filter({ has: page.locator("summary", { hasText: /^Done/ }) });
    await expect(done).not.toHaveAttribute("open");
    for (const theme of ["light", "dark"] as const) {
      await applyRenderedTheme(page, theme);
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      for (const line of [categories, card(page, id.gwenText).locator(".jump-task-line"), card(page, id.gwenCall).locator(".jump-also-due-row").first()]) {
        await expect(line).toBeVisible();
        expect(await line.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
      const action = attention.getByRole("link", { name: "Review commitment", exact: true });
      await action.focus();
      await expect(action).toBeFocused();
      expect(await action.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
      const box = (await action.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect((await axeInPage(page).include(".today-work-categories").include("#needs-your-input").withTags(["wcag2a", "wcag2aa"]).analyze()).violations).toEqual([]);
      await page.screenshot({ path: `.artifacts/m5s4-ui/${testInfo.project.name}-${theme}-320-text200.png`, fullPage: true });
    }
    // A real outcome and Undo update categories along with the established headline counts.
    await card(page, id.gwenText).getByRole("button", { name: /^Review message for Gwen Group/ }).click();
    await openReview(page).getByRole("button", { name: "Later", exact: true }).click();
    await record(page, page.getByRole("dialog", { name: "Do this later", exact: true }).getByRole("button", { name: "Skip Beat", exact: true }), id.gwenText);
    await expect(categories.locator("li")).toHaveText(["Overdue · 1", "Due today · 3", "Needs your input · 1", "Upcoming · 1"]);
    await page.locator(`[data-follow-up-undo][data-jump-workflow="${id.gwenText}"]`).getByRole("button", { name: "Undo", exact: true }).click();
    await expect(categories.locator("li")).toHaveText(["Overdue · 2", "Due today · 3", "Needs your input · 1", "Upcoming · 1"]);
    await prisma.calendarEntry.deleteMany({ where: { id: appointment.id } });
    await prisma.contactRelationshipState.deleteMany({ where: { id: commitment.id } });
    await prisma.jump.updateMany({ where: { id: { in: all } }, data: { status: "CANCELED" } });
    await page.goto("/jumps"); await ready(page);
    await expect(page.getByRole("list", { name: "Work categories" })).toHaveCount(0);
    await expect(page.locator('[data-today-section="upcoming"]')).not.toHaveAttribute("open");
    await expect(done).not.toHaveAttribute("open");
  } finally {
    await prisma.calendarEntry.deleteMany({ where: { id: appointment.id } });
    await prisma.contactRelationshipState.deleteMany({ where: { id: commitment.id } });
    await prisma.jump.updateMany({ where: { id: { in: all } }, data: { status: "PENDING", completedAt: null, completionMethod: null } });
  }
});
