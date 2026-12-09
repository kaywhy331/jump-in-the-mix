import { createElement, type ReactNode } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), env: { requireEmailVerification: true, appUrl: "http://127.0.0.1:3277" } }));
vi.mock("react", async importOriginal => {
  const original = await importOriginal<typeof React>();
  return { ...original, useState: vi.fn(original.useState), useEffect: vi.fn(original.useEffect) };
});
vi.mock("@/lib/auth", () => ({ getCurrentSession: mocks.session }));
vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("next/link", () => ({ default: ({ children, ...props }: { children: ReactNode }) => createElement("a", props, children) }));
vi.mock("@/components/Logo", () => ({ Logo: () => null }));
vi.mock("@/components/Appearance", () => ({ AppearanceControl: () => null }));
vi.mock("@/components/WaitlistForm", () => ({ WaitlistForm: () => createElement("form", { className: "waitlist-form" }) }));
vi.mock("@/components/ProductDemo", () => ({ ProductDemo: () => null }));
vi.mock("@/components/MixesFor", () => ({ MixesFor: () => null }));
vi.mock("@/components/ProfessionMarks", () => ({ ProfessionMarks: () => null }));
vi.mock("@/components/ProductShots", () => ({ ProductShots: () => null }));
// Static rendering does not resolve nested async server components. Exercise them separately below.
vi.mock("@/components/PublicHeader", async importOriginal => {
  const original = await importOriginal<typeof import("../src/components/PublicHeader")>();
  return { ...original, PublicHeader: () => null };
});
vi.mock("@/components/PublicFooter", () => ({ PublicFooter: () => null }));

import { getPublicSignedInBrowser } from "../src/components/PublicHeader";
import { PublicLanding } from "../src/components/PublicLanding";
import { OpenAppLink, PublicBrowserSession, PublicSessionContent, useSignedInBrowser } from "../src/components/OpenAppLink";
const header = await vi.importActual<typeof import("../src/components/PublicHeader")>("../src/components/PublicHeader");
const footer = await vi.importActual<typeof import("../src/components/PublicFooter")>("../src/components/PublicFooter");
// The base header is a client component; render it through React so the same
// signed-out preservation probe can run against both implementations.
const renderHeader = async () => renderToStaticMarkup(header.PublicHeader.constructor.name === "AsyncFunction"
  ? await header.PublicHeader({})
  : createElement(header.PublicHeader, {}));
