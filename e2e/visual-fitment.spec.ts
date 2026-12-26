import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createPendingJumpFixture, removePendingJumpFixture } from "./pending-jump-fixture";
import { textBelowFloor } from "./text-floor";
import { openMixPane } from "./mix-panes";

const userEmail = process.env.E2E_USER_EMAIL ?? "demo@jumpinthemix.local";
const userPassword = process.env.E2E_USER_PASSWORD ?? "JumpInTheMix123!";

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(userEmail);
  await page.getByLabel("Password", { exact: true }).fill(userPassword);
  await Promise.all([
    page.waitForURL(/\/(jumps|onboarding)(\?|$)/),
    page.getByRole("button", { name: "Sign in" }).click()
  ]);
}

async function expectNoHorizontalOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth
  }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1);
}

async function expectNoClippedControls(page: Page) {
  const clipped = await page.locator("button:visible, a.button:visible, summary.button:visible").evaluateAll((elements) => elements.flatMap((element) => {
    if (element.getAttribute("aria-label") === "Open Next.js Dev Tools" || element.classList.contains("sr-only")) return [];
    // The phone Quick Add button's speech-bubble tail is drawn below the circle on purpose.
    if (element.matches(".mobile-nav .nav-quick-add")) return [];
    const control = element as HTMLElement;
    const rect = control.getBoundingClientRect();
    // An open sheet or dialog is its own container, even when its markup sits inside a card.
    const container = control.closest("dialog, .sheet-panel") ? null : control.closest(".card, .jump-task-card, .contact-row, .mix-card") as HTMLElement | null;
    const containerRect = container?.getBoundingClientRect();
    const clippedByOwnBox = control.scrollWidth > control.clientWidth + 1 || control.scrollHeight > control.clientHeight + 1;
    const outsideContainer = Boolean(containerRect && (rect.left < containerRect.left - 1 || rect.right > containerRect.right + 1));
    return clippedByOwnBox || outsideContainer ? [{
      tag: control.tagName,
      className: control.className,
      ariaLabel: control.getAttribute("aria-label"),
      text: control.innerText.trim(),
      clippedByOwnBox,
      outsideContainer
    }] : [];
  }));
  expect(clipped).toEqual([]);
}

async function expectReadableMeaningfulText(page: Page) {
  expect(await textBelowFloor(page)).toEqual([]);
}

test("core design primitives match the visual baseline", async ({ page }, testInfo) => {
  test.skip(process.env.PLAYWRIGHT_CAPTURE === "off", "Visual comparison requires screenshot capture.");
  test.skip(testInfo.project.name !== "desktop-chromium", "The canonical visual baseline runs once.");
  const css = ["base", "components", "design-tokens"].map(name => readFileSync(`src/styles/${name}.css`, "utf8")).join("\n");
  await page.setViewportSize({ width: 720, height: 420 });
  await page.setContent(`<style>${css}</style><main id="design-fixture" style="width:680px;padding:28px;display:grid;gap:20px;background:var(--surface-soft)"><section class="card" style="margin:0;display:grid;grid-template-columns:1fr auto;gap:16px"><div style="height:18px;width:180px;border-radius:9px;background:var(--ink)"></div><span class="status-pill done" style="width:72px;height:28px"></span><div style="grid-column:1/-1;height:12px;width:72%;border-radius:6px;background:var(--line)"></div><div class="button primary" style="width:148px;height:46px"></div></section><section style="display:flex;gap:12px"><div class="button" style="width:112px;height:46px"></div><div class="button danger" style="width:112px;height:46px"></div><div class="icon-button" style="display:grid;place-items:center"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg></div></section></main>`);
  await expect(page.locator("#design-fixture")).toHaveScreenshot("core-design-primitives.png", { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.01 });
});

