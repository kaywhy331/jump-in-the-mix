import type { Metadata } from "next";
import { AppearanceControl } from "@/components/Appearance";
import { BackLink } from "@/components/BackLink";
import { Notice } from "@/components/Notice";
import { SettingsRow } from "@/components/SettingsRow";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { requireWorkspace } from "@/lib/auth";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { timeOfDayLabel, zoneLabel } from "@/lib/display-labels";
import { phoneRegionLabel, phoneRegionOrDefault } from "@/lib/phone-number";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Personal preferences" };

type SearchParams = { journeySaved?: string; quietDaysSaved?: string; mixActivationSaved?: string; error?: string; at?: string; sig?: string; personalSaved?: string; schedulingSaved?: string; phoneRegionSaved?: string };

/** What is saved now, one row for each short screen that changes it (JITM-09 §2.7). Each save returns here. */
export default async function AccountPreferencesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [query, { session, user, workspace, impersonation }] = await Promise.all([searchParams, requireWorkspace()]);
  if (impersonation) return <div className="page"><Notice type="info">Preferences are private during a view-only support session.</Notice></div>;
  const [display, userPreference, scheduling] = await Promise.all([
    displayPreferencesForUser(user.id),
    prisma.userPreference.findUnique({ where: { userId: user.id } }),
    prisma.workspacePreference.findUnique({ where: { workspaceId: workspace.id } })
  ]);

  return <div className="page page--form account-preferences-page">
    {query.journeySaved && <Notice type="success">Journey preferences saved. Future flexible follow-ups use your working hours; new Mega-Mixes use your communication and spacing choices.</Notice>}
    <UrlErrorNotice params={query} viewer={session} />
    {query.quietDaysSaved && <Notice type="success">Quiet-day check-in preferences saved.</Notice>}
    {query.mixActivationSaved && <Notice type="success">Mix activation preference saved.</Notice>}
    {query.personalSaved && <Notice type="success">Personal preferences saved.</Notice>}
    {query.schedulingSaved && <Notice type="success">Scheduling defaults saved. Pending follow-ups are updating in the background.</Notice>}
    {query.phoneRegionSaved && <Notice type="success">Country for phone numbers saved. Saved numbers are updating in the background.</Notice>}
    <BackLink href="/account" label="My account" /><header className="page-header"><div><h1>Personal preferences</h1><p>Choose how your account identifies you and schedules relationship work.</p></div></header>
    <div className="settings-hub-group settings-hub-grid">
      <SettingsRow href="/account/preferences/profile" icon="profile" title="Profile" value={`${user.name} · ${zoneLabel(display.timeZone)}`} />
      <SettingsRow href="/account/preferences/scheduling" icon="clock" title="Working hours and scheduling" value={`Follow-ups at ${timeOfDayLabel(scheduling?.defaultFollowUpMinutes ?? 600, display.locale)}`} />
      <SettingsRow href="/account/preferences/starting-mixes" icon="mixes" title="Starting Mixes" value={userPreference?.reviewMixActivation === false ? "Activate when I save" : "Review first"} />
      <SettingsRow id="quiet-days" href="/account/preferences/quiet-days" icon="message" title="Quiet-day check-ins" value={scheduling?.quietDaysEnabled ? `After ${scheduling.quietDays} quiet days` : "Off"} />
      <SettingsRow id="phone-region" href="/account/preferences/phone-numbers" icon="phone" title="Phone numbers" value={phoneRegionLabel(phoneRegionOrDefault(scheduling?.phoneRegion))} />
    </div>
    <section className="settings-hub-group" aria-labelledby="this-browser"><h2 id="this-browser">This browser</h2><AppearanceControl /></section>
  </div>;
}
