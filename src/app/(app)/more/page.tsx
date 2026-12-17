import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import { AppearanceControl } from "@/components/Appearance";
import { INVITATIONS_PATH, invitationsLeft, invitationsLeftLabel } from "@/lib/invitation-allowance";
import { requireWorkspace } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { SettingsRow } from "@/components/SettingsRow";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";

export const metadata: Metadata = { title: "More" };

type Destination = { href: string; title: string; description: string; icon: AppIconName };

/** The two work screens the phone navigation has no room for. */
const work: Destination[] = [
  { href: "/journey", title: "Journey", description: "Where each person is now.", icon: "journey" },
  { href: "/calendar", title: "Calendar", description: "Meetings and time blocks.", icon: "calendar" }
];
const groups: Array<{ id: string; title: string; rows: Destination[] }> = [
  { id: "business", title: "Your business", rows: [
    { href: "/settings", title: "Settings", description: "Business details, saved messages, dates, and scheduling.", icon: "settings" },
    { href: "/settings/connections", title: "Lead connections", description: "Bring contacts in from forms, messages, and other tools.", icon: "link" }
  ] },
  { id: "you", title: "You", rows: [
    { href: "/account/preferences", title: "Personal preferences", description: "Your display name, timezone, follow-up time, quiet hours, and working days.", icon: "filter" },
    { href: "/settings/notifications", title: "Notifications", description: "Email summaries and reminders on this device.", icon: "bell" },
    { href: "/account", title: "My account", description: "Profile, password, active sessions, export, and account deletion.", icon: "profile" }
  ] }
];

export default async function MorePage() {
  const { impersonation, user, workspace } = await requireWorkspace();
  const invitations = impersonation ? null : await invitationsLeft(user.id, workspace.id);
  return <div className="page more-page">
    <header className="page-header"><div><h1>More</h1><p>Business settings, account controls, and help.</p></div></header>
    {impersonation && <ViewOnlySupportNotice message="This support session is view-only. End it to return to the support case." />}
    <nav className="more-work" aria-label="Your work">{work.map(item => <Link key={item.href} href={item.href}><AppIcon name={item.icon} /><strong>{item.title}</strong><small>{item.description}</small></Link>)}</nav>
    {groups.map(group => <section className="settings-hub-group" aria-labelledby={`more-${group.id}`} key={group.id}>
      <h2 id={`more-${group.id}`}>{group.title}</h2>
      <div className="settings-hub-grid">{group.rows.map(item => <SettingsRow key={item.href} href={item.href} title={item.title} value={item.description} icon={item.icon} />)}</div>
    </section>)}
    <section className="settings-hub-group" aria-labelledby="more-help">
      <h2 id="more-help">{invitations ? "Sharing and help" : "Help"}</h2>
      <div className="settings-hub-grid">
        {invitations && <SettingsRow className="invite-hub-card" href={INVITATIONS_PATH} icon="gift" title={`Invite people · ${invitationsLeftLabel(invitations)}`} value="Give someone you know free access to Jump in the Mix." />}
        <SettingsRow href="/help" icon="help" title="Help" value="Get help, report a problem, or share an idea." />
      </div>
    </section>
    <AppearanceControl compact />
    {impersonation ? <form action="/api/admin/impersonation/end" method="post" className="more-sign-out"><button className="button" type="submit">End view-only session</button></form> : <form action={logoutAction} className="more-sign-out"><button className="button" type="submit">Sign out</button></form>}
  </div>;
}
