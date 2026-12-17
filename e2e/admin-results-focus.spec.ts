import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { ADMIN_LOADING_TITLE } from "../src/app/(staff)/admin/loading-content";
import { applyRenderedTheme } from "./theme-fixture";
import { adminNavigation } from "../src/lib/admin-navigation";
import { ROLE_PERMISSIONS } from "../src/lib/admin-permissions";

const enabled = process.env.ADMIN_UX_E2E === "1"
  && process.env.AUTH_REQUIRE_ADMIN_MFA === "true"
  && /^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? "");
test.skip(!enabled, "Requires ADMIN_UX_E2E=1, staff MFA and a disposable local database.");

const LISTS = [
  { path: "/admin/access", empty: "No invitations match these filters." },
  { path: "/admin/email/recovery", empty: "No matching deliveries within your permissions." },
  { path: "/admin/email/suppressions", empty: "No active blocks match these filters." },
  { path: "/admin/users", empty: "No users found" }
];

async function signIn(page: Page) {
  const email = `results-${randomUUID()}@example.test`;
  const user = await prisma.user.create({ data: { name: "Results staff", email, emailVerifiedAt: new Date(), staffMembership: { create: { role: "OWNER" } } } });
  const token = randomBytes(32).toString("base64url");
  const session = await prisma.session.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000) } });
  await prisma.adminMfaCredential.create({ data: { userId: user.id, enabledAt: new Date(), secretCiphertext: "synthetic-results-fixture" } });
  await prisma.adminMfaSession.create({ data: { userId: user.id, sessionId: session.id, expiresAt: session.expiresAt } });
  await page.context().addCookies([{ name: "jitm_session", value: token, url: process.env.PLAYWRIGHT_BASE_URL!, httpOnly: true, sameSite: "Strict" }]);
  return { email, cleanup: async () => {
    await prisma.platformAuditEvent.deleteMany({ where: { actorUserId: user.id } });
    await prisma.referralAccessInvite.deleteMany({ where: { recipientEmail: email } });
    await prisma.emailSuppression.deleteMany({ where: { email } });
    await prisma.user.delete({ where: { id: user.id } });
  } };
}

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator(".staff-shell")).toBeVisible();
  await expect(page.getByText("Checking your staff session…")).toHaveCount(0);
  await expect(page.getByText(ADMIN_LOADING_TITLE, { exact: true })).toBeHidden();
  await expect(page.locator(".admin-workspace-main h1")).toBeVisible();
}

async function tabTo(page: Page, target: Locator) {
  for (let stop = 0; stop < 60; stop++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate(element => element === document.activeElement)) return;
  }
  await expect(target, "reachable with Tab").toBeFocused();
}

// Visit every active tab as well as every focused tab: route centering changes
// the starting scroll position. Both directions must reveal the entire link.
const TAB_GROUPS = adminNavigation(ROLE_PERMISSIONS.OWNER).filter(group => group.items.length > 1);
for (const theme of ["light", "dark"] as const) {
  for (const width of [320, 390]) {
    test(`staff area tabs stay fully visible with Tab and Shift+Tab at ${width}px in ${theme}`, async ({ page }) => {
      test.setTimeout(180_000);
      const fixture = await signIn(page);
      const positions: { path: string; direction: string; href: string | null; visibleFraction: number; scrollLeft: number }[] = [];
      try {
        await page.setViewportSize({ width, height: 900 });
        for (const group of TAB_GROUPS) {
          for (const active of group.items) {
            await open(page, active.href);
            await applyRenderedTheme(page, theme);
            const nav = page.getByRole("navigation", { name: `${group.label} pages`, exact: true });
            const links = nav.getByRole("link");
            await expect(links).toHaveCount(group.items.length);
            await tabTo(page, links.first());
            for (const direction of ["Tab", "Shift+Tab"]) {
              const indices = Array.from({ length: group.items.length }, (_, index) => index);
              if (direction === "Shift+Tab") {
                // Leave the strip, then re-enter its last link using the keyboard.
                await page.keyboard.press("Tab");
                indices.reverse();
              }
              for (const index of indices) {
                if (direction === "Shift+Tab" || index > 0) await page.keyboard.press(direction);
                const link = links.nth(index);
                await expect(link).toBeFocused();
                const bounds = await link.evaluate(element => {
                  const item = element.getBoundingClientRect();
                  const strip = element.closest("nav")!;
                  const viewport = strip.getBoundingClientRect();
                  const visible = Math.max(0, Math.min(item.right, viewport.right, innerWidth) - Math.max(item.left, viewport.left, 0));
                  return { href: element.getAttribute("href"), visibleFraction: visible / item.width, scrollLeft: strip.scrollLeft };
                });
                positions.push({ path: active.href, direction, ...bounds });
                expect.soft(bounds.visibleFraction, `${active.href}: ${direction} ${bounds.href} fully visible`).toBeGreaterThanOrEqual(0.995);
                if (active.href === "/admin/reports" && index === 2 && direction === "Tab") {
                  await page.screenshot({ path: test.info().outputPath(`report-exports-focus-${theme}-${width}.png`) });
                }
              }
            }
          }
        }
        expect(positions).toHaveLength(140);
      } finally {
        await test.info().attach("keyboard-positions", { body: JSON.stringify({ theme, width, positions }), contentType: "application/json" });
        await fixture.cleanup();
      }
    });
  }
}

test("zero-row staff lists omit Results and preserve empty text; populated lists retain keyboard access (S-05)", async ({ page }) => {
  test.setTimeout(180_000);
  const fixture = await signIn(page);
  try {
    await prisma.referralAccessInvite.create({ data: {
      recipientEmail: fixture.email, tokenHash: randomUUID(), tokenCiphertext: "synthetic-results-fixture",
      delivery: { create: { status: "REVIEW", messageCiphertext: "" } }
    } });
    await prisma.emailSuppression.create({ data: { email: fixture.email, reason: "HARD_BOUNCE" } });
    for (const theme of ["light", "dark"] as const) {
      for (const width of [320, 1440]) {
        for (const list of LISTS) {
          await open(page, `${list.path}?q=missing-${fixture.email}`);
          await applyRenderedTheme(page, theme, { width, height: 900 });
          await expect(page.getByText(list.empty, { exact: true })).toBeVisible();
          await expect(page.getByRole("region", { name: "Results", exact: true })).toHaveCount(0);
          await expect(page.locator(".admin-queue-row")).toHaveCount(0);
          await page.screenshot({ path: test.info().outputPath(`${list.path.replaceAll("/", "-")}-${theme}-${width}-empty.png`), fullPage: true });

          await open(page, `${list.path}?q=${fixture.email}`);
          await applyRenderedTheme(page, theme);
          const results = page.getByRole("region", { name: "Results", exact: true });
          await expect(results.locator(".admin-queue-row")).toHaveCount(1);
          await expect(results).toContainText(fixture.email);
          await expect(results).toHaveAttribute("tabindex", "0");
          await expect(page.getByText(list.empty, { exact: true })).toHaveCount(0);
          await tabTo(page, results);
          await expect(results).toBeInViewport();
          await page.keyboard.press("Tab");
          await expect(results.getByRole("link").first()).toBeFocused();
        }
      }
    }
  } finally { await fixture.cleanup(); }
});
