import type { Metadata } from "next";
import Link from "next/link";
import { dateInputInTimezone } from "@/lib/date-input";
import { Logo } from "@/components/Logo";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { OnboardingForm } from "@/components/OnboardingForm";
import { requireWorkspace } from "@/lib/auth";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { storedMarketingScenario } from "@/lib/marketing-scenarios";
import { initialJourneySetup } from "@/lib/journey-preferences";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ again?: string }> }): Promise<Metadata> {
  const [params, { workspace }] = await Promise.all([searchParams, requireWorkspace()]);
  const completed = (workspace.profile?.onboardingStep ?? 0) >= 5 && params.again !== "1";
  return { title: completed ? "Your follow-ups are in Today" : "Set up your first follow-up" };
}

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ error?: string; at?: string; sig?: string; useCase?: string | string[]; verified?: string; again?: string }> }) {
  const [params, { session, workspace, user }] = await Promise.all([searchParams, requireWorkspace()]);
  // Only a finished setup reaches step 5 ("Save answers and finish later" marks it done at step 1), so a
  // finished workspace that opens setup from Help sees where to go instead of adding the same person again.
  if ((workspace.profile?.onboardingStep ?? 0) >= 5 && params.again !== "1") return (
    <><a className="public-skip-link" href="#main-content">Skip to content</a><main id="main-content" tabIndex={-1} className="onboarding-shell">
      <div className="onboarding-top"><Logo /></div>
      <section className="onboarding-card first-win-onboarding">
        <h1>Your follow-ups are in Today</h1>
        <p className="onboarding-intro">Open Today to see who needs a follow-up and when.</p>
        {params.verified === "1" && <Notice type="success">Your email is verified.</Notice>}
        <div className="page-actions"><Link className="button primary" href="/jumps">Open Today</Link><Link className="button" href="/marketplace">Browse the Marketplace</Link></div>
        <p>Want a different starting point? <Link href="/onboarding?again=1">Run setup again</Link>.</p>
      </section>
    </main></>
  );
  const [{ timeZone: timezone, locale }, marketingPreference, contacts, scheduling] = await Promise.all([displayPreferencesForUser(user.id), prisma.workspaceMarketingPreference.findUnique({ where: { workspaceId: workspace.id } }), prisma.contact.findMany({ where: { workspaceId: workspace.id, archivedAt: null }, select: { id: true, displayName: true, company: true, firstName: true, lastName: true, _count: { select: { phones: true, emails: true } } }, orderBy: { createdAt: "desc" }, take: 100 }), prisma.workspacePreference.findUnique({ where: { workspaceId: workspace.id } })]);
  const today = dateInputInTimezone(new Date(), timezone);
  const scenario = storedMarketingScenario(marketingPreference?.scenario, marketingPreference?.version);
  return (
    <><a className="public-skip-link" href="#main-content">Skip to content</a><main id="main-content" tabIndex={-1} className="onboarding-shell">
      <div className="onboarding-top"><Logo /></div>
      <section className="onboarding-card first-win-onboarding">
        {/* The form writes each view's heading; these notices follow it. */}
        <OnboardingForm initialSetup={initialJourneySetup(scheduling, timezone)} company={workspace.profile?.company ?? undefined} smsSignature={workspace.profile?.smsSignature ?? undefined} userName={user.name} industry={workspace.profile?.industry ?? scenario?.businessType ?? null} contacts={contacts.map(({ _count, ...contact }) => ({ ...contact, hasPhone: _count.phones > 0, hasEmail: _count.emails > 0 }))} timezone={timezone} today={today} locale={locale} scenarioId={scenario?.id} notices={<>
          {scenario && <p className="onboarding-intro">You tried the {scenario.label.toLowerCase()} example. We’ll use it to suggest a starting point.</p>}
          {params.verified === "1" && <Notice type="success">Your email is verified.</Notice>}
          <UrlErrorNotice params={params} viewer={session} />
        </>} />
      </section>
    </main></>
  );
}
