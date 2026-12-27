import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const database = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/unknown");
test.skip(!["localhost", "127.0.0.1"].includes(database.hostname) || !database.pathname.startsWith("/jitm_design_"), "Disposable fixtures only");
test.use({ screenshot: "off", video: "off", trace: "off", serviceWorkers: "block", actionTimeout: 15_000 });
test.setTimeout(120_000);
let userId: string, workspaceId: string;

test.beforeEach(async ({ context }) => {
  userId = (await prisma.user.create({ data: { name: "Casey Example", email: `companies-${randomUUID()}@example.test`, emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, name: "Companies fixture", slug: randomUUID(), members: { create: { userId, role: "OWNER" } }, profile: { create: { onboardingDone: true, company: "Example Repairs", smsSignature: "Casey", emailSignature: "Casey" } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  const token = randomUUID();
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
  await context.addCookies([{ name: "jitm_session", value: token, url: process.env.PLAYWRIGHT_BASE_URL ?? process.env.APP_URL!, httpOnly: true, sameSite: "Lax" }]);
  await prisma.contact.createMany({ data: [
    { workspaceId, displayName: "Sam Rivera", company: "Harbor Property Group" },
    { workspaceId, displayName: "Sam Rivera", company: "Cedar Lane" },
    { workspaceId, displayName: "John Chen", company: "Harbor Property Group" },
    { workspaceId, displayName: "Alex Davis" },
    { workspaceId, displayName: "Bell Design", company: "Bell Design" }
  ] });
});
test.afterEach(async () => {
  await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  await prisma.user.deleteMany({ where: { id: userId } });
});

test("keep the person first when sorting and searching by company", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", message => { if (message.type() === "error" && /hydrat/i.test(message.text())) warnings.push(message.text()); });
  await page.goto("/contacts");
  const rows = page.locator(".contact-list .contact-open");
  await expect(rows).toHaveCount(5);
  await expect(rows.filter({ hasText: "Bell Design" })).toHaveText("Bell Design");
  await expect(rows.filter({ hasText: "Alex Davis" })).toHaveText("Alex Davis");
  const cedar = rows.filter({ hasText: "Cedar Lane" });
  await expect(cedar).toHaveText(/Sam Rivera\s*Cedar Lane/);
  await expect(cedar.locator(".contact-company")).toHaveText("Cedar Lane");
  await page.getByRole("combobox", { name: "Sort contacts" }).selectOption("company");
  await expect(page).toHaveURL(/sort=company/);
  await expect(rows).toHaveText(["Bell Design", /Sam Rivera\s*Cedar Lane/, /John Chen\s*Harbor Property Group/, /Sam Rivera\s*Harbor Property Group/, "Alex Davis"]);
  await expect(cedar.locator(".contact-company")).toHaveText("Cedar Lane");
  const search = page.getByRole("searchbox", { name: "Search contacts" });
  await search.fill("hArBor");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toHaveText(/John Chen\s*Harbor Property Group/);
  await expect(rows.locator(".contact-company")).toHaveText(["Harbor Property Group", "Harbor Property Group"]);
  await rows.filter({ hasText: "Sam Rivera" }).click();
  await expect(page.locator(".profile-identity .contact-company")).toHaveText("Harbor Property Group");
  await expect(page.locator(".profile-identity")).toContainText("Sam Rivera");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(warnings).toEqual([]);
});

test("company lookup in Journey, Calendar and Quick Add keeps the person explicit", async ({ page }) => {
  await page.goto("/journey?view=people&q=harbor");
  await expect(page.locator("a.route-row .contact-company")).toHaveText(["Harbor Property Group", "Harbor Property Group"]);
  await page.goto("/contacts/new");
  await expect(page.locator("input[name=company]")).toBeVisible();
  await page.goto("/calendar?new=1");
  const form = page.locator(".calendar-entry-form");
  await form.locator("select[name=kind]").selectOption("MEETING");
  await form.getByText("Contact, location and follow-up", { exact: true }).click();
  const contact = form.getByRole("combobox", { name: /Contact/ });
  await contact.fill("Harbor");
  await expect(form.getByRole("option", { name: /Harbor/ })).toHaveCount(2);
  await form.getByRole("option", { name: /Sam Rivera · Harbor/ }).click();
  await expect(contact).toHaveValue("Sam Rivera · Harbor Property Group");
  const person = await prisma.contact.findFirstOrThrow({ where: { workspaceId, displayName: "Sam Rivera", company: "Harbor Property Group" } });
  await expect(form.locator("input[name=contactId]")).toHaveValue(person.id);
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Quick Add", exact: true }).first().click();
  const dialog = page.locator(".quick-add-dialog");
  await dialog.locator("#quick-add-capture").fill("Met Sam to discuss the estimate");
  await dialog.getByText("Review updates", { exact: true }).click();
  await dialog.getByLabel("Name or search for someone").fill("Sam Rivera");
  await expect(dialog.locator(".quick-capture-matches .contact-company")).toHaveCount(2);
  await dialog.locator(".quick-capture-match").filter({ hasText: "Cedar Lane" }).click();
  await expect(dialog.locator(".quick-capture-match .contact-company")).toHaveText("Cedar Lane");
});
