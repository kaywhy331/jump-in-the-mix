import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { axeInPage } from "./axe-in-page";
import { applyRenderedTheme } from "./theme-fixture";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off" });
let userId: string, workspaceId: string, contactId: string;
const token = randomUUID();
test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `calendar-agenda-${suffix}@example.test`, name: "Calendar agenda fixture", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: suffix, name: "Calendar agenda fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  contactId = (await prisma.contact.create({ data: { workspaceId, displayName: "Calendar agenda fixture person", relationshipState: { create: { workspaceId, priority: "NORMAL" } } } })).id;
  await prisma.calendarEntry.create({ data: { workspaceId, contactId, title: "Existing fixture event", kind: "MEETING", startsAt: new Date("2027-10-15T10:00:00Z"), endsAt: new Date("2027-10-15T10:30:00Z"), timezone: "UTC" } });
});

test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});
async function ready(page: Page) { await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", ""); await expect(page.getByRole("heading", { level: 1, name: "Calendar", exact: true })).toBeVisible(); }

async function navigationFits(page: Page) {
  const boxes = await page.getByRole("navigation", { name: "Calendar weeks" }).getByRole("link").evaluateAll(links => links.map(link => {
    const box = link.getBoundingClientRect();
    return { top: box.top, left: box.left, right: box.right, width: box.width, height: box.height };
  }));
  expect(boxes).toHaveLength(3);
  for (const [index, box] of boxes.entries()) {
    expect(box.top).toBeCloseTo(boxes[0].top, 0);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.right).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (index) expect(box.left - boxes[index - 1].right).toBeGreaterThanOrEqual(8);
  }
}

async function labelsAbove(page: Page) {
  const form = page.locator(".calendar-entry-form");
  // The contact, the place and the Mix share one folded row.
  const more = form.locator("details").filter({ has: page.locator(".calendar-with") }).first();
  if (!await more.evaluate(element => (element as HTMLDetailsElement).open)) await more.locator(":scope > summary").click();
  for (const selector of [".calendar-title", ".calendar-kind", ".calendar-with", ".calendar-form-row:has(.when-picker)", ".when-duration", "label:has(input[name=location])", ".when-duration-custom"]) {
    const row = form.locator(selector);
    await expect(row.locator(":scope > span, :scope > label").first()).toBeVisible();
    // One look at both: two can fall on either side of a reflow.
    const gap = await row.evaluate(element => {
      const label = element.querySelector(":scope > span, :scope > label")!, control = element.querySelector(":scope > input, :scope > select, :scope > div")!;
      return control.getBoundingClientRect().top - label.getBoundingClientRect().bottom;
    });
    expect(gap, selector).toBeGreaterThanOrEqual(0);
  }
  const zone = form.locator(".timezone-current > span");
  const a = await zone.locator("small").boundingBox(), b = await zone.locator("strong").boundingBox();
  expect(a!.y + a!.height).toBeLessThanOrEqual(b!.y);
}

test("month is the default with a selected agenda, New event has history, and Cancel and filters return to the agenda", async ({ page }) => {
  for (const width of [1440, 1024, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/calendar?date=2027-10-15"); await ready(page);
    const editor = page.locator(".calendar-editor-panel");
    await expect(editor).not.toBeVisible();
    await expect(page.locator(".plan-month")).toBeVisible();
    const meeting = page.locator("#calendar-day .plan-item").filter({ hasText: "Existing fixture event" });
    await meeting.locator("summary").click();
    await expect(meeting.getByRole("link", { name: "Edit", exact: true })).toHaveAttribute("href", /edit=.+date=2027-10-15/);
    await navigationFits(page);
    const newEvent = page.getByRole("link", { name: "New event", exact: true });
    await newEvent.focus(); await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/new=1/);
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel("Title", { exact: true })).toHaveValue("");
    await expect(editor.locator(".calendar-title > label")).toHaveText("Title");
    await page.goBack();
    await expect(editor).not.toBeVisible();
    await newEvent.click();
    await editor.getByRole("link", { name: "Cancel", exact: true }).click();
    await expect(editor).not.toBeVisible();
    expect(new URL(page.url()).searchParams.has("new")).toBe(false);
    await page.locator(".calendar-filter-options > summary").click();
    await page.getByLabel("Find an event").fill("No matching event");
    await page.getByRole("button", { name: "Show dates" }).click();
    await expect(page).toHaveURL(/eventq=No/);
    await expect(editor).not.toBeVisible();
    await expect(page.getByText("No events or follow-ups in these dates.", { exact: false })).toBeVisible();
  }
});

