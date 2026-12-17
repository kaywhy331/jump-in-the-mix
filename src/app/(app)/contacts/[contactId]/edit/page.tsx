import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { ContactForm } from "@/components/ContactForm";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { requireWorkspace } from "@/lib/auth";
import { CONTACT_REVISION_INCLUDE, contactRevision } from "@/lib/contact-revision";
import { mergeGroupActivity } from "@/lib/group-activity";
import { prisma } from "@/lib/prisma";
import { customerReturnPath } from "@/lib/customer-return-path";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";

export async function generateMetadata({ params }: { params: Promise<{ contactId: string }> }): Promise<Metadata> {
  const [{ contactId }, { workspace }] = await Promise.all([params, requireWorkspace()]);
  const contact = await prisma.contact.findFirst({ where: { id: contactId, workspaceId: workspace.id, archivedAt: null }, select: { displayName: true } });
  return { title: contact ? `Edit ${contact.displayName}` : "Page not found" };
}

export default async function EditContactPage({
  params,
  searchParams
}: {
  params: Promise<{ contactId: string }>;
  searchParams: Promise<{ error?: string; at?: string; sig?: string; returnTo?: string }>;
}) {
  const [{ contactId }, query, { session, workspace, impersonation }] = await Promise.all([params, searchParams, requireWorkspace()]);
  const [contact, rawGroups, groupStates, customFields] = await Promise.all([
    prisma.contact.findFirst({
      where: { id: contactId, workspaceId: workspace.id, archivedAt: null },
      include: CONTACT_REVISION_INCLUDE
    }),
    prisma.group.findMany({ where: { workspaceId: workspace.id }, orderBy: { name: "asc" } }),
    prisma.contactGroupState.findMany({ where: { workspaceId: workspace.id }, select: { groupId: true, isActive: true } }),
    prisma.contactCustomFieldDefinition.findMany({ where: { workspaceId: workspace.id }, orderBy: [{ createdAt: "asc" }, { name: "asc" }] })
  ]);
  if (!contact) notFound();
  const todayReturn = customerReturnPath(query.returnTo);
  const returnTo = todayReturn?.startsWith("/jumps") ? todayReturn : null;
  const groups = mergeGroupActivity(rawGroups, groupStates);

  return (
    <div className="page page--form">
      <BackLink href={returnTo ?? `/contacts/${contact.id}`} label={returnTo ? "Follow-up" : contact.displayName} />
      <header className="page-header"><div><h1>Edit {contact.displayName}</h1><p>Primary contact details are used in prepared follow-ups.</p></div></header>
      {impersonation && <ViewOnlySupportNotice />}
      <UrlErrorNotice params={query} viewer={session} />
      <fieldset disabled={Boolean(impersonation)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <ContactForm
        mode="edit"
        revision={contactRevision(contact)}
        returnTo={returnTo}
        groups={groups.map((group) => ({ id: group.id, name: group.name, color: group.color, isActive: group.isActive }))}
        customFields={customFields.map((field) => ({ id: field.id, name: field.name, key: field.key }))}
        contact={{
          id: contact.id,
          firstName: contact.firstName,
          lastName: contact.lastName,
          company: contact.company,
          publicNotes: contact.publicNotes,
          privateNotes: contact.privateNotes,
          emails: contact.emails,
          phones: contact.phones,
          addresses: contact.addresses,
          groupIds: contact.groupMemberships.map((membership) => membership.groupId),
          customFieldValues: contact.customFieldValues.map((item) => ({ definitionId: item.definitionId, value: item.value }))
        }}
      /></fieldset>
    </div>
  );
}
