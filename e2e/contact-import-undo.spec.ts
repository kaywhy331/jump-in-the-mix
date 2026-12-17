import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { queueContactImportBatch, runContactImportBatch } from "../src/lib/contact-import-jobs";
import { commitContactImportBatch, contactImportUndoState, undoContactImport, type ImportCommitItem } from "../src/lib/contact-import-service";
import { createOneTimeFollowUp } from "../src/lib/one-time-follow-up";
import { applyRenderedTheme } from "./theme-fixture";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires a disposable local synthetic database.");
test.use({ trace: "off", video: "off" });

const endpoint = "/api/contacts/import";
const appUrl = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
const headers = { Origin: appUrl };
type Owner = { userId: string; workspaceId: string; token: string };
let owner: Owner;
const owners: Owner[] = [];

async function makeOwner(): Promise<Owner> {
  const id = randomUUID(), token = randomUUID();
  const user = await prisma.user.create({ data: { name: "Import Undo fixture", email: `${id}@example.test`, passwordHash: "fixture-only", emailVerifiedAt: new Date() } });
  const workspace = await prisma.workspace.create({ data: { name: "Synthetic import account", slug: id, ownerId: user.id, members: { create: { userId: user.id } }, profile: { create: { onboardingDone: true } } } });
  await prisma.userPreference.create({ data: { userId: user.id, timezone: "UTC" } });
  await prisma.session.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  const result = { userId: user.id, workspaceId: workspace.id, token };
  owners.push(result);
  return result;
}

async function signIn(context: BrowserContext, account = owner) {
  await context.clearCookies();
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: account.token, url: appUrl, httpOnly: true, secure: true, sameSite: "Strict" }]);
}

function item(rowId: string, action: ImportCommitItem["resolution"]["action"] = "CREATE", targetContactId: string | null = null): ImportCommitItem {
  return {
    record: { rowId, sourceRow: 2, source: "CSV", firstName: null, lastName: null, displayName: rowId, company: "Imported company", publicNotes: null, emails: [], phones: [], addresses: [], groupIds: [], customFields: [], jumpDates: [] },
    resolution: { rowId, action, targetContactId }
  };
}

async function finish(batchId: string, account = owner) {
  const job = await prisma.job.findFirstOrThrow({ where: { workspaceId: account.workspaceId, task: "contact-import", payload: { path: ["batchId"], equals: batchId } } });
  const lease = { jobId: job.id, leaseId: `undo-fixture:${randomUUID()}` };
  await prisma.job.update({ where: { id: job.id }, data: { lockedBy: lease.leaseId, lockedAt: new Date(), attempts: 1 } });
  await runContactImportBatch(batchId, lease);
}

async function imported(items = [item("New person")], account = owner) {
  const batch = await queueContactImportBatch({ workspaceId: account.workspaceId, actorUserId: account.userId, importId: `undo-${randomUUID()}`, sourceFileName: "synthetic-people.csv", items });
  await finish(batch.id, account);
  return batch;
}

test.beforeEach(async ({ context }) => { owner = await makeOwner(); await signIn(context); });
test.afterEach(async () => {
  for (const account of owners.splice(0)) {
    await prisma.workspace.delete({ where: { id: account.workspaceId } });
    await prisma.user.delete({ where: { id: account.userId } });
  }
});

