import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { APPOINTMENT_HOLD_METHODS, reconcileJumps } from "../src/lib/jump-engine";
import { prisma } from "../src/lib/prisma";
import { axeInPage } from "./axe-in-page";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", actionTimeout: 15_000 });
test.setTimeout(120_000);

let workspaceId: string, userId: string, contactId: string, planId: string;
const token = randomUUID();
const visitDate = (() => { const d = new Date(Date.now() + 6 * 86_400_000); return d.toISOString().slice(0, 10); })();

test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `appointment-visit-${suffix}@example.com`, name: "Visit fixture owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `appointment-visit-${suffix}`, name: "Visit fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  contactId = (await prisma.contact.create({ data: { workspaceId, firstName: "Casey", displayName: "Casey Brook", phones: { create: { phone: "+15550100600", normalized: "+15550100600", isPrimary: true } } } })).id;
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Visit reminder", channel: "SMS" } });
  const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, body: "Hi {{First Name}}, see you {{Appointment Date}} at {{Appointment Time}} at {{Appointment Location}}." } });
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Estimate visit plan", status: "ACTIVE", triggerMode: "MANUAL_START" } });
  planId = mix.id;
  await prisma.mixStep.create({ data: { mixId: mix.id, stepVersionId: version.id, dayOffset: -1, sortOrder: 1, sendTimeMinutes: 9 * 60 } });
});
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

async function ready(page: Page) { await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 60_000 }); }
async function audit(page: Page) {
  // The sticky Save bar covers part of a row anywhere but at the end of the form, and which row depends on the last scroll.
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
}
// The optional link, reminder details and overlap choice sit under the form's "More event details" disclosure.
async function moreDetails(form: Locator) { const more = form.locator("details.calendar-extra-details").filter({ hasText: "More event details" }); if (!await more.evaluate(element => (element as HTMLDetailsElement).open)) await more.locator(":scope > summary").click(); }
// An agenda event keeps its plan, hold and outcome controls under "Event details and actions".
async function eventActions(page: Page, title: string) {
  const options = page.locator("details.plan-item").filter({ hasText: title });
  if (!await options.evaluate(element => (element as HTMLDetailsElement).open)) await options.locator(":scope > summary").click();
  return options;
}

