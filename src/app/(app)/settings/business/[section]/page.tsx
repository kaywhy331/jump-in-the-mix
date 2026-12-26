import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { BackLink } from "@/components/BackLink";
import { RepeatableProfileRecords } from "@/components/RepeatableProfileRecords";
import { SaveBar } from "@/components/SaveBar";
import { SignaturePreview } from "@/components/SignaturePreview";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";
import { requireWorkspace } from "@/lib/auth";
import { savedServices } from "@/lib/business-profile";
import { BUSINESS_TYPES } from "@/lib/business-taxonomy";
import { updateWorkspaceProfileFormAction } from "@/lib/workspace-profile-actions";

/** Each part of My business is one short screen with its own save (JITM-09 §2.7). */
const SECTIONS = {
  details: { title: "Business details", intro: "Tell customers who you are and what you help with.", save: "Save business details" },
  services: { title: "Services", intro: "Add up to five services. Text used in messages is wording, not a price.", save: "Save services" },
  signatures: { title: "How messages end", intro: "Keep texts short. Your email signature can include a title or phone number.", save: "Save message signatures" }
} as const;
type Params = { params: Promise<{ section: string }> };
const sectionOf = (value: string) => Object.hasOwn(SECTIONS, value) ? value as keyof typeof SECTIONS : null;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const section = sectionOf((await params).section);
  return { title: section ? SECTIONS[section].title : "My business" };
}

export default async function BusinessSectionPage({ params }: Params) {
  const [{ section: requested }, { workspace, user, impersonation }] = await Promise.all([params, requireWorkspace()]);
  const section = sectionOf(requested);
  if (!section) notFound();
  const { title, intro, save } = SECTIONS[section], profile = workspace.profile, viewOnly = Boolean(impersonation);

  return <div className="page page--form settings-business-page">
    {viewOnly && <ViewOnlySupportNotice />}
    <BackLink href="/settings/business" label="My business" /><header className="page-header"><div><h1>{title}</h1><p>{intro}</p></div></header>
    <ActionForm protect={!viewOnly} action={updateWorkspaceProfileFormAction} className={section === "signatures" ? "form-grid signature-editor" : "form-grid"}>
      <input type="hidden" name="settingsSection" value={section} />
      {section === "details" && <>
        <label className="field"><span>Business name</span><input name="company" defaultValue={profile?.company ?? ""} autoComplete="organization" maxLength={200} required /></label>
        <label className="field"><span>Type of business</span><select name="industry" defaultValue={profile?.industry ?? "Other"}>{[...new Set([...BUSINESS_TYPES, ...(profile?.industry ? [profile.industry] : [])])].map(type => <option key={type}>{type}</option>)}</select></label>
        <label className="field"><span>Business phone</span><input name="phone" inputMode="tel" autoComplete="tel" defaultValue={profile?.phone ?? ""} maxLength={80} /></label>
        <label className="field"><span>Website</span><input name="website" type="url" inputMode="url" autoComplete="url" defaultValue={profile?.website ?? ""} placeholder="https://example.com" maxLength={500} /></label>
        <label className="field full"><span>Public review page</span><input name="reviewUrl" type="url" inputMode="url" defaultValue={profile?.reviewUrl ?? ""} placeholder="https://g.page/r/your-business/review" maxLength={500} /><small>Every customer can choose this after answering your private check-in, regardless of rating.</small></label>
      </>}
      {section === "services" && <div className="field full"><RepeatableProfileRecords fieldName="products" nameLabel="Service name" valueLabel="Text used in messages" addLabel="Add service" initial={savedServices(profile)} maximum={5} /></div>}
      {section === "signatures" && <>
        <label className="field full"><span>Text signature</span><input name="smsSignature" defaultValue={profile?.smsSignature ?? user.name} maxLength={500} placeholder={user.name} required /></label>
        <label className="field full"><span>Email signature</span><textarea name="emailSignature" defaultValue={profile?.emailSignature ?? user.name} maxLength={2000} rows={4} required /></label><SignaturePreview />
      </>}
      <SaveBar cancelHref="/settings/business" saveLabel={save} disabled={viewOnly} />
    </ActionForm>
  </div>;
}
