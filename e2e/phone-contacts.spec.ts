import AxeBuilder from "@axe-core/playwright";
import { createHash, randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const userEmail = process.env.E2E_USER_EMAIL ?? "demo@jumpinthemix.local";
const userPassword = process.env.E2E_USER_PASSWORD ?? "JumpInTheMix123!";
const iphoneUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(userEmail);
  await page.getByLabel("Password", { exact: true }).fill(userPassword);
  await Promise.all([
    page.waitForURL(/\/(jumps|onboarding)(\?|$)/),
    page.getByRole("button", { name: "Sign in" }).click()
  ]);
}

// The app's service worker re-requests pages without the emulated phone's user agent; real phones send their own.
test.use({ serviceWorkers: "block" });

const card = (name: string, email: string) => ["BEGIN:VCARD", "VERSION:3.0", `FN:${name}`, `EMAIL;type=INTERNET:${email}`, "END:VCARD"].join("\r\n");

test.describe("on Android", () => {
  test("Add a contact opens the phone's contact picker directly", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chromium", "The picker runs on the Android phone profile.");
    const email = `e2e-picker-${Date.now()}@jumpinthemix.local`;
    await page.addInitScript((address) => {
      Object.defineProperty(navigator, "contacts", {
        configurable: true,
        value: { getProperties: async () => ["name", "email", "tel", "address"], select: async () => [{ name: ["E2E Picker Person"], email: [address], tel: [], address: [] }] }
      });
    }, email);
    await signIn(page);
    try {
      await page.goto("/contacts/new");
      await page.getByRole("button", { name: /Add from phone contacts/ }).click();
      await expect(page.getByText("1 added · 0 merged")).toBeVisible();

      await page.goto("/contacts/from-phone");
      await expect(page.getByRole("heading", { level: 2, name: "Choose from your contacts", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /Add from phone contacts/ })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: /contact card/ })).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Tips for adding on iPhone" })).toHaveCount(0);
    } finally {
      await prisma.contact.deleteMany({ where: { emails: { some: { normalized: email } } } });
    }
  });
});

