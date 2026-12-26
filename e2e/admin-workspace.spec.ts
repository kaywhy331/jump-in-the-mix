import { applyRenderedTheme } from "./theme-fixture";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { prisma } from "../src/lib/prisma";
import { createSupportFixture } from "../tests/helpers/support-fixture";
import { EMPTY_LIBRARY_CONTENT } from "../src/lib/library-content";
import { ADMIN_LOADING_TITLE } from "../src/app/(staff)/admin/loading-content";

const enabled = process.env.ADMIN_UX_E2E === "1" && process.env.AUTH_REQUIRE_ADMIN_MFA === "true" && /^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? "");
test.skip(!enabled, "Requires isolated local admin UX fixtures with MFA enabled.");
test.use({ screenshot: "off", video: "off", trace: "off" });
const userIds: string[] = [], mixIds: string[] = [];
let originalMonitor: Awaited<ReturnType<typeof prisma.operationsMonitor.findUnique>> | undefined;
async function identity() {
  const user = await prisma.user.create({ data: { name: "Admin UX fixture", email: `admin-ux-${randomUUID()}@example.test`, emailVerifiedAt: new Date(), staffMembership: { create: { role: "OWNER" } } } });
  userIds.push(user.id);
  const token = randomBytes(32).toString("base64url");
  const session = await prisma.session.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
  await prisma.adminMfaCredential.create({ data: { userId: user.id, enabledAt: new Date(), secretCiphertext: "admin-ux-fixture" } });
  await prisma.adminMfaSession.create({ data: { userId: user.id, sessionId: session.id, expiresAt: session.expiresAt } });
  return { user, token };
}
test.afterEach(async () => {
  if (originalMonitor !== undefined) {
    if (originalMonitor) await prisma.operationsMonitor.upsert({ where: { id: "primary" }, create: originalMonitor, update: originalMonitor });
    else await prisma.operationsMonitor.deleteMany({ where: { id: "primary" } });
    originalMonitor = undefined;
  }
  await prisma.sharedMixMetadata.deleteMany({ where: { sharedMixId: { in: mixIds } } });
  await prisma.sharedMix.deleteMany({ where: { id: { in: mixIds } } });
  await prisma.adminMfaSession.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.adminMfaCredential.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.userPreference.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.platformAuditEvent.deleteMany({ where: { actorUserId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  userIds.length = 0; mixIds.length = 0;
});

test("overview highlights missing monitoring, respects roles, and offers a usable mobile menu", async ({ page, context }, info) => {
  const { user, token } = await identity();
  originalMonitor = await prisma.operationsMonitor.findUnique({ where: { id: "primary" } });
  await prisma.operationsMonitor.upsert({ where: { id: "primary" }, create: { id: "primary" }, update: { observedAt: null, lastError: null } });
  await context.addCookies([{ name: "jitm_session", value: token, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Monitoring needs a check/ })).toBeVisible();
  await expect(page.locator(".admin-pulse-item")).toHaveCount(3);
  for (const colorScheme of ["light", "dark"] as const) for (const width of [320, 768, 1440]) {
    await applyRenderedTheme(page, colorScheme, { width, height: 1000 });
    if (width === 320) {
      await page.getByRole("button", { name: "Menu", exact: true }).click();
      await expect(page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Team", exact: true })).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
    if (width === 320) await page.getByRole("button", { name: "Close menu", exact: true }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Content", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/templates$/);
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAttribute("aria-expanded", "false");
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await prisma.staffMembership.update({ where: { userId: user.id }, data: { role: "ANALYST" } });
  await page.reload();
  await expect(page.getByRole("link", { name: /Monitoring needs a check/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Create a library draft/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Explore reports/ })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Administration" }).getByRole("link", { name: "Team", exact: true })).toHaveCount(0);
});

test("content search, visibility, ordering and pagination work together without losing filters", async ({ page, context }, info) => {
  const { token } = await identity();
  await context.addCookies([{ name: "jitm_session", value: token, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
  const prefix = `UX library ${randomUUID().slice(0, 8)}`;
  for (let i = 0; i < 27; i++) {
    const row = await prisma.sharedMix.create({ data: { title: `${prefix} ${String(i).padStart(2, "0")}`, description: "A prepared check-in for the compact content library.", category: "Follow-up", durationDays: 0, steps: EMPTY_LIBRARY_CONTENT.steps, status: i === 26 ? "UNPUBLISHED" : "APPROVED", importCount: i } });
    mixIds.push(row.id);
  }
  await page.goto("/admin/templates");
  await page.getByRole("searchbox", { name: "Search the library" }).fill(prefix);
  await page.getByLabel("Sort Mixes").selectOption("title");
  await expect(page.locator(".admin-library-row")).toHaveCount(25);
  await expect(page.locator(".admin-library-row").first()).toContainText(`${prefix} 00`);
  await page.getByRole("link", { name: "Next page", exact: true }).click();
  await expect(page.locator(".admin-library-row")).toHaveCount(2);
  await expect(page.getByRole("searchbox", { name: "Search the library" })).toHaveValue(prefix);
  await page.getByRole("navigation", { name: "Library visibility" }).getByRole("link", { name: /Unpublished/ }).click();
  await expect(page.locator(".admin-library-row")).toHaveCount(1);
  await expect(page.locator(".admin-library-row")).toContainText(`${prefix} 26`);
  await expect(page.getByRole("navigation", { name: "Library pages" })).toContainText("Page 1 of 1");
  for (const colorScheme of ["light", "dark"] as const) for (const width of [320, 768, 1440]) {
    await applyRenderedTheme(page, colorScheme, { width, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
  }
  await page.getByRole("navigation", { name: "Library visibility" }).getByRole("link", { name: /All Mixes/ }).click();
  await page.getByLabel("Sort Mixes").selectOption("popular");
  await expect(page.locator(".admin-library-row").first()).toContainText(`${prefix} 26`);
  await page.getByRole("searchbox", { name: "Search the library" }).fill(`${prefix} missing`);
  await expect(page.getByRole("heading", { name: "No Mixes match these filters" })).toBeVisible();
  await page.getByRole("link", { name: "Show all Mixes", exact: true }).click();
  await expect(page.locator(".admin-library-row")).toHaveCount(25);
});


test("overview support action opens only conversations needing a reply and preserves that filter", async ({ page, context }, info) => {
  const fixture = await createSupportFixture();
  try {
    const marker = `Queue ${randomUUID().slice(0, 8)}`;
    await prisma.supportTicket.update({ where: { id: fixture.ticket.id }, data: { title: `${marker} new request` } });
    for (const status of ["WAITING_ON_SUPPORT", "WAITING_ON_USER", "CLOSED"] as const) {
      await prisma.supportTicket.create({ data: { reference: `UX-${randomUUID()}`, workspaceId: fixture.workspace.id, requesterUserId: fixture.customer.user.id, title: `${marker} ${status}`, category: "JUMPS", status } });
    }
    await context.addCookies([{ name: "jitm_session", value: fixture.admin.token, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
    await page.goto("/admin");
    await page.getByRole("link", { name: /Support is waiting on a reply/ }).click();
    await expect(page).toHaveURL(/status=attention$/);
    await page.getByText("More filters", { exact: true }).click();
    await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("attention");
    await page.getByRole("searchbox", { name: "Search tickets", exact: true }).fill(marker);
    await expect(page.locator(".support-admin-ticket")).toHaveCount(2);
    await expect(page.locator(".support-admin-ticket-list")).toContainText("new request");
    await expect(page.locator(".support-admin-ticket-list")).toContainText("WAITING_ON_SUPPORT");
    if (!await page.getByRole("combobox", { name: "Status", exact: true }).isVisible()) await page.locator("details.admin-filter-options > summary").click();
    await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("all");
    await expect(page.locator(".support-admin-ticket")).toHaveCount(4);
  } finally { await fixture.cleanup(); }
});

test("desktop primary controls fit above the fold and editor focus stays visible", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "Desktop fold contract; mobile layouts are checked separately.");
  const { token } = await identity();
  await context.addCookies([{ name: "jitm_session", value: token, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const path of ["/admin/reports", "/admin/settings", "/admin/admission", "/admin/email"]) {
    await page.goto(path);
    // The shell can be ready while the streamed page is still replacing its fallback.
    await expect(page.getByText(ADMIN_LOADING_TITLE, { exact: true })).toBeHidden();
    await expect(page.locator("h1")).toBeVisible();
    const controls = path === "/admin/reports" ? page.locator(".admin-report-domain dl")
      : path === "/admin/settings" ? page.locator('details[name="library-setting"] > summary').first()
      : path === "/admin/admission" ? page.getByText("Confirm changes", { exact: true })
      : page.locator("meter");
    expect(await controls.count(), path).toBeGreaterThan(0);
    for (const control of await controls.all()) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box, path).not.toBeNull();
      expect(box!.y, path).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, `${path}: primary content below fold`).toBeLessThanOrEqual(768);
    }
    if (path === "/admin/settings" || path === "/admin/admission") {
      await controls.first().click();
      const save = page.getByRole("button", { name: path === "/admin/settings" ? "Save options" : "Save admission controls", exact: true });
      await expect(save).toBeVisible();
      await expect(save, path).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(1366);
  }
  await page.goto("/admin/templates/new");
  await page.waitForLoadState("networkidle");
  await page.locator(".admin-beat-editor > summary").first().click();
  await page.locator('textarea[name="stepBody"]').focus();
  await expect(page.locator('textarea[name="stepBody"]')).toBeFocused();
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press("Tab");
    await expect.poll(() => page.evaluate(() => {
      const active = document.activeElement as HTMLElement;
      const box = active.getBoundingClientRect();
      const bar = document.querySelector(".admin-save-bar")!.getBoundingClientRect();
      return box.top >= 0 && box.bottom <= innerHeight && (Boolean(active.closest(".admin-save-bar")) || box.bottom <= bar.top);
    }), { message: "A keyboard target must remain visible above the save bar" }).toBe(true);
  }
});

test("short screens scroll the library editor's readiness panel and save bar so tabbing keeps every field visible", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop-chromium", "The viewports are set explicitly; one project covers them.");
  test.setTimeout(120_000);
  const { token } = await identity();
  await context.addCookies([{ name: "jitm_session", value: token, url: info.project.use.baseURL!, httpOnly: true, sameSite: "Strict" }]);
  const row = await prisma.sharedMix.create({ data: { title: `Short screen fixture ${randomUUID().slice(0, 8)}`, description: "A prepared check-in for testing the editor on short screens.", category: "Follow-up", durationDays: 0, steps: EMPTY_LIBRARY_CONTENT.steps, status: "UNPUBLISHED" } });
  mixIds.push(row.id);
  // The focused control is inside the window and nothing (a sticky bar or panel) is drawn over it.
  const focusProblem = () => page.evaluate(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !active.closest("form.admin-template-editor-form")) return "focus left the editor";
    const name = (active as HTMLInputElement).labels?.[0]?.querySelector("span")?.textContent ?? active.getAttribute("name") ?? (active.textContent ?? "").trim().slice(0, 40);
    // The browser reveals a text box at its caret line, so a tall one may cross the window's edge; its shown part must still be usable.
    const box = active.getBoundingClientRect(), top = Math.max(box.top, 0), bottom = Math.min(box.bottom, innerHeight);
    if (bottom - top < Math.min(box.height, 32) - 1) return `${name} is outside the window: ${box.top.toFixed(1)} to ${box.bottom.toFixed(1)} of ${innerHeight}`;
    // Edge midpoints of the shown part stay inside rounded controls; a pinned bar or panel spans the width and covers one of them.
    const midX = (box.left + box.right) / 2, midY = (top + bottom) / 2;
    for (const [x, y] of [[midX, top + 2], [midX, bottom - 2], [box.left + 2, midY], [box.right - 2, midY]]) {
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === active || active.contains(hit))) return `${name} is covered by ${hit?.closest("[class]")?.className ?? "nothing"}`;
    }
    return null;
  });
  for (const path of ["/admin/templates/new", `/admin/templates/${row.id}/edit`]) {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(path);
    await expect(page.getByText(ADMIN_LOADING_TITLE, { exact: true })).toBeHidden();
    const form = page.locator("form.admin-template-editor-form");
    const readiness = form.locator(".admin-draft-readiness"), bar = form.locator(".admin-save-bar");
    const title = form.getByRole("textbox", { name: "Title", exact: true }), save = form.getByRole("button", { name: "Save draft for review", exact: true });
    await expect(save).toBeVisible();
    const positions = () => Promise.all([readiness, bar].map(part => part.evaluate(el => getComputedStyle(el).position)));
    // Ordinary heights keep both pinned; 480px high or less lets them scroll with the form (JITM-07 §2.26).
    for (const viewport of [{ width: 1366, height: 768 }, { width: 1280, height: 481 }]) {
      await page.setViewportSize(viewport);
      expect(await positions(), `${path} ${viewport.width}x${viewport.height}`).toEqual(["sticky", "sticky"]);
    }
    for (const viewport of [{ width: 1366, height: 480 }, { width: 1366, height: 479 }, { width: 761, height: 480 }, { width: 844, height: 390 }, { width: 667, height: 375 }]) {
      const at = `${path} ${viewport.width}x${viewport.height}`;
      await page.setViewportSize(viewport);
      expect(await positions(), at).toEqual(["static", "static"]);
      // The bar's scroll padding gives way to a small margin; at 900px and below pages keep the shared bottom-navigation padding.
      if (viewport.width > 900) expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom), `${at}: no padding for a bar that scrolls`).toBe("16px");
      await title.focus();
      await expect.poll(focusProblem, { message: at }).toBeNull();
      for (let step = 0; !await save.evaluate(el => el === document.activeElement); step++) {
        expect(step, `${at}: Save is reachable by Tab`).toBeLessThan(80);
        await page.keyboard.press("Tab");
        await expect.poll(focusProblem, { message: `${at}: Tab ${step + 1}` }).toBeNull();
      }
      for (let step = 0; !await title.evaluate(el => el === document.activeElement); step++) {
        expect(step, `${at}: Title is reachable by Shift+Tab`).toBeLessThan(80);
        await page.keyboard.press("Shift+Tab");
        await expect.poll(focusProblem, { message: `${at}: Shift+Tab ${step + 1}` }).toBeNull();
      }
    }
  }
});
