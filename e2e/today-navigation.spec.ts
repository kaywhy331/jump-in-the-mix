import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, test, expect, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { axeInPage } from "./axe-in-page";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", actionTimeout: 15_000 });
test.setTimeout(180_000);
let workspaceId: string, userId: string;
let smsIds: string[], emailIds: string[], completedIds: string[];
let scheduledAt: Date;
const token = randomUUID();
test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `today-navigation-${suffix}@example.com`, name: "Today fixture owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `today-navigation-${suffix}`, name: "Today navigation fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  const sms = await prisma.stepTemplate.create({ data: { workspaceId, name: "Fixture text", channel: "SMS" } });
  const email = await prisma.stepTemplate.create({ data: { workspaceId, name: "Fixture email", channel: "EMAIL" } });
  const smsVersion = await prisma.stepVersion.create({ data: { stepTemplateId: sms.id, version: 1, body: "An unsent navigation fixture message." } });
  const emailVersion = await prisma.stepVersion.create({ data: { stepTemplateId: email.id, version: 1, subject: "Fixture subject", body: "An unsent email fixture." } });
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Navigation fixture plan", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: [{ stepVersionId: smsVersion.id, dayOffset: 0, sortOrder: 1 }, { stepVersionId: emailVersion.id, dayOffset: 0, sortOrder: 2 }] } }, include: { steps: true } });
  const contacts = Array.from({ length: 323 }, (_, index) => ({ id: `${suffix}-contact-${index}`, workspaceId, displayName: `Queue person ${String(index + 1).padStart(3, "0")}` }));
  await prisma.contact.createMany({ data: contacts });
  await prisma.contactPhone.createMany({ data: contacts.slice(0, 321).map((contact, index) => ({ contactId: contact.id, phone: `+1555010${String(index).padStart(4, "0")}`, normalized: `+1555010${String(index).padStart(4, "0")}`, isPrimary: true })) });
  await prisma.contactEmail.createMany({ data: contacts.slice(321).map((contact, index) => ({ contactId: contact.id, email: `queue-${index}@example.com`, normalized: `queue-${index}@example.com`, isPrimary: true })) });
  const midnight = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z"); scheduledAt = new Date(midnight.getTime() + 60_000);
  const smsStep = mix.steps.find(step => step.stepVersionId === smsVersion.id)!;
  const emailStep = mix.steps.find(step => step.stepVersionId === emailVersion.id)!;
  smsIds = contacts.slice(0, 321).map((_, index) => `${suffix}-sms-${String(index).padStart(4, "0")}`);
  emailIds = contacts.slice(321).map((_, index) => `${suffix}-email-${index}`);
  completedIds = Array.from({ length: 302 }, (_, index) => `${suffix}-done-${String(index).padStart(4, "0")}`);
  await prisma.jump.createMany({ data: [
    ...smsIds.map((id, index) => ({ id, workspaceId, contactId: contacts[index].id, mixId: mix.id, mixStepId: smsStep.id, stepVersionId: smsVersion.id, scheduledAt, status: "PENDING" as const, reason: "Fixture text follow-up", uniquenessKey: id, templateSnapshot: {}, renderedSnapshot: { body: smsVersion.body } })),
    ...emailIds.map((id, index) => ({ id, workspaceId, contactId: contacts[321 + index].id, mixId: mix.id, mixStepId: emailStep.id, stepVersionId: emailVersion.id, scheduledAt: new Date(scheduledAt.getTime() + 1000), status: "PENDING" as const, reason: "Fixture email follow-up", uniquenessKey: id, templateSnapshot: {}, renderedSnapshot: { subject: emailVersion.subject, body: emailVersion.body } })),
    ...completedIds.map(id => ({ id, workspaceId, contactId: contacts[0].id, mixId: mix.id, mixStepId: smsStep.id, stepVersionId: smsVersion.id, scheduledAt: midnight, status: "DONE" as const, completedAt: midnight, reason: "Older completed fixture", uniquenessKey: id, templateSnapshot: {}, renderedSnapshot: { body: "Completed fixture" } }))
  ] });
});
test.beforeEach(async ({ context }) => {
  await prisma.mixStop.deleteMany({ where: { workspaceId } });
  await prisma.jump.updateMany({ where: { workspaceId, id: { in: smsIds } }, data: { status: "PENDING", scheduledAt, completedAt: null } });
  await prisma.jump.updateMany({ where: { workspaceId, id: { in: emailIds } }, data: { status: "PENDING", scheduledAt: new Date(scheduledAt.getTime() + 1000), completedAt: null } });
  await prisma.jump.updateMany({ where: { workspaceId, id: { in: completedIds } }, data: { status: "DONE" } });
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});
const pager = (page: Page) => page.getByRole("navigation", { name: "Follow-up pages" });
const ids = (page: Page) => page.locator(".jump-card").evaluateAll(cards => cards.map(card => card.id.slice(5)));
async function ready(page: Page) { await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 60_000 }); }
async function visit(page: Page, path = "/jumps") { await page.goto(path); await ready(page); }
async function audit(page: Page) { expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]); }
async function theme(page: Page, colorScheme: "light" | "dark") {
  await page.emulateMedia({ colorScheme });
  await page.evaluate(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))); await Promise.all(document.getAnimations().filter(animation => "transitionProperty" in animation).map(animation => animation.finished.catch(() => undefined))); });
}
async function next(page: Page, firstId: string) {
  const link = pager(page).getByRole("link", { name: "Next follow-ups", exact: true });
  await link.focus(); await page.keyboard.press("Enter"); await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${firstId}`, { timeout: 30_000 });
}

test("Today counts the whole view and reaches every open follow-up beyond 300", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await visit(page);
  await expect(page.locator(".today-page-header")).toContainText("323 follow-ups need your attention");
  await expect(pager(page)).toContainText("Showing 30 of 625 follow-ups");
  expect(await ids(page)).toEqual(smsIds.slice(0, 30));
  expect(await page.locator("*").count()).toBeLessThan(1500);
  await visit(page, "/jumps?status=pending");
  const seen: string[] = [];
  for (let index = 0; index < 11; index++) {
    const current = await ids(page); seen.push(...current);
    if (index === 10) break;
    await next(page, smsIds[(index + 1) * 30]);
  }
  expect(seen).toEqual([...smsIds, ...emailIds]);
  await expect(pager(page).getByRole("link", { name: "Next follow-ups", exact: true })).toHaveCount(0);
  await pager(page).getByRole("link", { name: "Previous", exact: true }).click();
  await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${smsIds[270]}`);
  await pager(page).getByRole("link", { name: "First follow-ups", exact: true }).click();
  await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${smsIds[0]}`);
  await expect(page.getByRole("heading", { name: "Today", exact: true, level: 1 })).toBeFocused();
});

test("completing earlier work and removing the anchor never skips untouched follow-ups", async ({ page }) => {
  await visit(page, "/jumps?status=pending");
  for (const id of smsIds.slice(0, 2)) {
    await markDone(page, id);
    await expect(page.locator(`#jump-${id}`)).toHaveCount(0);
  }
  // The list reads again at once after each outcome (D99), so the page refills to 30, through the 32nd follow-up.
  await expect.poll(() => ids(page)).toEqual(smsIds.slice(2, 32));
  // Its last follow-up anchors "Next follow-ups"; removing it elsewhere still skips nothing.
  await prisma.jump.update({ where: { id: smsIds[31] }, data: { status: "CANCELED" } });
  await next(page, smsIds[32]); expect(await ids(page)).toEqual(smsIds.slice(32, 62));
  await expect(pager(page)).toContainText("Showing 30 of 320 follow-ups");
});