test.describe("on iPhone", () => {
  test.use({ userAgent: iphoneUserAgent });

  test("Add a contact leads to the iPhone steps, and the shortcut key adds a shared card", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile-chromium", "The iPhone steps run on the phone profile with an iPhone browser.");
    const email = `e2e-share-${Date.now()}@jumpinthemix.local`;
    await signIn(page);
    const owner = await prisma.user.findUniqueOrThrow({ where: { email: userEmail }, select: { id: true } });
    await prisma.contactShareKey.deleteMany({ where: { userId: owner.id } });
    try {
      await page.goto("/contacts/new");
      await page.getByRole("link", { name: /Add from iPhone contacts/ }).click();
      await expect(page).toHaveURL(/\/contacts\/from-phone$/);
      await expect(page.getByRole("heading", { level: 1, name: "Add from your phone" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Save a contact card", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: /Android|Choose from your contacts/ })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Import contacts" })).toHaveAttribute("href", "/contacts/import");

      // The tips open from the (!) row and spell out the hidden two-finger selection.
      await page.getByRole("button", { name: "Tips for adding on iPhone" }).click();
      const tips = page.getByRole("dialog", { name: "Tips for adding on iPhone" });
      await expect(tips.getByRole("heading", { name: "Several people" })).toBeVisible();
      await expect(tips.getByText("two fingers")).toBeVisible();
      await expect(tips.getByText("Save to Files").first()).toBeVisible();
      await expect(tips.getByText("Add to Jump in the Mix")).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(tips).toBeHidden();

      // The shortcut steps stay hidden until its link is set, except while the shortcut is being built.
      await page.goto("/contacts/from-phone?setup=shortcut");
      const shortcut = page.getByRole("region", { name: "Advanced: add with a Shortcut", exact: true });
      await expect(page.getByRole("heading", { level: 2, name: "Save a contact card", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Tips for adding on iPhone" }).click();
      await expect(page.getByRole("dialog", { name: "Tips for adding on iPhone" }).getByText("Add to Jump in the Mix").first()).toBeVisible();
      await page.keyboard.press("Escape");
      await shortcut.getByRole("button", { name: "Make my key" }).click();
      const keyField = shortcut.getByLabel("Key", { exact: true });
      await expect(keyField).toHaveValue(/^[A-Za-z0-9_-]{43}$/);
      await expect(keyField).toBeFocused();
      const key = await keyField.inputValue();

      const added = await page.request.post("/api/webhooks/phone-contacts", { headers: { "x-jitm-key": key, "content-type": "text/vcard" }, data: card("E2E Shared Person", email) });
      expect(added.status()).toBe(200);
      expect(await added.text()).toBe("Added E2E Shared Person to Jump in the Mix.");

      await page.reload();
      await expect(shortcut.getByText(/^Made .+, last used .+\.$/)).toBeVisible();
      await shortcut.getByRole("button", { name: "Make a new key" }).click();
      const confirm = page.getByRole("dialog", { name: "Make a new key?" });
      await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
      await confirm.getByRole("button", { name: "Make a new key" }).click();
      await expect(keyField).not.toHaveValue(key);
      const refused = await page.request.post("/api/webhooks/phone-contacts", { headers: { "x-jitm-key": key, "content-type": "text/vcard" }, data: card("E2E Shared Person", email) });
      expect(refused.status()).toBe(401);

      await shortcut.getByRole("button", { name: "Turn off the shortcut" }).click();
      await page.getByRole("dialog", { name: "Turn off the shortcut?" }).getByRole("button", { name: "Turn off" }).click();
      await expect(shortcut.getByRole("button", { name: "Make my key" })).toBeVisible();
      expect(await prisma.contactShareKey.count({ where: { userId: owner.id } })).toBe(0);
    } finally {
      await prisma.contactShareKey.deleteMany({ where: { userId: owner.id } });
      await prisma.contact.deleteMany({ where: { emails: { some: { normalized: email } } } });
    }
  });
});

test("computers see both phones' steps and no phone button on Add a contact", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Runs once, in the desktop layout.");
  await signIn(page);
  await page.goto("/contacts/new");
  await expect(page.getByRole("heading", { level: 1, name: "Add a contact" })).toBeVisible();
  await expect(page.getByText(/Add from (phone|iPhone) contacts/)).toHaveCount(0);
  await page.goto("/contacts/import");
  await page.getByRole("link", { name: "Adding people from your phone?" }).click();
  await expect(page).toHaveURL(/\/contacts\/from-phone$/);
  await expect(page.getByRole("heading", { level: 2, name: "On Android", exact: true })).toBeVisible();
  await expect(page.getByText("Open this page in Chrome on your Android phone to choose people from its contacts.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "On iPhone: save a contact card", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tips for adding on iPhone" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "On iPhone, advanced: add with a Shortcut", exact: true })).toHaveCount(0);
});

test("Add from your phone passes automated accessibility checks in both themes and works by keyboard", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Runs once, in the desktop layout.");
  await signIn(page);
  const owner = await prisma.user.findUniqueOrThrow({ where: { email: userEmail }, select: { id: true } });
  await prisma.contactShareKey.deleteMany({ where: { userId: owner.id } });
  try {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/contacts/from-phone?setup=shortcut");
      const make = page.getByRole("button", { name: /^Make (my|a new) key$/ });
      await make.focus();
      await page.keyboard.press("Enter");
      const confirm = page.getByRole("dialog", { name: "Make a new key?" });
      if (colorScheme === "dark") {
        await expect(confirm.getByRole("button", { name: "Cancel" })).toBeFocused();
        await page.keyboard.press("Tab");
        await page.keyboard.press("Enter");
      }
      await expect(page.getByLabel("Key", { exact: true })).toHaveValue(/^[A-Za-z0-9_-]{43}$/);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations, results.violations.map(violation => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
    }
  } finally {
    await prisma.contactShareKey.deleteMany({ where: { userId: owner.id } });
  }
});

