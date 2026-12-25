import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { createOneTimeFollowUp } from "../src/lib/one-time-follow-up";
import { applyRenderedTheme } from "./theme-fixture";

// JITM-08 §2.50: a contact's first name, last name and company each hold at most 120 characters, from one constant the
// form, the server and import share; a longer entry gets the inline field error (§2.37). Names saved before the cap stay
// readable and editable, and a long name wraps rather than push a page sideways (JITM-10 §2.4). Synthetic data only.
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off" });

const FITS = "A".repeat(120);
const OVER = "B".repeat(121);
// Names saved before the cap: unbroken words longer than any phone screen, and longer than 120 characters.
const LEGACY_FIRST = "Maximiliana".repeat(18);
const LEGACY_LAST = `Van ${"Wolfeschlegelstein".repeat(9)}`;
const LEGACY_COMPANY = `Fictional ${"Restoration".repeat(17)}`;

/** Every form submission the page sends from now on; a refused submit adds none. */
function posts(page: Page) {
  const sent: string[] = [];
  page.on("request", request => { if (request.method() === "POST" && (request.headers()["next-action"] || request.isNavigationRequest())) sent.push(request.url()); });
  return sent;
}

/** The field is marked invalid and described by its own visible message. */
async function expectFieldError(field: Locator, text: string) {
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  await expect(field.locator("xpath=..").locator(".inline-field-error").filter({ hasText: text })).toBeVisible();
}

