import { createHash, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { expect, test as base, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { PERSONAS } from "../src/lib/persona-mixes";
import { axeInPage } from "./axe-in-page";

const test = base.extend<{ memberToken: string }>({
  memberToken: async ({}, use) => {
    const database = new URL(process.env.DATABASE_URL ?? "");
    expect(["localhost", "127.0.0.1"]).toContain(database.hostname);
    expect(database.pathname).toMatch(/^\/jitm_design_/);
    const suffix = randomUUID();
    const user = await prisma.user.create({ data: { email: `public-actions-${suffix}@example.test`, name: "Sample Owner", emailVerifiedAt: new Date("2026-01-01") } });
    try {
      await prisma.workspace.create({ data: { ownerId: user.id, name: "Sample business", slug: suffix, members: { create: { userId: user.id } }, profile: { create: { onboardingDone: true, onboardingStep: 5 } } } });
      const token = randomUUID();
      await prisma.session.create({ data: { userId: user.id, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date("2099-01-01") } });
      await use(token);
    } finally {
      await prisma.workspace.deleteMany({ where: { ownerId: user.id } });
      await prisma.user.deleteMany({ where: { id: user.id } });
    }
  },
});
test.use({ screenshot: "off", video: "off", trace: "off" });
const cookie = (value: string) => ({ name: "jitm_session", value, url: process.env.PLAYWRIGHT_BASE_URL!, httpOnly: true, sameSite: "Lax" as const });
const actionBoxes = (page: Page) => page.locator(".public-header, .public-header > .logo, .public-site-nav > a, .hero-actions > a, .public-footer").evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON()));