test("paging and filters protect closed message drafts until the owner discards them", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 }); await visit(page);
  await page.getByRole("button", { name: "Review message for Queue person 002", exact: true }).click();
  const message = page.getByRole("dialog", { name: "Follow up with Queue person 002", exact: true });
  const draft = message.getByRole("textbox", { name: "Your message", exact: true }); await draft.fill("Keep my unsent customer draft.");
  await page.keyboard.press("Escape");
  await pager(page).getByRole("link", { name: "Next follow-ups", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "Keep your message edits?", exact: true }); await expect(guard).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) { await theme(page, colorScheme); await audit(page); }
  await guard.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(draft).toBeFocused(); await expect(draft).toHaveValue("Keep my unsent customer draft."); await expect(page).toHaveURL(/\/jumps$/);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await page.getByRole("dialog", { name: "Filter Today", exact: true }).getByRole("combobox", { name: "Dates", exact: true }).selectOption("all");
  await expect(guard).toBeVisible(); await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Filter Today", exact: true }).getByRole("combobox", { name: "Dates", exact: true })).toHaveValue("due");
  await page.keyboard.press("Escape"); await expect(page).toHaveURL(/\/jumps$/);
  await pager(page).getByRole("link", { name: "Next follow-ups", exact: true }).click();
  await guard.getByRole("button", { name: "Discard edits and continue", exact: true }).click();
  await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${smsIds[30]}`);
  await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(0);
  expect(await prisma.jump.count({ where: { workspaceId, status: "PENDING" } })).toBe(323);
});

test("an older snooze link without a time shows the plain notice (SNZ-01)", async ({ page }) => {
  await visit(page, "/jumps?snoozed=1");
  await expect(page.getByText("Follow-up snoozed.", { exact: true })).toBeVisible();
  await expect(page.getByText(/Snoozed until/)).toHaveCount(0);
});

test("filters reset the page and snooze/stop actions preserve the current filtered position", async ({ page }) => {
  await visit(page, "/jumps?range=all&status=pending&channel=SMS"); await next(page, smsIds[30]);
  const cursor = new URL(page.url()).searchParams.get("after"); expect(cursor).toBeTruthy();
  await page.getByRole("button", { name: "More options for Queue person 031", exact: true }).click();
  await page.getByRole("dialog", { name: "Follow up with Queue person 031", exact: true }).getByRole("button", { name: /^Tomorrow · \d{1,2}:\d{2}/ }).click();
  await expect(page).toHaveURL(/snoozed=\d{4}-/); expect(new URL(page.url()).searchParams.get("after")).toBe(cursor);
  await expect(page.getByText(/^Snoozed until .+\d{1,2}:\d{2}\s?[AP]M\.$/)).toBeVisible();
  await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${smsIds[31]}`);
  await page.getByRole("button", { name: "More options for Queue person 032", exact: true }).click();
  await page.getByRole("dialog", { name: "Follow up with Queue person 032", exact: true }).locator(".later-more > summary").click();
  await page.getByRole("dialog", { name: "Follow up with Queue person 032", exact: true }).getByRole("button", { name: "Stop Mix…", exact: true }).click();
  await page.getByRole("dialog", { name: "Stop Navigation fixture plan for Queue person 032?", exact: true }).getByRole("button", { name: "Stop Mix", exact: true }).click();
  await expect(page).toHaveURL(/mixStopped=1/); expect(new URL(page.url()).searchParams.get("after")).toBe(cursor);
  await expect(page.locator(".jump-card").first()).toHaveAttribute("id", `jump-${smsIds[32]}`);
  await page.getByRole("button", { name: "Filter 3", exact: true }).click();
  await page.getByRole("dialog", { name: "Filter Today", exact: true }).getByRole("combobox", { name: "How", exact: true }).selectOption("EMAIL");
  await expect(page).toHaveURL(/channel=EMAIL/); expect(new URL(page.url()).searchParams.has("after")).toBe(false);
  await expect(page.locator(".jump-card")).toHaveCount(2); expect(await ids(page)).toEqual(emailIds);
  // Let the native dialog close event and its trigger restoration finish.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(page.getByRole("heading", { name: "Today", exact: true, level: 1 })).toBeFocused();
});