test("core pages preserve clean fitment without horizontal overflow", async ({ page }) => {
  await signIn(page);
  for (const route of ["/jumps", "/contacts", "/mixes", "/settings", "/account"]) {
    await page.goto(route);
    await expect(page.locator("main")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});

test("desktop personal account and settings cards share a common top edge", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop alignment is checked once.");
  await signIn(page);

  await page.goto("/account");
  const accountCards = page.locator(".account-grid > .card");
  await expect(accountCards.nth(1)).toBeVisible();
  const firstAccount = await accountCards.nth(0).boundingBox();
  const secondAccount = await accountCards.nth(1).boundingBox();
  expect(firstAccount).not.toBeNull();
  expect(secondAccount).not.toBeNull();
  expect(Math.abs(firstAccount!.y - secondAccount!.y)).toBeLessThanOrEqual(1);

  await page.goto("/settings");
  await expect(page.locator(".settings-hub-grid > .settings-hub-card").first()).toBeVisible();
  // Settings is a single column of flat rows (design consistency, 2026-09-23): rows share one edge and width.
  const settingsRows = await page.locator(".settings-hub-grid > .settings-hub-card").evaluateAll(rows => rows.map(row => { const box = row.getBoundingClientRect(); return { x: box.x, width: box.width, y: box.y, height: box.height }; }));
  expect(settingsRows.length).toBeGreaterThan(3);
  for (const row of settingsRows) { expect(Math.abs(row.x - settingsRows[0].x)).toBeLessThanOrEqual(1); expect(Math.abs(row.width - settingsRows[0].width)).toBeLessThanOrEqual(1); }
  for (let index = 1; index < settingsRows.length; index++) expect(settingsRows[index].y).toBeGreaterThanOrEqual(settingsRows[index - 1].y + settingsRows[index - 1].height - 1);
});

test("mobile navigation fills the footer with five evenly spaced controls", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile geometry is checked once.");
  await signIn(page);
  await page.goto("/jumps");
  // The loading screen shows the same navigation, so wait for the page behind it.
  await expect(page.locator("#workspace-main").getByRole("heading", { level: 1, name: "Today", exact: true })).toBeVisible();

  for (const width of [320, 390, 430, 767, 768, 844, 900]) {
    const height = width === 844 ? 390 : 844;
    await page.setViewportSize({ width, height });
    const footer = page.locator(".mobile-nav");
    const controls = footer.locator("a.nav-link:visible, button.nav-quick-add:visible");
    await expect(controls).toHaveCount(5);
    if (height <= 480) {
      // JITM-07 §2.26: short-screen navigation stays reachable in scrolling flow.
      await expect(footer).toHaveCSS("position", "static");
      await footer.scrollIntoViewIfNeeded();
    } else {
      await expect(footer).toHaveCSS("position", "fixed");
    }
    const footerBox = (await footer.boundingBox())!;
    expect(Math.abs(footerBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(footerBox.width - width)).toBeLessThanOrEqual(1);
    if (height > 480) expect(Math.abs(footerBox.y + footerBox.height - height)).toBeLessThanOrEqual(1);
    else {
      expect(footerBox.y).toBeGreaterThanOrEqual(0);
      expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(height);
    }
    for (let index = 0; index < 5; index += 1) {
      const box = (await controls.nth(index).boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.x + box.width / 2 - width * (index + 0.5) / 5)).toBeLessThanOrEqual(1);
      expect(box.y).toBeGreaterThanOrEqual(footerBox.y);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    await expectNoHorizontalOverflow(page);
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    for (const { width, height, side, bottom } of [
      { width: 390, height: 844, side: 0, bottom: 34 },
      { width: 844, height: 390, side: 44, bottom: 21 }
    ]) {
      await page.setViewportSize({ width, height });
      await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { left: side, right: side, bottom } });
      // JITM-07 §2.26 also applies with sideways-phone safe-area insets.
      if (height <= 480) await page.locator(".mobile-nav").scrollIntoViewIfNeeded();
      const footer = (await page.locator(".mobile-nav").boundingBox())!;
      expect(footer.height).toBe(67 + bottom);
      const controls = page.locator(".mobile-nav a.nav-link:visible, .mobile-nav button.nav-quick-add:visible");
      for (let index = 0; index < 5; index += 1) {
        const box = (await controls.nth(index).boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(side);
        expect(box.x + box.width).toBeLessThanOrEqual(width - side);
        expect(box.y + box.height).toBeLessThanOrEqual((height <= 480 ? footer.y + footer.height : height) - bottom);
        expect(Math.abs(box.x + box.width / 2 - (side + (width - side * 2) * (index + 0.5) / 5))).toBeLessThanOrEqual(1);
      }
    }
  } finally {
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
    await cdp.detach();
  }
  await page.locator(".mobile-nav .nav-quick-add").click();
  await expect(page.getByRole("dialog", { name: "Quick Add", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".mobile-nav .nav-quick-add")).toBeFocused();

  await page.setViewportSize({ width: 901, height: 900 });
  await expect(page.locator(".mobile-nav")).toBeHidden();
  await expect(page.locator(".sidebar")).toBeVisible();
});

test("meaningful text remains readable on phone-sized screens", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  test.skip(testInfo.project.name !== "mobile-chromium", "Phone typography is checked once.");
  await signIn(page);
  for (const route of [
    "/jumps",
    "/contacts",
    "/contacts/new",
    "/contacts/import",
    "/contacts/custom-fields",
    "/mixes",
    "/templates",
    // The Mega-Mix library and its preview, including each Mix's "Stage:" line (A11Y-01).
    "/templates/journeys",
    "/settings",
    "/settings/business",
    "/settings/business/details",
    "/settings/business/signatures",
    "/settings/jump-date-types",
    "/settings/notifications",
    "/account",
    "/help"
  ]) {
    await page.goto(route);
    await expect(page.locator("main")).toBeVisible();
    await expectReadableMeaningfulText(page);
  }
});