async function actions(page: Page, signedIn: boolean, landing = true) {
  const header = page.locator(".public-header");
  const footer = page.getByRole("navigation", { name: "Footer navigation" });
  if (signedIn) {
    await expect(header.locator(".public-site-nav > .button")).toHaveCount(1);
    await expect(header.locator(".public-site-nav > .button.primary")).toHaveText("Open Today");
    await expect(header.locator('a[href="/login"], a[href^="/waitlist"]')).toHaveCount(0);
    await expect(footer.getByRole("link", { name: "Open Today", exact: true })).toHaveAttribute("href", "/jumps");
    if (landing) {
      await expect(page.locator(".hero-actions > .primary")).toHaveText("Open Today");
      await expect(page.locator(".hero-actions > .primary")).toHaveAttribute("href", "/jumps");
      await expect(page.locator('.hero-actions > a[href="#sample"]')).toHaveText("Try the demo");
      await expect(page.locator('.hero-actions > a[href="#sample"]')).not.toHaveClass(/primary/);
      await expect(page.locator(".waitlist-form")).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Invite people", exact: true })).toHaveAttribute("href", "/mixes/system");
    }
  } else {
    await expect(header.getByRole("link", { name: "Join the waitlist", exact: true })).toBeVisible();
    await expect(header.locator('a[href="/jumps"]')).toHaveCount(0);
    await expect(footer.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login");
    if (landing) {
      await expect(page.locator(".hero-actions > .primary")).toHaveAttribute("href", "#sample");
      await expect(page.locator('.hero-actions > a[href^="/waitlist"]')).toHaveText("Join the waitlist");
      await expect(page.locator(".waitlist-form")).toBeVisible();
    }
  }
}

for (const theme of ["light", "dark"] as const) {
  for (const signedIn of [false, true]) {
    test(`${theme} ${signedIn ? "member" : "visitor"}: delayed hydration keeps the first paint's actions`, async ({ page, context, memberToken }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
      if (signedIn) await context.addCookies([cookie(memberToken)]);
      let resume!: () => void;
      const scripts = new Promise<void>(resolve => { resume = resolve; });
      await page.route("**/_next/**/*.js*", async route => { await scripts; await route.continue(); });
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        await page.goto("/", { waitUntil: "commit" });
        await actions(page, signedIn);
        await expect(page.locator(".product-demo")).toHaveAttribute("aria-busy", "true");
        await page.evaluate(() => document.fonts.ready);
        const boxes = () => page.locator(".public-header, .public-site-nav > a, .hero-actions > a").evaluateAll(elements => elements.map(element => element.getBoundingClientRect().toJSON()));
        const before = await boxes();
        resume();
        await page.waitForLoadState();
        await expect(page.locator(".product-demo")).toHaveAttribute("aria-busy", "false");
        await actions(page, signedIn);
        expect(await boxes()).toEqual(before);
        expect(errors).toEqual([]);
        expect(new URL(page.url()).pathname).toBe("/");
      } finally {
        resume();
      }
    });

    test(`${theme} ${signedIn ? "member" : "visitor"}: initial HTML and delayed recheck preserve action geometry`, async ({ page, context, memberToken }) => {
      await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
      if (signedIn) await context.addCookies([cookie(memberToken)]);
      let release!: () => void;
      const delayed = new Promise<void>(resolve => { release = resolve; });
      let checks = 0;
      await page.route("**/api/auth/browser-context", async route => { checks++; await delayed; await route.continue(); });
      for (const width of [320, 360, 390, 430, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        const response = await page.goto("/");
        expect(response?.status()).toBe(200);
        const html = await response!.text();
        expect(html).not.toContain(memberToken);
        expect(html).not.toContain("Sample Owner");
        expect(response!.headers()["cache-control"]).toMatch(/private|no-store/);
        const initial = await page.evaluate(source => {
          const document = new DOMParser().parseFromString(source, "text/html");
          return { header: document.querySelector(".public-site-nav")!.textContent, hero: document.querySelector(".hero-actions")!.textContent, form: Boolean(document.querySelector(".waitlist-form")), footer: document.querySelector('.public-footer [aria-label="Footer navigation"]')!.textContent };
        }, html);
        expect(initial.header).toContain(signedIn ? "Open Today" : "Sign in");
        expect(initial.hero).toBe(signedIn ? "Open TodayTry the demo" : "Try the demoJoin the waitlist");
        expect(initial.form).toBe(!signedIn);
        expect(initial.footer).toContain(signedIn ? "Open Today" : "Sign in");
        await actions(page, signedIn);
        await page.evaluate(() => document.fonts.ready);
        await expect.poll(() => checks).toBeGreaterThan(0);
        const before = await actionBoxes(page);
        const checked = page.waitForResponse("**/api/auth/browser-context");
        release();
        await checked;
        await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
        expect(await actionBoxes(page)).toEqual(before);
        await actions(page, signedIn);
        expect(new URL(page.url()).pathname).toBe("/");
        expect(checks).toBe(1);
        // Each next navigation gets a fresh delayed response.
        checks = 0;
        await page.unroute("**/api/auth/browser-context");
        let resume!: () => void;
        const next = new Promise<void>(resolve => { resume = resolve; });
        release = resume;
        await page.route("**/api/auth/browser-context", async route => { checks++; await next; await route.continue(); });
      }
      release();
    });
  }

  test(`${theme}: member actions fit public routes and remain keyboard accessible`, async ({ page, context, memberToken }, testInfo) => {
    test.setTimeout(180_000);
    await context.addCookies([cookie(memberToken)]);
    await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
    const routes = ["/", ...PERSONAS.map(persona => `/for/${persona.slug}`), "/faq", "/pricing"];
    for (const route of routes) {
      await page.goto(route);
      await actions(page, true, route === "/" || route.startsWith("/for/"));
      for (const width of [320, 360, 390, 430, 600, 601, 760, 761, 900, 901, 1000, 1001, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        const fit = await page.locator(".public-header").evaluate(header => {
          const boxes = [...header.querySelectorAll('a, summary, button')].filter(element => element.checkVisibility()).map(element => element.getBoundingClientRect());
          return { overflow: document.documentElement.scrollWidth > innerWidth, targets: boxes.every(box => box.height >= 44 && box.width >= 44), inside: boxes.every(box => box.left >= 0 && box.right <= innerWidth), overlap: boxes.some((box, index) => boxes.slice(index + 1).some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) };
        });
        expect(fit, `${route} ${width}`).toEqual({ overflow: false, targets: true, inside: true, overlap: false });
      }
    }
    await page.goto("/");
    await page.setViewportSize({ width: 390, height: 844 });
    const skip = page.getByRole("link", { name: "Skip to content", exact: true });
    await skip.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    const menu = page.locator(".public-mobile-menu > summary");
    await menu.focus(); await page.keyboard.press("Enter");
    await expect(page.getByRole("navigation", { name: "Explore the app" })).toBeVisible();
    await page.keyboard.press("Escape"); await expect(menu).toBeFocused();
    const open = page.locator(".public-site-nav > .primary");
    await open.focus();
    expect(await open.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe("none");
    expect((await axeInPage(page).include(".public-header").include(".hero-actions").include(".public-footer").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations).toEqual([]);
    if (process.env.PUBLIC_ACTION_SHOTS) {
      await mkdir(process.env.PUBLIC_ACTION_SHOTS, { recursive: true });
      await page.screenshot({ path: `${process.env.PUBLIC_ACTION_SHOTS}/${theme}-${testInfo.project.name}-390.png`, fullPage: true });
    }
    await page.locator('.hero-actions a[href="#sample"]').click();
    await expect(page.locator("#sample")).toBeInViewport();
    await open.click();
    await expect(page).toHaveURL(/\/jumps$/);
  });
}

for (const failure of ["offline", "http", "json", "signed-out"] as const) {
  test(`browser recheck ${failure} preserves a verified answer unless the server confirms sign-out`, async ({ page, context, memberToken }) => {
    await context.addCookies([cookie(memberToken)]);
    await page.route("**/api/auth/browser-context", async route => {
      if (failure === "offline") await route.abort();
      else if (failure === "http") await route.fulfill({ status: 503, json: { error: "Unavailable" } });
      else if (failure === "json") await route.fulfill({ contentType: "application/json", body: "{" });
      else await route.fulfill({ json: { scope: null } });
    });
    await page.goto("/");
    await page.locator('.product-demo[aria-busy="false"]').waitFor();
    await actions(page, failure !== "signed-out");
    expect(new URL(page.url()).pathname).toBe("/");
  });
}

test("an invalid session cookie keeps the signed-out actions in the initial HTML", async ({ page, context }) => {
  await context.addCookies([cookie("synthetic-invalid-session")]);
  await page.goto("/");
  await actions(page, false);
});

for (const state of ["expired", "unverified", "no-workspace"] as const) {
  test(`${state} sessions follow the existing access policy`, async ({ page, context, memberToken }) => {
    const session = await prisma.session.findUniqueOrThrow({ where: { tokenHash: createHash("sha256").update(memberToken).digest("hex") } });
    if (state === "expired") await prisma.session.update({ where: { id: session.id }, data: { expiresAt: new Date("2000-01-01") } });
    if (state === "unverified") {
      await prisma.user.update({ where: { id: session.userId }, data: { emailVerifiedAt: null } });
    }
    if (state === "no-workspace") await prisma.workspace.deleteMany({ where: { ownerId: session.userId } });
    await context.addCookies([cookie(memberToken)]);
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await actions(page, state === "unverified" && process.env.AUTH_REQUIRE_EMAIL_VERIFICATION !== "true");
    expect(new URL(page.url()).pathname).toBe("/");
  });
}