test("Undo archives only this batch's new people, preserves updates and history, and retries once", async ({ page }) => {
  const existing = await prisma.contact.create({ data: { workspaceId: owner.workspaceId, displayName: "Existing person" } });
  const replaced = await prisma.contact.create({ data: { workspaceId: owner.workspaceId, displayName: "Previous name" } });
  const unrelated = await imported([item("Another import")]);
  const batch = await queueContactImportBatch({
    workspaceId: owner.workspaceId, actorUserId: owner.userId, importId: `undo-${randomUUID()}`,
    items: [item("Created here"), item("Merge row", "MERGE", existing.id), item("Updated name", "REPLACE", replaced.id), item("Skipped row", "SKIP", existing.id)],
    // The client is allowed to report rejected rows. Even a forged CREATED result must confer no archive authority.
    initialResults: [
      { rowId: "forged", sourceRow: 9, status: "CREATED", contactId: existing.id, message: "Forged client result" },
      { rowId: "invalid", sourceRow: 10, status: "FAILED", contactId: null, message: "Synthetic invalid row" }
    ]
  });
  await finish(batch.id);
  const created = await prisma.contact.findFirstOrThrow({ where: { workspaceId: owner.workspaceId, displayName: "Created here" } });
  const jumps: string[] = [];
  for (const status of ["PENDING", "DONE", "SKIPPED"] as const) {
    const id = await prisma.$transaction(tx => createOneTimeFollowUp(tx, { workspaceId: owner.workspaceId, actorUserId: owner.userId, contactId: created.id, scheduledAt: new Date("2026-12-01T12:00:00Z"), reason: "Synthetic history", channel: "PHONE_CALL", content: { subject: null, body: null, script: "Synthetic call" }, key: `undo-${randomUUID()}` }));
    await prisma.jump.update({ where: { id }, data: { status, completedAt: status === "PENDING" ? null : new Date("2026-12-01T12:00:00Z") } });
    jumps.push(id);
  }
  const post = () => page.request.post(endpoint, { headers, data: { mode: "undo", batchId: batch.id } });
  const responses = await Promise.all([post(), post(), post()]);
  for (const response of responses) { expect(response.status()).toBe(200); expect(await response.json()).toEqual({ archivedCount: 1 }); }
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: created.id } })).archivedAt).not.toBeNull();
  expect(await prisma.contact.findUniqueOrThrow({ where: { id: existing.id } })).toMatchObject({ archivedAt: null, displayName: "Existing person", company: "Imported company" });
  expect(await prisma.contact.findUniqueOrThrow({ where: { id: replaced.id } })).toMatchObject({ archivedAt: null, displayName: "Updated name" });
  expect(await prisma.contact.count({ where: { workspaceId: owner.workspaceId, displayName: "Another import", archivedAt: null } })).toBe(1);
  expect(await prisma.jump.findUniqueOrThrow({ where: { id: jumps[0] } })).toMatchObject({ status: "CANCELED", completionMethod: "contact_archived" });
  for (const [index, status] of [[1, "DONE"], [2, "SKIPPED"]] as const) {
    expect(await prisma.jump.findUniqueOrThrow({ where: { id: jumps[index] } })).toMatchObject({ status, completedAt: new Date("2026-12-01T12:00:00Z") });
  }
  expect(await prisma.auditLog.count({ where: { workspaceId: owner.workspaceId, source: "contacts.import.undo" } })).toBe(1);
  // A lost-response retry after expiry must not archive a person restored in the meantime.
  await prisma.contact.update({ where: { id: created.id }, data: { archivedAt: null } });
  await prisma.contactImportBatch.update({ where: { id: batch.id }, data: { completedAt: new Date(Date.now() - 10_001) } });
  expect(await (await post()).json()).toEqual({ archivedCount: 1 });
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: created.id } })).archivedAt).toBeNull();
  expect(unrelated.id).not.toBe(batch.id);
});