test("mobile text actions stay readable instead of collapsing into blank controls", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "Mobile header geometry is checked once.");
  await signIn(page);
  await page.goto("/templates");
  // Collection tabs keep their words; creating waits with the other tools behind one labelled icon (JITM-07 §2.18).
  for (const label of ["My Mixes", "Mega-Mixes", "Marketplace"]) {
    const action = page.locator(".mix-library-tabs").getByRole("link", { name: label, exact: true });
    await expect(action).toBeVisible();
    const box = await action.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThan(60);
  }
  const tools = page.getByRole("button", { name: "More Mix tools", exact: true });
  await expect(tools).toBeVisible();
  const toolsBox = (await tools.boundingBox())!;
  expect(Math.min(toolsBox.width, toolsBox.height)).toBeGreaterThanOrEqual(44);
  await expectNoHorizontalOverflow(page);
});

test("global Quick Add previews natural-language capture before continuing", async ({ page }) => {
  await signIn(page);
  await page.goto("/jumps");
  await page.getByRole("button", { name: "Quick Add", exact: true }).first().click();
  const dialog = page.getByRole("dialog", { name: "Quick Add" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("What do you want to remember?").fill("Follow up with Jordan next Monday about the proposal");
  await dialog.getByRole("button", { name: "Review updates", exact: true }).click();
  await expect(dialog.getByText(/Check each item/)).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Name or search for someone" })).toHaveValue("Jordan");
  await expect(dialog.getByRole("checkbox", { name: "Follow-up" })).toBeChecked();
  await expect(dialog.getByRole("button", { name: /^Save all \d+$/ })).toBeVisible();
  await dialog.getByRole("button", { name: "Close Quick Add" }).click();
  await page.getByRole("dialog", { name: "Discard this Quick Add draft?" }).getByRole("button", { name: "Discard draft", exact: true }).click();
  await expect(dialog).toBeHidden();
});

test("settings hub opens focused personal scheduling controls", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  const preferences = page.getByRole("link", { name: /Personal preferences/ });
  await expect(preferences).toBeVisible();
  await preferences.click();
  await expect(page).toHaveURL(/\/account\/preferences$/);
  await expect(page.getByRole("heading", { name: "Personal preferences" })).toBeVisible();
  await page.getByRole("link", { name: /^Profile/ }).click();
  await expect(page.getByLabel("Display name")).toBeVisible();
  const timezone = page.locator(".timezone-current").filter({ hasText: "Personal timezone" });
  await expect(timezone).toBeVisible();
  await timezone.getByRole("button", { name: "Change personal timezone" }).click();
  const timezoneDialog = page.getByRole("dialog", { name: "Choose a timezone" });
  await expect(timezoneDialog.getByRole("searchbox", { name: "Search timezones" })).toBeVisible();
  await timezoneDialog.getByRole("button", { name: "Close timezone picker" }).click();
  await page.goto("/account/preferences");
  await page.getByRole("link", { name: /^Working hours and scheduling/ }).click();
  await expect(page.getByLabel("Default follow-up time")).toBeVisible();
  await expect(page.getByLabel("Quiet hours begin")).toBeVisible();
  await expect(page.getByLabel("Quiet hours end")).toBeVisible();
  await expect(page.getByLabel("Weekend scheduling")).toBeVisible();
});

test("public single-user product story remains focused and responsive", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The public viewport matrix runs once.");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "You meant to follow up. Then work happened." })).toBeVisible();
    await expect(page.locator(".mixes-for a[aria-current='page']")).toHaveCount(0);
    await expect(page.locator(".mixes-for a")).toHaveCount(5);
    await expect(page.locator(".hero-actions").getByRole("link", { name: "Join the waitlist" })).toHaveAttribute("href", "/waitlist");
    await expect(page.locator("main")).not.toContainText(/\b(?:pricing|billing|subscription|upgrade|downgrade|team|organization|stripe|google contacts|ai provider)\b/i);
    await expectNoHorizontalOverflow(page);
  }
});

