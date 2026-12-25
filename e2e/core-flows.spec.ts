import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ACCOUNT_DELETION_PHRASE } from "../src/lib/account-deletion-policy";
import { generateTotpCode } from "../src/lib/totp";
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma";
import { setupStep } from "./setup-steps";
import { formatDateTime } from "../src/lib/format";
import { logicalDateInTimezone, logicalDateKey } from "../src/lib/jump-schedule";
import { dateInputInTimezone } from "../src/lib/date-input";
import { createPendingJumpFixture, removePendingJumpFixture } from "./pending-jump-fixture";

const userEmail = process.env.E2E_USER_EMAIL ?? "demo@jumpinthemix.local";
const userPassword = process.env.E2E_USER_PASSWORD ?? "JumpInTheMix123!";
const adminEmail = process.env.E2E_ADMIN_EMAIL ?? "admin-e2e@jumpinthemix.local";
const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? "AdminJumpInTheMix123!";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await Promise.all([
    page.waitForURL(/\/(jumps|onboarding)(\?|$)/),
    page.getByRole("button", { name: "Sign in" }).click()
  ]);
}

test("single user can complete the primary discovery and support journey", async ({ page }, testInfo) => {
  const pendingJumpId = await createPendingJumpFixture(`Discovery journey ${testInfo.project.name}`);
  try {
  await signIn(page, userEmail, userPassword);

  await page.goto("/jumps");
  await expect(page.getByRole("heading", { name: "Today", exact: true }).first()).toBeVisible();
  await expect(page.locator(`[data-jump-workflow="${pendingJumpId}"]:visible`)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Filter/ })).toBeVisible();
  // The range links became the "Next 7 days" queue group and the Dates filter.
  await expect(page.locator(".today-queue-group summary").filter({ hasText: /Next 7 days|Upcoming/ })).toBeVisible();

  await page.goto("/contacts");
  await expect(page.getByRole("heading", { name: "Contacts", exact: true })).toBeVisible();
  await page.getByLabel("More contact tools").click();
  const contactTools = page.getByRole("dialog", { name: "Contact tools" });
  await expect(contactTools.getByRole("heading", { name: "Tags" })).toBeVisible();
  await expect(contactTools.getByRole("link", { name: "Import contacts" })).toBeVisible();
  await expect(contactTools.getByText(/Google Contacts/)).toHaveCount(0);
  await page.getByLabel("Close Contact tools").click();
  await expect(contactTools).toBeHidden();
  await page.getByRole("button", { name: /^Filter/ }).click();
  const contactFilters = page.getByRole("dialog", { name: "Filter contacts" });
  await expect(contactFilters.getByLabel("Tag")).toBeVisible();
  await page.getByLabel("Close Filter contacts").click();
  await page.getByRole("link", { name: "Add contact", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add a contact" })).toBeVisible();

  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "Mixes", exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search ready-made Mixes" }).fill("Estimate sent");
  await page.getByRole("button", { name: "Search ready-made Mixes", exact: true }).click();
  await expect(page.locator(".mix-library-row").filter({ hasText: "Estimate sent: gentle follow-up" })).toBeVisible();
  await page.getByRole("button", { name: "More Mix tools", exact: true }).click();
  const mixTools = page.getByRole("dialog", { name: "Mix tools", exact: true });
  await expect(mixTools.getByRole("link", { name: "Create your own" })).toHaveAttribute("href", "/mixes/new?custom=1");
  await mixTools.getByRole("button", { name: "Close Mix tools", exact: true }).click();

  await page.goto("/mixes/new?custom=1");
  await expect(page.getByRole("heading", { name: "Create a Mix" })).toBeVisible();
  await expect(page.getByLabel("Mix name")).toBeVisible();

  const ticketTitle = `E2E browser support ticket ${testInfo.project.name}`;
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Contact support", exact: true }).click();
  const supportForm = page.locator("#contact-support form");
  if (testInfo.project.name === "mobile-chromium") {
    await expect(supportForm.getByRole("button", { name: "Send request" })).toBeVisible();
    return;
  }
  await supportForm.getByLabel("Topic").selectOption("GENERAL");
  await supportForm.getByLabel("Short title").fill(ticketTitle);
  await supportForm.getByLabel("What happened?").fill("Browser coverage is verifying that a private support conversation can be submitted and opened.");
  await Promise.all([
    page.waitForURL(/\/account\/tickets\//),
    supportForm.getByRole("button", { name: "Send request" }).click()
  ]);
  await expect(page.getByRole("heading", { name: ticketTitle })).toBeVisible();
  } finally {
    await removePendingJumpFixture(pendingJumpId);
  }
});

test("supported mobile browsers can Quick Add a selected device Contact", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "The progressive Contact Picker path is exercised once in the mobile project.");

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "contacts", {
      configurable: true,
      value: {
        getProperties: async () => ["name", "email", "tel", "address"],
        select: async () => [{
          name: ["E2E Device Contact"],
          email: ["e2e-device-contact@jumpinthemix.local"],
          tel: ["+1 (555) 019-9999"],
          address: [{
            addressLine: ["100 Device Lane"],
            city: "Los Angeles",
            region: "CA",
            postalCode: "90001",
            country: "US"
          }]
        }]
      }
    });
  });

  await signIn(page, userEmail, userPassword);
  await page.goto("/contacts");
  await expect(page.getByRole("heading", { name: "Contacts", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "More contact tools" }).click();
  const tools = page.getByRole("dialog", { name: "Contact tools" });
  await tools.getByRole("button", { name: /Add from phone contacts/ }).click();
  await expect(tools.getByText(/\d+ added · \d+ merged/)).toBeVisible();
});