const member = () => ({ authUser: { id: "sample-owner" }, user: { id: "sample-owner", emailVerifiedAt: new Date("2026-01-01"), memberships: [{ workspaceId: "sample-workspace" }] }, impersonation: null });
beforeEach(() => {
  mocks.session.mockReset(); mocks.env.requireEmailVerification = true;
  vi.mocked(React.useState).mockReset(); vi.mocked(React.useEffect).mockReset();
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("the public initial state uses the existing session and workspace policy", () => {
  it("accepts a verified member and rejects absent sessions, unverified accounts and accounts without a workspace", async () => {
    for (const [session, expected] of [
      [member(), true], [null, false],
      [{ ...member(), user: { ...member().user, emailVerifiedAt: null } }, false],
      [{ ...member(), user: { ...member().user, memberships: [] } }, false],
    ] as const) {
      mocks.session.mockResolvedValue(session);
      expect(await getPublicSignedInBrowser()).toBe(expected);
    }
  });
  it("preserves the endpoint's verification-disabled and support-view exceptions", async () => {
    const unverified = { ...member(), user: { ...member().user, emailVerifiedAt: null } };
    mocks.env.requireEmailVerification = false;
    mocks.session.mockResolvedValue(unverified);
    expect(await getPublicSignedInBrowser()).toBe(true);
    mocks.env.requireEmailVerification = true;
    mocks.session.mockResolvedValue({ ...unverified, impersonation: { id: "sample-support-view" } });
    expect(await getPublicSignedInBrowser()).toBe(true);
  });
  it("keeps public pages available when the session lookup fails", async () => {
    mocks.session.mockRejectedValue(new Error("Synthetic unavailable database"));
    expect(await getPublicSignedInBrowser()).toBe(false);
    expect(await renderHeader()).toContain("Join the waitlist");
  });
});

describe("browser revalidation starts with the server answer", () => {
  it("preserves the existing string-scope predicate for every response shape", async () => {
    const cases: [unknown, boolean][] = [
      ...[undefined, null, false, true, 0, -1, 0.5, NaN, Infinity, "0", "unknown", "\ud800", [], {}, { scope: null }, { scope: [] }, { scope: {} }, { scope: false }, { scope: 0 }, { scope: -1 }, { scope: 0.5 }, { scope: NaN }, { scope: Infinity }].map(value => [value, false] as [unknown, boolean]),
      ...["", "0", "unknown", "\ud800", "synthetic-scope"].map(scope => [{ scope }, true] as [unknown, boolean]),
    ];
    for (const [result, expected] of cases) {
      let state = true;
      vi.mocked(React.useState).mockImplementation((value => [value, (next: boolean) => { state = next; }]) as typeof React.useState);
      vi.mocked(React.useEffect).mockImplementation(effect => { effect(); });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => result }));
      useSignedInBrowser();
      await new Promise(resolve => setImmediate(resolve));
      expect(state).toBe(expected);
    }
  });

  for (const initial of [false, true]) {
    for (const outcome of ["verified", "signed-out", "http", "offline", "json"] as const) {
      it(`${initial}: ${outcome}`, async () => {
        let state = initial;
        let cleanup: (() => void) | undefined;
        vi.mocked(React.useState).mockImplementation((value => [value, (next: boolean) => { state = next; }]) as typeof React.useState);
        vi.mocked(React.useEffect).mockImplementation(effect => { cleanup = effect() || undefined; });
        const request = vi.fn().mockImplementation(async () => {
          if (outcome === "offline") throw new TypeError("Synthetic offline request");
          if (outcome === "http") return Response.json({ scope: null }, { status: 503 });
          if (outcome === "json") return new Response("{");
          return Response.json({ scope: outcome === "verified" ? "synthetic-scope" : null });
        });
        vi.stubGlobal("fetch", request);
        expect(useSignedInBrowser(initial)).toBe(initial);
        await new Promise(resolve => setImmediate(resolve));
        expect(state).toBe(outcome === "verified" ? true : outcome === "signed-out" ? false : initial);
        expect(request).toHaveBeenCalledWith("/api/auth/browser-context", expect.objectContaining({ cache: "no-store", credentials: "same-origin" }));
        const signal = request.mock.calls[0][1].signal as AbortSignal;
        cleanup?.();
        expect(signal.aborted).toBe(true);
      });
    }
  }
});

describe("public actions are correct in the initial HTML", () => {
  for (const signedIn of [false, true]) it(`renders ${signedIn ? "member" : "visitor"} actions before effects`, async () => {
    mocks.session.mockResolvedValue(signedIn ? member() : null);
    const headerHtml = await renderHeader();
    const landingHtml = renderToStaticMarkup(await PublicLanding({}));
    const footerHtml = renderToStaticMarkup(await footer.PublicFooter());
    if (signedIn) {
      expect(headerHtml).toContain('class="button primary" href="/jumps">Open Today');
      expect(headerHtml).not.toContain("Join the waitlist");
      expect(headerHtml).not.toContain('href="/login"');
      expect(landingHtml).toContain('class="button primary" href="/jumps">Open Today');
      expect(landingHtml).toContain('class="button" href="#sample" data-demo-trigger="true">Try the demo');
      expect(landingHtml).toContain('href="/mixes/system">Invite people');
      expect(landingHtml).not.toContain('class="waitlist-form"');
      expect(footerHtml).toContain('href="/jumps">Open Today');
    } else {
      expect(headerHtml).toContain('class="public-sign-in" href="/login">Sign in');
      expect(headerHtml).toContain('class="public-join-short" aria-hidden="true">Join');
      expect(landingHtml).toContain('class="button primary" href="#sample" data-demo-trigger="true">Try the demo');
      expect(landingHtml).toContain('class="waitlist-form"');
      expect(footerHtml).toContain('href="/login">Sign in');
    }
  });
  it("uses the parent answer for nested regions, including a false answer", () => {
    for (const signedIn of [true, false]) {
      const html = renderToStaticMarkup(<PublicBrowserSession initialSignedIn={signedIn}><PublicBrowserSession initialSignedIn={!signedIn}><PublicSessionContent signedIn="member" signedOut="visitor" /><OpenAppLink signedIn={!signedIn} /></PublicBrowserSession></PublicBrowserSession>);
      expect(html).toContain(signedIn ? 'member<a href="/jumps">Open Today' : 'visitor<a href="/login">Sign in');
    }
  });
});
