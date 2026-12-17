import { AccountExport } from "@/components/AccountExport";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountDeletionForm } from "@/components/AccountDeletionForm";
import { ActionForm } from "@/components/ActionForm";
import { FieldError } from "@/components/FieldError";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { PasswordInput } from "@/components/PasswordInput";
import type { FieldMessages } from "@/lib/field-validation";
import { AppIcon } from "@/components/AppIcon";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import {
  changePasswordFormAction,
  revokeSessionAction,
  signOutEverywhereAction,
  signOutOtherSessionsAction
} from "@/lib/auth-actions";
import { requireWorkspace } from "@/lib/auth";
import { env } from "@/lib/env";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { formatDate, formatDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { publicTrust } from "@/lib/public-trust";
import { describeUserAgent } from "@/lib/request-context";
import { BackLink } from "@/components/BackLink";

export const metadata: Metadata = { title: "My account" };
const CURRENT_PASSWORD: FieldMessages = { valueMissing: "Enter your current password." };
const NEW_PASSWORD: FieldMessages = { valueMissing: "Enter a new password.", tooShort: "Use a password with at least 12 characters." };
const CONFIRM_PASSWORD: FieldMessages = { valueMissing: "Enter the new password again.", tooShort: "Use a password with at least 12 characters." };

type SearchParams = {
  error?: string;
  at?: string;
  sig?: string;
  passwordChanged?: string;
  sessionRevoked?: string;
  sessionsClosed?: string;
  section?: string;
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, context] = await Promise.all([searchParams, requireWorkspace()]);
  const { session, user, impersonation } = context;
  if (params.section === "support") redirect("/account/tickets");
  const displayPreferences = await displayPreferencesForUser(user.id);
  const section = ["overview", "security", "privacy"].includes(params.section ?? "") ? params.section! : "overview";
  const sessions = impersonation ? [] : await prisma.session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: [{ lastSeenAt: "desc" }, { createdAt: "desc" }]
  });
  const emailStatus = user.emailVerifiedAt
    ? `Verified ${formatDate(user.emailVerifiedAt, displayPreferences)}`
    : env.requireEmailVerification ? "Verification required" : "Verification not enforced";
  const hasPassword = Boolean(user.passwordHash);
  const backupRetentionNotice = publicTrust()?.backupRetentionNotice;

  if (impersonation) return <div className="page page--content account-page"><BackLink href="/more" label="More" phoneOnly /><header className="page-header"><div><h1>My account</h1><p>Your identity is visible, while personal controls remain private.</p></div></header><Notice type="info">This view-only support session cannot change personal account settings.</Notice><section className="card"><dl className="account-definition-list"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}<p><Link href="/help#contact-support">Need to change this email?</Link> Contact support before losing access. Identity verification is required; a request alone does not change your sign-in address.</p></dd></div><div><dt>Email status</dt><dd>{emailStatus}</dd></div></dl></section></div>;

  return <div className="page page--content account-page">
    <BackLink href="/more" label="More" phoneOnly /><header className="page-header"><div><h1>My account</h1><p>Your profile, security, and personal data.</p></div></header>
    <nav className="account-section-nav" aria-label="Account sections">{[["overview", "Profile"], ["security", "Security"], ["privacy", "Data & privacy"]].map(([key, label]) => <Link aria-current={section === key ? "page" : undefined} className={section === key ? "active" : ""} href={`/account?section=${key}`} key={key}>{label}</Link>)}</nav>
    <UrlErrorNotice params={params} viewer={session} />
    {params.passwordChanged && <Notice type="success">Password updated. Other active sessions were signed out.</Notice>}
    {params.sessionRevoked && <Notice type="success">That session was signed out.</Notice>}
    {params.sessionsClosed !== undefined && <Notice type="success">Signed out {params.sessionsClosed} other session{params.sessionsClosed === "1" ? "" : "s"}.</Notice>}

    {section === "overview" && <div className="account-grid"><section className="card account-summary-card"><div className="card-header"><div><h2>Profile</h2><p>Your personal account details and defaults.</p></div><Link className="button small" href="/account/preferences">Edit preferences</Link></div><dl className="account-definition-list"><div><dt>Name</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}<p><Link href="/help#contact-support">Need to change this email?</Link> Contact support before losing access. Identity verification is required; a request alone does not change your sign-in address.</p></dd></div><div><dt>Email status</dt><dd>{emailStatus}</dd></div></dl></section><section className="card"><div className="card-header"><div><h2>Your data, your choice</h2><p>Download your information or manage your account in Data &amp; privacy.</p></div></div><Link className="button" href="/account?section=privacy">Manage personal data</Link></section><section className="card"><div className="card-header"><div><h2>Plan and billing</h2><p>Your plan and what it includes.</p></div></div><Link className="button" href="/account/billing">See your plan</Link></section></div>}

    {section === "security" && <><section className="card account-password-card"><div className="card-header"><div><h2>{hasPassword ? "Change password" : "Set a password"}</h2><p>{hasPassword ? "Changing it keeps this device signed in and closes every other session." : "Add a password as a backup to Google, Apple, or email-link sign-in."}</p></div></div><ActionForm action={changePasswordFormAction} className="form-stack">{hasPassword && <div className="field"><label htmlFor="currentPassword">Current password</label><PasswordInput id="currentPassword" name="currentPassword" autoComplete="current-password" required /><FieldError name="currentPassword" messages={CURRENT_PASSWORD} /></div>}<div className="field"><label htmlFor="password">New password</label><PasswordInput id="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required /><FieldError name="password" messages={NEW_PASSWORD} /><small>Use at least 12 characters.</small></div><div className="field"><label htmlFor="confirmPassword">Confirm new password</label><PasswordInput id="confirmPassword" name="confirmPassword" autoComplete="new-password" minLength={12} maxLength={72} required /><FieldError name="confirmPassword" messages={CONFIRM_PASSWORD} /></div><FormSubmitButton label={hasPassword ? "Update password" : "Set password"} pendingLabel="Saving…" /></ActionForm></section><section className="card account-sessions-card"><div className="card-header"><div><h2>Active sessions</h2><p>Review devices that currently have access to your account.</p></div>{sessions.length > 1 && <form action={signOutOtherSessionsAction}><button className="button" type="submit">Sign out other devices</button></form>}</div><div className="session-list">{sessions.map((item) => { const current = item.id === session.id; return <article className="session-row" key={item.id}><div className="session-device-icon"><AppIcon name={/Mobi|Android|iPhone|iPad/i.test(item.userAgent ?? "") ? "smartphone" : "monitor"}/></div><div><h3>{describeUserAgent(item.userAgent)} {current && <span className="status-pill done">Current</span>}</h3><p>Last active {formatDateTime(item.lastSeenAt, displayPreferences)}</p><details><summary>Connection details</summary><small>{item.ipAddress || "IP unavailable"} · Created {formatDateTime(item.createdAt, displayPreferences)} · Expires {formatDate(item.expiresAt, displayPreferences)}</small></details></div>{!current && <form action={revokeSessionAction}><input type="hidden" name="sessionId" value={item.id}/><button className="button small danger" type="submit">Sign out</button></form>}</article>; })}</div><div className="account-signout-all"><ConfirmDialog trigger="Sign out everywhere…" title="Sign out everywhere?" description="This closes every active session, including this device." danger><form action={signOutEverywhereAction}><button className="button danger" type="submit">Confirm sign out everywhere</button></form></ConfirmDialog></div></section></>}

    {section === "privacy" && <><section className="card"><div className="card-header"><div><h2>Personal data</h2><p>Choose spreadsheet files or a JSON backup of your data.</p></div></div><AccountExport /></section><section className="card danger-zone" aria-labelledby="danger-zone-heading"><div className="card-header"><div><h2 id="danger-zone-heading">Permanently delete account</h2><p>This cannot be undone. Choose Delete account to review the confirmation steps.</p></div></div><div className="notice error" id="account-deletion-warning"><p><strong>Deletion removes:</strong> your profile, sessions, contacts and private notes, saved dates, tags, Mixes, follow-ups, and support history.</p><p>A pseudonymous operational record retains only the deletion time and outcome; it does not retain your name, email, relationship data, or messages.</p>{backupRetentionNotice && <p>{backupRetentionNotice}</p>}</div><AccountDeletionForm hasPassword={hasPassword} recentlyAuthenticated={Date.now() - session.createdAt.getTime() < 5 * 60_000}/></section></>}
  </div>;
}