test.describe("onboarding in the device timezone", () => {
  // New accounts start in UTC; the browser reports Denver and onboarding must adopt it on its own.
  test.use({ timezoneId: "America/Denver" });

test("new customer reaches a prepared first Jump through onboarding", async ({ page }) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const userId = `e2e-onboarding-user-${suffix}`;
  const workspaceId = `e2e-onboarding-workspace-${suffix}`;
  const email = `e2e-onboarding-${suffix}@jumpinthemix.local`;
  const password = "OnboardingTest123!";
  await prisma.user.create({
    data: {
      id: userId,
      email,
      name: "Onboarding Browser Test",
      passwordHash: await bcrypt.hash(password, 4),
      emailVerifiedAt: new Date(),
      ownedWorkspaces: {
        create: {
          id: workspaceId,
          name: "Onboarding Browser Workspace",
          slug: `e2e-onboarding-${suffix}`,
          members: { create: { userId, role: "OWNER" } },
          profile: { create: { onboardingDone: false } }
        }
      }
    }
  });

  await signIn(page, email, password);
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByRole("heading", { name: "Set up your first follow-up" })).toBeVisible();
  // One person and one follow-up is the start (JITM-09 §2.20, D73), one step at a time (D132).
  await page.getByLabel("Name", { exact: true }).fill("Jordan First Win");
  await page.getByRole("textbox", { name: "Email optional" }).fill("jordan-first-win@example.com");
  await page.getByLabel("Mobile phone").fill("+1 (555) 010-0123");
  // The hidden Mega-Mix setup has its own business name field.
  await setupStep(page, "Your business");
  await page.getByRole("textbox", { name: "Business name optional" }).fill("Browser Test Plumbing");
  await setupStep(page, "The follow-up");
  // Onboarding takes a private note about the conversation as well as its reason.
  await page.getByRole("button", { name: "Add a private note" }).click();
  await page.getByLabel("What should you remember?").fill("Follow up about an estimate");
  // Detected from the device, with no manual pick: the visible picker and its hidden field both say Denver.
  await expect(page.locator(".timezone-current:visible strong")).toHaveText("Denver");
  await expect(page.locator("#timezone")).toHaveValue("America/Denver");
  // Exact, so only the date's own label matches.
  const followUpInput = page.getByLabel("Follow up on", { exact: true });
  // The default date is today in Denver, not the UTC day.
  await expect(followUpInput).toHaveValue(dateInputInTimezone(new Date(), "America/Denver"));
  const followUpDate = dateInputInTimezone(new Date(Date.now() + 3 * 86_400_000), "America/Denver");
  await followUpInput.fill(followUpDate);
  // The follow-up starts from below its preview (D73).
  await Promise.all([
    page.waitForURL(/\/jumps\?.*welcome=1/),
    page.getByRole("button", { name: "Start Jordan’s follow-up" }).click()
  ]);
  // The result first: the plan this person now has, with one next step (JITM-08 §2.51).
  const plan = page.getByRole("region", { name: "Jordan’s plan is ready", exact: true });
  await expect(plan.getByRole("listitem").first()).toContainText("Text");
  await plan.getByRole("link", { name: "Review the text", exact: true }).click();
  const firstFollowUp = page.locator(".jump-task-card:visible").filter({ hasText: "Jordan First Win" }).first();
  await expect(firstFollowUp).toBeVisible();
  const preparedMessage = firstFollowUp.getByLabel("Your message");
  await expect(preparedMessage).toBeVisible();
  const renderedBody = await preparedMessage.inputValue();
  expect(renderedBody).not.toContain("{{");
  expect(renderedBody).not.toContain("  ");
  expect(renderedBody?.trim()).toMatch(/Onboarding Browser Test$/);
  expect(renderedBody).toContain("received the estimate from Browser Test Plumbing");
  expect(renderedBody).not.toContain("working the way you expected");
  await expect(firstFollowUp.getByRole("link", { name: "Open text for Jordan First Win" })).toHaveAttribute("href", /^sms:\+1.*body=/);
  const firstJump = await prisma.jump.findFirstOrThrow({ where: { workspaceId }, orderBy: { scheduledAt: "asc" } });
  // The welcome follow-up lands on the chosen Denver day and the account keeps the detected zone.
  expect(logicalDateKey(logicalDateInTimezone(firstJump.scheduledAt, "America/Denver"))).toBe(followUpDate);
  await expect(firstFollowUp).toContainText(formatDateTime(firstJump.scheduledAt, { timeZone: "America/Denver", locale: "en-US" }));
  await expect(prisma.userPreference.findUnique({ where: { userId } })).resolves.toMatchObject({ timezone: "America/Denver" });
  await expect(prisma.contactPhone.findFirst({ where: { contact: { workspaceId } } })).resolves.toMatchObject({ normalized: "+15550100123" });
  await expect(prisma.contact.count({ where: { workspaceId, displayName: "Jordan First Win" } })).resolves.toBe(1);
  await expect(prisma.jump.count({ where: { workspaceId, contact: { displayName: "Jordan First Win" } } })).resolves.toBeGreaterThan(0);
});
});