test.describe("Calendar in a different device timezone", () => {
  test.use({ timezoneId: "America/Los_Angeles" });
  test("Today and Tomorrow follow the event timezone across midnight", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2027-10-15T01:00:00Z"));
    await page.goto("/calendar?date=2027-10-15");
    await ready(page);
    await page.getByRole("link", { name: "New event", exact: true }).click();
    const date = page.locator(".calendar-entry-form .when-trigger.date");
    await expect(date).toContainText("Today, Oct 15");
    await date.click();
    const picker = page.getByRole("dialog", { name: "Starts", exact: true });
    await picker.getByRole("button", { name: "Tomorrow", exact: true }).click();
    await expect(date).toContainText("Tomorrow, Oct 16");
  });
});

test("Calendar stays centered beside the rail on a very wide screen (JITM-07 §2.28)", async ({ page }) => {
  await page.setViewportSize({ width: 3110, height: 1147 });
  await page.goto("/calendar?date=2027-10-15"); await ready(page);
  const gaps = await page.locator(".calendar-page").evaluate(element => { const own = element.getBoundingClientRect(), main = element.closest("main")!.getBoundingClientRect(); return [own.left - main.left, main.right - own.right]; });
  expect(gaps[0]).toBeGreaterThan(200);
  expect(Math.abs(gaps[0] - gaps[1])).toBeLessThanOrEqual(2);
});

