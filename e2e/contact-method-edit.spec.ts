import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

// A single email or phone shows its value in the form, and its label survives a save. Synthetic data only.
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off" });

test.describe("contact email and phone editing", () => {
  let userId: string, workspaceId: string, contactId: string;
  const token = randomUUID();
  const methods = () => prisma.contact.findUniqueOrThrow({ where: { id: contactId }, select: {
    emails: { select: { email: true, label: true, isPrimary: true }, orderBy: { email: "asc" } }, phones: { select: { phone: true, label: true, isPrimary: true } }
  } });
  test.beforeAll(async () => {
    const suffix = randomUUID();
    userId = (await prisma.user.create({ data: { email: `method-edit-${suffix}@example.test`, name: "Method edit fixture", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
    workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: suffix, name: "Method edit fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
    await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
    await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  });
  test.beforeEach(async ({ context, page }) => {
    await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
    await prisma.contact.deleteMany({ where: { workspaceId } });
    contactId = (await prisma.contact.create({ data: {
      workspaceId, firstName: "Robin", lastName: "Hale", displayName: "Robin Hale",
      emails: { create: { email: "robin@example.test", normalized: "robin@example.test", label: "Office", isPrimary: true } },
      phones: { create: { phone: "(555) 555-0142", normalized: "+15555550142", label: "Cell", isPrimary: true } }
    } })).id;
    await page.goto(`/contacts/${contactId}/edit`);
    await page.waitForFunction(() => { const form = document.querySelector("form.contact-editor, form"); return !!form && Object.keys(form).some(key => key.startsWith("__react")); });
  });
  test.afterAll(async () => {
    if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  });

  test("one email and one phone are visible, and saving keeps their labels", async ({ page }) => {
    await expect(page.getByLabel("Email 1", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Email 1", { exact: true })).toHaveValue("robin@example.test");
    await expect(page.getByLabel("Phone 1", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Phone 1", { exact: true })).toHaveValue("(555) 555-0142");
    await page.getByLabel("Last name").fill("Hale-Moss");
    await page.getByRole("button", { name: "Update contact", exact: true }).click();
    await page.waitForURL(new RegExp(`/contacts/${contactId}\\?updated=1`));
    expect(await methods()).toEqual({ emails: [{ email: "robin@example.test", label: "Office", isPrimary: true }], phones: [{ phone: "(555) 555-0142", label: "Cell", isPrimary: true }] });
  });

  test("a label can change, and a second email brings back the choice of a primary address", async ({ page }) => {
    await page.locator(".method-label summary", { hasText: "Cell" }).click();
    await page.getByLabel("Phone 1 label").fill("Mobile");
    await page.getByRole("button", { name: "+ Add email" }).click();
    await page.getByLabel("Email 2", { exact: true }).fill("robin.home@example.test");
    await page.getByLabel("Email 2 label").fill("Home");
    await page.getByRole("radio", { name: "Primary" }).nth(1).check();
    await expect(page.getByLabel("Email 1 label")).toHaveValue("Office");
    await page.getByRole("button", { name: "Update contact", exact: true }).click();
    await page.waitForURL(new RegExp(`/contacts/${contactId}\\?updated=1`));
    expect(await methods()).toEqual({
      emails: [{ email: "robin.home@example.test", label: "Home", isPrimary: true }, { email: "robin@example.test", label: "Office", isPrimary: false }],
      phones: [{ phone: "(555) 555-0142", label: "Mobile", isPrimary: true }]
    });
  });
});
