import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ request: vi.fn(), contact: vi.fn(), workspace: vi.fn(), transaction: vi.fn(), opened: vi.fn(), activity: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  reviewRequest: { findUnique: db.request }, contact: { findFirst: db.contact }, workspace: { findUnique: db.workspace }, $transaction: db.transaction
} }));
vi.mock("@/lib/auth-actions", () => ({ resetPasswordFormAction: vi.fn() }));
vi.mock("@/lib/waitlist-actions", () => ({ confirmWaitlistAction: vi.fn() }));
vi.mock("@/lib/form-errors", () => ({ verifiedErrorMessage: () => null }));
vi.mock("@/lib/review-requests", () => ({ hashReviewToken: (token: string) => `hashed:${token}` }));
vi.mock("@/components/AuthCard", () => ({ AuthCard: ({ children }: { children: ReactNode }) => createElement("main", null, children) }));
vi.mock("@/components/ActionForm", () => ({ ActionForm: ({ children }: { children: ReactNode }) => createElement("form", null, children) }));
vi.mock("@/components/ReviewFeedbackForm", () => ({ ReviewFeedbackForm: () => createElement("form", { "data-feedback": true }) }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }));

import ResetPage, { generateMetadata as resetMetadata } from "../src/app/reset-password/page";
import WaitlistPage, { generateMetadata as waitlistMetadata } from "../src/app/waitlist/confirm/page";
import ReviewPage, { generateMetadata as reviewMetadata } from "../src/app/review/[token]/page";

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-02T12:00:00Z"));
  db.request.mockResolvedValue({ id: "request", workspaceId: "workspace", contactId: "contact", status: "READY", expiresAt: new Date("2026-12-03T12:00:00Z"), rating: null });
  db.contact.mockResolvedValue({ firstName: " Morgan ", displayName: "Morgan Sample" });
  db.workspace.mockResolvedValue({ name: "Sample Business", profile: { company: "Sample Company", website: "https://example.test", phone: null, reviewUrl: null } });
  db.opened.mockResolvedValue({ count: 1 });
  db.transaction.mockImplementation(async callback => callback({ reviewRequest: { updateMany: db.opened }, contactActivity: { create: db.activity } }));
});
afterEach(() => vi.useRealTimers());

describe.each([
  ["reset", ResetPage, resetMetadata, "This reset link is incomplete", "Choose a new password", "/forgot-password"],
  ["waitlist", WaitlistPage, waitlistMetadata, "This confirmation link is incomplete", "Confirm your email", "/waitlist"]
] as const)("%s title follows its existing token-presence state", (_name, Page, metadata, incomplete, valid, recovery) => {
  it.each([undefined, "", "   "])("names incomplete token %j and keeps only recovery", async token => {
    const props = { searchParams: Promise.resolve({ token }) };
    expect((await metadata(props)).title).toBe(incomplete);
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain(`<h1>${incomplete}</h1>`);
    expect(html).toContain(`href="${recovery}"`);
    expect(html).not.toContain("<form");
  });
  it("keeps the form without adding token validation to metadata", async () => {
    const props = { searchParams: Promise.resolve({ token: " synthetic-token " }) };
    expect((await metadata(props)).title).toBe(valid);
    const html = renderToStaticMarkup(await Page(props));
    expect(html).toContain(`<h1>${valid}</h1>`);
    expect(html).toContain("<form");
    expect(db.request).not.toHaveBeenCalled();
    if (_name === "waitlist") expect(await metadata(props)).toMatchObject({ robots: { index: false, follow: false }, referrer: "no-referrer" });
  });
});

describe("review title follows the existing recovery state", () => {
  const props = { params: Promise.resolve({ token: "synthetic-review" }) };
  async function matches(heading: string) {
    expect(await reviewMetadata(props)).toEqual({ title: heading, robots: { index: false, follow: false } });
    expect(db.transaction).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(await ReviewPage(props));
    expect(html).toContain(`<h1>${heading}</h1>`);
    return html;
  }
  it("names an unknown link as expired without querying a business or writing", async () => {
    db.request.mockResolvedValue(null);
    expect(await matches("This feedback link has expired")).not.toContain("<form");
    expect(db.workspace).not.toHaveBeenCalled();
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it("names an expired link and retains its business recovery action", async () => {
    db.request.mockResolvedValue({ expiresAt: new Date("2026-12-02T12:00:00Z"), workspaceId: "workspace", contactId: "contact" });
    expect(await matches("This feedback link has expired")).toContain('href="https://example.test"');
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it.each(["contact", "workspace"] as const)("names a missing %s as unavailable", async missing => {
    db[missing].mockResolvedValue(null);
    expect(await matches("This feedback link isn’t available")).not.toContain("<form");
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it.each([
    [{ firstName: " Morgan ", displayName: "Morgan Sample" }, "Morgan"],
    [{ firstName: null, displayName: "Taylor Sample" }, "Taylor"],
    [{ firstName: "", displayName: "" }, "there"]
  ])("uses the same personalized greeting and writes only during page rendering", async (contact, name) => {
    db.contact.mockResolvedValue(contact);
    expect(await matches(`Hi ${name}, how did we do?`)).toContain("data-feedback");
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(db.activity).toHaveBeenCalledTimes(1);
    expect(db.contact).toHaveBeenCalledWith({ where: { id: "contact", workspaceId: "workspace" }, select: { firstName: true, displayName: true } });
  });
  it("retains the token length boundary in metadata and page queries", async () => {
    db.request.mockResolvedValue(null);
    const long = { params: Promise.resolve({ token: "x".repeat(240) }) };
    await reviewMetadata(long);
    await ReviewPage(long);
    expect(db.request).toHaveBeenCalledTimes(2); // React cache is request-scoped, inactive outside an RSC render.
    for (const [query] of db.request.mock.calls) expect(query.where.tokenHash).toBe(`hashed:${"x".repeat(200)}`);
  });
});
