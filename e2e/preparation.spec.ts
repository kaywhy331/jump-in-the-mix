import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { axeInPage } from "./axe-in-page";
import { test, expect, type BrowserContext } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { generateJumps } from "../src/lib/jump-engine";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
// These flows intercept status requests to simulate network trouble and time.
// WebKit service workers can bypass Playwright's route interception.
test.use({ screenshot: "off", video: "off", trace: "off", serviceWorkers: "block" });
test.setTimeout(180_000);
let workspaceId: string, userId: string, contactId: string, versionId: string, planId: string;
let cookies: Awaited<ReturnType<BrowserContext["cookies"]>>;
const endpoint = "**/api/follow-ups/preparation*";
const queued = (extra = {}) => prisma.job.create({ data: { workspaceId, task: "generate-jumps", payload: { contactId }, ...extra } });
async function complete() {
  await generateJumps({ workspaceId });
  await prisma.job.updateMany({ where: { workspaceId, failedAt: null, completedAt: null }, data: { completedAt: new Date() } });
}

test.beforeAll(async ({ browser }) => {
  const suffix = randomUUID(), password = "PrepareFixture123!";
  const user = await prisma.user.create({ data: { email: `prepare-browser-${suffix}@example.com`, name: "Preparation owner", passwordHash: await bcrypt.hash(password, 4), emailVerifiedAt: new Date() } }); userId = user.id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `prepare-browser-${suffix}`, name: "Preparation business", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  contactId = (await prisma.contact.create({ data: { workspaceId, displayName: "Preparation sample", phones: { create: { phone: "+15550101111", normalized: "+15550101111", isPrimary: true } } } })).id;
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Sample follow-up", channel: "SMS" } });
  const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, body: "Hello, following up on our conversation." } });
  versionId = version.id;
  const plan = await prisma.mix.create({ data: { workspaceId, name: "Prepared sample plan", triggerMode: "MANUAL_START", status: "ACTIVE", steps: { create: { stepVersionId: version.id, dayOffset: 0, sortOrder: 1 } } } });
  planId = plan.id;
  await prisma.mixAssignment.create({ data: { workspaceId, mixId: plan.id, contactId, assignmentKey: randomUUID(), startDate: new Date() } });
  const page = await browser.newPage(); page.setDefaultTimeout(90_000);
  await page.goto("/login"); await page.getByLabel("Email", { exact: true }).fill(user.email); await page.getByLabel("Password", { exact: true }).fill(password);
  await Promise.all([page.waitForURL(/\/jumps/), page.getByRole("button", { name: "Sign in", exact: true }).click()]);
  cookies = await page.context().cookies(); await page.close();
});
test.beforeEach(async ({ context, page }) => {
  await context.addCookies(cookies); page.setDefaultTimeout(30_000);
  await prisma.job.deleteMany({ where: { workspaceId } });
  await prisma.jump.deleteMany({ where: { workspaceId } });
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

test("preparation refresh keeps an unsaved note, keyboard focus and reading position", async ({ page }) => {
  await page.goto(`/contacts/${contactId}`);
  await expect(page.getByRole("complementary", { name: "Follow-up preparation" })).toHaveCount(0);
  await queued(); await page.reload();
  const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
  await expect(notice).toContainText("Preparing your follow-ups");
  // The preparation notice replaces the empty Next section until the first follow-up is ready.
  await expect(page.getByRole("region", { name: "Next follow-up" })).toHaveCount(0);
  await expect(page.getByText("Nothing scheduled", { exact: true })).toHaveCount(0);
  // The note composer stays folded away until the profile's Note action opens it.
  await page.getByRole("navigation", { name: "Contact Preparation sample" }).getByRole("link", { name: "Note", exact: true }).click();
  const note = page.getByRole("textbox", { name: "Add a note", exact: true });
  await note.fill("Keep this unsaved note while follow-ups prepare."); await expect(note).toBeFocused();
  // Focusing a field may start the app's smooth scroll. Measure only after
  // that user-initiated movement settles, before completing preparation.
  await page.evaluate(() => new Promise<void>(resolve => {
    let last = scrollY, stable = 0;
    const frame = () => { stable = Math.abs(scrollY - last) < 1 ? stable + 1 : 0; last = scrollY; if (stable >= 5) resolve(); else requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }));
  const scroll = await page.evaluate(() => scrollY);
  const noteTop = await note.evaluate(element => element.getBoundingClientRect().top);
  await complete();
  await expect(notice).toContainText("Follow-up list updated", { timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Next follow-up" })).toContainText("Prepared sample plan");
  await expect(note).toHaveValue("Keep this unsaved note while follow-ups prepare."); await expect(note).toBeFocused();
  const after = { scroll: await page.evaluate(() => scrollY), noteTop: await note.evaluate(element => element.getBoundingClientRect().top) };
  // Native scroll anchoring may change scrollY as content above the note grows.
  // The owner's field must stay in the same place on screen while they type.
  expect(Math.abs(after.noteTop - noteTop), JSON.stringify({ before: { scroll, noteTop }, after })).toBeLessThanOrEqual(12);
  await notice.getByRole("button", { name: "Dismiss" }).click(); await expect(notice).toHaveCount(0);
});

test("Today distinguishes delayed preparation, network trouble and filtered emptiness", async ({ page }) => {
  await queued({ createdAt: new Date(Date.now() - 70_000), attempts: 1, runAt: new Date(Date.now()+300_000) });
  await page.goto("/jumps");
  const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
  await expect(notice).toContainText("taking longer");
  await expect(page.getByText("You’re caught up.", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Nothing due right now" })).toHaveCount(0);
  await page.route(endpoint, route => route.fulfill({ status: 200, contentType: "text/html", body: "<html>Login</html>" }));
  await notice.getByRole("button", { name: "Check again" }).click();
  await expect(notice).toContainText("couldn’t check");
  await expect(notice).not.toContainText("taking longer");
  await expect(notice.getByRole("button", { name: "Retry preparation" })).toHaveCount(0);
  await page.unroute(endpoint);
  await page.route(endpoint, route => route.abort("failed"));
  const failedRequest = page.waitForEvent("requestfailed", request => new URL(request.url()).pathname === "/api/follow-ups/preparation");
  await notice.getByRole("button", { name: "Check again" }).click();
  await failedRequest;
  await expect(notice).toContainText("couldn’t check");
  await expect(notice).not.toContainText("taking longer");
  await page.unroute(endpoint); await complete();
  await notice.getByRole("button", { name: "Check again" }).click();
  await expect(notice).toContainText("Follow-up list updated");
  await expect(page.locator(".jump-task-card")).toHaveCount(1);
  await page.goto("/jumps?status=done");
  await expect(page.getByRole("heading", { name: "No follow-ups match these filters" })).toBeVisible();
  await expect(page.getByText("You’re caught up.", { exact: true })).toHaveCount(0);
});

test("a failed preparation can be retried once without discarding its receipt", async ({ page }) => {
  const failed = await queued({ failedAt: new Date(), attempts: 8, lastError: "Private failure detail" });
  await page.goto(`/contacts/${contactId}`);
  const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
  await expect(notice).toContainText("need another try"); await expect(page.locator("body")).not.toContainText("Private failure detail");
  await notice.getByRole("button", { name: "Retry preparation" }).click();
  await expect(notice).toContainText("Preparing your follow-ups");
  expect(await prisma.job.count({ where: { workspaceId, failedAt: null, completedAt: null } })).toBe(1);
  expect((await prisma.job.findUniqueOrThrow({ where: { id: failed.id } })).attempts).toBe(8);
  await complete(); await expect(notice).toContainText("Follow-up list updated");
});

test("polling pauses when hidden, stops after a minute and can resume manually", async ({ page }) => {
  await queued();
  let checks = 0;
  const clockStart = new Date("2026-10-01T12:00:00Z");
  await page.clock.install({ time: clockStart });
  const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
  let verifyChecking = false;
  await page.route(endpoint, async route => {
    checks++;
    if (verifyChecking) {
      verifyChecking = false;
      await expect(notice).toHaveAttribute("aria-busy", "true");
    }
    await route.fulfill({ json: { state: "preparing", observedAt: clockStart.toISOString() } });
  });
  const failedChecks: string[] = [];
  page.on("requestfailed", request => {
    if (new URL(request.url()).pathname === "/api/follow-ups/preparation") failedChecks.push(request.failure()?.errorText ?? "Request failed");
  });
  const responded = async (url: string, trigger: () => Promise<unknown>) => {
    const [response] = await Promise.all([page.waitForResponse(url), trigger()]);
    expect(response.status()).toBe(200);
    const body: unknown = await response.json();
    expect(await response.finished()).toBeNull();
    return body;
  };
  const checked = async (trigger: () => Promise<unknown>) => {
    verifyChecking = true;
    expect(await responded(endpoint, trigger)).toMatchObject({ state: "preparing" });
    // The response event and unchanged preparing text can precede the browser's
    // body read. Wait until the component clears its request timeout as well.
    await expect(notice).toHaveAttribute("aria-busy", "false");
    await expect(notice).toContainText("Preparing your follow-ups");
    expect(failedChecks).toEqual([]);
  };
  const accountChecked = async (trigger: () => Promise<unknown>) => {
    expect(await responded("**/api/auth/browser-context", trigger)).toMatchObject({ scope: expect.any(String) });
    await page.clock.runFor(1);
    await expect(page.locator("html")).not.toHaveAttribute("data-browser-locked", "true");
  };
  await checked(() => page.goto(`/contacts/${contactId}`));
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const hiddenChecks = checks; await page.clock.runFor(8_000); expect(checks).toBe(hiddenChecks);
  await checked(() => page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: false }); document.dispatchEvent(new Event("visibilitychange")); }));
  expect(checks).toBeGreaterThan(hiddenChecks);
  // The minute also starts a real account check. Settle it before the next
  // clock advance, or its request timeout can hide the preparation controls.
  await accountChecked(() => page.clock.fastForward(65_000));
  await expect(notice).toContainText("taking longer");
  await expect(notice).not.toContainText(/couldn’t check|took too long/);
  const stoppedChecks = checks; await page.clock.runFor(10_000); expect(checks).toBe(stoppedChecks);
  await checked(async () => {
    await notice.getByRole("button", { name: "Check again" }).click();
    await page.clock.runFor(1);
  });
  expect(checks).toBeGreaterThan(stoppedChecks);
  expect(failedChecks).toEqual([]);
  // Contacts can restore the last profile, including a new preparation poller.
  // Settings leaves the profile, so this actually checks disposal on unmount.
  await accountChecked(() => page.goto("/settings"));
  await expect(notice).toHaveCount(0);
  const afterUnmount = checks; await page.clock.runFor(10_000); expect(checks).toBe(afterUnmount);
});

test("preparation controls are accessible across themes, narrow widths and expired sessions", async ({ page }) => {
  await queued({ failedAt: new Date(), attempts: 8 });
  const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
  await page.goto(`/contacts/${contactId}`);
  for (const theme of ["light", "dark"] as const) for (const width of [320, 1440]) {
    await page.emulateMedia({ colorScheme: theme }); await page.setViewportSize({ width, height: 900 });
    const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
    await expect(notice).toContainText("need another try");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    // Firefox reports fractional geometry just below the specified CSS pixel.
    for (const button of await notice.getByRole("button").all()) expect(Math.round((await button.boundingBox())!.height * 100) / 100).toBeGreaterThanOrEqual(44);
    const result = await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }))).toEqual([]);
  }
  await page.route(endpoint, route => route.fulfill({ status: 401, json: { error: "Sign in" } }));
  await page.getByRole("navigation", { name: "Contact Preparation sample" }).getByRole("link", { name: "Note", exact: true }).click();
  const note = page.getByRole("textbox", { name: "Add a note", exact: true }); await note.fill("Unsaved after sign-out");
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("link", { name: "Sign in in a new tab" })).toHaveAttribute("target", "_blank");
  await expect(note).toHaveValue("Unsaved after sign-out");
  expect(errors).toEqual([]);
});

