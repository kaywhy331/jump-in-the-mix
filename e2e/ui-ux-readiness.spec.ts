import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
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
  await expect(page.locator("#contact-save-error")).toContainText("Check the phone number “not-a-phone”.");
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

// On a slow connection a page shows before its own code arrives. A form must wait for that code (JITM-08 §2.24): a change made
// before it would be lost, or saved as the old value. The service worker is off, because it would serve the code itself.
test.describe("with the form's own code held back", () => {
  test.use({ serviceWorkers: "block" });
  /** Words found only in the code of the forms below. */
  const formCode = ["Leave without saving your changes?", "Try this rule with fictional Alex", "duplicate-merge-form", "contact-relationship-chips"];
  /** Opens the page and runs `meanwhile` while the form's code is on its way, then lets the code through. */
  async function beforeItsCode(page: Page, path: string, meanwhile: () => Promise<unknown>) {
    let release = () => {}, holding = 0;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/_next/static/**/*.js*", async route => {
      const response = await route.fetch(), body = await response.text();
      if (formCode.some(words => body.includes(words))) { holding++; await held; }
      await route.fulfill({ response, body });
    });
    await page.goto(path, { waitUntil: "commit" });
    await meanwhile();
    expect(holding, "the form's code is still on its way").toBeGreaterThan(0);
    release();
  }
  const isHeld = (field: Locator) => field.evaluate((element: HTMLInputElement) => element.matches("[inert], [inert] *"));
  const formValues = (field: Locator) => field.evaluate((element: HTMLInputElement) => JSON.stringify([...new FormData(element.form!)]));

  test("a form can't be changed or sent until its code is there, and then it can", async ({ page }) => {
    test.setTimeout(120_000);
    const stage = await prisma.journeyStage.create({ data: { workspaceId, name: `Stage ${suffix}`, position: 9_998 } });
    try {
    for (const [path, name] of [
      ["/settings/business/services", null], ["/settings/business/signatures", "emailSignature"], ["/settings/new-contacts", null], ["/account/preferences/scheduling?journeySetup=1", null],
      ["/mixes/new?custom=1", "name"], ["/mixes/mega?new=1", "name"], [`/contacts/${contactId}/edit`, "firstName"], ["/settings/journey", "eventType"],
      ["/contacts/duplicates", "survivorContactId"], [`/contacts/${contactId}`, "priority"]
    ] as const) await test.step(path, async () => {
      const field = page.locator("main form:has([data-form-hold])").locator(name ? `[name="${name}"]` : "input:visible, select:visible").first();
      let before = "";
      await beforeItsCode(page, path, async () => {
        await field.evaluate(element => { for (let part = element.parentElement; part; part = part.parentElement) if (part instanceof HTMLDetailsElement) part.open = true; });
        await expect(field).toBeVisible();
        expect(await isHeld(field)).toBe(true);
        before = await formValues(field);
        await field.scrollIntoViewIfNeeded();
        const box = (await field.boundingBox())!;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.keyboard.type("early");
        await field.evaluate((element: HTMLInputElement) => element.focus());
        await page.keyboard.type("early");
        expect(await formValues(field), "nothing changed").toBe(before);
        await expect(page.locator("main form[inert]").first()).toHaveCSS("opacity", "0.6");
      });
      await expect.poll(() => isHeld(field)).toBe(false);
      expect(await formValues(field), "the same form as it came").toBe(before);
      await expect(page.locator("main form:has([data-form-hold])").first()).toHaveCSS("opacity", "1");
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });
    } finally { await prisma.journeyStage.delete({ where: { id: stage.id } }); }
  });

  test("a form's fields elsewhere on the page wait as well", async ({ page }) => {
    const type = await prisma.dateType.create({ data: { workspaceId, scopeKey: workspaceId, name: `Type ${suffix}`, slug: `type-${suffix}` } });
    try {
      const box = page.locator(`input[name="activeDateTypeIds"][value="${type.id}"]`), label = page.locator("label").filter({ has: box });
      await beforeItsCode(page, "/settings/jump-date-types", async () => {
        await expect(box).toBeVisible();
        await label.scrollIntoViewIfNeeded();
        for (const part of [box, label.getByText("Use")]) { const at = (await part.boundingBox())!; await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2); await expect(box).toBeChecked(); }
        expect(await isHeld(box)).toBe(true);
      });
      await label.getByText("Use").click();
      await expect(box).not.toBeChecked();
      await expect(page.locator(".form-guard-status").filter({ hasText: "Unsaved changes." }).first()).toBeVisible();
      page.once("dialog", dialog => dialog.accept());
      await page.goto("/more");
    } finally { await prisma.dateType.delete({ where: { id: type.id } }); }
  });

  test("an edit made once the code is there is saved, and asked about before leaving", async ({ page }) => {
    const signature = page.locator('textarea[name="emailSignature"]'), path = "/settings/business/signatures";
    await page.goto(path);
    const original = await signature.inputValue(), changed = `${original} ${randomUUID().slice(0, 8)}`;
    await beforeItsCode(page, path, () => expect(signature).toBeVisible());
    await signature.fill(changed);
    await expect(page.locator(".form-guard-status").filter({ hasText: "Unsaved changes." }).first()).toBeVisible();
    let asked = "";
    page.once("dialog", dialog => { asked = dialog.message(); return dialog.dismiss(); });
    await page.locator("[data-back-link]:visible").first().click();
    expect(asked).toBe("Leave without saving your changes?");
    const save = page.locator('main form:has(textarea[name="emailSignature"]) button[type="submit"]').first();
    await save.click();
    await expect(page).toHaveURL(/saved=/);
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.goto(path);
    await expect(signature).toHaveValue(changed);
    await expect.poll(() => isHeld(signature)).toBe(false);
    await signature.fill(original); await save.click();
    await expect(page).toHaveURL(/saved=/);
  });

  test("the rest of the page works meanwhile, and leaving asks nothing", async ({ page }) => {
    page.on("dialog", dialog => { throw new Error(`asked: ${dialog.message()}`); });
    await beforeItsCode(page, "/settings/business/services", async () => {
      await expect(page.locator("main form input:visible").first()).toBeVisible();
      await page.locator("[data-back-link]:visible").first().click();
      await expect(page).toHaveURL(/\/settings\/business$/);
    });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

test("a form that the app opens itself is never held", async ({ page }) => {
  await page.goto(`/contacts/${contactId}`);
  await page.evaluate(() => {
    // The profile's own preferences came with the page, so they may still wait for their code.
    const seen = window as Window & { heldForms?: number }, cameWithThePage = new Set<Node>(document.forms); seen.heldForms = 0;
    new MutationObserver(records => { seen.heldForms! += records.filter(record => !cameWithThePage.has(record.target) && (record.target as HTMLElement).matches("form[inert]")).length; }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["inert"] });
  });
  await page.locator(`a[href="/contacts/${contactId}/edit"]:visible`).first().click();
  const first = page.getByLabel("First name", { exact: true });
  await first.fill(`${name} again`);
  await expect(first).toHaveValue(`${name} again`);
  expect(await page.evaluate(() => (window as Window & { heldForms?: number }).heldForms)).toBe(0);
  page.once("dialog", dialog => dialog.accept());
  await page.goto("/more");
});

test("overlapping tags count one recipient and only that audience's missing methods", async ({ page }) => {
  // Use the signed-in browser: production Secure cookies on loopback HTTP are
  // accepted by Chromium, but not by Playwright's separate request client.
  const response = await page.evaluate(async path => { const result = await fetch(path); return { status: result.status, data: await result.json() }; }, `/api/contacts/audience?${new URLSearchParams(groups.map(id => ["group", id]))}`);
  expect(response.status).toBe(200);
  expect(response.data).toEqual({ total: 1, missingEmail: 0, missingPhone: 1 });
  await page.goto("/templates/mix_relationship_next_verse/use");
  await page.getByRole("button", { name: "Choose people", exact: true }).click();
  for (const id of groups) await page.locator(`input[name="groupIds"][value="${id}"]`).check();
  await page.getByRole("button", { name: "Review Mix", exact: true }).click();
  await expect(page.locator(".import-summary-grid > div").first()).toHaveText("1people");
});

test("a template can be saved as a draft before choosing people", async ({ page }) => {
  await page.goto("/templates/mix_relationship_next_verse/use");
  await page.getByLabel("Mix name", { exact: true }).fill(`Audience-free draft ${suffix}`);
  await page.getByLabel("After setup", { exact: true }).selectOption("DRAFT");
  await page.getByRole("button", { name: "Choose people", exact: true }).click();
  await page.getByRole("button", { name: "Review Mix", exact: true }).click();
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

test("the two switches kept in this browser wait for the page's code, and then keep their choice", async ({ page }) => {
  // Read in the signed-in browser: Playwright's own client doesn't send the Secure session cookie to a local address.
  const html = await page.evaluate(() => fetch("/account/preferences").then(response => response.text()));
  const waiting = [...html.matchAll(/<label[^>]*class="checkbox-row"[^>]*>/g)].filter(([tag]) => tag.includes("inert"));
  expect(waiting, "both come waiting from the server").toHaveLength(2);
  await page.goto("/account/preferences");
  for (const name of ["Quick Add keyboard shortcut (N)", "Swipe between sections"]) {
    const control = page.getByRole("switch", { name, exact: true });
    await expect(control).toBeChecked();
    await page.locator("label").filter({ has: control }).click();
    await expect(control).not.toBeChecked();
    await page.reload();
    await expect(control).toBeVisible();
    await expect(control).not.toBeChecked();
    await page.locator("label").filter({ has: control }).click();
    await expect(control).toBeChecked();
  }
});

test("a long account name ends in dots inside the desktop sidebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/more");
  const trigger = page.locator(".sidebar-account-trigger");
  await expect(trigger).toBeVisible();
  const size = await trigger.evaluate(element => {
    const name = element.querySelector("span")!; name.textContent = "Alexandria Montgomery-Featherstonehaugh";
    const box = element.getBoundingClientRect(), rail = element.closest(".sidebar")!.getBoundingClientRect();
    return { left: box.left - rail.left, right: rail.right - box.right, cut: name.scrollWidth > name.clientWidth, dots: getComputedStyle(name).textOverflow };
  });
  expect(size.left).toBeGreaterThan(8);
  expect(size.right).toBeGreaterThan(8);
  expect(size).toMatchObject({ cut: true, dots: "ellipsis" });
});
