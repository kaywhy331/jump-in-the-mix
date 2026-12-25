import { AdminDraftForm } from "@/components/AdminDraftForm";
import { AdminSupportConversation } from "@/components/AdminSupportConversation";
import { safeAdminReturnTo } from "@/lib/admin-navigation";
import { randomUUID } from "node:crypto";
import { SupportEmailRecovery } from "@/components/SupportEmailRecovery";
import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { headers } from "next/headers";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { env } from "@/lib/env";
import { hasAdminPermission } from "@/lib/admin-permissions";
import { readSupportCase } from "@/lib/support-case-access";
import { supportReadContext } from "@/lib/support-read-audit";
import { notFound } from "next/navigation";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { SupportReplyComposer } from "@/components/SupportReplyComposer";
import { requirePlatformAdmin } from "@/lib/auth";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { formatDateTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  adminAssignSupportTicketAction,
  adminUpdateSupportTicketStatusAction,
  adminUpdateSupportTicketTriageAction
} from "@/lib/support-admin-actions";
import {
  SUPPORT_CATEGORIES,
  SUPPORT_PRIORITIES,
  supportCategoryLabel,
  supportEmailStatusLabel,
  supportPriorityLabel,
  adminSupportStatusLabel
} from "@/lib/support-content";

/** The case, read once per request behind the page's permission and recorded as one support read: the title and the page share it. */
const readTicket = cache(async (ticketId: string) => {
  const staff = await requirePlatformAdmin("support.manage");
  const ticket = await readSupportCase({ actorUserId: staff.user.id, actorSessionId: staff.session.id, ticketId, read: supportReadContext(await headers()) });
  return { staff, ticket };
});
/** The page's one name, its H1 and its document title, is the case title; a missing case opens the staff not-found and takes its title (JITM-10 §2.22). */
export async function generateMetadata({ params }: { params: Promise<{ ticketId: string }> }): Promise<Metadata> {
  const { ticket } = await readTicket((await params).ticketId);
  if (!ticket) notFound();
  return { title: ticket.title };
}

type SearchParams = {
  returnTo?: string;
  assignmentSaved?: string;
  replied?: string;
  email?: string;
  emailReviewed?: string;
  triageSaved?: string;
  statusSaved?: string;
  error?: string;
  at?: string;
  sig?: string;
};

