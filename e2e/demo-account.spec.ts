import { expect, test, type Page } from "@playwright/test";
import { axeInPage } from "./axe-in-page";

const navigation = (page: Page) => page.getByRole("navigation", { name: "Primary navigation" });
const today = (page: Page) => page.locator('[data-today-section="today"]');
const review = (page: Page) => page.locator(".follow-up-review-sheet[open]");

async function isolated(page: Page) {
  const shell = page.locator(".app-shell[data-demo]");
  await expect(shell).toBeVisible();
  await expect(navigation(page).getByRole("button")).toHaveText(["Today", "Contacts", "Mixes"]);
  await expect(shell.locator('a:not([href="/"]):not([href^="#"]), form[action], [data-quick-add]')).toHaveCount(0);
  await expect(shell.getByText(/settings|quick add|sign out|my account|billing/i)).toHaveCount(0);
  expect((await page.context().cookies()).map(c => c.name)).not.toContain(process.env.AUTH_COOKIE_NAME ?? "jitm_session");
}

function watchRequests(page: Page) {
  const calls: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (!["GET", "HEAD"].includes(request.method()) || path.startsWith("/api/")) calls.push(path);
  });
  return calls;
}

test("Today matches the Contacts and Mixes pane edges on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.goto("/demo");
  await expect(review(page)).toBeVisible();
  for (const width of [2560, 1920, 1700, 1699, 1440, 1200]) {
    await page.setViewportSize({ width, height: 1000 });
    const wide = width >= 1700;
    const edge = async (selector: string) => {
      const bounds = await page.locator(selector).boundingBox();
      return Math.round(bounds!.x);
    };
    const left = await edge(".app-main");
    const directoryEnd = left + (wide ? 440 : 360);
    for (const [section, body, side] of [
      ["Today", ".follow-up-review-sheet[open]", ".follow-up-review-sheet[open] .review-person-context"],
      ["Contacts", ".contacts-selected", ".contact-profile-details"],
      ["Mixes", ".mix-edit-columns", ".mix-context-pane"]
    ]) {
      await navigation(page).getByText(section, { exact: true }).click();
      await expect(page.locator(body)).toBeVisible();
      expect(await edge(".app-main > .page")).toBe(left);
      expect(await edge("h1:visible")).toBe(left + 24);
      expect(await edge(body)).toBe(directoryEnd);
      if (wide) expect(await edge(side)).toBe(width - 340);
      if (section === "Today") {
        const details = review(page).locator(".review-person-context details");
        await expect(details).toHaveJSProperty("open", wide);
        await review(page).getByRole("button", { name: "Later", exact: true }).click({ trial: true });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test("the real Today queue and review keep drafts and outcomes private to this tab", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "View demo account" })).toHaveAttribute("href", "/demo");
  await page.getByRole("link", { name: "Try the demo", exact: true }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page).toHaveTitle("Today · Alex’s demo · Jump in the Mix");
  await isolated(page);
  const calls = watchRequests(page);
  await expect(today(page).locator(".jump-task-card")).toHaveCount(3);
  await today(page).getByRole("button", { name: "Review message for John Rivera" }).click();
  const message = review(page).getByLabel("Your message");
  await expect(message).toHaveValue(/^Hi John, it’s Alex/);
  await message.fill("Practice in the first tab");
  await review(page).getByRole("button", { name: "Preview text" }).click();
  const preview = page.getByRole("dialog", { name: "Preview text" });
  await expect(preview).toContainText("Practice in the first tab");
  await expect(preview.locator(".mix-preview-portrait")).toBeVisible();
  await expect(preview.getByText("This demo won’t send a message.")).toBeVisible();
  await expect(preview.locator("a,form")).toHaveCount(0);
  await preview.getByRole("button", { name: /Mark sent/ }).click();
  await expect(today(page).locator(".jump-task-card")).toHaveCount(2);
  await expect(page.locator("[data-demo-result]")).toContainText("Marked sent");
  await expect(page.locator("[data-demo-result]")).toContainText("Next reminder · Email · Tomorrow");
  await expect(page.locator('[data-today-section="upcoming"]')).not.toHaveAttribute("open", "");

  const second = await context.newPage();
  await second.goto("/demo");
  await expect(today(second).locator(".jump-task-card")).toHaveCount(3);
  await expect(today(second).locator(".jump-card-lead")).toContainText("Hi John, it’s Alex");
  await second.close();

  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(today(page).locator(".jump-card-lead")).toContainText("Practice in the first tab");
  await page.reload();
  await expect(today(page).locator(".jump-card-lead")).toContainText("Hi John, it’s Alex");
  expect(calls).toEqual([]);
});

