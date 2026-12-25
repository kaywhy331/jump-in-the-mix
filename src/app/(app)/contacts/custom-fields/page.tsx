import type { Metadata } from "next";
import Link from "next/link";
import { CustomFieldKey } from "@/components/CustomFieldKey";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Sheet } from "@/components/Sheet";
import {
  createContactCustomFieldAction,
  deleteContactCustomFieldAction,
  renameContactCustomFieldAction
} from "@/lib/custom-field-actions";
import { requireWorkspace } from "@/lib/auth";
import { customFieldPlaceholder } from "@/lib/contact-custom-fields";
import { prisma } from "@/lib/prisma";
import { BackLink } from "@/components/BackLink";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";

export const metadata: Metadata = { title: "Custom contact fields" };

type SearchParams = {
  created?: string;
  updated?: string;
  deleted?: string;
  values?: string;
  error?: string;
  at?: string;
  sig?: string;
};

export default async function ContactCustomFieldsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [params, { session, workspace, impersonation }] = await Promise.all([searchParams, requireWorkspace()]);
  const fields = await prisma.contactCustomFieldDefinition.findMany({
    where: { workspaceId: workspace.id },
    include: { _count: { select: { values: true } } },
    orderBy: [{ createdAt: "asc" }, { name: "asc" }]
  });

  const uses = await prisma.mixStep.findMany({ where: { mix: { workspaceId: workspace.id }, OR: fields.flatMap(field => ["body", "subject", "script"].map(key => ({ stepVersion: { [key]: { contains: customFieldPlaceholder(field.key) } } }))) }, include: { mix: { select: { id: true, name: true } }, stepVersion: true } });
  const dependentMixes = (key: string) => [...new Map(uses.filter(step => [step.stepVersion.body, step.stepVersion.subject, step.stepVersion.script].some(text => text?.includes(customFieldPlaceholder(key)))).map(step => [step.mix.id, step.mix])).values()];

  return (
    <div className="page">
      {params.created && <Notice type="success">Contact custom field created.</Notice>}
      {params.updated && <Notice type="success">Contact custom field renamed. Your Mixes can still use it.</Notice>}
      {params.deleted && <Notice type="success">Custom field deleted{params.values && params.values !== "0" ? ` with ${params.values} saved value${params.values === "1" ? "" : "s"}` : ""}.</Notice>}
      <UrlErrorNotice params={params} viewer={session} />
      {impersonation && <ViewOnlySupportNotice />}
      <BackLink href="/contacts" label="Contacts" /><header className="page-header">
        <div><h1>Custom contact fields</h1><p>Add customer details you can reuse in prepared messages.</p></div>
        <div className="page-actions"><Link className="button" href="/mixes">Mixes</Link></div>
      </header>

      <section className="card">
        <div className="card-header"><div><h2>+ New custom field</h2><p>Rename a field anytime. Your Mixes will keep using the same detail.</p></div></div>
        <fieldset disabled={Boolean(impersonation)} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}><form action={createContactCustomFieldAction} className="inline-create-form">
          <input name="name" placeholder="Policy number" aria-label="Custom Contact field name" required maxLength={80} />
          <FormSubmitButton label="Create field" pendingLabel="Creating…" disabled={Boolean(impersonation)} />
        </form></fieldset>
      </section>

      <section className="card">
        <div className="card-header"><div><h2>Manage fields</h2><p>Deleting a field also deletes its saved contact values. Existing prepared messages stay unchanged, but that field will be blank in future messages.</p></div></div>
        {fields.length ? <div className="custom-field-list">{fields.map((field) => (
          <article className="custom-field-row" key={field.id}>
            <div><strong>{field.name}</strong><CustomFieldKey name={field.name} value={customFieldPlaceholder(field.key)} /><small>{field._count.values} contact value{field._count.values === 1 ? "" : "s"}</small></div>
            <Sheet trigger={<button className="button small" type="button">Rename</button>} title={`Rename ${field.name}`} description="Your Mixes will keep using this detail."><form action={renameContactCustomFieldAction} className="form-stack"><input type="hidden" name="definitionId" value={field.id} /><label className="field"><span>Name</span><input name="name" defaultValue={field.name} required maxLength={80} /></label><FormSubmitButton label="Save name" pendingLabel="Saving…" disabled={Boolean(impersonation)} /></form></Sheet>
            {!impersonation && <ConfirmDialog trigger="Delete…" title={`Delete ${field.name}?`} description={`This also deletes ${field._count.values} saved Contact value${field._count.values === 1 ? "" : "s"} and cannot be undone.`} danger><p>Mixes using this field: {dependentMixes(field.key).length ? dependentMixes(field.key).map(mix => <Link key={mix.id} href={`/mixes/${mix.id}/edit`}>{mix.name} · </Link>) : "None in your saved Mixes"}. Edit these messages or replace this field before deleting the field.</p><form action={deleteContactCustomFieldAction}><input type="hidden" name="definitionId" value={field.id} /><FormSubmitButton className="button small danger" label={field._count.values ? "Delete field and values" : "Delete field"} pendingLabel="Deleting…" /></form></ConfirmDialog>}
          </article>
        ))}</div> : <p className="muted-copy">No custom contact fields yet.</p>}
      </section>
    </div>
  );
}