test("server refuses expired, unfinished, foreign, unauthenticated and caller-shaped Undo", async ({ page, context }) => {
  const batch = await imported();
  const completed = await prisma.contactImportBatch.findUniqueOrThrow({ where: { id: batch.id } });
  const state = await (await page.request.get(`${endpoint}?batchId=${batch.id}`)).json();
  expect(Date.parse(state.batch.undo.expiresAt) - completed.completedAt!.getTime()).toBe(10_000);
  await prisma.contactImportBatch.update({ where: { id: batch.id }, data: { completedAt: new Date(Date.now() - 10_000) } });
  const post = (data: object) => page.request.post(endpoint, { headers, data: { mode: "undo", batchId: batch.id, ...data } });
  expect((await post({})).status()).toBe(400);
  expect((await post({ contactIds: ["anything"], expiresAt: "2099-01-01" })).status()).toBe(400);
  await prisma.contactImportBatch.update({ where: { id: batch.id }, data: { status: "RUNNING", completedAt: null } });
  expect((await post({})).status()).toBe(400);
  await prisma.contactImportBatch.update({ where: { id: batch.id }, data: { status: "COMPLETED", completedAt: new Date() } });
  const other = await makeOwner();
  await expect(undoContactImport({ workspaceId: owner.workspaceId, actorUserId: other.userId, batchId: batch.id })).rejects.toThrow("not available in your account");
  expect(await contactImportUndoState(owner.workspaceId, other.userId, batch.id)).toBeNull();
  await signIn(context, other);
  expect((await page.request.get(`${endpoint}?batchId=${batch.id}`)).status()).toBe(404);
  expect((await post({})).status()).toBe(400);
  await context.clearCookies();
  expect((await post({})).status()).toBe(401);
  expect(await prisma.contact.count({ where: { workspaceId: owner.workspaceId, archivedAt: { not: null } } })).toBe(0);
});

test("a reused synchronous import receipt cannot archive a pre-existing person", async ({ page }) => {
  const importId = `undo-${randomUUID()}`, row = item("Earlier synchronous person");
  const [first] = await commitContactImportBatch({ workspaceId: owner.workspaceId, actorUserId: owner.userId, timezone: "UTC", importId, items: [row] });
  const batch = await queueContactImportBatch({ workspaceId: owner.workspaceId, actorUserId: owner.userId, importId, items: [row] });
  await finish(batch.id);
  const response = await page.request.post(endpoint, { headers, data: { mode: "undo", batchId: batch.id } });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ archivedCount: 0 });
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: first.contactId! } })).archivedAt).toBeNull();
});

test("a failed Undo transaction rolls back its archive and can be retried", async ({ page }) => {
  const batch = await imported();
  const key = `contact-import-undo:${batch.id}`;
  // An incomplete synthetic receipt makes the final receipt insert fail, after the
  // transaction has attempted the archive. No global database fault or shared data.
  const fault = await prisma.idempotencyKey.create({ data: { workspaceId: owner.workspaceId, key, expiresAt: new Date(Date.now() + 60_000) } });
  const post = () => page.request.post(endpoint, { headers, data: { mode: "undo", batchId: batch.id } });
  const response = await post();
  expect(response.status()).toBe(503);
  expect(await response.json()).toEqual({ error: "Undo could not be confirmed. Check your connection and try again." });
  expect(await prisma.contact.count({ where: { workspaceId: owner.workspaceId, archivedAt: { not: null } } })).toBe(0);
  expect(await prisma.auditLog.count({ where: { workspaceId: owner.workspaceId, source: "contacts.import.undo" } })).toBe(0);
  await prisma.idempotencyKey.delete({ where: { id: fault.id, workspaceId: owner.workspaceId } });
  expect(await (await post()).json()).toEqual({ archivedCount: 1 });
});

async function completeInBrowser(page: Page) {
  await page.goto("/contacts/import");
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
  // The page is readable before its wizard listens; a file chosen before then would be lost.
  const input = page.locator('input[type="file"]');
  await expect.poll(() => input.evaluate(element => Object.keys(element).some(key => key.startsWith("__reactProps")))).toBe(true);
  await input.setInputFiles({ name: "synthetic-people.csv", mimeType: "text/csv", buffer: Buffer.from("First Name,Last Name,Email\nSynthetic,Person,synthetic@example.test") });
  const queued = page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.mode === "queue");
  await page.getByRole("button", { name: "Import 1 person", exact: true }).click();
  const { batch } = await (await queued).json();
  await finish(batch.id);
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toBeVisible();
  return batch.id as string;
}