test("account deletion reveal sends no request and Cancel clears credentials and errors", async ({ page }) => {
  await signIn(page, userEmail, userPassword);
  await page.goto("/account?section=privacy");
  const dangerZone = page.getByRole("region", { name: "Permanently delete account" });
  const reveal = dangerZone.getByRole("button", { name: "Delete account", exact: true });
  const password = dangerZone.getByLabel("Current password");
  const phrase = dangerZone.getByLabel(`Type ${ACCOUNT_DELETION_PHRASE}`, { exact: true });
  const cancel = dangerZone.getByRole("button", { name: "Cancel", exact: true });
  const submit = dangerZone.getByRole("button", { name: "Permanently delete account", exact: true });
  await expect(password).toHaveCount(0);
  await expect(phrase).toHaveCount(0);
  await reveal.scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  const requests: string[] = [];
  page.on("request", request => requests.push(`${request.method()} ${request.url()}`));
  await reveal.focus();
  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  await expect(reveal).toHaveAttribute("aria-expanded", "true");
  await page.waitForLoadState("networkidle");
  expect(requests).toEqual([]);

  // Either missing field prevents submission, even if the other is correct.
  await phrase.fill(ACCOUNT_DELETION_PHRASE);
  await submit.click();
  await expect(password).toBeFocused();
  expect(await password.evaluate(input => (input as HTMLInputElement).validity.valueMissing)).toBe(true);
  await password.fill(userPassword);
  await phrase.fill("");
  await submit.click();
  expect(await phrase.evaluate(input => (input as HTMLInputElement).validity.valueMissing)).toBe(true);
  expect(requests).toEqual([]);

  await phrase.fill(ACCOUNT_DELETION_PHRASE);
  await cancel.click();
  await expect(reveal).toBeFocused();
  await expect(reveal).toHaveAttribute("aria-expanded", "false");
  await expect(password).toHaveCount(0);
  await expect(phrase).toHaveCount(0);
  await reveal.click();
  await expect(password).toHaveValue("");
  await expect(phrase).toHaveValue("");
  expect(requests).toEqual([]);

  // A rejected server action must not survive Cancel and a fresh reveal either.
  await password.fill("wrong-password");
  await phrase.fill(ACCOUNT_DELETION_PHRASE);
  await submit.click();
  await expect(dangerZone.getByRole("alert")).toContainText("current password is incorrect");
  await cancel.click();
  await reveal.click();
  await expect(password).toHaveValue("");
  await expect(phrase).toHaveValue("");
  await expect(dangerZone.getByRole("alert")).toHaveCount(0);
});

