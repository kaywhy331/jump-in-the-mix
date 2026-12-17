import { displayPreferencesForUser } from "@/lib/display-preferences";
import { prisma } from "@/lib/prisma";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";
import { SettingsRow } from "@/components/SettingsRow";
import { requireWorkspace } from "@/lib/auth";
import { BackLink } from "@/components/BackLink";
import { zoneLabel } from "@/lib/display-labels";
import { savedServices } from "@/lib/business-profile";

export const metadata: Metadata = { title: "My business" };

type SearchParams = { saved?: string; error?: string; at?: string; sig?: string };
const SAVED: Record<string, string> = { services: "Services saved.", signatures: "Message signatures saved." };

export default async function BusinessSettingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, { session, workspace, user, impersonation }] = await Promise.all([searchParams, requireWorkspace()]);
  const profile = workspace.profile;
  const [display, sending] = await Promise.all([displayPreferencesForUser(user.id), prisma.automationPreference.findUnique({ where: { workspaceId: workspace.id } })]);
  // A service saved before services had names shows its wording, not its placeholder name.
  const services = savedServices(profile).map(service => /^(?:Product or service|Service) \d+$/.test(service.name) ? service.value || service.name : service.name || service.value);

  return <div className="page page--form settings-business-page">
    {params.saved && <Notice type="success">{SAVED[params.saved] ?? "Business details saved."}</Notice>}
    <UrlErrorNotice params={params} viewer={session} />
    {impersonation && <ViewOnlySupportNotice />}
    <BackLink href="/settings" label="Settings" /><header className="page-header"><div><h1>My business</h1><p>These details make every prepared message sound complete and personal.</p></div></header>
    <div className="settings-hub-group settings-hub-grid">
      <SettingsRow href="/settings/business/details" icon="business" title="Business details" value={[profile?.company, profile?.industry].filter(Boolean).join(" · ") || "Business name not set"} />
      <SettingsRow href="/settings/business/services" icon="tag" title="Services" value={services.join(", ") || "None yet"} />
      <SettingsRow href="/settings/business/signatures" icon="message" title="How messages end" value={profile?.smsSignature || user.name} />
    </div>
    <section className="notice info"><p className="notice-context">Times are {zoneLabel(display.timeZone)} · {sending?.enabled ? "Automatic sending enabled" : "You review and send"}.</p><Link className="text-link" href="/account/preferences">Timezone and scheduling</Link> · <Link className="text-link" href="/settings/sending">Sending defaults</Link></section>
  </div>;
}
