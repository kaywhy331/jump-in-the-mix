import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

// These regressions mutate only disposable local fixtures.
const database = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/unknown");
const isolated = ["localhost", "127.0.0.1"].includes(database.hostname) && database.pathname.startsWith("/jitm_design_");
test.skip(!isolated, "Readiness regression fixtures require a disposable local database.");
let workspaceId: string;
let contactId: string;
let duplicateId: string;
let groups: string[] = [];
const suffix = randomUUID();
const name = `Readiness ${suffix}`;

test.beforeAll(async () => {
  const owner = await prisma.user.findUniqueOrThrow({ where: { email: "demo@jumpinthemix.local" }, include: { memberships: true } });
  workspaceId = owner.memberships[0].workspaceId;
  for (const label of ["First", "Second"]) {
    const group = await prisma.group.create({ data: { workspaceId, name: `${label} ${suffix}` } }); groups.push(group.id);
  }
  const contact = await prisma.contact.create({ data: { workspaceId, displayName: name, firstName: name, emails: { create: { email: `${suffix}@example.test`, normalized: `${suffix}@example.test`, isPrimary: true } }, groupMemberships: { create: groups.map(groupId => ({ groupId })) } } });
  contactId = contact.id;
  const duplicate = await prisma.contact.create({ data: { workspaceId, displayName: `${name} duplicate`, firstName: `${name} duplicate`, emails: { create: { email: `${suffix}@example.test`, normalized: `${suffix}@example.test`, isPrimary: true } } } });
  duplicateId = duplicate.id;
});
test.afterAll(async () => {
  if (!workspaceId) return;
  await prisma.contact.deleteMany({ where: { workspaceId, id: { in: [contactId, duplicateId].filter(Boolean) } } });
  await prisma.group.deleteMany({ where: { workspaceId, id: { in: groups } } });
  await prisma.mix.deleteMany({ where: { workspaceId, name: `Audience-free draft ${suffix}` } });
});
test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("demo@jumpinthemix.local");
  await page.getByLabel("Password", { exact: true }).fill("JumpInTheMix123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/jumps/);
});

test("invalid contact details retain the entire draft and can be corrected", async ({ page }) => {
  await page.goto("/contacts/new");
  await page.getByLabel("First name", { exact: true }).fill("Retained name");
  await page.getByLabel("Phone", { exact: true }).fill("not-a-phone");
  await page.getByRole("button", { name: "Save contact", exact: true }).click();
  await expect(page.locator("#contact-save-error")).toContainText("Invalid phone number");
  await expect(page.getByLabel("First name", { exact: true })).toHaveValue("Retained name");
  await expect(page.getByLabel("Phone", { exact: true })).toHaveValue("not-a-phone");
  await page.getByLabel("Phone", { exact: true }).fill("+12025550189");
  await page.getByRole("button", { name: "Save contact", exact: true }).click();
  await page.waitForURL(/\/contacts\/[^/?]+\?created=1/);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  await prisma.contact.deleteMany({ where: { id, workspaceId, firstName: "Retained name" } });
});

test("contact navigation asks before discarding edits", async ({ page }) => {
  await page.goto(`/contacts/${contactId}/edit`);
  await page.getByLabel("First name", { exact: true }).fill("Keep my edit");
  page.once("dialog", dialog => dialog.dismiss());
  await page.locator("[data-back-link]:visible").filter({ hasText: name }).first().click();
  await expect(page.getByLabel("First name", { exact: true })).toHaveValue("Keep my edit");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("[data-back-link]:visible").filter({ hasText: name }).first().click();
  await expect(page).toHaveURL(new RegExp(`/contacts/${contactId}$`));
});