test("pagination stays reachable across themes, phone and sidebar breakpoints", async ({ page }) => {
  test.setTimeout(360_000);
  await visit(page, "/jumps?status=pending"); await next(page, smsIds[30]);
  const pendingPage = page.url();
  for (const history of [false, true]) {
    for (const width of [320, 390, 768, 900, 1024, 1440]) {
      await test.step(`${history ? "Completed" : "Open"} follow-ups at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 });
        // Start each layout measurement with a freshly confirmed account. Long
        // axe sweeps must not measure the account-recovery overlay instead.
        await visit(page, history ? "/jumps?range=all&status=done" : pendingPage);
        if (history) await expect(page.locator(".jump-task-complete")).toHaveCount(30);
        await pager(page).scrollIntoViewIfNeeded();
        for (const link of await pager(page).getByRole("link").all()) {
          await link.scrollIntoViewIfNeeded();
          expect(await link.evaluate(element => { const r = element.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && [[r.left + 4, r.top + 4], [r.right - 4, r.bottom - 4]].every(([x, y]) => element.contains(document.elementFromPoint(x, y))); })).toBe(true);
        }
        for (const colorScheme of ["light", "dark"] as const) { await theme(page, colorScheme); await audit(page); }
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(false);
        await page.waitForLoadState("networkidle");
      });
    }
  }
});

test("navigation labels never break inside a word at 320px with 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await visit(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.evaluate(() => document.fonts.ready);

  // Quick Add has an accessible name but no visible text label.
  const labels = page.locator(".mobile-nav .nav-link > span:visible");
  expect(await labels.count()).toBeGreaterThan(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await theme(page, colorScheme);
    for (const label of await labels.all()) {
      const link = label.locator("..");
      await expect(link).toBeVisible();
      const words = await label.evaluate(element => {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const measurements: { word: string; lines: number; left: number; right: number }[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const match of (node.textContent ?? "").matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const rects = Array.from(range.getClientRects());
            measurements.push({ word: match[0], lines: new Set(rects.map(rect => rect.top)).size,
              left: Math.min(...rects.map(rect => rect.left)), right: Math.max(...rects.map(rect => rect.right)) });
          }
        }
        return measurements;
      });
      expect(words.length).toBeGreaterThan(0);
      const target = (await link.boundingBox())!;
      for (const { word, lines, left, right } of words) {
        expect(lines, `${colorScheme}: ${word}`).toBe(1);
        // Keeping a word whole must not let it overlap a neighboring control.
        expect(left, `${colorScheme}: ${word} left edge`).toBeGreaterThanOrEqual(target.x);
        expect(right, `${colorScheme}: ${word} right edge`).toBeLessThanOrEqual(target.x + target.width);
      }
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test("phone navigation keeps five equal slots and the central Quick Add at normal text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await visit(page);
  await page.evaluate(() => document.fonts.ready);
  const controls = page.locator(".mobile-nav .nav-link:visible");
  await expect(controls).toHaveCount(5);
  await expect(controls.nth(2)).toHaveAccessibleName("Quick Add");
  for (const colorScheme of ["light", "dark"] as const) {
    await theme(page, colorScheme);
    const bar = (await page.locator(".mobile-nav .app-nav").boundingBox())!;
    const boxes = await controls.evaluateAll(elements => elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }));
    for (const [index, box] of boxes.entries()) {
      expect(Math.abs(box.x + box.width / 2 - (bar.x + bar.width * (index + 0.5) / 5))).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y + box.height / 2 - (bar.y + bar.height / 2))).toBeLessThanOrEqual(1);
      // The bubble stays its own size, centered inside its equal-width slot.
      if (index !== 2) expect(Math.abs(box.width - bar.width / 5)).toBeLessThanOrEqual(1);
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  }
});

test("phone navigation wraps without overlapping targets and clears the last Today control at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await visit(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.evaluate(() => document.fonts.ready);
  const controls = page.locator(".mobile-nav .nav-link:visible");
  await expect(controls).toHaveCount(5);
  for (const colorScheme of ["light", "dark"] as const) {
    await theme(page, colorScheme);
    const boxes = await controls.evaluateAll(elements => elements.map(element => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return { x, y, width, height };
    }));
    const rowTops = await page.locator(".mobile-nav a.nav-link:visible").evaluateAll(elements =>
      [...new Set(elements.map(element => Math.round(element.getBoundingClientRect().top)))]);
    expect(rowTops).toHaveLength(2);
    for (const [index, box] of boxes.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      for (const other of boxes.slice(index + 1)) {
        const overlaps = box.x < other.x + other.width && box.x + box.width > other.x
          && box.y < other.y + other.height && box.y + box.height > other.y;
        expect(overlaps, `${colorScheme}: controls must not overlap`).toBe(false);
      }
    }
    const lastControl = page.locator("main a[href]:visible, main button:enabled:visible, main input:enabled:visible, main select:enabled:visible, main textarea:enabled:visible, main [tabindex='0']:visible").last();
    await lastControl.focus();
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect(lastControl).toBeFocused();
    const target = (await lastControl.boundingBox())!;
    const footer = (await page.locator(".mobile-nav").boundingBox())!;
    expect(target.y).toBeGreaterThanOrEqual(0);
    expect(target.y + target.height).toBeLessThanOrEqual(footer.y);
    expect(footer.y + footer.height).toBe(640);
    expect(await lastControl.evaluate(element => {
      const box = element.getBoundingClientRect();
      // Probe each edge's midpoint, inside the button's rounded outline.
      return [[box.left + box.width / 2, box.top + 1], [box.left + box.width / 2, box.bottom - 1],
        [box.left + 1, box.top + box.height / 2], [box.right - 1, box.top + box.height / 2]]
        .every(([x, y]) => element.contains(document.elementFromPoint(x, y)));
    })).toBe(true);
  }
});

test("history says when a follow-up was sent automatically instead of offering to reopen it", async ({ page }) => {
  await prisma.jump.update({ where: { id: completedIds[0] }, data: { completionMethod: "automatic:sms" } });
  try {
    await visit(page, `/jumps?jump=${completedIds[0]}`);
    const card = page.locator(`#jump-${completedIds[0]}`);
    await expect(card.locator("[data-sent-automatically]")).toHaveText("Sent automatically");
    await expect(card.locator(".jump-done-action")).toHaveCount(0);
    await visit(page, `/jumps?jump=${completedIds[1]}`);
    await expect(page.locator(`#jump-${completedIds[1]} .jump-done-action`)).toHaveAttribute("aria-label", "Reopen follow-up with Queue person 001");
  } finally {
    await prisma.jump.update({ where: { id: completedIds[0] }, data: { completionMethod: null } });
  }
});

test.describe("live outcome updates", () => {
  // Intercept only these local race/recovery scenarios; regular paging keeps SWs enabled.
  test.use({ serviceWorkers: "block" });
  const undoFor = (page: Page, id: string) => page.locator(`[data-jump-workflow="${id}"]`).getByRole("button", { name: "Undo", exact: true });
  const updates = (page: Page) => page.getByRole("complementary", { name: "Today updates", exact: true });
  const isRefresh = (request: import("@playwright/test").Request) => request.headers().rsc === "1" && !request.headers()["next-router-prefetch"];

  async function deliverFetched(route: import("@playwright/test").Route, response: import("@playwright/test").APIResponse) {
    // APIResponse bodies are decoded. Recalculate their length and avoid
    // replaying gzip/chunked transport headers onto an intercepted raw body.
    const headers = response.headers();
    delete headers["content-encoding"]; delete headers["content-length"]; delete headers["transfer-encoding"];
    await route.fulfill({ response, headers, body: await response.body() });
  }

  test("Done and Skip refill the open page at once and keep the filtered cursor, with their Undo still on screen", async ({ page }) => {
    await visit(page, "/jumps?range=all&status=pending&channel=SMS"); await next(page, smsIds[30]);
    const location = page.url();
    // The list reads again at once after an outcome (D99): the page refills while the Undo is still on screen.
    await markDone(page, smsIds[30]);
    await expect(pager(page)).toContainText("Showing 30 of 320 follow-ups");
    await expect(undoFor(page, smsIds[30])).toBeVisible();
    expect(await ids(page)).toEqual(smsIds.slice(31, 61)); expect(page.url()).toBe(location);
    await page.getByRole("button", { name: "More options for Queue person 032", exact: true }).click();
    const options = page.getByRole("dialog", { name: "Follow up with Queue person 032", exact: true }).filter({ hasText: "Move it to a better day" });
    await options.getByRole("button", { name: "Skip Beat", exact: true }).click(); await saveIfAsked(page, options, smsIds[31]);
    await expect(pager(page)).toContainText("Showing 30 of 319 follow-ups");
    await expect(undoFor(page, smsIds[31])).toBeVisible();
    expect(await ids(page)).toEqual(smsIds.slice(32, 62)); expect(page.url()).toBe(location);
  });

  test("the read after an outcome says \"Updating your follow-up list…\" only once it takes a second (D99)", async ({ page }) => {
    await visit(page, "/jumps?status=pending");
    let captured = false, release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/jumps**", async route => {
      if (!isRefresh(route.request())) return route.continue();
      captured = true; await hold; await route.continue().catch(() => undefined);
    });
    try {
      await markDone(page, smsIds[0]);
      await expect.poll(() => captured).toBe(true);
      // Most reads land within the second, so nothing moves the list down and back.
      await expect(updates(page)).toHaveCount(0);
      await expect(updates(page)).toContainText("Updating your follow-up list…");
    } finally { release(); }
    await expect(updates(page)).toHaveCount(0);
    await expect(pager(page)).toContainText("Showing 30 of 322 follow-ups");
  });

  test("a refresh already in flight waits for a newly created closed draft", async ({ page }) => {
    await page.clock.install(); await visit(page, "/jumps?status=pending");
    let captured = false, delivered = false, release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; }); let held = false;
    await page.route("**/jumps**", async route => {
      if (!isRefresh(route.request()) || held) return route.continue();
      held = true; const response = await route.fetch(); captured = true; await hold; await deliverFetched(route, response); delivered = true;
    });
    try {
      await markDone(page, smsIds[0]);
      await expect(undoFor(page, smsIds[0])).toBeVisible(); await page.clock.runFor(10_500); await expect.poll(() => captured).toBe(true);
      await page.getByRole("button", { name: "Review message for Queue person 002", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Follow up with Queue person 002", exact: true });
      const draft = dialog.getByRole("textbox", { name: "Your message", exact: true });
      await draft.fill("A draft created after the refresh started."); await page.keyboard.press("Escape");
      // Next can keep the browser's streaming request open after consuming the
      // response. Wait for fulfillment and the actual buffered-list UI.
      release(); await expect.poll(() => delivered).toBe(true);
      await expect(updates(page)).toContainText("Finish or discard your message edits");
      await expect(pager(page)).toContainText("Showing 30 of 323 follow-ups");
      await updates(page).getByRole("button", { name: "Return to message edits", exact: true }).click();
      await expect(draft).toHaveValue("A draft created after the refresh started."); await expect(draft).toBeFocused();
      await dialog.getByRole("button", { name: "Discard edits", exact: true }).click();
      await page.getByRole("dialog", { name: "Discard your edits?", exact: true }).getByRole("button", { name: "Discard edits", exact: true }).click();
      await expect(pager(page)).toContainText("Showing 30 of 322 follow-ups");
      expect(await ids(page)).toEqual(smsIds.slice(1, 31));
      await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(0);
    } finally { release(); }
  });

  test("an in-flight list update and a slow Undo cannot remove the Undo control", async ({ page }) => {
    await page.clock.install(); await visit(page, "/jumps?status=pending");
    let captured = false, delivered = false, release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; }); let held = false;
    await page.route("**/jumps**", async route => {
      if (!isRefresh(route.request()) || held) return route.continue();
      held = true; const response = await route.fetch(); captured = true; await hold; await deliverFetched(route, response); delivered = true;
    });
    let undoCaptured!: () => void, releaseUndo!: () => void;
    const undoReady = new Promise<void>(resolve => { undoCaptured = resolve; });
    const undoHold = new Promise<void>(resolve => { releaseUndo = resolve; });
    await page.route(`**/api/jumps/${smsIds[1]}/outcome`, async route => {
      if (route.request().postDataJSON().outcome !== "REOPENED") return route.continue();
      const response = await route.fetch(); undoCaptured(); await undoHold; await deliverFetched(route, response);
    });
    try {
      await markDone(page, smsIds[0]);
      await expect(undoFor(page, smsIds[0])).toBeVisible(); await page.clock.runFor(10_500); await expect.poll(() => captured).toBe(true);
      await markDone(page, smsIds[1]);
      await expect(undoFor(page, smsIds[1])).toBeVisible();
      release(); await expect.poll(() => delivered).toBe(true);
      await page.clock.runFor(1_000);
      await expect(undoFor(page, smsIds[1])).toBeVisible();
      await undoFor(page, smsIds[1]).click(); await undoReady;
      await page.clock.runFor(12_000);
      await expect(page.locator(`[data-jump-workflow="${smsIds[1]}"]`).getByRole("button", { name: "Restoring…", exact: true })).toBeVisible();
      releaseUndo();
      await expect(pager(page)).toContainText("Showing 30 of 322 follow-ups");
      await expect(page.locator(`#jump-${smsIds[1]}`)).toBeVisible();
      expect((await prisma.jump.findUniqueOrThrow({ where: { id: smsIds[1] } })).status).toBe("PENDING");
    } finally { release(); releaseUndo(); }
  });

  test("a failed Undo keeps its error and retry opportunity before restoring the record", async ({ page }) => {
    await page.clock.install(); await visit(page, "/jumps?status=pending");
    let attempts = 0, completions = 0;
    page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/outcome") && request.method() === "POST" && request.postDataJSON().outcome === "COMPLETED") completions++; });
    await page.route(`**/api/jumps/${smsIds[0]}/outcome`, async route => {
      if (route.request().postDataJSON().outcome !== "REOPENED") return route.continue();
      if (++attempts === 1) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "The follow-up could not be reopened. Try Undo again." }) });
      await route.continue();
    });
    await markDone(page, smsIds[0]);
    await expect(undoFor(page, smsIds[0])).toBeVisible();
    await page.clock.runFor(7_000); await undoFor(page, smsIds[0]).click();
    await expect(page.locator(`[data-jump-workflow="${smsIds[0]}"]`).getByRole("alert")).toContainText("Try Undo again");
    await page.clock.runFor(6_000); await expect(undoFor(page, smsIds[0])).toBeVisible();
    expect((await prisma.jump.findUniqueOrThrow({ where: { id: smsIds[0] } })).status).toBe("DONE");
    await undoFor(page, smsIds[0]).click();
    await expect(page.locator(`#jump-${smsIds[0]}`)).toBeVisible();
    await expect(page.locator('[data-follow-up-undo="true"]')).toHaveCount(0);
    await expect(pager(page)).toContainText("Showing 30 of 323 follow-ups");
    expect((await prisma.jump.findUniqueOrThrow({ where: { id: smsIds[0] } })).status).toBe("PENDING");
    expect(attempts).toBe(2); expect(completions).toBe(1);
  });

  test("reconnection updates the list without repeating the saved outcome", async ({ page, context }) => {
    await page.clock.install(); await visit(page, "/jumps?status=pending");
    let outcomes = 0; page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/outcome") && request.method() === "POST") outcomes++; });
    await markDone(page, smsIds[0]);
    await expect(undoFor(page, smsIds[0])).toBeVisible();
    try {
      await context.setOffline(true); await page.clock.runFor(10_500);
      expect((await prisma.jump.findUniqueOrThrow({ where: { id: smsIds[0] } })).status).toBe("DONE");
      await context.setOffline(false); await ready(page);
      await expect(pager(page)).toContainText("Showing 30 of 322 follow-ups"); expect(outcomes).toBe(1);
    } finally { await context.setOffline(false); }
  });

  test("a delayed refresh can be retried without repeating the saved outcome", async ({ page }) => {
    await page.clock.install(); await visit(page, "/jumps?status=pending");
    let outcomes = 0; page.on("request", request => { if (new URL(request.url()).pathname.endsWith("/outcome") && request.method() === "POST") outcomes++; });
    let release!: () => void;
    const hold = new Promise<void>(resolve => { release = resolve; }); let held = false;
    await page.route("**/jumps**", async route => {
      if (!isRefresh(route.request()) || held) return route.continue();
      held = true; await hold; await route.abort();
    });
    try {
      await markDone(page, smsIds[0]);
      await expect(undoFor(page, smsIds[0])).toBeVisible(); await page.clock.runFor(10_500);
      await expect.poll(() => held).toBe(true);
      await page.clock.runFor(21_000); await expect(updates(page)).toContainText("We couldn’t update this list");
      for (const colorScheme of ["light", "dark"] as const) { await theme(page, colorScheme); await audit(page); }
      await updates(page).getByRole("button", { name: "Update list", exact: true }).click();
      await expect(pager(page)).toContainText("Showing 30 of 322 follow-ups"); expect(outcomes).toBe(1);
    } finally { release(); }
  });

  test("a record reopened elsewhere after its outcome comes back on the next read", async ({ page }) => {
    await visit(page, "/jumps?status=pending");
    // Keep the server response before passing it to Next's streaming reader.
    // Chromium can release the consumed body before response.text() reads it.
    let refreshedBody: string | undefined;
    await page.route("**/jumps**", async route => {
      if (!isRefresh(route.request())) return route.continue();
      const response = await route.fetch();
      refreshedBody = await response.text();
      await deliverFetched(route, response);
    });
    const outcomeRead = page.waitForResponse(response => new URL(response.url()).pathname === "/jumps" && isRefresh(response.request()));
    await markDone(page, smsIds[0]);
    await expect(undoFor(page, smsIds[0])).toBeVisible();
    // The list reads again at once, with the Undo still on screen (D99): nothing holds it.
    expect((await outcomeRead).status()).toBe(200);
    await expect(page.locator(`#jump-${smsIds[0]}`)).toHaveCount(0);
    await expect(undoFor(page, smsIds[0])).toBeVisible();
    // Reopened elsewhere afterwards, the follow-up comes back on the next read, with its new revision.
    const reopened = await prisma.jump.update({ where: { id: smsIds[0] }, data: { status: "PENDING", completedAt: null, completionMethod: null } });
    const nextRead = page.waitForResponse(response => new URL(response.url()).pathname === "/jumps" && isRefresh(response.request()));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    expect((await nextRead).status()).toBe(200);
    expect(refreshedBody).toContain(`"revision":"${reopened.updatedAt.toISOString()}"`);
    await expect(page.locator(`#jump-${smsIds[0]}`)).toBeVisible();
    await expect(page.locator(".jump-card")).toHaveCount(30);
    await expect(pager(page)).toContainText("Showing 30 of 323 follow-ups");
    // Its confirmation is still on screen. Its Undo is refused, the follow-up being pending already, and that counts as
    // reopened: the confirmation leaves at once, where a failed Undo would keep it, with its error, for 10 seconds, and the
    // page reads again, as after any reopening (UND-01).
    await expect(undoFor(page, smsIds[0])).toBeVisible();
    const undone = page.waitForResponse(response => new URL(response.url()).pathname === `/api/jumps/${smsIds[0]}/outcome`);
    const undoRead = page.waitForResponse(response => new URL(response.url()).pathname === "/jumps" && isRefresh(response.request()));
    await undoFor(page, smsIds[0]).click();
    expect((await undone).status()).toBe(409);
    await expect(page.locator(`[data-follow-up-undo][data-jump-workflow="${smsIds[0]}"]`)).toHaveCount(0, { timeout: 3_000 });
    expect((await undoRead).status()).toBe(200);
    await expect(page.locator(`#jump-${smsIds[0]}`)).toBeVisible();
    expect((await prisma.jump.findUniqueOrThrow({ where: { id: smsIds[0] } })).status).toBe("PENDING");
  });

  test("completed cards remain visible in history after the Undo window", async ({ page }) => {
    await prisma.jump.updateMany({ where: { workspaceId, id: { not: smsIds[0] } }, data: { status: "CANCELED" } });
    await page.clock.install(); await visit(page, "/jumps?range=all");
    await expect(pager(page)).toContainText("Showing 1 of 1 follow-up");
    await markDone(page, smsIds[0]);
    await expect(undoFor(page, smsIds[0])).toBeVisible(); await page.clock.runFor(10_500);
    await expect(page.locator(`#jump-${smsIds[0]}.jump-task-complete`)).toBeVisible();
    // History offers a named Reopen control rather than a bare Undo.
    await expect(page.locator(`#jump-${smsIds[0]} .jump-done-action`)).toHaveAttribute("aria-label", "Reopen follow-up with Queue person 001");
    await expect(pager(page)).toContainText("Showing 1 of 1 follow-up");
    await expect(page.locator(".today-page-header")).toContainText("No open follow-ups in this view");
  });
});