test("account export labels explain formats and preserve preparing, error and download feedback", async ({ page }) => {
  await signIn(page, userEmail, userPassword);
  await page.goto("/account?section=privacy");
  const spreadsheet = page.getByRole("button", { name: "Spreadsheet files", exact: true });
  const json = page.getByRole("button", { name: "JSON backup", exact: true });
  await expect(spreadsheet).toHaveAccessibleDescription(/ZIP of CSV files/);
  await expect(json).toHaveAccessibleDescription(/account records, Mixes, and settings/);
  let releaseExport!: () => void;
  const pendingExport = new Promise<void>(resolve => { releaseExport = resolve; });
  await page.route("**/api/account/export?format=csv", async route => {
    await pendingExport;
    await route.fulfill({ status: 429, contentType: "application/json", body: JSON.stringify({ error: "Synthetic export limit. Try again later." }) });
  });
  try {
    await spreadsheet.click();
    await expect(page.getByRole("status").filter({ hasText: "Preparing your export…" })).toBeVisible();
    await expect(spreadsheet).toBeDisabled();
    await expect(json).toBeDisabled();
  } finally { releaseExport(); }
  await expect(page.locator(".account-page").getByRole("alert")).toHaveText("Synthetic export limit. Try again later.");
  await expect(spreadsheet).toBeEnabled();
  await expect(json).toBeEnabled();
  await page.route("**/api/account/export", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ synthetic: true }) }));
  const download = page.waitForEvent("download");
  await json.click();
  expect((await download).suggestedFilename()).toBe("jump-in-the-mix-export.json");
  await expect(page.getByRole("status").filter({ hasText: "Export prepared and passed to your browser" })).toBeVisible();
  await expect(page.locator(".account-page").getByRole("alert")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`account data controls remain accessible in ${theme} at narrow and wide sizes`, async ({ page }, testInfo) => {
    await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
    await signIn(page, userEmail, userPassword);
    await page.goto("/account?section=privacy");
    const widths = testInfo.project.name === "mobile-chromium" ? [320, 390] : [834, 1194, 1920];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const textSize = await page.addStyleTag({ content: `html { font-size: ${width === 320 ? 200 : 100}% !important; }` });
      const reveal = page.getByRole("button", { name: "Delete account", exact: true });
      await reveal.click();
      const cancel = page.getByRole("button", { name: "Cancel", exact: true });
      await expect(cancel).toBeFocused();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      for (const button of [cancel, page.getByRole("button", { name: "Permanently delete account", exact: true }), page.getByRole("button", { name: "Spreadsheet files", exact: true }), page.getByRole("button", { name: "JSON backup", exact: true })]) {
        const box = await button.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        expect(box?.width).toBeGreaterThanOrEqual(44);
      }
      const results = await new AxeBuilder({ page }).include(".account-page").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations).toEqual([]);
      if (process.env.ACCOUNT_UI_CAPTURE_DIR) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${process.env.ACCOUNT_UI_CAPTURE_DIR}/account-${theme}-${width}.png`, fullPage: true });
        await cancel.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.ACCOUNT_UI_CAPTURE_DIR}/account-controls-${theme}-${width}.png` });
      }
      await cancel.click();
      await textSize.evaluate(element => element.parentNode?.removeChild(element));
    }
  });
}