test("confirmation dialogs restore focus and accessibility preferences remain usable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Accessibility preference modes are covered once.");
  await page.emulateMedia({ reducedMotion: "reduce", forcedColors: "active" });
  await signIn(page);
  await page.goto("/account?section=security");
  const trigger = page.getByRole("button", { name: "Sign out everywhere…" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Sign out everywhere?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expectNoHorizontalOverflow(page);

  // Archiving moved from a per-row menu to the contact's own page, in its ••• menu (D77).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/contacts");
  await page.locator(".contact-main").first().click();
  await expect(page).toHaveURL(/\/contacts\/[^/?]+$/);
  const menuTrigger = page.getByRole("button", { name: /^More options for / });
  await menuTrigger.click();
  // Archive acts at once, with Undo on Contacts (D88), so the menu holds it directly.
  await expect(page.getByRole("button", { name: "Archive contact", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menuTrigger).toBeFocused();
});

test("Quick Add shortcuts continue into actionable contact journeys", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The stateful shortcut journeys run once.");
  await signIn(page);

  // The single-key shortcut can be turned off in Personal preferences (WCAG 2.1.4); it is on by default.
  await page.goto("/account/preferences");
  const shortcutSwitch = page.getByRole("switch", { name: "Quick Add keyboard shortcut (N)", exact: true });
  await expect(shortcutSwitch).toBeChecked();
  await shortcutSwitch.uncheck();
  await page.goto("/jumps");
  const quickAdd = page.getByRole("button", { name: "Quick Add", exact: true }).first();
  const quickAddDialog = page.getByRole("dialog", { name: "Quick Add", exact: true });
  const today = page.getByRole("heading", { name: "Today", exact: true, level: 1 });
  await expect(quickAdd).not.toHaveAttribute("aria-keyshortcuts", "N");
  await today.click(); await page.keyboard.press("n");
  await expect(quickAddDialog).toBeHidden();
  await page.goto("/account/preferences");
  await shortcutSwitch.check();
  await page.goto("/jumps");
  await expect(quickAdd).toHaveAttribute("aria-keyshortcuts", "N");
  await today.click(); await page.keyboard.press("n");
  await expect(quickAddDialog).toBeVisible();
  await quickAddDialog.getByRole("button", { name: "Close Quick Add", exact: true }).click();
  await expect(quickAddDialog).toBeHidden();
  await page.goto("/contacts");
  await page.getByRole("searchbox", { name: "Search contacts" }).fill("n");
  await expect(quickAddDialog).toBeHidden();

  await page.goto("/jumps");
  await page.getByRole("button", { name: "Quick Add", exact: true }).first().click();
  await page.getByRole("dialog", { name: "Quick Add" }).getByText("Other ways to add", { exact: true }).click();
  await page.getByRole("dialog", { name: "Quick Add" }).getByRole("link", { name: /Add a person/ }).click();
  await expect(page).toHaveURL(/\/contacts\/new$/);
  await expect(page.getByRole("heading", { name: "Add a contact" })).toBeVisible();

  await page.goto("/jumps");
  await page.getByRole("button", { name: "Quick Add", exact: true }).first().click();
  await page.getByRole("dialog", { name: "Quick Add" }).getByText("Other ways to add", { exact: true }).click();
  await page.getByRole("dialog", { name: "Quick Add" }).getByRole("link", { name: /Log what happened/ }).click();
  await expect(page).toHaveURL(/\/contacts\?intent=log-note/);
  await expect(page.getByText("Then add what happened to their notes.")).toBeVisible();
  await page.getByRole("link", { name: "Add note" }).first().click();
  await expect(page).toHaveURL(/\/contacts\/[^#]+#add-note/);
  await expect(page.getByRole("textbox", { name: "Add a note" })).toBeVisible();
});

test("responsive controls remain complete and align to card width", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The explicit viewport matrix runs once.");
  // Its own due follow-up, so the Today checks do not depend on what the shared demo workspace has due today.
  const jumpId = await createPendingJumpFixture("Visual fitment row");
  try {
    await signIn(page);

    for (const width of [320, 375, 412, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const route of ["/jumps", "/contacts", "/mixes", "/settings", "/account"]) {
        await page.goto(route);
        await expect(page.locator("main")).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await expectNoClippedControls(page);
      }

      if (width <= 900) {
        await page.goto("/jumps");
        // The first card with a Review action; captures added by earlier tests may offer other actions.
        const card = page.locator(".jump-task-card:visible").filter({ has: page.getByRole("button", { name: /^Review (message|call) for / }) }).first();
        // The card's own Review button; the review sheet inside the card also uses this class.
        const primary = card.getByRole("button", { name: /^Review (message|call) for / });
        await expect(card).toBeVisible();
        const [cardBox, primaryBox] = await Promise.all([card.boundingBox(), primary.boundingBox()]);
        expect(cardBox).not.toBeNull();
        expect(primaryBox).not.toBeNull();
        expect(primaryBox!.x).toBeGreaterThanOrEqual(cardBox!.x - 1);
        expect(primaryBox!.x + primaryBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width + 1);
        expect(primaryBox!.width).toBeGreaterThanOrEqual(40);
        expect(primaryBox!.height).toBeGreaterThanOrEqual(40);
      }
    }
  } finally { await removePendingJumpFixture(jumpId); }
});

test("Jump overflow provides first-class snooze presets", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "The stateful snooze journey runs once.");
  // Snooze a follow-up of its own rather than whatever the shared demo workspace has due.
  const jumpId = await createPendingJumpFixture("Snooze presets row");
  try {
    await signIn(page);
    await page.goto("/jumps?range=all");
    // Pending follow-ups carry a "More options" sheet; completed ones offer Undo instead.
    const more = page.locator(`[data-jump-workflow="${jumpId}"]:visible`).getByRole("button", { name: /^More options for / });
    await expect(more).toBeVisible();
    await more.click();
    const sheet = page.getByRole("dialog", { name: /^Follow up with / });
    // The sheet also carries the inline date picker, whose quick chip is named "Tomorrow" too.
    await sheet.locator(".later-choices > form").getByRole("button", { name: /^Tomorrow · \d{1,2}:\d{2}/ }).click();
    await expect(page.getByText(/^Snoozed until .+\d{1,2}:\d{2}/)).toBeVisible();
  } finally { await removePendingJumpFixture(jumpId); }
});

