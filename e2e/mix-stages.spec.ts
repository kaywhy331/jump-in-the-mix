import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { test, expect, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { axeInPage } from "./axe-in-page";
import { applyRenderedTheme } from "./theme-fixture";

// A Mix sets the Contact stage of the people who start it, and a Mega-Mix can add its stage labels (JITM-09 §2.79).
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", serviceWorkers: "block", actionTimeout: 15_000 });
test.setTimeout(180_000);
const SCREENS = process.env.MIX_STAGE_SCREENS ?? "test-results/mix-stages";
let userId: string, workspaceId: string;
const errors: string[] = [];

test.beforeEach(async ({ context, page }) => {
  errors.length = 0; page.on("pageerror", error => errors.push(error.message));
  userId = (await prisma.user.create({ data: { name: "Stage owner", email: `mix-stage-browser-${randomUUID()}@example.invalid`, emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, name: "Stage fixture", slug: randomUUID(), members: { create: { userId, role: "OWNER" } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC", reviewMixActivation: false } });
  const token = randomUUID();
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
  await context.addCookies([{ name: "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, sameSite: "Strict" }]);
  await mkdir(SCREENS, { recursive: true });
});
test.afterEach(async () => {
  await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  await prisma.userPreference.deleteMany({ where: { userId } });
  await prisma.user.deleteMany({ where: { id: userId } });
  expect(errors).toEqual([]);
});

async function mixWithBeat(name: string) {
  const mix = await prisma.mix.create({ data: { workspaceId, name, status: "ACTIVE", triggerMode: "MANUAL_START" } });
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Check in", channel: "PHONE_CALL", isActive: false, versions: { create: { version: 1, script: "Ask how it went." } } }, include: { versions: true } });
  await prisma.mixStep.create({ data: { mixId: mix.id, stepVersionId: template.versions[0].id, dayOffset: 0, sortOrder: 1 } });
  return mix;
}
async function audit(page: Page, selector: string) {
  expect((await axeInPage(page).include(selector).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
}
/** Screenshots in both themes, with axe on `selector` in each (EVD-01: dark was screenshotted, not audited). */
async function capture(page: Page, name: string, selector?: string) {
  for (const theme of ["light", "dark"] as const) {
    await applyRenderedTheme(page, theme);
    await page.screenshot({ path: `${SCREENS}/${name}-${theme}.png`, fullPage: true });
    if (selector) await audit(page, selector);
  }
  await applyRenderedTheme(page, "light");
}
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

for (const width of [390, 1280]) test(`a Mix's stage moves the person who starts it (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
  await page.goto("/settings/journey");
  await page.getByRole("button", { name: "Use these starting stages", exact: true }).click();
  await expect(page.getByText("Contact stages saved.")).toBeVisible();
  const mix = await mixWithBeat("Qualify the lead");
  const person = await prisma.contact.create({ data: { workspaceId, displayName: "Robin Stage", firstName: "Robin" } });

  // The editor offers the business's stages; choosing one is saved with the Mix.
  await page.goto(`/mixes?mix=${mix.id}&view=edit`);
  await page.locator("summary").filter({ hasText: "Name and start" }).click();
  const stage = page.getByRole("combobox", { name: "Contact stage", exact: true });
  await expect(stage).toHaveValue("");
  await stage.selectOption({ label: "Prospect" });
  await stage.focus();
  await expect(page.getByText("People who start this Mix move to this stage, and only the label changes.", { exact: false })).toBeVisible();
  await capture(page, `editor-stage-${width}`, ".mix-stage-choice");
  // The Mix is already on and this save starts no one, so it is a plain save (TRU-02).
  await page.getByRole("button", { name: "Save Mix", exact: true }).click();
  await expect(page.getByText("Mix saved.")).toBeVisible();
  expect((await prisma.mix.findUniqueOrThrow({ where: { id: mix.id }, include: { stage: true } })).stage?.name).toBe("Prospect");
  await page.goto(`/mixes?mix=${mix.id}`);
  // On a phone the Mix's details are their own pane.
  if (width < 600) await page.getByRole("button", { name: "Details", exact: true }).click();
  await expect(page.getByText("Moves people to the Prospect stage.")).toBeVisible();

  // Contact stages says which Mix sets the stage.
  await page.goto("/settings/journey");
  await page.locator("summary").filter({ hasText: "Prospect" }).click();
  await expect(page.getByText("Set when someone starts Qualify the lead.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Qualify the lead", exact: true })).toBeVisible();
  await capture(page, `contact-stages-${width}`, ".journey-stage-settings[open]");

  // Starting the Mix moves the person, and the history says why.
  await page.goto(`/contacts/${person.id}`);
  await page.getByRole("region", { name: "Mixes", exact: true }).getByRole("button", { name: "Add to a Mix", exact: true }).click();
  await page.getByRole("dialog").getByRole("combobox", { name: "Choose a Mix", exact: true }).selectOption(mix.id);
  await page.getByRole("dialog").getByRole("button", { name: "Add to the Mix", exact: true }).click();
  await expect(page.getByRole("button", { name: "Change stage: Prospect", exact: true })).toBeVisible();
  // Robin was added without a stage event, so they join the first stage on the way, as the worker's pass would (STG-02).
  await expect(page.getByText("Lead → Prospect, set by the Mix “Qualify the lead”.").first()).toBeVisible();
  await capture(page, `profile-stage-${width}`);
  const activity = await prisma.contactActivity.findMany({ where: { workspaceId, contactId: person.id, kind: "SYSTEM" } });
  expect(activity.map(item => item.summary).sort()).toEqual(["Joined Lead. A contact or inquiry arrives · New contact.", "Lead → Prospect, set by the Mix “Qualify the lead”."]);
});

test("adding a Mega-Mix offers its stage labels and links its Mixes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/templates/journeys?journey=real-estate");
  await expect(page.getByText("Stage: New lead").first()).toBeVisible();
  await page.getByRole("button", { name: "Set up this Mega-Mix", exact: true }).click();
  await page.getByRole("button", { name: "Review my setup", exact: true }).click();
  // The review's heading takes the focus one frame later; the keyboard goes on from there.
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? "")).toMatch(/^H[2-4]$/);
  const labels = page.getByRole("checkbox", { name: /Add its stage labels/ });
  await expect(labels).toBeChecked();
  await expect(page.getByText("New lead, Consultation, Home search, Listed, Offer, Under contract, Closed, Past client.", { exact: false })).toBeVisible();
  await expect(page.getByText("This turns on Contact stages.", { exact: false })).toBeVisible();
  await labels.scrollIntoViewIfNeeded();
  await capture(page, "mega-mix-labels-390", "label:has(input[name=addStages])");
  await page.getByRole("checkbox", { name: "I’ve reviewed my journey and preferences." }).check();
  await page.getByRole("button", { name: "Add Real estate Mega-Mix", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your pipeline is ready" })).toBeVisible();
  const stages = await prisma.journeyStage.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
  expect(stages.map(item => item.name)).toEqual(["New lead", "Consultation", "Home search", "Listed", "Offer", "Under contract", "Closed", "Past client"]);
  expect(await prisma.mix.count({ where: { workspaceId, stageId: { not: null } } })).toBe(13);
  expect(await prisma.mixAssignment.count({ where: { workspaceId } })).toBe(0);
  await page.goto("/settings/journey");
  await expect(page.getByText("New lead → Consultation → Home search → Listed → Offer → Under contract → Closed → Past client")).toBeVisible();
});

test("turning on a draft that names a stage says who moves before it starts (UX-01)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/journey");
  await page.getByRole("button", { name: "Use these starting stages", exact: true }).click();
  await expect(page.getByText("Contact stages saved.")).toBeVisible();
  const [lead, prospect] = await prisma.journeyStage.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
  const tag = await prisma.group.create({ data: { workspaceId, name: "Spring list" } });
  const people = await Promise.all(["Ada Moves", "Bo Moves"].map(displayName => prisma.contact.create({ data: { workspaceId, displayName } })));
  await prisma.contactGroupMembership.createMany({ data: people.map(person => ({ contactId: person.id, groupId: tag.id })) });
  await prisma.contactJourney.create({ data: { workspaceId, contactId: people[0].id, stageId: lead.id } });
  const mix = await mixWithBeat("Spring check-in");
  await prisma.mix.update({ where: { id: mix.id }, data: { status: "DRAFT", stageId: prospect.id } });
  await prisma.mixAssignment.create({ data: { workspaceId, mixId: mix.id, groupId: tag.id, mode: "DYNAMIC", assignmentKey: `${workspaceId}:${mix.id}:group:${tag.id}` } });

  // The review preference is off for this owner, and Start Mix still opens the review.
  await page.goto(`/mixes?mix=${mix.id}`);
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await page.locator("summary").filter({ hasText: "Manage Mix" }).click();
  await page.getByRole("button", { name: "Start Mix", exact: true }).click();
  await page.getByRole("button", { name: "Review and start", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Start this Mix?" });
  await expect(dialog.getByText("Starting moves 2 people to Prospect, including 1 now in another stage. Pausing, removing or stopping the Mix doesn’t move them back.")).toBeVisible();
  await capture(page, "stage-review-390", "dialog[open]");
  await dialog.getByRole("button", { name: "Start the Mix", exact: true }).click();
  await expect(page.getByText("Mix saved.")).toBeVisible();
  expect((await prisma.contactJourney.findMany({ where: { contactId: { in: people.map(person => person.id) } } })).map(record => record.stageId)).toEqual([prospect.id, prospect.id]);
});

test("ticking Everyone on an active Mix that names a stage says who moves before saving (UX-02)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/journey");
  await page.getByRole("button", { name: "Use these starting stages", exact: true }).click();
  await expect(page.getByText("Contact stages saved.")).toBeVisible();
  const [lead, prospect] = await prisma.journeyStage.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
  // Cal is in a stage and keeps it; Dot, added before stages and with none, moves (D66).
  const people = await Promise.all(["Cal Stays", "Dot Moves"].map((displayName, index) => prisma.contact.create({ data: { workspaceId, displayName, ...(index ? { createdAt: new Date(Date.now() - 86_400_000) } : {}) } })));
  await prisma.contactJourney.create({ data: { workspaceId, contactId: people[0].id, stageId: lead.id } });
  // Eve is in a stage too, but a tag added in the same save moves her from any stage (UX-08).
  const eve = await prisma.contact.create({ data: { workspaceId, displayName: "Eve Tagged" } });
  await prisma.contactJourney.create({ data: { workspaceId, contactId: eve.id, stageId: lead.id } });
  const vip = await prisma.group.create({ data: { workspaceId, name: "VIP list" } });
  await prisma.contactGroupMembership.create({ data: { contactId: eve.id, groupId: vip.id } });
  const mix = await mixWithBeat("Monthly tips");
  await prisma.mix.update({ where: { id: mix.id }, data: { stageId: prospect.id } });

  await page.goto(`/mixes?mix=${mix.id}&view=edit`);
  await page.locator("summary").filter({ hasText: "Name and start" }).click();
  await page.getByRole("checkbox", { name: /^Everyone/ }).check();
  await page.getByRole("checkbox", { name: /VIP list/ }).check();
  // The review preference is off for this owner; the save still opens a review of the people it adds (COPY-02).
  await page.getByRole("button", { name: "Review and save", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Save these changes?" });
  await expect(dialog.getByText("Saving moves 2 people to Prospect, including 1 now in another stage. Pausing, removing or stopping the Mix doesn’t move them back.")).toBeVisible();
  await capture(page, "stage-review-active-390", "dialog[open]");
  await dialog.getByRole("button", { name: "Save the Mix", exact: true }).click();
  await expect(page.getByText("Mix saved.")).toBeVisible();
  expect(await Promise.all([...people, eve].map(async person => (await prisma.contactJourney.findUnique({ where: { contactId: person.id } }))?.stageId))).toEqual([lead.id, prospect.id, prospect.id]);
});

test("a tag added while a Mix is paused is reviewed when the Mix starts again, with the people Everyone takes in (D65, UX-09)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings/journey");
  await page.getByRole("button", { name: "Use these starting stages", exact: true }).click();
  await expect(page.getByText("Contact stages saved.")).toBeVisible();
  const [lead, prospect] = await prisma.journeyStage.findMany({ where: { workspaceId }, orderBy: { position: "asc" } });
  // Fay is in a stage and in the tag the owner adds while the Mix is paused. Sam was added before stages, has none and
  // has no place in the Mix yet, so Everyone takes him in when it starts again (D66).
  const fay = await prisma.contact.create({ data: { workspaceId, displayName: "Fay Referred" } });
  await prisma.contactJourney.create({ data: { workspaceId, contactId: fay.id, stageId: lead.id } });
  const referrals = await prisma.group.create({ data: { workspaceId, name: "Referrals" } });
  await prisma.contactGroupMembership.create({ data: { contactId: fay.id, groupId: referrals.id } });
  const sam = await prisma.contact.create({ data: { workspaceId, displayName: "Sam Restored", createdAt: new Date(Date.now() - 86_400_000) } });
  const mix = await mixWithBeat("Monthly tips");
  await prisma.mix.update({ where: { id: mix.id }, data: { status: "PAUSED", audienceEveryone: true, stageId: prospect.id } });

  // Adding the tag while the Mix stays paused moves no one yet.
  await page.goto(`/mixes?mix=${mix.id}&view=edit`);
  await page.locator("summary").filter({ hasText: "Name and start" }).click();
  await expect(page.getByRole("combobox", { name: "After saving", exact: true })).toHaveValue("PAUSED");
  await page.getByRole("checkbox", { name: /Referrals/ }).check();
  await page.getByRole("button", { name: "Save Mix", exact: true }).click();
  await expect(page.getByText("Mix saved.")).toBeVisible();
  expect(await prisma.contactJourney.findUnique({ where: { contactId: fay.id } })).toMatchObject({ stageId: lead.id });

  // The review preference is off for this owner, and Start Mix on the paused Mix still opens the review of turning it
  // back on (#139's resume review), which names the tag added while paused and counts Fay and Sam.
  await page.goto(`/mixes?mix=${mix.id}`);
  await page.getByRole("button", { name: "Details", exact: true }).click();
  await page.locator("summary").filter({ hasText: "Manage Mix" }).click();
  await page.getByRole("button", { name: "Start Mix", exact: true }).click();
  await page.getByRole("button", { name: "Review and turn on", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Turn this Mix back on?" });
  await expect(dialog.getByText("It also starts the people in the tag added while it was paused.")).toBeVisible();
  await expect(dialog.getByText("Turning it back on moves 2 people to Prospect, including 1 now in another stage. Pausing, removing or stopping the Mix doesn’t move them back.")).toBeVisible();
  await capture(page, "stage-review-resume-390", "dialog[open]");
  await dialog.getByRole("button", { name: "Turn it back on", exact: true }).click();
  await expect(page.getByText("Mix saved.")).toBeVisible();
  expect(await Promise.all([fay, sam].map(async person => (await prisma.contactJourney.findUnique({ where: { contactId: person.id } }))?.stageId))).toEqual([prospect.id, prospect.id]);
});

test("Remove on a paused Everyone Mix says it stops the Mix for the person, and Resume brings it back (D64, UX-10)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The Mix is paused: it still offers Resume once Rae is removed (UX-10).
  const mix = await mixWithBeat("Monthly tips");
  await prisma.mix.update({ where: { id: mix.id }, data: { audienceEveryone: true, status: "PAUSED" } });
  const rae = await prisma.contact.create({ data: { workspaceId, displayName: "Rae Removed" } });
  await prisma.mixAssignment.create({ data: { workspaceId, mixId: mix.id, contactId: rae.id, mode: "DYNAMIC", assignmentKey: `${workspaceId}:${mix.id}:audience:${rae.id}`, startDate: new Date() } });

  // The profile's Mixes section has a row per Mix with its own menu (D77, JITM-09 §2.32).
  const row = page.getByRole("region", { name: "Mixes", exact: true }).getByRole("listitem").filter({ has: page.getByText("Monthly tips", { exact: true }) });
  await page.goto(`/contacts/${rae.id}`);
  await row.getByRole("button", { name: "Options for Monthly tips: Mix paused", exact: true }).click();
  await page.getByRole("dialog", { name: "Monthly tips", exact: true }).getByRole("button", { name: "Remove from this Mix…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Remove Rae Removed from Monthly tips?" });
  await expect(dialog.getByText("This Mix is for Everyone, so removing stops it for Rae Removed: its follow-ups still to come are removed, and saving or starting the Mix again won’t add them back, but you can resume it here. Completed history stays.")).toBeVisible();
  await capture(page, "remove-everyone-390", "dialog[open]");
  await dialog.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Mix removed.")).toBeVisible();
  expect(await prisma.mixStop.count({ where: { workspaceId, mixId: mix.id, contactId: rae.id } })).toBe(1);

  // The row reads Stopped, its menu says Resume gives Rae her place back once the paused Mix is on (UX-10, COPY-01), and
  // Resume does.
  await row.getByRole("button", { name: "Options for Monthly tips: Stopped", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Monthly tips", exact: true });
  await expect(menu.getByText("Stopped for Rae Removed when you removed them from this Mix for Everyone, so saving or starting it again won’t add them back. Resuming gives them their place in it back, and it prepares their follow-ups once the Mix is on.", { exact: true })).toBeVisible();
  await menu.getByRole("button", { name: "Resume for Rae Removed", exact: true }).click();
  await expect(page.getByText("Mix resumed. It isn’t on, so nothing is prepared until you turn it on.", { exact: true })).toBeVisible();
  await expect(row).toContainText("Mix paused");
  expect((await prisma.mixAssignment.findUniqueOrThrow({ where: { assignmentKey: `${workspaceId}:${mix.id}:audience:${rae.id}` } })).isActive).toBe(true);
});

test("the stage choices fit 320px with 200% text and work from the keyboard (EVD-01)", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const style = document.createElement("style"); style.textContent = "html { font-size: 200% !important; }"; document.head.append(style); }));
  await page.goto("/settings/journey");
  await page.getByRole("button", { name: "Use these starting stages", exact: true }).click();
  await expect(page.getByText("Contact stages saved.")).toBeVisible();
  const mix = await mixWithBeat("Qualify the lead");
  const prospect = await prisma.journeyStage.findFirstOrThrow({ where: { workspaceId, name: "Prospect" } });
  await prisma.mix.update({ where: { id: mix.id }, data: { stageId: prospect.id } });

  await page.goto(`/mixes?mix=${mix.id}&view=edit`);
  await page.locator("summary").filter({ hasText: "Name and start" }).click();
  const stage = page.getByRole("combobox", { name: "Contact stage", exact: true });
  await expect(stage).toHaveValue(prospect.id);
  await stage.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Manage Contact stages", exact: true })).toBeFocused();
  await stage.scrollIntoViewIfNeeded();
  expect(await noSidewaysScroll(page)).toBe(true);
  await capture(page, "editor-stage-320-200");

  await page.goto("/settings/journey");
  await page.locator("summary").filter({ hasText: "Prospect" }).click();
  const link = page.getByRole("link", { name: "Qualify the lead", exact: true });
  await link.focus();
  await expect(link).toBeFocused();
  expect(await noSidewaysScroll(page)).toBe(true);
  await capture(page, "contact-stages-320-200");

  await page.goto("/templates/journeys?journey=contractor");
  await page.getByRole("button", { name: "Set up this Mega-Mix", exact: true }).click();
  await page.getByRole("button", { name: "Review my setup", exact: true }).click();
  // The review's heading takes the focus one frame later; the keyboard goes on from there.
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName ?? "")).toMatch(/^H[2-4]$/);
  const labels = page.getByRole("checkbox", { name: /Add its stage labels/ });
  await labels.focus();
  await page.keyboard.press("Space");
  await expect(labels).not.toBeChecked();
  await page.keyboard.press("Space");
  await expect(labels).toBeChecked();
  await labels.scrollIntoViewIfNeeded();
  expect(await noSidewaysScroll(page)).toBe(true);
  await capture(page, "mega-mix-labels-320-200");
});
