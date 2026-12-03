import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { processWorkflowInstance, saveWorkflowConfiguration, startWorkflowInstance } from "../src/lib/mix-workflow";
import { emptyWorkflow } from "../src/lib/mix-workflow-types";
import { axeInPage } from "./axe-in-page";

// A Journey Start's success notice offers Undo for 10 seconds, and the Undo runs Stop this work for exactly the work
// that Start saved (JITM-08 §2.5). Every account here is synthetic and is deleted after its test.
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", serviceWorkers: "block", actionTimeout: 15_000 });
test.setTimeout(240_000);

const artifacts = process.env.JOURNEY_UNDO_ARTIFACTS;
const SAVED = "Start saved. Follow-ups are being prepared using your sending preferences.";
const UNDONE = "Start undone. This work is stopped and its unfinished follow-ups are canceled.";
const FAILED = "The start could not be undone. Try again, or use Stop this work.";
let userId: string, workspaceId: string, mixId: string, personId: string, unrelated: string[];
const errors: string[] = [];

test.beforeEach(async ({ context, page }) => {
  errors.length = 0; page.on("pageerror", error => errors.push(error.message));
  userId = (await prisma.user.create({ data: { name: "Undo fixture", email: `start-undo-${randomUUID()}@example.invalid`, emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, name: "Undo fixture", slug: randomUUID(), members: { create: { userId, role: "OWNER" } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  const token = randomUUID();
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
  await context.addCookies([{ name: "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, sameSite: "Strict" }]);
  const mixIds: string[] = [];
  for (const name of ["Estimate follow-up", "Keep in touch"]) {
    const mix = await prisma.mix.create({ data: { workspaceId, name, status: "ACTIVE", triggerMode: "MANUAL_START" } });
    const template = await prisma.stepTemplate.create({ data: { workspaceId, name: `${name} call`, channel: "PHONE_CALL", versions: { create: { version: 1, script: "Fixture only" } } }, include: { versions: true } });
    await prisma.mixStep.create({ data: { mixId: mix.id, stepVersionId: template.versions[0].id, dayOffset: 1, sortOrder: 0 } });
    mixIds.push(mix.id);
  }
  mixId = mixIds[0];
  // One saved connection, so choosing it on the same page can be tried while the Undo is up.
  await prisma.$transaction(tx => saveWorkflowConfiguration(tx, workspaceId, { ...emptyWorkflow(), intentionalEnds: [`mix:${mixIds[1]}`], rules: [{ id: randomUUID(), name: "Keep the relationship going", source: { mixId, stepId: null }, mode: "PARALLEL", enabled: true, join: null, routes: [{ id: randomUUID(), label: "After completion", when: "FINISHED", outcome: "", delayMinutes: 0, target: { mixId: mixIds[1], stepId: null }, maxVisits: null, replace: false }] }] }, 0, userId));
  personId = (await prisma.contact.create({ data: { workspaceId, displayName: "Sample Undo", firstName: "Sample" } })).id;
  const other = await prisma.contact.create({ data: { workspaceId, displayName: "Sample Other", firstName: "Other" } });
  // Unrelated work the Undo must leave alone: the same person in another Mix, and another person in this Mix.
  unrelated = [
    await startWorkflowInstance({ workspaceId, contactId: personId, mixId: mixIds[1], requestId: randomUUID() }),
    await startWorkflowInstance({ workspaceId, contactId: other.id, mixId, requestId: randomUUID() })
  ];
  for (const id of unrelated) await processWorkflowInstance(workspaceId, id);
});

test.afterEach(async () => {
  await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  await prisma.user.deleteMany({ where: { id: userId } });
  expect(errors).toEqual([]);
});

/** Opens Start for the fixture person, pauses the page clock so the 10-second window only moves when the test says,
 *  saves the Start and returns its notice and the new work's id. */
async function startWithPausedClock(page: Page) {
  await page.clock.install();
  await page.goto(`/journey?${new URLSearchParams({ mix: mixId, start: "1", contactId: personId })}`);
  await expect(page.getByRole("list", { name: "Schedule before starting" })).toBeVisible();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await page.getByRole("button", { name: "Start this Mix", exact: true }).click();
  const notice = page.getByRole("status").filter({ hasText: SAVED });
  await expect(notice).toBeVisible();
  const work = await prisma.mixWorkflowInstance.findFirstOrThrow({ where: { workspaceId, contactId: personId, id: { notIn: unrelated } } });
  return { notice, workId: work.id };
}

async function unrelatedUntouched() {
  const work = await prisma.mixWorkflowInstance.findMany({ where: { id: { in: unrelated } }, select: { status: true, jumps: { select: { status: true } } } });
  expect(work.map(item => item.status)).toEqual(["ACTIVE", "ACTIVE"]);
  expect(work.flatMap(item => item.jumps.map(jump => jump.status))).toEqual(["PENDING", "PENDING"]);
}

async function capture(page: Page, name: string) {
  if (!artifacts) return;
  await mkdir(artifacts, { recursive: true });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.screenshot({ path: `${artifacts}/${name}-${test.info().project.name}-${colorScheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("Undo stops exactly the started work, by keyboard, after a failed try", async ({ page }) => {
  const { notice, workId } = await startWithPausedClock(page);
  const undo = notice.getByRole("button", { name: "Undo", exact: true });
  // The Start stays on its page, so its notice takes focus (JITM-10 §2.23) and the Undo is two Tabs away.
  await expect(notice).toBeFocused();
  await expect(undo).toBeVisible();
  const box = await undo.boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(44); expect(box!.width).toBeGreaterThanOrEqual(44);
  await page.keyboard.press("Tab");
  await expect(notice.getByRole("link", { name: "Set up reminders for me (optional)" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(undo).toBeFocused();
  await capture(page, "start-saved-with-undo");

  // The worker prepares the follow-up, and the work changes elsewhere, so the page's copy of its revision is stale.
  await processWorkflowInstance(workspaceId, workId);
  await prisma.mixWorkflowInstance.update({ where: { id: workId }, data: { revision: { increment: 1 } } });
  const prepared = await prisma.mixWorkflowInstance.findUniqueOrThrow({ where: { id: workId }, select: { revision: true, jumps: { select: { status: true } } } });
  expect(prepared.revision).toBe(2);
  expect(prepared.jumps.map(jump => jump.status)).toEqual(["PENDING"]);

  // A save that never arrives keeps the work running, says so, and leaves the Undo to try again.
  const saves = (url: URL) => url.pathname === "/api/mix-workflow";
  await page.route(saves, route => route.request().method() === "POST" ? route.abort() : route.continue());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: FAILED })).toBeVisible();
  await expect(undo).toBeFocused();
  expect((await prisma.mixWorkflowInstance.findUniqueOrThrow({ where: { id: workId } })).status).toBe("ACTIVE");
  await capture(page, "start-undo-failed");
  await page.unroute(saves);

  await page.keyboard.press("Enter");
  const undone = page.getByRole("status").filter({ hasText: UNDONE });
  await expect(undone).toBeVisible();
  await expect(undone).toBeFocused();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert").filter({ hasText: FAILED })).toHaveCount(0);
  const stopped = await prisma.mixWorkflowInstance.findUniqueOrThrow({ where: { id: workId }, select: { status: true, jumps: { select: { status: true, completionMethod: true } } } });
  expect(stopped.status).toBe("STOPPED");
  expect(stopped.jumps).toEqual([{ status: "CANCELED", completionMethod: "workflow_stopped" }]);
  await unrelatedUntouched();
  await expect(page.locator(`[data-workflow-instance="${workId}"] .status-pill`)).toHaveText("Stopped");
  await capture(page, "start-undone");
});

test("choosing a connection during the window keeps the Undo, which stops only the work just started", async ({ page }, testInfo) => {
  const { notice, workId } = await startWithPausedClock(page);
  const undo = notice.getByRole("button", { name: "Undo", exact: true });
  await expect(undo).toBeVisible();
  // Phones open on Details and the list; connections are chosen from the map's Mixes pane.
  if (testInfo.project.name === "mobile-chromium") {
    await page.getByRole("navigation", { name: "Journey workspace panels" }).getByRole("button", { name: "Mixes", exact: true }).click();
    await page.getByRole("group", { name: "Show the journey as" }).getByRole("button", { name: "Map", exact: true }).click();
  }
  await page.getByRole("region", { name: "Connections for Estimate follow-up" }).getByRole("button", { name: /^After completion/ }).click();
  await page.clock.runFor(5_000);
  const kept = page.getByRole("status").filter({ hasText: SAVED });
  await expect(kept.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  await capture(page, "start-undo-after-connection");
  await kept.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: UNDONE })).toBeVisible();
  expect((await prisma.mixWorkflowInstance.findUniqueOrThrow({ where: { id: workId } })).status).toBe("STOPPED");
  await unrelatedUntouched();
});

test("the Undo leaves after 10 seconds and the Start stands", async ({ page }) => {
  const { notice, workId } = await startWithPausedClock(page);
  const undo = notice.getByRole("button", { name: "Undo", exact: true });
  await undo.focus();
  await page.clock.runFor(9_999);
  await expect(undo).toBeVisible();
  await page.clock.runFor(1);
  await expect(undo).toHaveCount(0);
  // Focus on the leaving Undo stays in its notice, which still says what the Start did.
  await expect(notice).toBeFocused();
  await expect(notice).toContainText(SAVED);
  await expect(page.getByRole("alert").filter({ hasText: FAILED })).toHaveCount(0);
  expect((await prisma.mixWorkflowInstance.findUniqueOrThrow({ where: { id: workId } })).status).toBe("ACTIVE");
  await unrelatedUntouched();
  await capture(page, "start-undo-expired");
});

test("the Start notice and its Undo fit the size matrix in both themes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The matrix sets its own viewports; the phone project covers touch in the tests above.");
  const { notice } = await startWithPausedClock(page);
  const undo = notice.getByRole("button", { name: "Undo", exact: true });
  const sizes: Array<[number, number]> = [[320, 640], [390, 844], [430, 932], [599, 900], [600, 900], [601, 900], [759, 900], [760, 900], [761, 900], [767, 900], [768, 1024], [834, 1147], [900, 900], [901, 900], [1194, 834], [1199, 900], [1200, 900], [1279, 800], [1280, 600], [1440, 900], [1599, 900], [1600, 900], [1699, 1000], [1700, 1000], [1920, 1080], [2199, 1080], [2200, 1080], [2201, 1080], [2560, 1080], [3110, 1147], [3440, 1440], [3840, 1600], [667, 375], [844, 390], [900, 480], [900, 479]];
  for (const [width, height] of sizes) for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width, height }); await page.emulateMedia({ colorScheme });
    await notice.scrollIntoViewIfNeeded();
    await expect(undo).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no sideways scroll at ${width}×${height}`).toBe(true);
    const [noticeBox, undoBox] = [await notice.boundingBox(), await undo.boundingBox()];
    expect(undoBox!.height, `Undo height at ${width}`).toBeGreaterThanOrEqual(44);
    expect(undoBox!.width, `Undo width at ${width}`).toBeGreaterThanOrEqual(44);
    expect(undoBox!.x).toBeGreaterThanOrEqual(noticeBox!.x);
    expect(undoBox!.x + undoBox!.width).toBeLessThanOrEqual(noticeBox!.x + noticeBox!.width + 0.5);
    expect(noticeBox!.x + noticeBox!.width).toBeLessThanOrEqual(width + 0.5);
    if (artifacts) { await mkdir(artifacts, { recursive: true }); await notice.screenshot({ path: `${artifacts}/matrix-${width}x${height}-${colorScheme}.png` }); }
  }
  for (const colorScheme of ["light", "dark"] as const) {
    await page.setViewportSize({ width: 1440, height: 900 }); await page.emulateMedia({ colorScheme });
    // axe runs on page timers, so the paused clock steps along with it, well inside the Undo's 10 seconds.
    let finished = false;
    const analysis = axeInPage(page).include('[aria-label="Journey details"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze().finally(() => { finished = true; });
    while (!finished) await page.clock.runFor(10);
    expect((await analysis).violations).toEqual([]);
    await expect(undo).toBeVisible();
  }
  // 200% text on a narrow phone: the Undo still sits inside its notice.
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ colorScheme: "light" });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await notice.scrollIntoViewIfNeeded();
  const [noticeBox, undoBox] = [await notice.boundingBox(), await undo.boundingBox()];
  expect(undoBox!.x + undoBox!.width).toBeLessThanOrEqual(noticeBox!.x + noticeBox!.width + 0.5);
  expect(noticeBox!.x + noticeBox!.width).toBeLessThanOrEqual(390.5);
  if (artifacts) await notice.screenshot({ path: `${artifacts}/matrix-390x844-text200-light.png` });
});