for (const theme of ["light", "dark"] as const) {
  for (const width of [320, 360, 375, 390, 412, 430]) {
    test(`Mixes panes keep readable text and complete controls at ${width}px in ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
      await signIn(page);
      await page.goto("/mixes");
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await testInfo.attach("type-scale", {
        body: JSON.stringify(await page.evaluate(() => {
          const style = getComputedStyle(document.documentElement);
          return { rootFontSize: style.fontSize, smallTextToken: style.getPropertyValue("--type-support").trim() };
        })),
        contentType: "application/json"
      });
      const panes = [
        { name: "Mixes", selector: ".mix-library-directory" },
        { name: "Beats", selector: ".mix-editor-workspace" },
        { name: "Details", selector: ".mix-context-pane" }
      ] as const;
      for (const { name, selector } of panes) {
        await test.step(`${name} pane`, async () => {
          await openMixPane(page, name);
          await expect(page.locator(selector)).toBeVisible();
          if (name === "Beats") await expect(page.locator(".mix-beat-position").first()).toBeVisible();
          const smallText = await textBelowFloor(page);
          await testInfo.attach(`${name}-text-floor`, { body: JSON.stringify(smallText), contentType: "application/json" });
          // Continue through every pane so a failure cannot leave another pane unchecked.
          expect.soft(smallText, `${name} pane at ${width}px in ${theme}`).toEqual([]);
          await expectNoHorizontalOverflow(page);
          await expectNoClippedControls(page);
        });
      }
    });
  }
}