test("personal account holder must reauthenticate and explicitly confirm permanent deletion", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The destructive stateful journey runs once.");
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const userId = `e2e-delete-user-${suffix}`;
  const workspaceId = `e2e-delete-workspace-${suffix}`;
  const email = `e2e-delete-${suffix}@jumpinthemix.local`;
  const password = "DeleteAccountTest123!";
  await prisma.user.create({
    data: {
      id: userId,
      email,
      name: "Deletion Browser Test",
      passwordHash: await bcrypt.hash(password, 4),
      emailVerifiedAt: new Date(),
      ownedWorkspaces: {
        create: {
          id: workspaceId,
          name: "Deletion Browser Workspace",
          slug: `e2e-delete-${suffix}`,
          members: { create: { userId, role: "OWNER" } },
          profile: { create: { onboardingDone: true } },
          contacts: { create: { displayName: "Deletion Residue Contact" } },
          jobs: { create: { task: "generate-jumps", payload: {}, runAt: new Date(Date.now() + 60_000) } }
        }
      },
      sessions: {
        create: { tokenHash: `e2e-delete-extra-${suffix}`, expiresAt: new Date(Date.now() + 60_000) }
      }
    }
  });

  await signIn(page, email, password);
  await page.goto("/account?section=privacy");
  const dangerZone = page.getByRole("region", { name: "Permanently delete account" });
  await expect(dangerZone.getByRole("heading", { name: "Permanently delete account" })).toBeVisible();
  await dangerZone.getByRole("button", { name: "Delete account", exact: true }).click();

  await dangerZone.getByLabel("Current password").fill("wrong-password");
  await dangerZone.getByLabel(/Type DELETE MY ACCOUNT/).fill("DELETE MY ACCOUNT");
  await dangerZone.getByRole("button", { name: "Permanently delete account" }).click();
  await expect(dangerZone.getByRole("alert")).toContainText("current password is incorrect");

  await dangerZone.getByLabel("Current password").fill(password);
  await dangerZone.getByLabel(/Type DELETE MY ACCOUNT/).fill("delete my account");
  await dangerZone.getByRole("button", { name: "Permanently delete account" }).click();
  await expect(dangerZone.getByRole("alert")).toContainText("Type DELETE MY ACCOUNT exactly");

  await dangerZone.getByLabel("Current password").fill(password);
  await dangerZone.getByLabel(/Type DELETE MY ACCOUNT/).fill("DELETE MY ACCOUNT");
  await Promise.all([
    page.waitForURL(/\/account\/deleted$/),
    dangerZone.getByRole("button", { name: "Permanently delete account" }).click()
  ]);
  await expect(page.getByRole("heading", { name: "Your Jump in the Mix account has been deleted." })).toBeVisible();
  await expect(prisma.user.findUnique({ where: { id: userId } })).resolves.toBeNull();
  await expect(prisma.session.count({ where: { userId } })).resolves.toBe(0);
  await expect(prisma.workspace.count({ where: { id: workspaceId } })).resolves.toBe(0);
  await expect(prisma.contact.count({ where: { workspaceId } })).resolves.toBe(0);
  await expect(prisma.job.count({ where: { workspaceId } })).resolves.toBe(0);
});