test("native browser zoom preserves Today drafts, filters and history at 200 and 400 percent", async ({ browserName }, testInfo) => {
  test.skip(browserName !== "chromium" || testInfo.project.name === "mobile-chromium", "Native zoom is qualified with desktop Chromium's tabs API.");
  test.setTimeout(420_000);
  const directory = await mkdtemp(join(tmpdir(), "jitm-native-zoom-"));
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
  const measurements: Array<{ zoom: number; width: number; dpr: number; history: boolean; colorScheme: string }> = [];
  try {
    // A temporary extension sets actual browser zoom. CSS zoom, pinch scaling,
    // and viewport resizing do not establish the same layout behavior.
    const extension = join(directory, "extension"); await mkdir(extension);
    await writeFile(join(extension, "manifest.json"), JSON.stringify({ manifest_version: 3, name: "Local zoom qualification", version: "1.0", permissions: ["tabs"], background: { service_worker: "worker.js" } }));
    await writeFile(join(extension, "worker.js"), "chrome.runtime.onInstalled.addListener(() => {});");
    context = await chromium.launchPersistentContext(join(directory, "profile"), {
      channel: "chromium", headless: true, viewport: null, deviceScaleFactor: undefined, ignoreHTTPSErrors: true, baseURL: process.env.APP_URL!,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, "--window-size=1280,960"]
    });
    const extensionWorker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
    const page = await context.newPage(); page.setDefaultTimeout(30_000);
    const errors: string[] = []; page.on("pageerror", error => errors.push(error.message));
    await visit(page, "/jumps?status=pending");
    const baseline = await page.evaluate(() => ({ width: innerWidth, dpr: devicePixelRatio }));
    expect(baseline.width).toBe(1280);
    for (const zoom of [1, 2, 4]) {
      await test.step(`Native browser zoom at ${zoom * 100}%`, async () => {
        const actualZoom = await extensionWorker.evaluate(async ({ zoom, origin }) => {
          const api = (globalThis as typeof globalThis & { chrome: { tabs: {
            query(options: { url: string }): Promise<Array<{ id?: number }>>;
            setZoom(id: number, zoom: number): Promise<void>;
            getZoom(id: number): Promise<number>;
          } } }).chrome.tabs;
          const [tab] = await api.query({ url: `${origin}/*` });
          if (tab?.id === undefined) throw new Error("The isolated application tab was not found.");
          await api.setZoom(tab.id, zoom); return api.getZoom(tab.id);
        }, { zoom, origin: new URL(process.env.APP_URL!).origin });
        expect(actualZoom).toBeCloseTo(zoom, 4);
        await expect.poll(() => page.evaluate(() => innerWidth)).toBe(Math.round(baseline.width / zoom));
        expect(await page.evaluate(() => devicePixelRatio)).toBeCloseTo(baseline.dpr * zoom, 4);
        for (const history of [false, true]) {
          await visit(page, history ? "/jumps?range=all&status=done" : "/jumps?status=pending");
          await expect(page.locator(history ? ".jump-task-complete" : ".jump-card")).toHaveCount(30);
          for (const colorScheme of ["light", "dark"] as const) {
            await theme(page, colorScheme); await audit(page);
            const geometry = await page.evaluate(() => ({ width: innerWidth, dpr: devicePixelRatio, overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
            expect(geometry.overflow).toBe(false);
            measurements.push({ zoom, history, colorScheme, width: geometry.width, dpr: geometry.dpr });
          }
          if (!history) {
            const review = page.getByRole("button", { name: "Review message for Queue person 002", exact: true });
            await review.focus(); await page.keyboard.press("Enter");
            const message = page.getByRole("dialog", { name: "Follow up with Queue person 002", exact: true });
            const draft = message.getByRole("textbox", { name: "Your message", exact: true });
            const original = await draft.inputValue();
            await draft.fill(`Unsent draft at ${zoom * 100}% zoom`); await audit(page);
            await page.keyboard.press("Escape"); await expect(review).toBeFocused();
            await page.keyboard.press("Enter"); await expect(draft).toHaveValue(`Unsent draft at ${zoom * 100}% zoom`);
            await page.keyboard.press("Escape");
            await pager(page).getByRole("link", { name: "Next follow-ups", exact: true }).click();
            const guard = page.getByRole("dialog", { name: "Keep your message edits?", exact: true });
            await audit(page);
            await guard.getByRole("button", { name: "Keep editing", exact: true }).click();
            await expect(draft).toBeFocused(); await expect(draft).toHaveValue(`Unsent draft at ${zoom * 100}% zoom`);
            await message.getByRole("button", { name: "Discard edits", exact: true }).click();
            await page.getByRole("dialog", { name: "Discard your edits?", exact: true }).getByRole("button", { name: "Discard edits", exact: true }).click();
            await expect(draft).toHaveValue(original); await page.keyboard.press("Escape");
            await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(0);
            const filter = page.getByRole("button", { name: /^Filter(?: \d+)?$/ });
            await filter.focus(); await page.keyboard.press("Enter");
            const panel = page.getByRole("dialog", { name: "Filter Today", exact: true });
            await panel.getByRole("combobox", { name: "Dates", exact: true }).focus(); await audit(page);
            await page.keyboard.press("Escape"); await expect(filter).toBeFocused();
            // Native close events restore focus after Escape returns. Let that
            // restoration finish before moving focus to the pagination link.
            await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          }
          await next(page, history ? completedIds[30] : smsIds[30]);
          await expect(page.getByRole("heading", { name: "Today", exact: true, level: 1 })).toBeFocused();
          for (const link of await pager(page).getByRole("link").all()) {
            await link.scrollIntoViewIfNeeded();
            const target = await link.evaluate(element => {
              const r = element.getBoundingClientRect();
              const top = document.elementFromPoint(r.left + 4, r.top + 4), bottom = document.elementFromPoint(r.right - 4, r.bottom - 4);
              return { label: element.textContent, width: r.width, height: r.height, top: r.top, bottom: r.bottom, viewportHeight: innerHeight,
                topHit: top?.className, bottomHit: bottom?.className, reachable: r.width >= 44 && r.height >= 44 && element.contains(top) && element.contains(bottom) };
            });
            expect(target.reachable, JSON.stringify({ zoom, history, ...target })).toBe(true);
          }
        }
      });
    }
    expect(errors).toEqual([]);
  } finally {
    const evidencePath = testInfo.outputPath("native-browser-zoom.json");
    await writeFile(evidencePath, JSON.stringify(measurements, null, 2));
    await testInfo.attach("native-browser-zoom", { path: evidencePath, contentType: "application/json" });
    await context?.close(); await rm(directory, { recursive: true, force: true });
  }
});

async function markDone(page: Page, id: string) {
  const card = page.locator(`#jump-${id}`);
  await card.getByRole("button", { name: /^More options for/ }).click();
  await card.locator(".later-more > summary").click();
  await card.getByRole("button", { name: /^Mark done for/ }).click();
  await saveIfAsked(page, card, id);
}
/** A tap before the options have checked the Mix's next step asks to save once they have (existing); this saves then. */
async function saveIfAsked(page: Page, scope: Locator, id: string) {
  const decisions = scope.getByRole("group", { name: "Record journey outcome" });
  const undo = page.locator(`[data-jump-workflow="${id}"]`).getByRole("button", { name: "Undo", exact: true });
  await expect(decisions.or(undo).first()).toBeVisible();
  if (await decisions.isVisible()) await decisions.getByRole("button", { name: "Save outcome", exact: true }).click();
}