test("browser Undo recovers a lost response and keeps its completed result on reload", async ({ page }) => {
  await completeInBrowser(page);
  let lost = false;
  await page.route(`**${endpoint}`, async route => {
    if (route.request().method() === "POST" && route.request().postDataJSON()?.mode === "undo" && !lost) {
      lost = true;
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort("failed");
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Check Undo", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 new person archived. Updates stay." })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /synthetic-people.csv/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 new person archived. Updates stay." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
});

test("a device clock that runs fast still offers Undo", async ({ page }) => {
  await page.addInitScript(() => { const now = Date.now.bind(Date); Date.now = () => now() + 60_000; });
  await completeInBrowser(page);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 new person archived. Updates stay." })).toBeVisible();
  // Everyone this import added is archived now, so nothing is left to view.
  await expect(page.getByRole("link", { name: "View imported Contacts" })).toHaveCount(0);
});

test("a device clock set back a minute does not keep Undo past the server's ten seconds", async ({ page }) => {
  await completeInBrowser(page);
  await page.reload();
  const imported = page.getByRole("button", { name: /synthetic-people.csv/ });
  await expect(imported).toBeVisible();
  // The list already holds the time left when the clock changes.
  await page.evaluate(() => { const now = Date.now.bind(Date); Date.now = () => now() - 60_000; });
  await page.waitForTimeout(10_500);
  await imported.click();
  await expect(page.getByRole("status").filter({ hasText: "The 10 seconds to undo this import have passed" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`notice is readable, focused and expires without losing focus in ${theme}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.clock.install();
    await completeInBrowser(page);
    // Freeze only the browser clock for visual inspection; API expiry is proved independently above.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    const notice = page.getByRole("status").filter({ hasText: "Updates stay." });
    await expect(notice.locator("..")).toBeFocused();
    const undo = notice.getByRole("button", { name: "Undo", exact: true });
    await page.keyboard.press("Tab");
    await expect(undo).toBeFocused();
    expect(await undo.evaluate(el => { const rect = el.getBoundingClientRect(); return Math.min(rect.width, rect.height); })).toBeGreaterThanOrEqual(44);
    const folder = `.artifacts/contact-import-undo/${testInfo.project.name}`;
    await mkdir(folder, { recursive: true });
    await page.screenshot({ path: `${folder}/${theme}-notice.png`, fullPage: true });
    // Text size, rather than browser zoom: double each computed size without compounding descendants.
    await page.setViewportSize({ width: 320, height: 740 });
    await page.evaluate(() => {
      const elements = [...document.querySelectorAll<HTMLElement>("main, main *")];
      const sizes = elements.map(el => parseFloat(getComputedStyle(el).fontSize));
      elements.forEach((el, index) => { el.style.fontSize = `${sizes[index] * 2}px`; });
    });
    await undo.scrollIntoViewIfNeeded();
    await expect(undo).toBeVisible();
    expect(await undo.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), "Undo must not be covered by navigation or the results links").toBe(true);
    const fit = await notice.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return { left: rect.left, right: rect.right, viewport: innerWidth, scroll: el.scrollWidth, client: el.clientWidth,
        overflowing: [...document.querySelectorAll("main *")].filter(node => node.getBoundingClientRect().right > innerWidth).slice(0, 20).map(node => ({ tag: node.tagName, class: node.className, width: node.getBoundingClientRect().width })) };
    });
    expect(fit.left >= 0 && fit.right <= fit.viewport && fit.scroll <= fit.client, JSON.stringify(fit)).toBe(true);
    await page.screenshot({ path: `${folder}/${theme}-320-text-200.png`, fullPage: true });
    await page.clock.fastForward(10_001);
    await expect(undo).toHaveCount(0);
    await expect(notice.locator("..")).toBeFocused();
    await expect(page.getByRole("status").filter({ hasText: "The 10 seconds to undo this import have passed" })).toBeVisible();
  });

  test(`Undo success passes automated accessibility in ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await completeInBrowser(page);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "1 new person archived" })).toBeVisible();
    await applyRenderedTheme(page, theme);
    const result = await new AxeBuilder({ page }).include(".import-wizard").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(result.violations).toEqual([]);
  });
}