export default async function AdminSupportTicketPage({
  params,
  searchParams
}: {
  params: Promise<{ ticketId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ ticketId }, query] = await Promise.all([params, searchParams]);
  const { staff: { user, session, permissions }, ticket } = await readTicket(ticketId);
  const displayPreferences = await displayPreferencesForUser(user.id);
  if (!ticket) notFound();

  const staff = await prisma.user.findMany({ where: { suspendedAt: null, emailVerifiedAt: { not: null }, staffMembership: { status: "ACTIVE" } }, select: { id: true, name: true, staffMembership: true }, orderBy: { name: "asc" } });
  const assignees = staff.filter(person => hasAdminPermission(person.staffMembership, "support.manage"));
  const [requester, workspace, usage] = await Promise.all([
    prisma.user.findUnique({
      where: { id: ticket.requesterUserId },
      select: { id: true, name: true, email: true, emailVerifiedAt: true, createdAt: true }
    }),
    prisma.workspace.findUnique({
      where: { id: ticket.workspaceId },
      select: { id: true, name: true }
    }),
    Promise.all([
      prisma.contact.count({ where: { workspaceId: ticket.workspaceId, archivedAt: null } }),
      prisma.mix.count({ where: { workspaceId: ticket.workspaceId, status: "ACTIVE" } }),
      prisma.jump.count({ where: { workspaceId: ticket.workspaceId, status: "PENDING" } })
    ]).then(([contacts, plans, pendingFollowUps]) => ({ contacts, plans, pendingFollowUps }))
  ]);

  const requestKey = randomUUID();
  const returnTo = safeAdminReturnTo(query.returnTo, "/admin/support");
  return (
    <div className="page admin-support-ticket-page">
      <header className="page-header">
        <div>
          <span className="support-ticket-reference">{ticket.reference}</span>
          <h1>{ticket.title}</h1>

        </div>
        <div className="page-actions">
          <Link className="button" href={returnTo}>Support queue</Link>
          {permissions.includes("users.read") && <Link className="button" href={`/admin/users/${ticket.requesterUserId}?returnTo=${encodeURIComponent(`/admin/support/${ticket.id}?returnTo=${encodeURIComponent(returnTo)}`)}`}>Customer account</Link>}
        </div>
      </header>

      {query.assignmentSaved && <Notice type="success">Ticket assignment saved. Any previous customer view for this ticket has ended.</Notice>}
      {query.replied && <Notice type="success">The response is available in the customer’s ticket. See the notification status below.</Notice>}
      {query.emailReviewed && <Notice type="success">Notification review saved. See its current status below.</Notice>}
      {query.triageSaved && <Notice type="success">Ticket category and priority updated.</Notice>}
      {query.statusSaved && <Notice type="success">Ticket status updated.</Notice>}
      <UrlErrorNotice params={query} viewer={session} />

      <section className="card admin-ticket-context"><h2>{requester?.name ?? "Customer"} · {adminSupportStatusLabel(ticket.status)}</h2><p>{requester?.email} · {workspace?.name} · {supportPriorityLabel(ticket.priority)} priority · Assignee: {assignees.find(person => person.id === ticket.assignedToUserId)?.name ?? "Unassigned"}</p><a href="#ticket-controls">Ticket controls</a></section>
      <section className="support-admin-detail-grid">
        <div className="support-admin-main-column">
          <section className="card support-thread-card">
            <div className="card-header">
              <div><h2>Conversation</h2></div>
              <span className="status-pill">{ticket.messages.length}</span>
            </div>
            <AdminSupportConversation latestMessageId={ticket.messages.at(-1)?.id}>
              {ticket.messages.map((message) => (
                <article className={`support-message ${message.authorType === "ADMIN" ? "admin" : "user"}`} key={message.id}>
                  <header>
                    <strong>{message.authorType === "ADMIN" ? "Support" : requester?.name ?? "Customer"}</strong>
                    <time dateTime={message.createdAt.toISOString()}>{formatDateTime(message.createdAt, displayPreferences)}</time>
                  </header>
                  <p>{message.body}</p>
                  {message.authorType === "ADMIN" && (
                    <footer className="support-email-state">
                      <span className={`status-pill email-${message.emailStatus.toLowerCase()}`}>{supportEmailStatusLabel(message.emailStatus)}</span>
                      {message.emailSentAt && <small>Provider accepted {formatDateTime(message.emailSentAt, displayPreferences)}</small>}
                      {message.emailError && <small className="support-email-error">{message.emailError}</small>}
                      {message.emailDeliveries[0] && <SupportEmailRecovery ticketId={ticket.id} returnTo={returnTo} saved={query.emailReviewed ? message.emailDeliveries[0].updatedAt.toISOString() : undefined} delivery={message.emailDeliveries[0]} canManageEmail={permissions.includes("email.manage")} />}
                      {message.emailDeliveries.length > 1 && <details><summary>Notification history ({message.emailDeliveries.length})</summary><ol>{message.emailDeliveries.map(delivery => <li key={delivery.id}>Notification {delivery.generation}: {delivery.status.toLowerCase()}, {delivery.attempts} worker attempts. Created {formatDateTime(delivery.createdAt, displayPreferences)}.</li>)}</ol></details>}
                    </footer>
                  )}
                </article>
              ))}
            </AdminSupportConversation>
          </section>

          {ticket.status !== "CLOSED" ? (
            <section className="card support-admin-reply-card">
              <div className="card-header"><div><h2>Reply</h2></div></div>
              <SupportReplyComposer ticketId={ticket.id} requestKey={requestKey} returnTo={returnTo} />
            </section>
          ) : (
            <section className="card support-inline-empty">
              <strong>This ticket is closed.</strong>
              <span>Reopen it from the status controls before adding another response.</span>
            </section>
          )}
        </div>

        <aside id="ticket-controls" className="support-admin-side-column">
          <details className="card"><summary>Category and priority</summary>
            <AdminDraftForm draftKey={`support-triage:${ticket.id}`} fields={["category", "priority"]} saved={query.triageSaved ? ticket.updatedAt.toISOString() : undefined} action={adminUpdateSupportTicketTriageAction}>
              <input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} />
              <div className="form-grid"><label className="field">
                <span className="field-label">Category</span>
                <select name="category" defaultValue={ticket.category}>
                  {SUPPORT_CATEGORIES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Priority</span>
                <select name="priority" defaultValue={ticket.priority}>
                  {SUPPORT_PRIORITIES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
                </select>
              </label>
              </div><FormSubmitButton className="button" label="Save category and priority" pendingLabel="Saving…" />
            </AdminDraftForm>
          </details>

          <section className="card">
            <div className="card-header"><div><h2>Status</h2><p>{adminSupportStatusLabel(ticket.status)} · last activity {formatDateTime(ticket.lastActivityAt, displayPreferences)}</p></div></div>
            <p className="muted-copy">A reply reopens a resolved ticket. After closing, the customer must start a new ticket.</p>
            <div className="support-status-actions">
              {ticket.status !== "WAITING_ON_SUPPORT" && (
                <form action={adminUpdateSupportTicketStatusAction}><input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="status" value="WAITING_ON_SUPPORT" /><button className="button" type="submit">Return to support queue</button></form>
              )}
              {ticket.status !== "RESOLVED" && (
                <form action={adminUpdateSupportTicketStatusAction}><input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="status" value="RESOLVED" /><button className="button" type="submit">Resolve ticket</button></form>
              )}
              {ticket.status !== "CLOSED" ? (
                <form action={adminUpdateSupportTicketStatusAction}><input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="status" value="CLOSED" /><button className="button danger" type="submit">Close ticket</button></form>
              ) : (
                <form action={adminUpdateSupportTicketStatusAction}><input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} /><input type="hidden" name="status" value="OPEN" /><button className="button" type="submit">Reopen ticket</button></form>
              )}
            </div>
          </section>

          <details className="card" id="case-assignment">
            <summary>Change assignment</summary><p>Reassignment ends active customer views.</p>
            <AdminDraftForm draftKey={`support-assignment:${ticket.id}`} fields={["assignedToUserId", "reason"]} revision={ticket.assignmentRevision} revisionField="assignmentRevision" saved={query.assignmentSaved ? String(ticket.assignmentRevision) : undefined} action={adminAssignSupportTicketAction}>
              <input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} />

              <label className="field"><span className="field-label">Assigned to</span><select name="assignedToUserId" defaultValue={assignees.some(person => person.id === ticket.assignedToUserId) ? ticket.assignedToUserId ?? "" : ""}>
                <option value="">Unassigned</option>
                {assignees.map(person => <option key={person.id} value={person.id}>{person.name}{person.id === user.id ? " (you)" : ""}</option>)}
              </select></label>
              <label className="field"><span className="field-label">Assignment reason</span><textarea name="reason" minLength={10} maxLength={500} required /></label>
              <FormSubmitButton className="button" label="Save assignment" pendingLabel="Saving…" />
            </AdminDraftForm>
          </details>
          {permissions.includes("support.view_customer") && (
            <details className="card">
              <summary>Customer support view</summary><p>Read this requester’s workspace for up to {env.impersonationMinutes} minutes. Each page request is audited. Private contact notes and Mix content may be visible.</p>
              {ticket.assignedToUserId === user.id && !["RESOLVED", "CLOSED"].includes(ticket.status) ? (
                <form action="/api/admin/impersonation/start" method="post" className="form-stack">
                  <input type="hidden" name="returnTo" value={returnTo} /><input type="hidden" name="ticketId" value={ticket.id} />
                  <input type="hidden" name="assignmentRevision" value={ticket.assignmentRevision} />
                  <label className="field"><span className="field-label">Support reason</span><textarea name="reason" minLength={10} maxLength={500} required /></label>
                  <FormSubmitButton className="button" label="Start view-only session" pendingLabel="Starting…" />
                </form>
              ) : <p>{["RESOLVED", "CLOSED"].includes(ticket.status) ? "This case is resolved or closed. Reopen it using the case status control before starting a customer view." : <>This case must be assigned to you first. <a href="#case-assignment">Review assignment</a>.</>}</p>}
            </details>
          )}
          <details className="card">
            <summary>Customer context</summary>
            <dl className="support-definition-list">
              <div><dt>Requester</dt><dd>{requester?.name ?? "Unavailable"}</dd></div>
              <div><dt>Email</dt><dd>{requester?.email ?? ticket.requesterUserId}</dd></div>
              <div><dt>Email verified</dt><dd>{requester?.emailVerifiedAt ? "Yes" : "No"}</dd></div>
              <div><dt>Workspace</dt><dd>{workspace?.name ?? ticket.workspaceId}</dd></div>
              <div><dt>Contacts</dt><dd>{usage.contacts}</dd></div>
              <div><dt>Active Mixes</dt><dd>{usage.plans}</dd></div>
              <div><dt>Pending follow-ups</dt><dd>{usage.pendingFollowUps}</dd></div>
              <div><dt>Category</dt><dd>{supportCategoryLabel(ticket.category)}</dd></div>
              <div><dt>Priority</dt><dd>{supportPriorityLabel(ticket.priority)}</dd></div>
            </dl>
          </details>
        </aside>
      </section>
    </div>
  );
}