test.describe("contact name length", () => {
  let userId: string, workspaceId: string, legacyId: string;
  const token = randomUUID();
  test.beforeAll(async () => {
    const suffix = randomUUID();
    userId = (await prisma.user.create({ data: { email: `name-length-${suffix}@example.test`, name: "Name length fixture", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
    workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: suffix, name: "Name length fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
    await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
    await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  });
  test.beforeEach(async ({ context }) => {
    await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
    // A person saved before the cap, with a follow-up due today so Today and Calendar show them too.
    await prisma.contact.deleteMany({ where: { workspaceId } });
    legacyId = (await prisma.contact.create({ data: {
      workspaceId, firstName: LEGACY_FIRST, lastName: LEGACY_LAST, company: LEGACY_COMPANY, displayName: `${LEGACY_FIRST} ${LEGACY_LAST}`,
      phones: { create: { phone: "(555) 555-0142", normalized: "+15555550142", label: "Mobile", isPrimary: true } }
    } })).id;
    await prisma.$transaction(tx => createOneTimeFollowUp(tx, {
      workspaceId, contactId: legacyId, actorUserId: userId, scheduledAt: new Date(Date.now() - 60_000), reason: "Check in about the estimate",
      channel: "PHONE_CALL", content: { subject: null, body: null, script: "Ask whether the estimate works for them." }, key: `e2e-name-length-${legacyId}`
    }));
  });
  test.afterAll(async () => {
    if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  });
  const ready = (page: Page) => expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");

  test("Add contact refuses a name over 120 characters beside its field, sends nothing, and saves 120 whole", async ({ page }) => {
    const sent = posts(page);
    await page.goto("/contacts/new"); await ready(page);
    const firstName = page.getByLabel("First name", { exact: true }), company = page.getByLabel("Company", { exact: true });
    const save = page.getByRole("button", { name: "Save contact", exact: true });
    // Company waits in More details; the check opens that section again if it is closed.
    const more = page.locator(".contact-more-details");
    await more.locator("> summary").click();
    // Typed or pasted, the whole entry stays in the field; nothing is cut short.
    await firstName.fill(OVER); await company.fill(OVER);
    await expect(firstName).toHaveValue(OVER);
    await more.locator("> summary").click();
    await save.click();
    await expect(more).toHaveJSProperty("open", true);
    await expectFieldError(firstName, "Shorten the first name to 120 characters or fewer.");
    await expectFieldError(company, "Shorten the company name to 120 characters or fewer.");
    await expect(firstName).toBeFocused();
    expect(sent).toEqual([]);
    // Fixing one field takes away only its message.
    await firstName.fill(FITS);
    await expect(firstName).not.toHaveAttribute("aria-invalid", "true");
    await expectFieldError(company, "Shorten the company name to 120 characters or fewer.");
    await company.fill(FITS);
    await Promise.all([page.waitForURL(/\/contacts\/[^/?]+\?created=1/), save.click()]);
    const created = await prisma.contact.findFirstOrThrow({ where: { workspaceId, id: { not: legacyId } }, select: { firstName: true, company: true } });
    expect(created).toEqual({ firstName: FITS, company: FITS });
  });

  test("editing a person saved before the cap keeps their long names whole, and a change to one must fit", async ({ page }) => {
    await page.goto(`/contacts/${legacyId}/edit`); await ready(page);
    const firstName = page.getByLabel("First name", { exact: true }), lastName = page.getByLabel("Last name optional"), company = page.getByLabel("Company optional");
    await expect(firstName).toHaveValue(LEGACY_FIRST);
    await expect(lastName).toHaveValue(LEGACY_LAST);
    await expect(company).toHaveValue(LEGACY_COMPANY);
    const update = page.getByRole("button", { name: "Update contact", exact: true });
    // A change to a long name has to fit the cap; nothing is sent until it does.
    const sent = posts(page);
    await lastName.fill(`${LEGACY_LAST}s`);
    await update.click();
    await expectFieldError(lastName, "Shorten the last name to 120 characters or fewer.");
    expect(sent).toEqual([]);
    // Left as saved, the long names do not block saving the person's other details.
    await lastName.fill(LEGACY_LAST);
    await page.getByLabel("Email 1", { exact: true }).fill("legacy-name@example.test");
    await Promise.all([page.waitForURL(new RegExp(`/contacts/${legacyId}\\?updated=1`)), update.click()]);
    const saved = await prisma.contact.findUniqueOrThrow({ where: { id: legacyId }, select: { firstName: true, lastName: true, company: true, emails: { select: { email: true } } } });
    expect(saved).toEqual({ firstName: LEGACY_FIRST, lastName: LEGACY_LAST, company: LEGACY_COMPANY, emails: [{ email: "legacy-name@example.test" }] });
  });

  test("a file row with a name over 120 characters is reported in the review, wrapped, and never cut short", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "The 320px width is set explicitly.");
    const csv = ["First Name,Last Name,Company,Email", `${OVER},Lee,Fictional Plumbing,long-row@example.test`, `Dana,Lee,${FITS},fits-row@example.test`].join("\n");
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/contacts/import"); await ready(page);
    await page.locator('input[type="file"]').setInputFiles({ name: "long-names.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
    const card = page.locator(".import-dedupe-card.invalid").filter({ hasText: "Row 2" });
    await expect(card).toContainText("The first name is longer than 120 characters. Shorten it in the file, then import this row again.");
    await expect(card).toContainText("Will be reported as failed");
    await expect(page.locator(".import-dedupe-card.invalid")).toHaveCount(1);
    // The long name is shown whole and wraps inside its card, as do the names in the preview; a long column sample ends
    // in an ellipsis without pushing its field choice off the screen.
    const heading = card.getByRole("heading", { level: 3 });
    await expect(heading).toHaveText(`${OVER} Lee`);
    await page.locator("details", { hasText: "Preview mapped contacts" }).locator("summary").click();
    const fits = await page.evaluate(() => [
      ...document.querySelectorAll(".import-dedupe-card h3, .import-stage details > .card :is(strong, p)"),
      ...document.querySelectorAll(".import-mapping-row select")
    ].filter(element => element.getBoundingClientRect().width > 0).map(element => {
      const box = element.getBoundingClientRect();
      return box.right <= window.innerWidth + 1 && element.scrollWidth <= element.clientWidth + 1;
    }));
    expect(fits.length).toBeGreaterThan(2);
    expect(fits.every(Boolean)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await prisma.contact.count({ where: { workspaceId, id: { not: legacyId } } })).toBe(0);
  });

  test("long names wrap on each page that shows them, without pushing it sideways at 320px in either theme", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Both themes and the 320px width are set explicitly.");
    const pages: Array<[string, string]> = [
      ["/contacts", ".contact-row"],
      [`/contacts/${legacyId}`, "h1"],
      [`/contacts/${legacyId}/edit`, "h1"],
      ["/jumps", "main"],
      // The day folds its follow-ups under one count; opening it lists the names.
      ["/calendar?filter=followups", "main"],
      [`/calendar?contact=${legacyId}`, "main"]
    ];
    for (const [path, holder] of pages) {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.goto(path); await ready(page);
      for (const colorScheme of ["light", "dark"] as const) {
        await applyRenderedTheme(page, colorScheme, { width: 320, height: 720 });
        const shown = page.locator(holder).filter({ hasText: LEGACY_FIRST.slice(0, 40) }).first();
        await expect(shown, `${path} shows the long name`).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} ${colorScheme} page width`).toBeLessThanOrEqual(320);
        // Readable: every element holding part of the name ends inside the screen.
        const outside = await page.evaluate(prefix => [...document.querySelectorAll("body *")].filter(element => {
          if (!(element instanceof HTMLElement) || element.closest("input, textarea, select")) return false;
          const own = [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.includes(prefix));
          if (!own) return false;
          const box = element.getBoundingClientRect();
          return box.width > 0 && (box.right > window.innerWidth + 1 || element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).overflowX === "visible");
        }).map(element => `${element.tagName.toLowerCase()}.${[...element.classList].join(".")}`), LEGACY_FIRST.slice(0, 22));
        expect(outside, `${path} ${colorScheme}: name text outside the screen`).toEqual([]);
      }
    }
  });
});