test("an empty agenda stays deliberate, and the requested form keeps entries through an availability failure", async ({ page }) => {
  await page.goto("/calendar?date=2027-10-17&edit=missing-event"); await ready(page);
  await expect(page.locator("#calendar-day")).toContainText("Nothing scheduled.");
  await page.goto("/calendar?date=2027-12-17"); await ready(page);
  await expect(page.locator(".calendar-editor-panel")).not.toBeVisible();
  await expect(page.getByText("No events or follow-ups in these dates.", { exact: false })).toBeVisible();
  await expect(page).toHaveTitle("Calendar | Jump in the Mix");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calendar");
  await page.route("**/api/calendar/availability?**", route => route.abort());
  await page.getByRole("link", { name: "New event", exact: true }).click();
  const form = page.locator(".calendar-entry-form");
  await form.getByRole("button", { name: "Save event", exact: true }).click();
  await expect(form.getByLabel("Title", { exact: true })).toBeFocused();
  await form.getByLabel("Title", { exact: true }).fill("Kept event draft");
  await page.keyboard.press("Tab");
  await expect(form.getByLabel("Event type")).toBeFocused();
  await form.locator(".when-trigger.time").click();
  await expect(page.getByRole("dialog", { name: "Starts", exact: true })).toContainText(/could not|couldn’t|Failed to fetch/i);
  await page.keyboard.press("Escape");
  await expect(form.getByLabel("Title", { exact: true })).toHaveValue("Kept event draft");
  await page.unroute("**/api/calendar/availability?**");
  await form.getByLabel("Event type").selectOption("BLOCK");
  await expect(form.getByLabel("Title", { exact: true })).toHaveValue("Kept event draft");
  page.on("dialog", dialog => dialog.accept());
  await form.getByRole("link", { name: "Cancel", exact: true }).click();
  await expect(form).toHaveCount(0);
  await page.getByRole("link", { name: "New event", exact: true }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("");
  await page.context().clearCookies();
  await page.goto("/calendar");
  await expect(page).toHaveURL(/\/login/);
});

for (const theme of ["light", "dark"] as const) {
  test(`Calendar agenda and form fit the size matrix in ${theme}`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const sizes = [320, 375, 390, 767, 768, 834, 900, 901, 1024, 1099, 1100, 1194, 1199, 1200, 1279, 1280, 1440, 1599, 1600, 1699, 1700, 1920, 2560, 3440].map(width => ({ width, height: 900 }));
    sizes.push({ width: 844, height: 390 }, { width: 1440, height: 600 });
    await page.goto("/calendar?date=2027-10-15"); await ready(page);
    await applyRenderedTheme(page, theme);
    for (const size of sizes) {
      await applyRenderedTheme(page, theme, size);
      await expect(page.locator(".calendar-editor-panel")).not.toBeVisible();
      await navigationFits(page);
      // Separate browser calls can sample opposite sides of a breakpoint reflow.
      const [workspace, agenda] = await page.locator(".calendar-workspace").evaluate(element =>
        [element, element.querySelector(".calendar-directory")!].map(node => {
          const { width, left, right } = node.getBoundingClientRect();
          return { width, left, right };
        })
      );
      const viewport = `${size.width}x${size.height} ${theme}`;
      expect(agenda.width, viewport).toBeCloseTo(workspace.width, 0);
      expect(agenda.left, viewport).toBeCloseTo(workspace.left, 0);
      expect(agenda.right, viewport).toBeCloseTo(workspace.right, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), viewport).toBe(true);
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `.artifacts/uxa09/${info.project.name}-${theme}-${size.width}x${size.height}-agenda.png` });
    }
    await page.getByRole("link", { name: "New event", exact: true }).click();
    await page.getByRole("button", { name: "Custom end", exact: true }).click();
    for (const size of sizes) {
      await applyRenderedTheme(page, theme, size);
      await labelsAbove(page);
      // The form has the screen to itself until the agenda fits beside it (JITM-07 §2.21).
      if (size.width >= 1100) await expect(page.locator("#calendar-day")).toBeVisible();
      else await expect(page.locator(".calendar-agenda")).not.toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.locator(".calendar-editor-panel > h2").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `.artifacts/uxa09/${info.project.name}-${theme}-${size.width}x${size.height}-form.png` });
    }
    for (const width of [320, 375, 1024, 1440]) {
      await applyRenderedTheme(page, theme, { width, height: 900 });
      const zoom = await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await labelsAbove(page); if (width >= 1100) await expect(page.locator("#calendar-day")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `.artifacts/uxa09/${info.project.name}-${theme}-${width}-text200.png` });
      await zoom.evaluate(node => node.parentNode?.removeChild(node));
    }
    // 1209px at 110% zoom gives a fractional CSS width just below the 1100px boundary.
    await applyRenderedTheme(page, theme, { width: 1209, height: 900 });
    const zoom = await page.addStyleTag({ content: "html { zoom: 1.1; }" });
    await labelsAbove(page); await expect(page.locator("#calendar-day")).toBeVisible();
    await page.screenshot({ path: `.artifacts/uxa09/${info.project.name}-${theme}-zoom110.png` });
    await zoom.evaluate(node => node.parentNode?.removeChild(node));
    await applyRenderedTheme(page, theme, { width: 1440, height: 900 });
    expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  });
}

test("Month, Week and Agenda retain the day, remember the mode and expose all events", async ({ page }) => {
  const extra = ["Morning call","Site visit","Evening call"].map((title,i) => ({
    workspaceId, title, kind: "MEETING" as const, timezone:"UTC",
    startsAt: new Date(Date.UTC(2027,9,19,9+i)), endsAt: new Date(Date.UTC(2027,9,19,10+i))
  }));
  await prisma.calendarEntry.createMany({ data:extra });
  await page.goto("/calendar?date=2027-10-15");
  await ready(page);
  const day = page.locator(".plan-month a").filter({hasText:"+1 more"});
  await expect(day.locator(".plan-chip")).toHaveCount(2);
  await day.click();
  await expect(page.locator("#calendar-day .plan-item")).toHaveCount(3);
  for (const view of ["Week","Agenda"]) {
    await page.getByRole("navigation", {name:"Calendar view"}).getByText(view, {exact:true}).click();
    await expect(page).toHaveURL(/date=2027-10-19/);
    await expect(page.locator(".plan-" + view.toLowerCase())).toContainText("Morning call");
  }
  await page.goto("/calendar?date=2027-10-19");
  await expect(page.locator(".plan-agenda")).toBeVisible();
  await expect(page.locator(".plan-agenda section")).toHaveCount(1);
  await expect(page.getByRole("link", {name:"New event",exact:true})).toHaveAttribute("href", /date=2027-10-19/);
});