test("saves a visit with its details and plan in one step, anchors the follow-up, and holds it per visit", async ({ page }) => {
  await page.goto(`/calendar?contact=${contactId}&date=${visitDate}`); await ready(page);
  const form = page.locator("form.form-grid");
  await form.getByLabel("Title").fill("Kitchen estimate");
  await form.getByLabel("Location").fill("12 Elm St");
  await moreDetails(form);
  await form.getByLabel("Details the customer should be reminded of (optional)").fill("Bring the tile samples");
  await form.getByLabel("Follow-up Mix for this visit (optional)").selectOption(planId);
  await audit(page);
  await form.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(page.getByText(/line up with this visit\. 1 Beat is scheduled and will appear on Today\./)).toBeVisible();
  const binding = await prisma.appointmentBinding.findFirstOrThrow({ where: { workspaceId, mixId: planId }, include: { calendarEntry: true } });
  expect(binding.calendarEntry).toMatchObject({ title: "Kitchen estimate", location: "12 Elm St", details: "Bring the tile samples", contactId });
  expect(binding.automaticDelivery).toBe(false);
  await expect((await eventActions(page, "Kitchen estimate")).locator(".calendar-binding").getByText("Estimate visit plan", { exact: false })).toBeVisible();

  // The worker's pass generates the anchored reminder, the day before at nine.
  await reconcileJumps({ workspaceId, mixId: planId });
  const reminder = await prisma.jump.findFirstOrThrow({ where: { appointmentBindingId: binding.id } });
  expect(reminder.reason).toBe("Kitchen estimate");
  expect((reminder.renderedSnapshot as { body: string }).body).toContain("Hi Casey, see you");
  expect((reminder.renderedSnapshot as { body: string }).body).toContain("at 12 Elm St.");
  await page.goto("/jumps?range=week&status=pending"); await ready(page);
  await expect(page.locator(`#jump-${reminder.id}`)).toContainText("Kitchen estimate");

  // Holding the visit's follow-ups takes only this visit's rows off Today until resumed.
  await page.goto(`/calendar?date=${visitDate}`); await ready(page);
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-binding").getByRole("button", { name: "Hold follow-ups", exact: true }).click();
  await expect(page.locator(".calendar-binding")).toContainText("on hold");
  // Each Calendar action confirms what it did to which event (TRU-07).
  await expect(page.getByRole("status").filter({ hasText: "are on hold" })).toHaveText("Follow-ups for Kitchen estimate are on hold.");
  await reconcileJumps({ workspaceId, mixId: planId });
  expect(await prisma.jump.findUniqueOrThrow({ where: { id: reminder.id } })).toMatchObject({ status: "CANCELED", completionMethod: APPOINTMENT_HOLD_METHODS.held });
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-binding").getByRole("button", { name: "Resume follow-ups", exact: true }).click();
  await expect(page.locator(".calendar-binding")).not.toContainText("on hold");
  await expect(page.getByRole("status").filter({ hasText: "are back on" })).toHaveText("Follow-ups for Kitchen estimate are back on.");
  // Allowing automatic sending says it takes effect only once the account's automatic sending is on (CAL-01).
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-binding").getByRole("button", { name: "Allow automatic sending", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "send by themselves" })).toHaveText("The follow-ups for Kitchen estimate can send by themselves once automatic sending is available and on. For now they wait for you on Today.");
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-binding").getByRole("button", { name: "Stop sending automatically", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "send by themselves" })).toHaveText("The follow-ups for Kitchen estimate won’t send by themselves. They wait for you on Today.");
  // A result for a record that isn't there shows no notice (CAL-02).
  await page.goto(`/calendar?date=${visitDate}&done=held&binding=not-a-binding`); await ready(page);
  await expect(page.getByRole("status").filter({ hasText: "are on hold" })).toHaveCount(0);
  await reconcileJumps({ workspaceId, mixId: planId });
  expect((await prisma.jump.findUniqueOrThrow({ where: { id: reminder.id } })).status).toBe("PENDING");

  // Recording a missed visit holds this visit's follow-ups; clearing it brings them back.
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-outcome").getByRole("button", { name: "No-show", exact: true }).click();
  await expect(page.locator(".calendar-outcome")).toContainText("Visit missed");
  await expect(page.getByRole("status").filter({ hasText: "Marked as missed" })).toHaveText("Marked as missed: Kitchen estimate.");
  await reconcileJumps({ workspaceId, mixId: planId });
  expect(await prisma.jump.findUniqueOrThrow({ where: { id: reminder.id } })).toMatchObject({ status: "CANCELED", completionMethod: APPOINTMENT_HOLD_METHODS.noShow });
  await (await eventActions(page, "Kitchen estimate")).locator(".calendar-outcome").getByRole("button", { name: "Clear outcome", exact: true }).click();
  await expect(page.locator(".calendar-outcome")).toContainText("Outcome not recorded");
  await expect(page.getByRole("status").filter({ hasText: "outcome cleared" })).toHaveText("Visit outcome cleared: Kitchen estimate.");
  await reconcileJumps({ workspaceId, mixId: planId });
  expect((await prisma.jump.findUniqueOrThrow({ where: { id: reminder.id } })).status).toBe("PENDING");

  // Canceling an event that changed in the meantime cancels nothing and says so; canceling the current one names it
  // (CAL-02). A separate event keeps the visit above for the next test.
  const spareStart = new Date(`${visitDate}T20:00:00Z`);
  const spare = await prisma.calendarEntry.create({ data: { workspaceId, title: "Spare walk-through", kind: "MEETING", startsAt: spareStart, endsAt: new Date(spareStart.getTime() + 1_800_000), timezone: "UTC" } });
  await page.goto(`/calendar?date=${visitDate}`); await ready(page);
  await (await eventActions(page, "Spare walk-through")).getByRole("button", { name: "Cancel event…", exact: true }).click();
  await prisma.calendarEntry.update({ where: { id: spare.id }, data: { version: { increment: 1 } } });
  await page.getByRole("dialog", { name: "Cancel Spare walk-through?" }).getByRole("button", { name: "Cancel event", exact: true }).click();
  await expect(page.getByText("This event changed. Refresh the calendar before canceling it.")).toBeVisible();
  expect((await prisma.calendarEntry.findUniqueOrThrow({ where: { id: spare.id } })).canceledAt).toBeNull();
  await page.goto(`/calendar?date=${visitDate}`); await ready(page);
  await (await eventActions(page, "Spare walk-through")).getByRole("button", { name: "Cancel event…", exact: true }).click();
  await page.getByRole("dialog", { name: "Cancel Spare walk-through?" }).getByRole("button", { name: "Cancel event", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "canceled" })).toHaveText("Spare walk-through canceled. Any follow-ups lined up with it won’t come due.");
});