test("Today refreshes untouched messages and waits for drafts before reordering", async ({ page }) => {
  for (const edited of [false, true]) {
    await prisma.stepVersion.update({ where: { id: versionId }, data: { body: "Original prepared text" } });
    await complete(); await queued();
    await page.goto("/jumps");
    await page.getByRole("button", { name: "Review message for Preparation sample" }).click();
    const message = page.getByRole("textbox", { name: "Your message", exact: true });
    await expect(message).toHaveValue("Original prepared text");
    if (edited) {
      await message.fill("My personal unsent draft");
      const earlier = await prisma.contact.create({ data: { workspaceId, displayName: "Earlier sample", phones: { create: { phone: "+15550101112", normalized: "+15550101112" } } } });
      await prisma.mixAssignment.create({ data: { workspaceId, mixId: planId, contactId: earlier.id, assignmentKey: randomUUID(), startDate: new Date(Date.now() - 86_400_000) } });
    }
    await prisma.stepVersion.update({ where: { id: versionId }, data: { body: "Updated prepared text" } });
    await complete();
    const notice = page.getByRole("complementary", { name: "Follow-up preparation" });
    await expect(notice).toContainText(edited ? "Follow-ups are prepared" : "Follow-up list updated");
    const expected = edited ? "My personal unsent draft" : "Updated prepared text";
    await expect(message).toHaveValue(expected);
    await expect(page.getByRole("link", { name: "Open text for Preparation sample", exact: true })).toHaveAttribute("href", `sms:+15550101111?&body=${encodeURIComponent(expected)}`);
    if (edited) {
      await expect(message).toBeFocused();
      await expect(page.locator(".next-follow-up")).toContainText("Preparation sample");
      // On a phone the review is a modal sheet over the page, so the notice is reachable once the sheet is
      // closed (the draft stays in it); Return to draft reopens the sheet on the message.
      if (await message.evaluate(element => Boolean(element.closest("dialog")?.matches(":modal")))) {
        await page.getByRole("button", { name: "Close Follow up with Preparation sample", exact: true }).click();
        await expect(message).toBeHidden();
      }
      await notice.getByRole("button", { name: "Return to draft" }).click(); await expect(message).toBeFocused();
      const result = await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(result.violations.map(item => item.id)).toEqual([]);
      // "Discard edits" sits in the review's draft status row and asks before removing the wording.
      await page.getByRole("button", { name: "Discard edits", exact: true }).click();
      await page.getByRole("dialog", { name: "Discard your edits?" }).getByRole("button", { name: "Discard edits", exact: true }).click();
      await expect(notice).toContainText("Follow-up list updated");
      await expect(page.locator(".next-follow-up")).toContainText("Earlier sample");
      await expect(page.getByRole("textbox", { name: "Your message", exact: true })).toHaveValue("Updated prepared text");
    }
  }
});
