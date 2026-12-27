"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useMemo, useState } from "react";
import { VoiceNoteButton } from "@/components/VoiceNoteButton";
import { saveContactFormAction, type ContactFormState } from "@/lib/contact-actions";
import { UNCONFIRMED_SAVE, isNavigationSignal } from "@/lib/unconfirmed-save";
import { customFieldPlaceholder } from "@/lib/contact-custom-fields";
import { CONTACT_IDENTITY_MESSAGE, EMAIL_TYPE_MESSAGE, contactNameTooLongMessage, contactNamesOf, contactNamesOverLimit, hasContactIdentity } from "@/lib/field-validation";
import { FieldError, FieldErrorScope, useFieldValidation } from "@/components/FieldError";
import { FormGuard } from "@/components/FormGuard";
import { SaveBar } from "@/components/SaveBar";
import { WhenField } from "@/components/WhenPicker";

type GroupOption = { id: string; name: string; color: string | null; isActive: boolean };
type CustomFieldOption = { id: string; name: string; key: string };
type ContactMethod = { value: string; label: string };
type ContactAddress = {
  id?: string;
  label: string;
  street1: string;
  street2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};
type FollowUpOption = {
  dateTypeId: string;
  dateTypeName: string;
  mixes: { id: string; name: string }[];
  defaultDate?: string;
  defaultReason?: string;
  /** The Mix the First follow-up opens with; "" for none. */
  defaultMixId?: string;
  /** The New contacts setting chose `defaultMixId`. */
  mixFromSetting?: boolean;
  /** The Mix the person's Contact stage starts, said beside the choice so the owner doesn't add a second one by accident. */
  stageNote?: string;
};

type ContactFormValue = {
  id?: string;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  publicNotes?: string | null;
  privateNotes?: string | null;
  emails?: { email: string; label: string | null; isPrimary: boolean }[];
  phones?: { phone: string; label: string | null; isPrimary: boolean }[];
  addresses?: {
    id: string;
    label: string | null;
    street1: string | null;
    street2: string | null;
    city: string | null;
    state: string | null;
    postalCode: string | null;
    country: string | null;
    isPrimary: boolean;
  }[];
  groupIds?: string[];
  customFieldValues?: { definitionId: string; value: string }[];
};

/** Server replies that already say the entries are kept, so the banner does not say it twice (JITM-04 §2.13). */
const SAYS_ENTRIES_KEPT = /\bentries are (kept|still here)\b/i;

function primaryIndex<T extends { isPrimary: boolean }>(values: T[] | undefined): number {
  const index = values?.findIndex((item) => item.isPrimary) ?? -1;
  return index >= 0 ? index : 0;
}

function removeAt<T>(values: T[], index: number): T[] {
  return values.filter((_, itemIndex) => itemIndex !== index);
}

