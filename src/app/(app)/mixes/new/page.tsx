import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { customFieldPlaceholder } from "@/lib/contact-custom-fields";
import { BackLink } from "@/components/BackLink";
import { MixEditor } from "@/components/MixEditor";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { requireWorkspace } from "@/lib/auth";
import { MIXES_FAMILY_BACK } from "@/lib/app-navigation";
import { mergeGroupActivity } from "@/lib/group-activity";
import { getPlatformStringList } from "@/lib/platform-settings";
import { prisma } from "@/lib/prisma";
import { timezoneForUser } from "@/lib/display-preferences";
import { workflowEditorData } from "@/lib/mix-workflow";
import { contactStageChoices } from "@/lib/mix-stage";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";

export const metadata: Metadata = { title: "Create a Mix" };

export default async function NewMixPage({ searchParams }: { searchParams: Promise<{ error?: string; at?: string; sig?: string; custom?: string }> }) {
  const [query, { session, workspace, user, impersonation }] = await Promise.all([searchParams, requireWorkspace()]);
  const [timezone, activationPreference] = await Promise.all([timezoneForUser(user.id), prisma.userPreference.findUnique({ where: { userId: user.id }, select: { reviewMixActivation: true } })]);
  if (query.custom !== "1" && !query.error) redirect("/templates");
  const [dateTypes, rawGroups, groupStates, jumps, categories, industries, activeContactCount, missingEmailCount, missingPhoneCount] = await Promise.all([
    prisma.dateType.findMany({ where: { isActive: true, OR: [{ workspaceId: workspace.id }, { workspaceId: null, isSystem: true }] }, orderBy: [{ isSystem: "asc" }, { name: "asc" }] }),
    prisma.group.findMany({ where: { workspaceId: workspace.id }, include: { _count: { select: { memberships: true } } }, orderBy: { name: "asc" } }),
    prisma.contactGroupState.findMany({ where: { workspaceId: workspace.id }, select: { groupId: true, isActive: true } }),
    prisma.stepTemplate.findMany({ where: { workspaceId: workspace.id, isActive: true }, include: { versions: { orderBy: { version: "desc" }, take: 1 } }, orderBy: [{ channel: "asc" }, { name: "asc" }] }),
    getPlatformStringList("mix.categories"),
    getPlatformStringList("mix.industries"),
    prisma.contact.count({ where: { workspaceId: workspace.id, archivedAt: null } }),
    prisma.contact.count({ where: { workspaceId: workspace.id, archivedAt: null, emails: { none: {} } } }),
    prisma.contact.count({ where: { workspaceId: workspace.id, archivedAt: null, phones: { none: {} } } })
  ]);
  const customFields = await prisma.contactCustomFieldDefinition.findMany({ where: { workspaceId: workspace.id }, select: { key: true, name: true }, orderBy: { name: "asc" } });
  const groups = mergeGroupActivity(rawGroups, groupStates);
  const [workflow, contactStages] = await Promise.all([workflowEditorData(workspace.id), contactStageChoices(workspace.id)]);

  return (
    <div className="page">
      {/* Reached from several places: Back returns to the page the owner came from, or opens Mixes (JITM-BACK-03). */}
      <BackLink {...MIXES_FAMILY_BACK} />
      <header className="page-header"><div><h1>Create a Mix</h1><p>Every relationship starts with a first Beat. Add messages and reminders, then set their timing.</p></div></header>
      {impersonation && <ViewOnlySupportNotice />}
      <UrlErrorNotice params={query} viewer={session} />
      <fieldset disabled={Boolean(impersonation)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <MixEditor customFields={customFields.map(field => ({ token: customFieldPlaceholder(field.key), label: field.name }))} reviewBeforeActivation={activationPreference?.reviewMixActivation ?? true}
        workflowSources={workflow.mixes.filter(item => item.status !== "ARCHIVED" && item.source !== "ONE_TIME").map(({ id, name }) => ({ id, name }))}
        workflowRevision={workflow.revision}
        dateTypes={dateTypes.map((item) => ({ id: item.id, name: item.name, isSystem: item.isSystem }))}
        groups={groups.map((item) => ({ id: item.id, name: item.name, color: item.color, isActive: item.isActive, contactCount: item._count.memberships }))}
        jumps={jumps.flatMap((item) => item.versions[0] ? [{ id: item.id, name: item.name, channel: item.channel, subject: item.versions[0].subject, body: item.versions[0].body, script: item.versions[0].script }] : [])}
        categories={categories}
        industries={industries}
        workspaceTimezone={timezone}
        activeContactCount={activeContactCount}
        missingEmailCount={missingEmailCount}
        missingPhoneCount={missingPhoneCount}
        contactStages={contactStages}
      />
      </fieldset>
    </div>
  );
}