// On a slow connection a page shows before its own code arrives: the code that asks before leaving is held back here. The
// service worker is off, because it would serve that code itself.
test.describe("with the form's own code held back", () => {
  test.use({ serviceWorkers: "block" });
  /** Opens the page, makes the change while the form's code is on its way, then lets the code through. */
  async function changeEarly(page: Page, path: string, change: () => Promise<unknown>) {
    let release = () => {}, holding = 0;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async route => {
      const response = await route.fetch(), body = await response.text();
      if (body.includes("Leave without saving your changes?")) { holding++; await held; }
      await route.fulfill({ response, body });
    });
    await page.goto(path, { waitUntil: "commit" });
    await change();
    expect(holding, "the form's code is still on its way").toBeGreaterThan(0);
    release();
  }
  const unsaved = (page: Page) => page.locator(".form-guard-status").filter({ hasText: "Unsaved changes." }).first();

  test("a service changed meanwhile is the one that is saved, also when Save was pressed first", async ({ page }) => {
    const service = page.locator("main form input:visible").first(), save = page.getByRole("button", { name: "Save services", exact: true });
    await page.goto("/settings/business/services");
    const original = await service.inputValue();
    for (const pressedFirst of [false, true]) {
      const changed = `${original} ${randomUUID().slice(0, 8)}`;
      await changeEarly(page, "/settings/business/services", async () => { await service.fill(changed); if (pressedFirst) await save.click(); });
      if (!pressedFirst) { await expect(unsaved(page)).toBeVisible(); await save.click(); }
      await expect(page).toHaveURL(/saved=services/);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      await page.goto("/settings/business/services");
      await expect(service, pressedFirst ? "Save pressed before the code arrived" : "Save pressed after it").toHaveValue(changed);
    }
    await expect.poll(() => service.evaluate(element => Object.keys(element).some(key => key.startsWith("__reactProps")))).toBe(true);
    await service.fill(original); await save.click();
    await expect(page).toHaveURL(/saved=services/);
  });

  test("typing on after a Save pressed too early keeps the text and sends nothing", async ({ page }) => {
    const service = page.locator("main form input:visible").first();
    await page.goto("/settings/business/services");
    const original = await service.inputValue();
    await changeEarly(page, "/settings/business/services", async () => {
      await service.fill(`${original} one`);
      await page.getByRole("button", { name: "Save services", exact: true }).click();
      await service.press("End"); await page.keyboard.type(" two");
    });
    await expect(unsaved(page)).toBeVisible();
    await expect(service).toHaveValue(`${original} one two`);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    page.once("dialog", dialog => dialog.accept());
    await page.goto("/settings/business/services");
    await expect(service).toHaveValue(original);
  });

  test("a setting changed meanwhile reaches the form", async ({ page }) => {
    await changeEarly(page, "/settings/new-contacts", () => page.getByRole("radio", { name: /^Add them to a Mix automatically/ }).check());
    await expect(unsaved(page)).toBeVisible();
    await expect(page.getByLabel("Mix for new contacts", { exact: true })).toBeVisible();
    await page.unrouteAll({ behavior: "ignoreErrors" });
    page.once("dialog", dialog => dialog.accept());
    await page.goto("/more");
    // Three changes in one set of preferences: none may undo another, nor may the next press undo any.
    const day = (name: string) => page.getByRole("checkbox", { name, exact: true });
    const before = { Saturday: false, Sunday: false }, spacing = page.getByLabel("Space between follow-ups", { exact: true });
    let chosen = "";
    await changeEarly(page, "/account/preferences/scheduling?journeySetup=1", async () => {
      for (const name of ["Saturday", "Sunday"] as const) { before[name] = await day(name).isChecked(); await day(name).setChecked(!before[name]); }
      await page.getByText("Messages and spacing", { exact: true }).click();
      chosen = await spacing.evaluate((select: HTMLSelectElement) => [...select.options].find(option => !option.selected)!.value);
      await spacing.selectOption(chosen);
    });
    await expect(unsaved(page)).toBeVisible();
    await day("Monday").click();
    for (const name of ["Saturday", "Sunday"] as const) await expect(day(name)).toBeChecked({ checked: !before[name] });
    await expect(spacing).toHaveValue(chosen);
    page.once("dialog", dialog => dialog.accept());
    await page.goto("/more");
  });

  test("a tag ticked and unticked meanwhile stays unticked", async ({ page }) => {
    const tag = page.locator('main form input[name="groupIds"]').first();
    await changeEarly(page, "/mixes/new?custom=1", async () => {
      await tag.evaluate(element => { for (let part = element.parentElement; part; part = part.parentElement) if (part instanceof HTMLDetailsElement) part.open = true; });
      await tag.click(); await expect(tag).toBeChecked();
      await tag.click(); await expect(tag).not.toBeChecked();
    });
    await expect.poll(() => tag.evaluate(element => Object.keys(element).some(key => key.startsWith("__reactProps")))).toBe(true);
    await expect(tag).not.toBeChecked();
    // The form agrees: the next press ticks it.
    await tag.click();
    await expect(tag).toBeChecked();
    await expect(unsaved(page)).toBeVisible();
    page.once("dialog", dialog => dialog.accept());
    await page.goto("/more");
  });

  test("an edit typed meanwhile is still asked about", async ({ page }) => {
    for (const [path, field, leave] of [
      [`/contacts/${contactId}/edit`, page.getByLabel("First name", { exact: true }), page.locator("[data-back-link]:visible").first()],
      ["/settings/business/services", page.locator("main form input:visible").first(), page.locator("[data-back-link]:visible").first()],
      ["/mixes/demo_mix_relationship/edit", page.locator('input[name="inlineName-0"]'), page.locator('a[href="/more"]:visible, a[href="/calendar"]:visible').first()]
    ] as const) {
      await changeEarly(page, path, async () => { await field.click(); await page.keyboard.press("End"); await page.keyboard.type("x"); });
      await expect(unsaved(page)).toBeVisible();
      await expect(field).toHaveValue(/x$/);
      let asked = "";
      page.once("dialog", dialog => { asked = dialog.message(); return dialog.dismiss(); });
      await leave.click();
      expect(asked, path).toBe("Leave without saving your changes?");
      await expect(field).toHaveValue(/x$/);
      await page.unrouteAll({ behavior: "ignoreErrors" });
      page.once("dialog", dialog => dialog.accept());
      await page.goto("/more");
    }
  });
});