export function ContactForm({
  mode,
  contact,
  revision,
  groups,
  customFields,
  followUp,
  returnTo
}: {
  mode: "create" | "edit";
  contact?: ContactFormValue;
  /** Edit only: the fingerprint of what the form shows, so the save can refuse to undo a newer change. */
  revision?: string;
  groups: GroupOption[];
  customFields: CustomFieldOption[];
  followUp?: FollowUpOption | null;
  returnTo?: string | null;
}) {
  // One id per opened Add form: a retry after a lost response opens the contact already saved.
  const requestId = useRef("");
  const [result, formAction] = useActionState(async (previous: ContactFormState, data: FormData): Promise<ContactFormState> => {
    if (mode === "create") {
      requestId.current ||= globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      data.set("requestId", requestId.current);
    }
    try { return await saveContactFormAction(previous, data); }
    catch (cause) { if (isNavigationSignal(cause)) throw cause; return { error: UNCONFIRMED_SAVE }; }
  }, {});
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  // The server's rules, checked before sending (the server still checks): at least a name, company, email or phone, and
  // names of 120 characters or fewer. On an edit, a longer name saved before the cap passes while unchanged (JITM-08 §2.50).
  const { validate, scope } = useFieldValidation(formRef, { check: (form): Record<string, string> => {
    const data = new FormData(form);
    const found: Record<string, string> = hasContactIdentity(data) ? {} : { firstName: CONTACT_IDENTITY_MESSAGE };
    for (const field of contactNamesOverLimit(contactNamesOf(data), mode === "edit" ? contact : undefined)) found[field] ??= contactNameTooLongMessage(field);
    return found;
  } });
  useEffect(() => {
    if (!result.error) return;
    // Focus the control the error belongs to (opening its disclosure), otherwise the message.
    const control = result.field ? formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') : null;
    if (!control) { errorRef.current?.focus(); return; }
    for (let details = control.closest("details"); details; details = details.parentElement?.closest("details") ?? null) details.open = true;
    control.focus();
  }, [result]);
  const invalid = (field: string) => result.error && result.field === field ? { "aria-invalid": true, "aria-describedby": "contact-save-error" } as const : {};
  const [undoRemoval, setUndoRemoval] = useState<(() => void) | null>(null);
  const startingEmails = useMemo<ContactMethod[]>(() => {
    const values = contact?.emails?.map((item) => ({ value: item.email, label: item.label ?? "" })) ?? [];
    return values.length ? values : [{ value: "", label: "" }];
  }, [contact?.emails]);
  const startingPhones = useMemo<ContactMethod[]>(() => {
    const values = contact?.phones?.map((item) => ({ value: item.phone, label: item.label ?? "" })) ?? [];
    return values.length ? values : [{ value: "", label: mode === "create" ? "Mobile" : "" }];
  }, [contact?.phones, mode]);
  const startingAddresses = useMemo<ContactAddress[]>(() => {
    const values = contact?.addresses?.map((item) => ({
      id: item.id,
      label: item.label ?? "",
      street1: item.street1 ?? "",
      street2: item.street2 ?? "",
      city: item.city ?? "",
      state: item.state ?? "",
      postalCode: item.postalCode ?? "",
      country: item.country ?? ""
    })) ?? [];
    return values.length ? values : [{ label: "", street1: "", street2: "", city: "", state: "", postalCode: "", country: "" }];
  }, [contact?.addresses]);

  const customValueByDefinition = useMemo(
    () => new Map((contact?.customFieldValues ?? []).map((item) => [item.definitionId, item.value])),
    [contact?.customFieldValues]
  );
  const selectedGroupIds = useMemo(() => new Set(contact?.groupIds ?? []), [contact?.groupIds]);
  const [emails, setEmails] = useState(startingEmails);
  const [phones, setPhones] = useState(startingPhones);
  const [addresses, setAddresses] = useState(startingAddresses);
  const [primaryEmail, setPrimaryEmail] = useState(primaryIndex(contact?.emails));
  const [primaryPhone, setPrimaryPhone] = useState(primaryIndex(contact?.phones));
  const [primaryAddress, setPrimaryAddress] = useState(primaryIndex(contact?.addresses));
  const [scheduleFollowUp, setScheduleFollowUp] = useState(Boolean(followUp?.defaultDate));
  // "+ Add phone" and "+ Add email" move focus into the field they add.
  const [focusId, setFocusId] = useState<string | null>(null);
  useEffect(() => { if (focusId) { document.getElementById(focusId)?.focus(); setFocusId(null); } }, [focusId]);

  const removeEmail = (index: number) => {
    setUndoRemoval(() => () => { setEmails(current => [...current, emails[index]]); });
    const next = removeAt(emails, index);
    setEmails(next.length ? next : [{ value: "", label: "" }]);
    setPrimaryEmail((current) => current === index ? 0 : current > index ? current - 1 : current);
  };
  const removePhone = (index: number) => {
    setUndoRemoval(() => () => { setPhones(current => [...current, phones[index]]); });
    const next = removeAt(phones, index);
    setPhones(next.length ? next : [{ value: "", label: "" }]);
    setPrimaryPhone((current) => current === index ? 0 : current > index ? current - 1 : current);
  };
  const removeAddress = (index: number) => {
    setUndoRemoval(() => () => { setAddresses(current => [...current, addresses[index]]); });
    const next = removeAt(addresses, index);
    setAddresses(next.length ? next : [{ label: "", street1: "", street2: "", city: "", state: "", postalCode: "", country: "" }]);
    setPrimaryAddress((current) => current === index ? 0 : current > index ? current - 1 : current);
  };

  return (
    <form ref={formRef} action={formAction} onSubmit={validate} onReset={(event) => event.preventDefault()} aria-describedby={result.error ? "contact-save-error" : undefined} className="contact-editor" onFocusCapture={(event) => {
      const control = event.target;
      if (!(control instanceof HTMLElement) || control.closest(".save-bar")) return;
      // Pointer-focused buttons and disclosures must stay put until activation.
      if (!control.matches(":focus-visible")) return;
      const bounds = control.getBoundingClientRect();
      const overlays = document.querySelectorAll(".save-bar, .mobile-nav, .mobile-app-header");
      const obscured = Array.from(overlays).some((overlay) => {
        const rect = overlay.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && bounds.left < rect.right && bounds.right > rect.left && bounds.top < rect.bottom && bounds.bottom > rect.top;
      });
      if (obscured) control.scrollIntoView({ block: "center", behavior: "instant" });
    }}>
      <FieldErrorScope value={scope}>
      <FormGuard />
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      {result.error && <p id="contact-save-error" ref={errorRef} tabIndex={-1} className="notice error" role="alert">{result.error}{!SAYS_ENTRIES_KEPT.test(result.error) && " Your entries are still here; correct the details and save again."}{result.errorLink && <> <Link href={result.errorLink.href}>{result.errorLink.label}</Link></>}</p>}
      {undoRemoval && <p role="status">Contact method removed. Undo adds it back without changing your current primary method. <button type="button" className="text-button" onClick={() => { undoRemoval(); setUndoRemoval(null); }}>Undo removal</button></p>}
      {contact?.id && <input type="hidden" name="contactId" value={contact.id} />}
      {contact?.id && revision && <input type="hidden" name="revision" value={revision} />}

      <section className="card contact-editor-section contact-quick-form">
        {mode === "edit" && <div className="card-header"><div><h2>Contact details</h2><p>Enter at least a name, company, email, or phone number.</p></div></div>}
        {mode === "create" ? <>
          {/* The either-or group says its own rule once, so its fields carry no "optional" (JITM-08 §2.27). */}
          <fieldset className="contact-identity">
            <legend className="form-required-note">Add at least one: name, company, phone or email.</legend>
            <div className="form-grid">
              <div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" autoComplete="given-name" defaultValue={contact?.firstName ?? ""} autoFocus {...invalid("firstName")} /><FieldError name="firstName" /></div>
              <div className="field"><label htmlFor="lastName">Last name</label><input id="lastName" name="lastName" autoComplete="family-name" defaultValue={contact?.lastName ?? ""} {...invalid("lastName")} /><FieldError name="lastName" /></div>
              <div className="field full"><label htmlFor="company">Company</label><input id="company" name="company" autoComplete="organization" defaultValue={contact?.company ?? ""} {...invalid("company")} /><FieldError name="company" /></div>
              {/* Each add-another control sits under the fields it extends (JITM-08 §2.27). */}
              <div className="field-collection">
                <input type="hidden" name="phonePrimaryIndex" value="0" />
                {phones.map((item, index) => <div className="field" key={`quick-phone-${index}`}><label htmlFor={`quick-phone-${index}`}>{index ? `Phone ${index + 1}` : "Phone"}</label><input id={`quick-phone-${index}`} name="phoneValue" type="tel" inputMode="tel" autoComplete={index ? "off" : "tel"} value={item.value} onChange={(event) => setPhones((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, value: event.target.value } : row))} placeholder="(555) 555-0123" {...invalid(`phoneValue:${index}`)} /><input type="hidden" name="phoneLabel" value={index ? item.label || "Other" : "Mobile"} />{index > 0 && <button className="text-button" type="button" onClick={() => removePhone(index)}>Remove</button>}</div>)}
                <button className="text-button" type="button" onClick={() => { setPhones((current) => [...current, { value: "", label: "Other" }]); setFocusId(`quick-phone-${phones.length}`); }}>Add another phone</button>
              </div>
              <div className="field-collection">
                <input type="hidden" name="emailPrimaryIndex" value="0" />
                {emails.map((item, index) => <div className="field" key={`quick-email-${index}`}><label htmlFor={`quick-email-${index}`}>{index ? `Email ${index + 1}` : "Email"}</label><input id={`quick-email-${index}`} name="emailValue" type="email" inputMode="email" autoComplete={index ? "off" : "email"} value={item.value} onChange={(event) => setEmails((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, value: event.target.value } : row))} {...invalid(`emailValue:${index}`)} /><FieldError name={`quick-email-${index}`} messages={{ typeMismatch: EMAIL_TYPE_MESSAGE }} /><input type="hidden" name="emailLabel" value={item.label || "Email"} />{index > 0 && <button className="text-button" type="button" onClick={() => removeEmail(index)}>Remove</button>}</div>)}
                <button className="text-button" type="button" onClick={() => { setEmails((current) => [...current, { value: "", label: "Other" }]); setFocusId(`quick-email-${emails.length}`); }}>Add another email</button>
              </div>
            </div>
          </fieldset>
        </> : <div className="form-grid">
          <div className="field"><label htmlFor="firstName">First name</label><input id="firstName" name="firstName" autoComplete="given-name" defaultValue={contact?.firstName ?? ""} autoFocus {...invalid("firstName")} /><FieldError name="firstName" /></div>
          <div className="field"><label htmlFor="lastName">Last name <small>optional</small></label><input id="lastName" name="lastName" autoComplete="family-name" defaultValue={contact?.lastName ?? ""} {...invalid("lastName")} /><FieldError name="lastName" /></div>
          <div className="field full"><label htmlFor="company">Company <small>optional</small></label><input id="company" name="company" autoComplete="organization" defaultValue={contact?.company ?? ""} {...invalid("company")} /><FieldError name="company" /></div>
        </div>}
      </section>

      {mode === "create" && followUp && <section className="card contact-editor-section contact-first-follow-up">
        <div className="card-header"><div><h2>First follow-up</h2><p>Choose when you want this person to appear on Today.</p></div></div>
        <label className="checkbox-card onboarding-default">
          <input type="checkbox" name="scheduleFollowUp" checked={scheduleFollowUp} onChange={(event) => setScheduleFollowUp(event.target.checked)} />
          <span><strong>Schedule a follow-up now</strong><small>Start a Mix from this date, or just this one follow-up.</small></span>
        </label>
        {scheduleFollowUp && <div className="form-grid contact-first-follow-up-fields">
          <input type="hidden" name="followUpDateTypeId" value={followUp.dateTypeId} />
          <div className="field"><span className="field-label">Follow-up date</span><WhenField label="Follow-up date" dateName="followUpDate" defaultDate={followUp.defaultDate ?? ""} noPast /></div>
          <div className="field"><label htmlFor="followUpReason">Reason <small>optional</small></label><input id="followUpReason" name="followUpReason" defaultValue={followUp.defaultReason ?? "Follow up"} placeholder="Proposal follow-up" /></div>
          <div className="field full"><label htmlFor="followUpMixId">Mix</label>{followUp.mixes.length ? <><select id="followUpMixId" name="followUpMixId" defaultValue={followUp.defaultMixId ?? followUp.mixes[0]?.id ?? ""} aria-describedby={followUp.mixFromSetting || followUp.stageNote ? "followUpMixSetting" : undefined}><option value="">No Mix: just this follow-up</option>{followUp.mixes.map((mix) => <option key={mix.id} value={mix.id}>{mix.name}</option>)}</select>{followUp.mixFromSetting ? <small id="followUpMixSetting">Chosen by your <Link href="/settings/new-contacts">New contacts setting</Link>.</small> : followUp.stageNote && <small id="followUpMixSetting">{followUp.stageNote}</small>}</> : <><input id="followUpMixId" name="followUpMixId" type="hidden" value="" /><small>You can add a Mix later.</small></>}</div>
        </div>}
      </section>}

      {mode === "edit" && <section className="card contact-editor-section">
        <div className="card-header"><div><h2>Email addresses</h2>{emails.length > 1 && <p>Choose the primary address for follow-ups.</p>}</div><button type="button" className="button small" onClick={() => setEmails((current) => [...current, { value: "", label: "" }])}>+ Add email</button></div>
        <div className="repeatable-list">
          {emails.map((item, index) => (
            <div className={emails.length > 1 ? "repeatable-row" : "repeatable-row single-method"} key={`email-${index}`}>
              {emails.length > 1 ? <>
                <label className="primary-choice"><input type="radio" name="emailPrimaryIndex" value={index} checked={primaryEmail === index} onChange={() => setPrimaryEmail(index)} /><span>Primary</span></label>
                <input name="emailLabel" value={item.label} onChange={(event) => setEmails((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} placeholder="Work" aria-label={`Email ${index + 1} label`} />
              </> : <input type="hidden" name="emailPrimaryIndex" value="0" />}
              <input name="emailValue" type="email" inputMode="email" value={item.value} onChange={(event) => setEmails((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, value: event.target.value } : row))} placeholder="person@example.com" aria-label={`Email ${index + 1}`} {...invalid(`emailValue:${index}`)} />
              {emails.length === 1 && <details className="method-label"><summary>{item.label || "Add label"}</summary><input name="emailLabel" value={item.label} onChange={(event) => setEmails((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} placeholder="Work" aria-label={`Email ${index + 1} label`} /></details>}
              <button type="button" className="button small danger" onClick={() => removeEmail(index)} aria-label={`Remove email ${index + 1}`}>Remove</button>
            </div>
          ))}
        </div>
      </section>}

      {mode === "edit" && <section className="card contact-editor-section">
        <div className="card-header"><div><h2>Phone numbers</h2>{phones.length > 1 && <p>Choose the primary number for follow-ups.</p>}</div><button type="button" className="button small" onClick={() => setPhones((current) => [...current, { value: "", label: "" }])}>+ Add phone</button></div>
        <div className="repeatable-list">
          {phones.map((item, index) => (
            <div className={phones.length > 1 ? "repeatable-row" : "repeatable-row single-method"} key={`phone-${index}`}>
              {phones.length > 1 ? <>
                <label className="primary-choice"><input type="radio" name="phonePrimaryIndex" value={index} checked={primaryPhone === index} onChange={() => setPrimaryPhone(index)} /><span>Primary</span></label>
                <input name="phoneLabel" value={item.label} onChange={(event) => setPhones((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} placeholder="Mobile" aria-label={`Phone ${index + 1} label`} />
              </> : <input type="hidden" name="phonePrimaryIndex" value="0" />}
              <input name="phoneValue" type="tel" inputMode="tel" value={item.value} onChange={(event) => setPhones((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, value: event.target.value } : row))} placeholder="+1 555 123 4567" aria-label={`Phone ${index + 1}`} {...invalid(`phoneValue:${index}`)} />
              {phones.length === 1 && <details className="method-label"><summary>{item.label || "Add label"}</summary><input name="phoneLabel" value={item.label} onChange={(event) => setPhones((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} placeholder="Mobile" aria-label={`Phone ${index + 1} label`} /></details>}
              <button type="button" className="button small danger" onClick={() => removePhone(index)} aria-label={`Remove phone ${index + 1}`}>Remove</button>
            </div>
          ))}
        </div>
      </section>}

      {/* A new person starts with who they are and how to reach them; the rest waits here, open when Quick Add already filled it in. */}
      <details className="contact-more-details" open={mode === "create" && Boolean(contact?.publicNotes) || undefined}><summary>{mode === "create" ? "More details" : "Addresses, tags, and notes"}</summary>
      {mode === "create" && <section className="card contact-editor-section">
          <div className="form-grid">
            {groups.length > 0 && <label className="field"><span>Tag <small>optional</small></span><select name="groupIds" defaultValue=""><option value="">No tag yet</option>{groups.filter((group) => group.isActive).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>}
            {/* Dictate and its note sit under the field, so the label keeps its line on a phone. */}
            <div className="field full"><label htmlFor="publicNotes">Message context <small>optional · may appear in prepared messages</small></label><textarea id="publicNotes" name="publicNotes" defaultValue={contact?.publicNotes ?? ""} placeholder="Job, estimate, how you met, or anything worth remembering" /><VoiceNoteButton targetId="publicNotes" /></div>
          </div>
      </section>}
      <section className="card contact-editor-section">
        <div className="card-header"><div><h2>Addresses</h2><p>Optional. Save an address for visits, deliveries, or prepared messages.</p></div><button type="button" className="button small" onClick={() => setAddresses((current) => [...current, { label: "", street1: "", street2: "", city: "", state: "", postalCode: "", country: "" }])}>+ Add address</button></div>
        <div className="repeatable-list">
          {addresses.map((item, index) => (
            <fieldset className="address-row" key={`address-${index}`}>
              <legend>Address {index + 1}</legend>
              {item.id && <input type="hidden" name="addressId" value={item.id} />}
              {!item.id && <input type="hidden" name="addressId" value="" />}
              <label className="primary-choice"><input type="radio" name="addressPrimaryIndex" value={index} checked={primaryAddress === index} onChange={() => setPrimaryAddress(index)} /><span>Primary address</span></label>
              <div className="form-grid">
                <div className="field"><label htmlFor={`addressLabel-${index}`}>Label</label><input id={`addressLabel-${index}`} name="addressLabel" value={item.label} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, label: event.target.value } : row))} placeholder="Home or office" /></div>
                <div className="field"><label htmlFor={`addressCountry-${index}`}>Country</label><input id={`addressCountry-${index}`} name="addressCountry" value={item.country} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, country: event.target.value } : row))} placeholder="US" /></div>
                <div className="field full"><label htmlFor={`addressStreet1-${index}`}>Street</label><input id={`addressStreet1-${index}`} name="addressStreet1" value={item.street1} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, street1: event.target.value } : row))} /></div>
                <div className="field full"><label htmlFor={`addressStreet2-${index}`}>Street line 2</label><input id={`addressStreet2-${index}`} name="addressStreet2" value={item.street2} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, street2: event.target.value } : row))} /></div>
                <div className="field"><label htmlFor={`addressCity-${index}`}>City</label><input id={`addressCity-${index}`} name="addressCity" value={item.city} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, city: event.target.value } : row))} /></div>
                <div className="field"><label htmlFor={`addressState-${index}`}>State / region</label><input id={`addressState-${index}`} name="addressState" value={item.state} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, state: event.target.value } : row))} /></div>
                <div className="field"><label htmlFor={`addressPostalCode-${index}`}>Postal code</label><input id={`addressPostalCode-${index}`} name="addressPostalCode" inputMode="numeric" value={item.postalCode} onChange={(event) => setAddresses((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, postalCode: event.target.value } : row))} /></div>
              </div>
              <button type="button" className="button small danger" onClick={() => removeAddress(index)}>Remove address</button>
            </fieldset>
          ))}
        </div>
      </section>

      {mode === "edit" && <section className="card contact-editor-section" id="contact-notes">
        <div className="card-header"><div><h2>Tags and notes</h2><p>Use a private note for anything that should never appear in a prepared message.</p></div></div>
        {groups.length ? <div className="group-choice-grid">{groups.map((group) => {
          const selected = selectedGroupIds.has(group.id);
          return (
            <div key={group.id}>
              {!group.isActive && selected && <input type="hidden" name="groupIds" value={group.id} />}
              <label className={`checkbox-card ${group.isActive ? "" : "inactive"}`}>
                <input type="checkbox" name={group.isActive ? "groupIds" : undefined} value={group.id} defaultChecked={selected} disabled={!group.isActive} />
                <span className="group-dot" style={{ background: group.color ?? "#dfe4ee" }} />
                <span><strong>{group.name}</strong>{!group.isActive && <small>{selected ? "Inactive · assignment preserved" : "Inactive"}</small>}</span>
              </label>
            </div>
          );
        })}</div> : <p className="muted-copy">No tags have been created yet. You can add them from the Contacts page.</p>}
        <div className="form-grid notes-grid">
          <div className="field full"><label htmlFor="publicNotes">Notes <small>optional</small></label><textarea id="publicNotes" name="publicNotes" defaultValue={contact?.publicNotes ?? ""} placeholder="How you met, preferences, background, or details worth remembering." /><VoiceNoteButton targetId="publicNotes" /><small>A Mix can use a note only when you deliberately add its note placeholder.</small></div>
          <div className="field full"><label htmlFor="privateNotes">Private note <small>optional</small></label><textarea id="privateNotes" name="privateNotes" defaultValue={contact?.privateNotes ?? ""} placeholder="Sensitive context, commitments, or details for your eyes only." /><small>Private notes never appear in texts, emails, or WhatsApp messages.</small></div>
        </div>
      </section>}

      <section className="card contact-editor-section">
        <div className="card-header"><div><h2>Custom fields</h2><p>Optional. Customer details can be inserted into prepared messages with a placeholder.</p></div><Link className="button small" href="/contacts/custom-fields">Manage fields</Link></div>
        {customFields.length ? <div className="form-grid">{customFields.map((field) => (
          <div className="field" key={field.id}>
            <input type="hidden" name="customFieldDefinitionId" value={field.id} />
            <label className="custom-field-label" htmlFor={`custom-field-${field.id}`}><span>{field.name}</span><code>{customFieldPlaceholder(field.key)}</code></label>
            <input id={`custom-field-${field.id}`} name="customFieldValue" defaultValue={customValueByDefinition.get(field.id) ?? ""} maxLength={2000} {...invalid(`custom:${field.id}`)} />
          </div>
        ))}</div> : <p className="muted-copy">No custom fields yet. Create one when your workflow needs data beyond the standard Contact fields.</p>}
      </section>
      </details>

      {mode === "create" ? <SaveBar cancelHref={returnTo || "/contacts"} saveLabel={scheduleFollowUp ? "Save & schedule follow-up" : "Save contact"} /> : <SaveBar cancelHref={returnTo || (contact?.id ? `/contacts/${contact.id}` : "/contacts")} saveLabel="Update contact" label="Update contact" pendingLabel="Saving contact…" />}
      </FieldErrorScope>
    </form>
  );
}