test.describe("Contacts directory and History", () => {
  test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Disposable local database only");
  const token = randomUUID();
  let workspaceId: string, ownerId: string, contactId: string;
  const wording = "New project inquiry: decision recorded.";

  test.beforeAll(async () => {
    const owner = await prisma.user.create({ data: { email: `contacts-${token}@example.com`, name: "Sample owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } });
    ownerId = owner.id;
    const workspace = await prisma.workspace.create({ data: { ownerId, slug: `contacts-${token}`, name: "Sample workspace", members: { create: { userId: ownerId, role: "OWNER" } }, profile: { create: { onboardingDone: true } } } });
    workspaceId = workspace.id;
    await prisma.userPreference.create({ data: { userId: ownerId, timezone: "America/Los_Angeles" } });
    await prisma.session.create({ data: { userId: ownerId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
    for (const name of ["Alex Sample", "Blair Sample", "Casey Sample", "Drew Sample", "Ellis Sample"]) {
      const contact = await prisma.contact.create({ data: { workspaceId, displayName: name } });
      if (name === "Alex Sample") contactId = contact.id;
    }
    await prisma.contactActivity.createMany({ data: [
      ...Array.from({ length: 6 }, (_, index) => ({ workspaceId, contactId, kind: "CUSTOMER_NOTE" as const, summary: wording, occurredAt: new Date(`2026-12-04T${18 + index}:00:00Z`), metadata: { workflowInstanceId: "sample-workflow" } })),
      { workspaceId, contactId, kind: "CUSTOMER_NOTE", summary: wording, occurredAt: new Date("2026-12-04T17:00:00Z"), metadata: { conversation: false } },
      { workspaceId, contactId, kind: "CUSTOMER_NOTE", summary: wording, occurredAt: new Date("2026-12-04T16:00:00Z"), metadata: { unrecognized: true } }
    ] });
  });

  test.afterAll(async () => {
    if (workspaceId) await prisma.workspace.delete({ where: { id: workspaceId } });
    if (ownerId) await prisma.user.delete({ where: { id: ownerId } });
  });

  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: "jitm_session", value: token, url: baseURL! }]);
  });

  test("Contacts route shows skeleton rows while its data is loading", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Hold this disposable database's contact read until the route fallback paints.
    let release!: () => void;
    let locked!: () => void;
    const ready = new Promise<void>(resolve => { locked = resolve; });
    const hold = new Promise<void>(resolve => { release = resolve; });
    const transaction = prisma.$transaction(async tx => {
      await tx.$executeRaw`LOCK TABLE "Contact" IN ACCESS EXCLUSIVE MODE`;
      locked();
      await hold;
    }, { timeout: 30_000 });
    await ready;
    let navigation: Promise<unknown> | undefined;
    try {
      navigation = page.goto("/contacts", { waitUntil: "commit" });
      const loading = page.getByRole("status", { name: "Loading contacts", exact: true });
      await expect(loading).toBeVisible();
      await expect(loading.getByRole("heading", { name: "Loading Contacts", exact: true })).toBeVisible();
      await expect(loading.locator('[class*="row"]')).toHaveCount(6);
      if (process.env.CONTACTS_ARTIFACTS) await page.screenshot({ path: `${process.env.CONTACTS_ARTIFACTS}/loading-${testInfo.project.name}.png`, fullPage: true });
    } finally {
      release();
      await transaction;
      await navigation;
    }
    await expect(page.locator(".contact-select-row")).toHaveCount(5);
    await expect(page.getByRole("status", { name: "Loading contacts", exact: true })).toBeHidden();
  });

  test("whole rows navigate by tap and keyboard while selection and pagination stay intact", async ({ page, isMobile }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/contacts");
    const row = page.locator(".contact-select-row").filter({ has: page.getByRole("heading", { name: "Alex Sample", exact: true }) });
    await expect(row).toBeVisible();
    if (process.env.CONTACTS_ARTIFACTS) await page.screenshot({ path: `${process.env.CONTACTS_ARTIFACTS}/directory-${testInfo.project.name}.png`, fullPage: true });
    await expect(page.getByRole("navigation", { name: "Contact result pages" })).toHaveCount(0);
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    if (isMobile) await row.tap({ position: { x: 4, y: 30 } });
    else await row.click({ position: { x: 4, y: 30 } });
    await expect(page).toHaveURL(new RegExp(`/contacts/${contactId}$`));
    await page.goto("/contacts");
    await row.getByRole("link", { name: "Alex Sample", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/contacts/${contactId}$`));
    await page.goto("/contacts");
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await row.getByRole("checkbox").check();
    await expect(row.getByRole("checkbox")).toBeChecked();
    await row.click({ position: { x: 70, y: 30 } });
    await expect(row.getByRole("checkbox")).not.toBeChecked();
    await row.getByRole("checkbox").focus();
    await page.keyboard.press("Space");
    await expect(row.getByRole("checkbox")).toBeChecked();
    await expect(page).toHaveURL(/\/contacts$/);
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(row.getByRole("checkbox")).toBeHidden();

    await prisma.contact.createMany({ data: Array.from({ length: 46 }, (_, index) => ({ workspaceId, displayName: `Pagination sample ${index}` })) });
    try {
      await page.goto("/contacts");
      const pages = page.getByRole("navigation", { name: "Contact result pages" });
      await expect(pages).toContainText("Page 1 of 2");
      await pages.getByRole("link", { name: "Next", exact: true }).click();
      await expect(pages).toContainText("Page 2 of 2");
      await expect(page.locator(".contact-select-row")).toHaveCount(1);
    } finally {
      await prisma.contact.deleteMany({ where: { workspaceId, displayName: { startsWith: "Pagination sample" } } });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/contacts?person=" + contactId);
    const other = page.locator(".contact-select-row").filter({ has: page.getByRole("heading", { name: "Blair Sample", exact: true }) });
    await other.click({ position: { x: 4, y: 30 } });
    await expect(page.locator("#contact-profile-heading")).toHaveText("Blair Sample");
    await expect(page.locator("#contact-profile-heading")).toBeFocused();
  });

  test("History groups only generated events and More precedes History", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/contacts/${contactId}`);
    const response = await page.request.get(`/api/contacts/${contactId}/activity`);
    expect(response.ok()).toBe(true);
    const payload = await response.json();
    expect(payload.items.filter((item: { isGeneratedEvent: boolean }) => item.isGeneratedEvent)).toHaveLength(6);
    expect(payload.items.filter((item: { isGeneratedEvent: boolean }) => item.isGeneratedEvent === false)).toHaveLength(2);
    for (const item of payload.items) expect(item).not.toHaveProperty("metadata");
    const history = page.locator("#contact-history");
    await expect(history.getByText(wording, { exact: true }).first()).toBeVisible();
    if (process.env.CONTACTS_ARTIFACTS) await page.screenshot({ path: `${process.env.CONTACTS_ARTIFACTS}/history-${testInfo.project.name}.png`, fullPage: true });
    expect(await page.locator(".contact-detail-more").evaluate(node => Boolean(node.compareDocumentPosition(document.getElementById("contact-history")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    const group = history.locator("details").filter({ has: page.locator("summary", { hasText: "6 events" }) });
    await expect(group).toHaveCount(1);
    await expect(history.locator('p[class*="personalWords"]')).toHaveCount(2);
    await expect(group.locator("ol")).toBeHidden();
    await group.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(group.locator("ol > li")).toHaveCount(6);
    await expect(group.getByText(wording, { exact: true })).toHaveCount(6);
    expect(await group.locator("p").first().evaluate(node => getComputedStyle(node).fontFamily)).not.toMatch(/Newsreader/);
    expect(await history.locator('p[class*="personalWords"]').first().evaluate(node => getComputedStyle(node).fontFamily)).toMatch(/Newsreader/);
    await group.locator("summary").click();
    for (const width of [320, 360, 390, 430, 1440]) for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.CONTACTS_ARTIFACTS) await page.screenshot({ path: `${process.env.CONTACTS_ARTIFACTS}/history-${width}-${theme}-${testInfo.project.name}.png`, fullPage: true });
    }
  });

  test("directory targets and History remain readable at phone and desktop widths", async ({ page }, testInfo) => {
    await page.goto("/contacts");
    for (const width of [320, 360, 390, 430, 1440]) for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const row = page.locator(".contact-select-row").first();
      await row.scrollIntoViewIfNeeded();
      const box = (await row.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(56);
      expect(await row.evaluate(node => {
        const box = node.getBoundingClientRect();
        return document.elementFromPoint(box.x + 4, box.y + box.height / 2)?.closest("a")?.getAttribute("href");
      })).toMatch(/^\/contacts\//);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.CONTACTS_ARTIFACTS) await page.screenshot({ path: `${process.env.CONTACTS_ARTIFACTS}/directory-${width}-${theme}-${testInfo.project.name}.png`, fullPage: true });
    }
    await page.goto(`/contacts/${contactId}`);
    await expect(page.locator("#contact-history").getByText(wording, { exact: true }).first()).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => document.documentElement.dataset.theme = value, theme);
      const scan = await new AxeBuilder({ page }).include("#contact-history").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(scan.violations).toEqual([]);
    }
  });
});