test("overlapping tags count one recipient and only that audience's missing methods", async ({ page }) => {
  // Use the signed-in browser: production Secure cookies on loopback HTTP are
  // accepted by Chromium, but not by Playwright's separate request client.
  const response = await page.evaluate(async path => { const result = await fetch(path); return { status: result.status, data: await result.json() }; }, `/api/contacts/audience?${new URLSearchParams(groups.map(id => ["group", id]))}`);
  expect(response.status).toBe(200);
  expect(response.data).toEqual({ total: 1, missingEmail: 0, missingPhone: 1 });
  await page.goto("/templates/mix_relationship_next_verse/use");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  for (const id of groups) await page.locator(`input[name="groupIds"][value="${id}"]`).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.locator(".import-summary-grid > div").first()).toHaveText("1people");
});

test("a template can be saved as a draft before choosing people", async ({ page }) => {
  await page.goto("/templates/mix_relationship_next_verse/use");
  await page.getByLabel("Mix name", { exact: true }).fill(`Audience-free draft ${suffix}`);
  await page.getByLabel("After setup", { exact: true }).selectOption("DRAFT");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await page.waitForURL(/\/mixes\?mix=[^&]+&imported=1/);
  const saved = await prisma.mix.findFirstOrThrow({ where: { workspaceId, name: `Audience-free draft ${suffix}` }, include: { assignments: true } });
  expect(saved.status).toBe("DRAFT");
  expect(saved.assignments).toHaveLength(0);
});

test("the second duplicate can be chosen as survivor", async ({ page }) => {
  await page.goto("/contacts/duplicates");
  const pair = page.locator(".duplicate-pair").filter({ has: page.getByRole("heading", { name, exact: true }) });
  const select = pair.getByRole("combobox");
  const second = await select.locator("option").nth(1).getAttribute("value");
  const first = await select.locator("option").first().getAttribute("value");
  await select.selectOption(second!);
  const sourceName = first === contactId ? name : `${name} duplicate`;
  await pair.getByRole("textbox").fill(sourceName);
  await pair.getByRole("button", { name: "Merge contacts", exact: true }).click();
  await page.waitForURL(new RegExp(`/contacts/${second}`));
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: second! } })).archivedAt).toBeNull();
  expect((await prisma.contact.findUniqueOrThrow({ where: { id: first! } })).archivedAt).not.toBeNull();
});