test("busy days keep the time grid available and paginate reminders", async ({ page }, info) => {
  test.setTimeout(90000);
  const day = "2028-01-12";
  const at = (time: string) => new Date(day + "T" + time + ":00Z");
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Estimate follow-up", status: "ACTIVE", triggerMode: "MANUAL_START" } });
  const template = await prisma.stepTemplate.create({ data: {
    workspaceId, name: "Check in", channel: "PHONE_CALL", versions: { create: { version: 1 } }
  }, include: { versions: true } });
  const stepVersionId = template.versions[0].id;
  const step = await prisma.mixStep.create({ data: { mixId: mix.id, stepVersionId, dayOffset: 0, sortOrder: 0, sendTimeMinutes: 540 } });
  const reminder = { workspaceId, contactId, mixId: mix.id, mixStepId: step.id, stepVersionId, reason: "Estimate", templateSnapshot: {}, renderedSnapshot: {} };
  const last = randomUUID();
  await prisma.jump.createMany({ data: [
    ...Array.from({ length: 999 }, () => ({ ...reminder, scheduledAt: at("09:00"), uniquenessKey: randomUUID() })),
    { ...reminder, scheduledAt: at("16:20"), id: last, uniquenessKey: randomUUID(), reason: "Special reminder" },
    { ...reminder, scheduledAt: at("09:00"), status: "DONE", uniquenessKey: randomUUID() },
    { ...reminder, scheduledAt: new Date("2028-01-13T00:00:00Z"), uniquenessKey: randomUUID() }
  ] });
  await prisma.calendarEntry.createMany({ data: [
    { title:"Site visit", kind:"MEETING", startsAt: at("09:15"), endsAt: at("10:45") },
    { title:"Call Sam", kind:"MEETING", startsAt: at("10:00"), endsAt: at("10:30") },
    { title:"Workshop", kind:"BLOCK", startsAt: at("13:00"), endsAt: at("15:00") },
    { title:"Travel", kind:"BUSY", startsAt: new Date("2028-01-10T16:00:00Z"), endsAt: new Date("2028-01-10T17:30:00Z") },
    { title:"Install cabinets", kind:"MEETING", startsAt: new Date("2028-01-11T10:30:00Z"), endsAt: new Date("2028-01-11T12:00:00Z") },
    { title:"Estimate", kind:"MEETING", startsAt: new Date("2028-01-14T14:30:00Z"), endsAt: new Date("2028-01-14T16:00:00Z") }
  ].map(event => ({ ...event, workspaceId, timezone: "UTC" })) });
  await page.goto("/calendar?date=" + day);
  await ready(page);
  const cell = page.locator(".plan-month [aria-current=date]");
  await expect(cell.locator(".plan-chip")).toHaveCount(2);
  await expect(cell.locator("[data-kind=block]")).toContainText("Workshop");
  await expect(cell.locator(".plan-tally > span")).toHaveText("1,000 follow-ups");
  await expect(page.locator(".plan-month .plan-tally > span")).toHaveText(["1,000 follow-ups","1 follow-up"]);
  await expect(page.locator(".plan-reminders details")).toHaveCount(0);
  const shot = async (view:string) => page.screenshot({ path: ".artifacts/flow/busy-" + view + "-" + info.project.name + ".png", scale:"css" });
  await shot("month");
  const modes = page.getByRole("navigation",{ name:"Calendar view" });
  await modes.getByText("Week",{exact:true}).click();
  const visit = page.locator(".plan-slot").filter({ hasText:"Site visit" });
  await expect(visit).toHaveCount(1);
  await expect(visit).toHaveAccessibleName("Site visit · 9:15 AM – 10:45 AM");
  await expect(page.locator(".plan-timeline [data-kind=follow-up]")).toHaveCount(0);
  await expect(page.locator(".plan-counts a").first()).toHaveText("1,000");
  const size = await visit.evaluate(node => {
    const box = node.getBoundingClientRect(), col = node.parentElement!.getBoundingClientRect();
    const hour = document.querySelector(".plan-times span")!.getBoundingClientRect().height;
    return { top: (box.top - col.top) / hour, height: box.height / hour, width: box.width / (col.width - parseFloat(getComputedStyle(node.parentElement!).borderRightWidth)) };
  });
  expect(size.top).toBeCloseTo(1.25);
  expect(size.height).toBeCloseTo(1.5);
  expect(size.width).toBeCloseTo(.5);
  await expect(visit).toBeInViewport({ ratio: 0.95 });
  await shot("week");
  if (!info.project.use.isMobile) {
    await page.setViewportSize({ width: 1500, height: 1060 });
    await shot("schedule");
    expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  }
  await page.locator(".plan-counts a").first().click();
  await expect(page.locator(".plan-reminders details")).toHaveCount(20);
  await page.locator(".plan-reminders .plan-rollup").click();
  await expect(page.locator(".plan-reminders details")).toHaveCount(0);
  const select = page.getByLabel("Show on calendar");
  await select.selectOption("blocks");
  await expect(page.locator(".plan-slot")).toHaveCount(2);
  await expect(page.locator(".plan-counts")).toHaveCount(0);
  await select.selectOption("appointments");
  await expect(page.locator(".plan-slot")).toHaveCount(4);
  await select.selectOption("events");
  await expect(page.locator(".plan-slot")).toHaveCount(6);
  await expect(page.locator(".plan-reminders")).toHaveCount(0);
  await modes.getByText("Agenda",{exact:true}).click();
  await expect(page.locator(".plan-agenda")).toBeVisible();
  await expect(page.locator(".plan-agenda .plan-rollup")).toHaveCount(0);
  await select.selectOption("all");
  const rollup = page.locator(".plan-agenda .plan-rollup").first();
  await expect(rollup).toHaveText("1,000 follow-ups");
  await shot("agenda");
  await rollup.click();
  await expect(page.locator(".plan-reminders details")).toHaveCount(20);
  await page.locator(".plan-reminders nav").getByText("Next").click();
  await expect(page.locator(".plan-reminders nav span")).toHaveText("2 of 50");
  await select.selectOption("followups");
  await expect(page.locator(".plan-reminders nav span")).toHaveText("1 of 50");
  await expect(page.locator(".plan-agenda [data-kind=appointment]")).toHaveCount(0);
  await page.goto("/calendar?date=" + day + "&view=month");
  await expect(select).toHaveValue("followups");
  await expect(page.locator(".plan-chip")).toHaveCount(0);
  await select.selectOption("blocks");
  await expect(page.locator(".plan-month .plan-chip")).toHaveCount(2);
  await page.goto("/calendar?date=" + day + "&view=month&item=" + last);
  await expect(select).toHaveValue("all");
  await expect(page.locator(".plan-reminders nav span")).toHaveText("50 of 50");
  await expect(page.locator(".plan-reminders details[open]")).toContainText("4:20 PM");
  await page.goto("/calendar?date=" + day + "&view=month&filter=all&eventq=Special");
  await expect(page.locator(".plan-rollup")).toHaveText("1 follow-up");

  await prisma.calendarEntry.createMany({ data: [
    { workspaceId, title: "Overnight", kind: "BLOCK", timezone: "UTC", startsAt: new Date("2028-02-14T23:30:00Z"), endsAt: new Date("2028-02-15T00:30:00Z") },
    { workspaceId, title: "Closed", kind: "BLOCK", timezone: "UTC", startsAt: new Date("2028-02-16T00:00:00Z"), endsAt: new Date("2028-02-17T00:00:00Z") }
  ] });
  await page.goto("/calendar?date=2028-02-14&view=week&filter=blocks");
  await expect(page.locator(".plan-all-day a")).toHaveText("Closed");
  await expect(page.locator(".plan-slot")).toHaveCount(2);
  await expect(page.locator(".plan-slot").first()).toHaveAccessibleName("Overnight · 11:30 PM – 12:00 AM");
  await expect(page.locator(".plan-slot").last()).toHaveAccessibleName("Overnight · 12:00 AM – 12:30 AM");
});