test("review an email, move a Beat, skip a call and restore the starting list", async ({ page }) => {
  await page.goto("/demo");
  const calls = watchRequests(page);
  await today(page).getByRole("button", { name: "Review message for Sam Taylor" }).click();
  await expect(review(page).getByLabel("Subject")).toHaveValue("Your quote from Alex");
  await review(page).getByLabel("Subject").fill("Practice subject");
  await review(page).getByRole("button", { name: "Later", exact: true }).click();
  await page.getByRole("dialog", { name: "Do this later" }).getByRole("button", { name: "Tomorrow" }).click();
  await expect(today(page).locator(".jump-task-card")).toHaveCount(2);
  const upcoming = page.locator('[data-today-section="upcoming"]');
  await upcoming.getByRole("button", { name: "Review message for Sam Taylor" }).click();
  await expect(review(page).getByLabel("Subject")).toHaveValue("Practice subject");
  await review(page).getByRole("button", { name: "Discard edits" }).click();
  await expect(review(page).getByLabel("Subject")).toHaveValue("Your quote from Alex");
  await review(page).getByRole("button", { name: /Mark sent/ }).click();
  await today(page).getByRole("button", { name: "Review call for Jordan Lee" }).click();
  await expect(review(page)).toContainText("Ask Jordan if now is a good time");
  await review(page).getByRole("button", { name: "Later", exact: true }).click();
  await page.getByRole("button", { name: "Skip Beat" }).click();
  await expect(today(page).locator(".jump-task-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(today(page).locator(".jump-task-card")).toHaveCount(3);
  await isolated(page);
  expect(calls).toEqual([]);
});

test("the contact directory and Mix preview use one template across people", async ({ page }) => {
  const calls = watchRequests(page);
  await page.goto("/demo");
  await expect(today(page).locator(".jump-person-avatar .mix-preview-portrait")).toHaveCount(3);
  await navigation(page).getByText("Contacts").click();
  await expect(page).toHaveTitle("Contacts · Alex’s demo · Jump in the Mix");
  const search = page.getByRole("searchbox", { name: "Search contacts" });
  await search.fill("Sam");
  await search.press("Enter");
  await expect(search).toHaveValue("Sam");
  await expect(page.locator("form.contact-header-search")).toHaveAttribute("data-live-filter", "false");
  await expect(page.locator(".contact-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Sam Taylor" }).click();
  await expect(page.getByText("sam.taylor@example.invalid")).toBeVisible();
  await expect(page.locator(".profile-avatar .mix-preview-portrait")).toBeVisible();
  await isolated(page);
  await page.getByRole("button", { name: "Preview Mix" }).click();
  const beats = page.locator(".mix-beat-preview");
  await expect(beats.getByText(/Hi Sam, it’s Alex/)).toBeVisible();
  await page.getByLabel("Person for preview").selectOption({ label: "John Rivera" });
  await expect(beats.getByText(/Hi John, it’s Alex/)).toBeVisible();
  await beats.getByText("Ask about questions").click();
  await expect(beats.getByText("Your quote from Alex")).toBeVisible();
  await page.getByLabel("Person for preview").selectOption("");
  await expect(beats.getByText("First Name", { exact: true }).first()).toBeVisible();
  await isolated(page);
  expect(calls).toEqual([]);
  await expect(page).toHaveURL(/\/demo$/);
  await page.getByRole("link", { name: "Exit demo" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("the Mix library opens on mobile and a contact leads back to that same draft", async ({ page }) => {
  await page.goto("/demo");
  const calls = watchRequests(page);
  await navigation(page).getByText("Mixes").click();
  await page.locator(".mix-library-item").click();
  await expect(page.locator(".mix-beat-preview")).toBeVisible();
  await navigation(page).getByText("Contacts").click();
  await page.getByRole("button", { name: "John Rivera" }).click();
  await page.getByRole("button", { name: "Review follow-up" }).click();
  await review(page).getByLabel("Your message").fill("John’s practice draft");
  await review(page).locator(".review-dates summary").click();
  await review(page).getByText("Tomorrow", { exact: true }).click();
  await expect(review(page).getByLabel("Subject")).toHaveValue("Your quote from Alex");
  await review(page).locator(".review-dates summary").click();
  await review(page).getByRole("link", { name: "Today", exact: true }).click();
  await expect(review(page).getByLabel("Your message")).toHaveValue("John’s practice draft");
  expect(calls).toEqual([]);
});

test("Today keeps a phone draft across portrait and landscape split views without a live write", async ({ page }) => {
  await page.setViewportSize({ width: 767, height: 1024 });
  await page.goto("/demo");
  const calls = watchRequests(page);
  const progress = page.getByRole("progressbar", { name: "Follow-ups completed today" });
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await expect(progress).toHaveAttribute("aria-valuemax", "3");
  await expect(review(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Start with John" }).click();
  const panel = review(page);
  await expect(panel.locator(".review-back")).toBeVisible();
  const draft = panel.getByLabel("Your message");
  await draft.fill("My practice draft");
  await panel.getByRole("button", { name: "Record outcome" }).click();
  await panel.getByRole("radio", { name: "Rescheduled" }).check();
  await expect(panel.locator(".review-reschedule")).toBeVisible();
  await panel.getByRole("radio", { name: "Sent", exact: true }).check();
  await expect(panel.locator(".review-reschedule")).toHaveCount(0);
  await panel.getByLabel(/Outcome note/).fill("Demo visit");
  for (const [width, height] of [[768, 1024], [834, 1147], [1216, 832]]) {
    await page.setViewportSize({ width, height });
    await expect(panel.locator(".review-back")).toBeHidden();
    await expect(today(page).getByRole("button", { name: "Review message for Sam Taylor" })).toBeVisible();
    await expect(panel.getByLabel(/Outcome note/)).toHaveValue("Demo visit");
    expect(await panel.evaluate(el => el.matches(":modal"))).toBe(false);
  }
  await expect(panel.getByLabel(/Outcome note/)).toHaveValue("Demo visit");
  await panel.getByRole("button", { name: "Message", exact: true }).click();
  await expect(draft).toHaveValue("My practice draft");
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByRole("button", { name: "Record outcome" }).click();
  await panel.getByRole("button", { name: "Save outcome" }).click();
  await expect(page.locator("[data-demo-result]")).toContainText("Next reminder");
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  await page.getByRole("button", { name: /Next up · Sam/ }).click();
  await expect(panel.getByLabel("Subject")).toBeVisible();
  await panel.getByRole("button", { name: /Close Follow up/ }).click();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  expect(calls).toEqual([]);
});

test("an unfinished outcome stays with the right person when switching tablet rows", async ({ page }) => {
  await page.setViewportSize({ width: 834, height: 1147 });
  await page.goto("/demo");
  const calls = watchRequests(page);
  const panel = review(page);
  const cue = today(page).getByText("Outcome in progress");
  await expect(panel.getByLabel("Your message")).toHaveValue(/^Hi John/);
  await panel.getByRole("button", { name: "Record outcome" }).click();
  await panel.getByRole("radio", { name: "Sent", exact: true }).check();
  await panel.getByLabel(/Outcome note/).fill("Give John a call");
  await today(page).getByRole("button", { name: "Review message for Sam Taylor" }).click();
  await expect(panel.getByLabel("Subject")).toBeVisible();
  await expect(cue.filter({ visible: true })).toHaveCount(1);
  await today(page).getByRole("button", { name: "Review message for John Rivera" }).click();
  await expect(panel.getByLabel(/Outcome note/)).toHaveValue("Give John a call");
  await expect(cue.filter({ visible: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "Save outcome" }).click();
  await expect(page.locator("[data-demo-result]")).toContainText("Marked sent");
  await expect(cue.filter({ visible: true })).toHaveCount(0);
  expect(calls).toEqual([]);
});

test("old guided-demo bookmarks open the preview and never grant account access", async ({ page }) => {
  await page.goto("/jumps?demo=1");
  await expect(page).toHaveURL(/\/demo$/);
  await isolated(page);
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  const demo = page.getByRole("link", { name: "View demo account" });
  if (await demo.count()) {
    await expect(page.locator("#email")).toHaveValue("");
    await expect(page.locator("#password")).toHaveValue("");
    await demo.click();
    await expect(page).toHaveURL(/\/demo$/);
    await isolated(page);
  }
});

test("shared sections work with keyboard navigation and keep text accessible", async ({ page }) => {
  await page.goto("/demo");
  for (const label of ["Today", "Contacts", "Mixes"]) {
    await navigation(page).getByRole("button", { name: label }).press("Enter");
    await expect(page.locator("main h1:visible").first()).toBeFocused();
    expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  }
});