test.describe("stateful administrator security journey", () => {
  test.describe.configure({ retries: 0 });

  test("platform administrator must enroll and re-verify MFA before using Admin", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop-chromium", "Administrator enrollment runs once against the shared seeded account.");

    const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail }, select: { id: true } });
    await prisma.$transaction([
      prisma.adminMfaSession.deleteMany({ where: { userId: adminUser.id } }),
      prisma.adminMfaCredential.deleteMany({ where: { userId: adminUser.id } }),
      prisma.session.deleteMany({ where: { userId: adminUser.id } })
    ]);
    await page.context().clearCookies();

    await signIn(page, adminEmail, adminPassword);
    await page.goto("/admin");
    await page.waitForURL(/\/account\/admin-mfa/);
    await expect(page.getByRole("heading", { name: "Secure administrator access" })).toBeVisible();

    const secret = (await page.getByTestId("mfa-secret").textContent())?.trim();
    expect(secret).toBeTruthy();
    await page.getByLabel("Current password").fill(adminPassword);
    await page.getByLabel("Authenticator code").fill(generateTotpCode(secret!));
    await page.getByRole("button", { name: "Enable administrator MFA" }).click();

    const recoveryCodes = page.getByTestId("mfa-recovery-code");
    await expect(recoveryCodes).toHaveCount(10);
    const firstRecoveryCode = (await recoveryCodes.first().textContent())?.trim();
    expect(firstRecoveryCode).toBeTruthy();

    await page.getByRole("checkbox", { name: "I stored my one-time recovery codes securely." }).check();
    await page.getByRole("button", { name: "Continue to Admin" }).click();
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, adminEmail, adminPassword);
    await page.goto("/admin");
    await page.waitForURL(/\/account\/admin-mfa/);
    await expect(page.getByRole("heading", { name: "Administrator verification" })).toBeVisible();
    await page.getByLabel("Verification code").fill(firstRecoveryCode!);
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await page.waitForURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    await page.getByRole("link", { name: "Support", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Support", level: 1, exact: true })).toBeVisible();

    const customer = await prisma.user.findUniqueOrThrow({ where: { email: userEmail } });
    const handler = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } });
    const membership = await prisma.workspaceMember.findFirstOrThrow({ where: { userId: customer.id } });
    const ticket = await prisma.supportTicket.create({ data: { reference: `CORE-${Date.now()}`, title: "Investigate follow-up queue", category: "JUMPS", workspaceId: membership.workspaceId, requesterUserId: customer.id, assignedToUserId: handler.id } });
    await page.goto(`/admin/support/${ticket.id}`);
    await page.getByText("Customer support view", { exact: true }).click();
    await page.getByRole("textbox", { name: "Support reason", exact: true }).fill("E2E verification of the centrally enforced view-only mutation boundary.");
    await page.getByRole("button", { name: "Start view-only session" }).click();
    await expect(page.locator(".impersonation-banner")).toContainText("view-only");

    const blockedMutation = await page.evaluate(async () => {
      const response = await fetch("/api/contacts/quick-add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: "e2e-impersonation-write", contacts: [] })
      });
      return { status: response.status, body: await response.text() };
    });
    expect(blockedMutation.status).toBe(403);
    expect(blockedMutation.body).toContain("view-only");

    // Like the settings pages, the calendar can be read but offers no save during the view.
    await page.goto("/calendar?new=1#schedule-event");
    await expect(page.getByText("The calendar can be read but not changed.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save event" })).toBeDisabled();
    await page.goto("/calendar?settings=1");
    await expect(page.getByRole("button", { name: "Import availability", includeHidden: true })).toBeDisabled();

    await Promise.all([
      page.waitForURL(/\/admin\/support\?impersonationEnded=1/),
      page.getByRole("button", { name: "End view-only session" }).first().click()
    ]);
    await expect(page.getByText("The view-only support session has ended.")).toBeVisible();
    await prisma.supportTicket.delete({ where: { id: ticket.id } });
  });
});
