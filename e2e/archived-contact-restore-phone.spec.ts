import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

// On a phone, each row of Archived contacts keeps its Restore action as a 44px target (JITM-10 §2.1), and Restore
// still asks first (JITM-08 §2.7). Contacts list rows keep their own phone layout: the row opens the person, and it
// shows no row buttons.
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 }, screenshot: "off", video: "off", trace: "off" });
test.setTimeout(120_000);

// The phone and both ends of the tablet range below the rail, where the Contacts list hides its row buttons too.
const widths = [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 900, height: 1024 }];

const token = randomUUID();
const archivedName = "Rowan Ellery";
const keptName = "Sasha Brandt";
let userId: string, workspaceId: string, archivedId: string, keptId: string;

test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `archived-restore-${suffix}@example.com`, name: "Archived restore owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `archived-restore-${suffix}`, name: "Archived restore fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  // A long email with no break, which the row shows when there is no company, must wrap clear of Restore.
  const email = "rowan.ellery.landscaping.estimates@example.com";
  archivedId = (await prisma.contact.create({ data: { workspaceId, firstName: "Rowan", lastName: "Ellery", displayName: archivedName, emails: { create: { email, normalized: email, isPrimary: true } } } })).id;
  keptId = (await prisma.contact.create({ data: { workspaceId, firstName: "Sasha", lastName: "Brandt", displayName: keptName } })).id;
});

test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

test.beforeEach(async ({ context }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "The phone layout runs once, in the phone project.");
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 60_000 });
}

test("a phone owner restores an archived contact from Archived contacts", async ({ page }) => {
  // Archive from the person's own menu, as an owner does on a phone.
  await open(page, `/contacts/${archivedId}`);
  await page.getByRole("button", { name: `More options for ${archivedName}`, exact: true }).tap();
  await Promise.all([
    page.waitForURL(/\/contacts\?.*archived=1/),
    page.getByRole("dialog", { name: archivedName, exact: true }).getByRole("button", { name: "Archive contact", exact: true }).tap()
  ]);
  await expect.poll(async () => (await prisma.contact.findUniqueOrThrow({ where: { id: archivedId } })).archivedAt).not.toBeNull();

  // Archived contacts is one of the Contact tools.
  await page.getByRole("button", { name: "More contact tools", exact: true }).tap();
  await Promise.all([
    page.waitForURL(/\/contacts\/archived$/),
    page.getByRole("dialog", { name: "Contact tools", exact: true }).getByRole("link", { name: "Archived contacts", exact: true }).tap()
  ]);
  await expect(page.getByRole("heading", { level: 1, name: "Archived Contacts", exact: true })).toBeVisible();

  const row = page.locator(".contact-row").filter({ has: page.getByRole("heading", { name: archivedName, exact: true }) });
  await expect(row).toHaveCount(1);
  const restore = row.getByRole("button", { name: "Restore…", exact: true });
  const details = row.locator(".contact-main > div").last();
  // A whole 44px target, inside its row and the screen, clear of the person's details (JITM-10 §2.1).
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await expect(restore, `Restore at ${viewport.width}px`).toBeVisible();
    const [rowBox, restoreBox] = await Promise.all([row.boundingBox(), restore.boundingBox()]);
    expect(rowBox).not.toBeNull();
    expect(restoreBox).not.toBeNull();
    // The right edge of the details' text as drawn, overflow included.
    const detailsRight = await details.evaluate((element) => { const range = document.createRange(); range.selectNodeContents(element); return range.getBoundingClientRect().right; });
    expect(detailsRight, `Details clear of Restore at ${viewport.width}px`).toBeLessThanOrEqual(restoreBox!.x + 1);
    expect(restoreBox!.height, `Restore height at ${viewport.width}px`).toBeGreaterThanOrEqual(44);
    expect(restoreBox!.width, `Restore width at ${viewport.width}px`).toBeGreaterThanOrEqual(44);
    expect(restoreBox!.x).toBeGreaterThanOrEqual(rowBox!.x - 1);
    expect(restoreBox!.x + restoreBox!.width).toBeLessThanOrEqual(Math.min(rowBox!.x + rowBox!.width, viewport.width) + 1);
    expect(restoreBox!.y).toBeGreaterThanOrEqual(rowBox!.y - 1);
    expect(restoreBox!.y + restoreBox!.height).toBeLessThanOrEqual(rowBox!.y + rowBox!.height + 1);
  }

  // Restore asks first, naming the person, with Cancel focused (JITM-08 §2.7).
  await page.setViewportSize({ width: 390, height: 844 });
  await restore.tap();
  const confirmation = page.getByRole("dialog", { name: `Restore ${archivedName}?`, exact: true });
  await expect(confirmation.getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
  await Promise.all([
    page.waitForURL(/\/contacts\/archived\?restored=1$/),
    confirmation.getByRole("button", { name: "Restore contact", exact: true }).tap()
  ]);
  await expect(page.getByText("Contact restored.", { exact: true })).toBeVisible();
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: archivedId } })).archivedAt).toBeNull();
  await expect(page.getByRole("heading", { name: archivedName, exact: true })).toHaveCount(0);
});

test("Contacts list rows keep their phone layout: the row opens the person and shows no row buttons", async ({ page }) => {
  // "Log what happened" gives each Contacts list row an Add note button. Below the rail the Contacts list keeps that
  // row button hidden, as it did before Archived contacts showed Restore.
  await open(page, "/contacts?intent=log-note");
  const row = page.locator(".contact-row").filter({ has: page.getByRole("heading", { name: keptName, exact: true }) });
  await expect(row).toHaveCount(1);
  await expect(row.locator(".table-actions > .button")).toHaveText("Add note");
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await expect(row.getByRole("link", { name: keptName, exact: true }), `Name link at ${viewport.width}px`).toBeVisible();
    await expect(row.getByRole("link", { name: keptName, exact: true })).toHaveAttribute("href", `/contacts/${keptId}`);
    await expect(row.locator(".table-actions > .button"), `Add note at ${viewport.width}px`).toBeHidden();
    await expect(row.locator(".button").filter({ visible: true }), `Row buttons at ${viewport.width}px`).toHaveCount(0);
    await expect(row.getByRole("button").filter({ visible: true })).toHaveCount(0);
  }
});
