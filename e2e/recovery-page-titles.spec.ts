import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { prisma } from "../src/lib/prisma";
import { hashAuthToken } from "../src/lib/auth-tokens";
import { hashReviewToken } from "../src/lib/review-requests";
import { axeInPage } from "./axe-in-page";

test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Disposable local database only");
test.use({ screenshot: "off", video: "off", trace: "off" });
const tokens = { reset: randomUUID(), waitlist: randomUUID(), review: randomUUID(), expired: randomUUID(), unknown: randomUUID() };
const email = `recovery-titles-${randomUUID()}@example.test`;
let userId: string;
let workspaceId: string;
let reviewId: string;

test.beforeAll(async () => {
  const user = await prisma.user.create({ data: { email, name: "Synthetic recovery owner" } });
  userId = user.id;
  const workspace = await prisma.workspace.create({ data: { ownerId: userId, name: "Sample Business", slug: randomUUID(), profile: { create: { company: "Sample Business", website: "https://example.test" } } } });
  workspaceId = workspace.id;
  const contact = await prisma.contact.create({ data: { workspaceId, displayName: "Morgan Sample", firstName: "Morgan" } });
  for (const kind of ["review", "expired"] as const) {
    const request = await prisma.reviewRequest.create({ data: { workspaceId, contactId: contact.id, tokenHash: hashReviewToken(tokens[kind]), expiresAt: new Date(kind === "expired" ? "2000-01-01T00:00:00Z" : "2100-01-01T00:00:00Z") } });
    if (kind === "review") reviewId = request.id;
  }
  await prisma.verificationToken.createMany({ data: [
    { email, tokenHash: hashAuthToken(tokens.reset), purpose: "reset_password", expiresAt: new Date("2100-01-01T00:00:00Z") },
    { email, tokenHash: hashAuthToken(tokens.waitlist), purpose: "waitlist", expiresAt: new Date("2100-01-01T00:00:00Z") }
  ] });
});
test.afterAll(async () => {
  await prisma.verificationToken.deleteMany({ where: { email } });
  if (workspaceId) await prisma.workspace.delete({ where: { id: workspaceId } });
  if (userId) await prisma.user.delete({ where: { id: userId } });
});

const states = [
  { name: "reset-missing", path: "/reset-password", heading: "This reset link is incomplete", recovery: "/forgot-password" },
  { name: "reset-blank", path: "/reset-password?token=%20%20", heading: "This reset link is incomplete", recovery: "/forgot-password" },
  { name: "reset-valid", path: `/reset-password?token=${tokens.reset}`, heading: "Choose a new password" },
  { name: "forgot", path: "/forgot-password", heading: "Reset your password" },
  { name: "joined", path: "/waitlist?submitted=1", heading: "Check your inbox" },
  { name: "confirmed", path: "/waitlist?confirmed=1", heading: "You’re on the waitlist" },
  { name: "waitlist-missing", path: "/waitlist/confirm", heading: "This confirmation link is incomplete", recovery: "/waitlist" },
  { name: "waitlist-blank", path: "/waitlist/confirm?token=%20%20", heading: "This confirmation link is incomplete", recovery: "/waitlist" },
  { name: "waitlist-valid", path: `/waitlist/confirm?token=${tokens.waitlist}`, heading: "Confirm your email" },
  { name: "review-unknown", path: `/review/${tokens.unknown}`, heading: "This feedback link has expired" },
  { name: "review-expired", path: `/review/${tokens.expired}`, heading: "This feedback link has expired", recovery: "https://example.test" },
  { name: "review-valid", path: `/review/${tokens.review}`, heading: "Hi Morgan, how did we do?" }
];

for (const state of states) {
  test(`${state.name}: title matches H1 in both themes`, async ({ page }, testInfo) => {
    for (const theme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.addInitScript(value => localStorage.setItem("jitm-appearance", value), theme);
      const response = await page.goto(state.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(state.heading);
      await expect(page).toHaveTitle(`${state.heading} | Jump in the Mix`);
      await expect(page.locator("title")).toHaveCount(1);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      if (state.recovery) {
        await expect(page.locator(`a[href="${state.recovery}"]`).first()).toBeVisible();
        await expect(page.locator("form")).toHaveCount(0);
      }
      if (state.name.endsWith("valid")) await expect(page.locator("form")).toBeVisible();
      if (/^(waitlist|review)/.test(state.name)) await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
      if (state.name.startsWith("waitlist")) await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
      expect((await axeInPage(page).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
      if (process.env.RECOVERY_SCREENSHOTS === "1") await page.screenshot({ path: testInfo.outputPath(`${state.name}-${theme}.png`), fullPage: true });
    }
    if (state.name === "review-valid") {
      await expect.poll(async () => (await prisma.reviewRequest.findUniqueOrThrow({ where: { id: reviewId } })).status).toBe("OPENED");
      await expect.poll(() => prisma.contactActivity.count({ where: { workspaceId, summary: "Opened the private review check-in." } })).toBe(1);
    }
    // Merely reading titles never consumes an account or waitlist confirmation token.
    expect(await prisma.verificationToken.count({ where: { email, usedAt: null } })).toBe(2);
  });
}