test("asks for one inline choice when the entered phone and email match different saved people, keeping everything typed", async ({ page }) => {
  const suffix = randomUUID().slice(0, 8);
  const blakeEmail = `blake-${suffix}@example.com`;
  await prisma.contact.create({ data: { workspaceId, firstName: "Avery", displayName: `Avery ${suffix}`, phones: { create: { phone: "+15550100601", normalized: "+15550100601", isPrimary: true } } } });
  const blake = await prisma.contact.create({ data: { workspaceId, firstName: "Blake", displayName: `Blake ${suffix}`, emails: { create: { email: blakeEmail, normalized: blakeEmail, isPrimary: true } } } });
  // Starting another visit is an explicit request, even when the agenda already has an event.
  await page.goto(`/calendar?date=${visitDate}&new=1`); await ready(page);
  const form = page.locator("form.form-grid");
  await form.getByLabel("Title").fill("Bathroom estimate");
  // With no person chosen yet, the contact, the place and the Mix wait in one folded row.
  await form.getByText("Contact, location and follow-up", { exact: true }).click();
  await form.getByLabel("Location").fill("9 Pine Ct");
  await moreDetails(form);
  await form.getByLabel("Details the customer should be reminded of (optional)").fill("Side entrance");
  await form.getByRole("button", { name: "Create new contact", exact: true }).click();
  await form.getByLabel("Name", { exact: true }).fill("A. Stone");
  await form.getByLabel("Phone (optional)", { exact: true }).fill("+1 555-010-0601");
  await form.getByLabel("Email (optional)", { exact: true }).fill(blakeEmail);
  await form.getByLabel("Follow-up Mix for this visit (optional)").selectOption(planId);
  await form.getByRole("button", { name: "Save event", exact: true }).click();
  const choice = form.getByRole("group", { name: "Which saved person is this visit with?" });
  await expect(choice).toBeVisible();
  await expect(choice.getByRole("radio", { name: new RegExp(`Avery ${suffix}`) })).toBeVisible();
  await expect(choice.getByRole("radio", { name: new RegExp(`Blake ${suffix}`) })).toBeVisible();
  // Nothing typed was lost, and nothing was saved yet.
  await expect(form.getByLabel("Title")).toHaveValue("Bathroom estimate");
  await expect(form.getByLabel("Location")).toHaveValue("9 Pine Ct");
  await expect(form.getByLabel("Details the customer should be reminded of (optional)")).toHaveValue("Side entrance");
  await expect(form.getByLabel("Phone (optional)", { exact: true })).toHaveValue("+1 555-010-0601");
  await expect(form.getByLabel("Follow-up Mix for this visit (optional)")).toHaveValue(planId);
  expect(await prisma.calendarEntry.count({ where: { workspaceId, title: "Bathroom estimate" } })).toBe(0);
  await audit(page);
  await choice.getByRole("radio", { name: new RegExp(`Blake ${suffix}`) }).check();
  // The default time collides with the first visit. That error keeps everything typed as well.
  await form.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("overlaps");
  await expect(form.getByLabel("Title")).toHaveValue("Bathroom estimate");
  await expect(form.getByLabel("Email (optional)", { exact: true })).toHaveValue(blakeEmail);
  await expect(form.getByLabel("Location")).toHaveValue("9 Pine Ct");
  await moreDetails(form);
  await form.getByLabel(/Allow an intentional overlap/).check();
  await form.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(page.getByText(/line up with this visit\. 1 Beat is scheduled and will appear on Today\./)).toBeVisible();
  const entry = await prisma.calendarEntry.findFirstOrThrow({ where: { workspaceId, title: "Bathroom estimate" } });
  expect(entry).toMatchObject({ contactId: blake.id, location: "9 Pine Ct", details: "Side entrance" });
  expect(await prisma.appointmentBinding.count({ where: { calendarEntryId: entry.id, contactId: blake.id, mixId: planId } })).toBe(1);
  expect(await prisma.contact.count({ where: { workspaceId, displayName: "A. Stone" } })).toBe(0);
});
