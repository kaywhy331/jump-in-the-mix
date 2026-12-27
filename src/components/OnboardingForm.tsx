"use client";

import { CONTACT_NAME_MAX_LENGTH } from "@/lib/field-validation";
import { contactLabel } from "@/lib/contact-identity";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DeviceContactQuickAdd } from "@/components/DeviceContactQuickAdd";
import { ActionForm } from "@/components/ActionForm";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { RequiredFieldsNote } from "@/components/RequiredFieldsNote";
import { StarterPreview } from "@/components/StarterPreview";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { FormResult } from "@/lib/form-errors";
import { LocalDateInput } from "@/components/LocalDateInput";
import { TimezonePicker } from "@/components/TimezonePicker";
import { BUSINESS_TYPES } from "@/lib/business-taxonomy";
import { completeOnboardingFormAction, skipOnboardingAction } from "@/lib/onboarding-actions";
import { onboardingReasons, contactMethodsHint } from "@/lib/onboarding-options";
import { MegaMixSetup } from "@/components/MegaMixSetup";
import { SignUpProgress } from "@/components/ProgressBar";
import { AppIcon } from "@/components/AppIcon";
import { suggestedMegaMix } from "@/lib/mega-mixes";
import type { JourneySetupValues } from "@/lib/journey-preferences";
import { marketingScenario } from "@/lib/marketing-scenarios";
import { splitContactName } from "@/lib/quick-add-capture";

type ContactOption = { id: string; displayName: string; company?: string | null; firstName: string | null; lastName: string | null; hasPhone: boolean; hasEmail: boolean };

/** Enter in a field moves to the next one: only Start starts the follow-up (JITM-09 §2.11). Enter that confirms IME text
 * is left alone; Safari sends it after composition ends, with keyCode 229. */
function nextFieldOnEnter(event: KeyboardEvent<HTMLElement>) {
  const field = event.target;
  if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || !(field instanceof HTMLInputElement) || ["checkbox", "radio", "button", "submit", "reset", "file"].includes(field.type)) return;
  event.preventDefault();
  // Focus stays put when the next control is disabled, such as Start while the dates update, rather than skipping past it
  // to "Skip for now".
  const fields = [...event.currentTarget.querySelectorAll<HTMLElement>("input:not([type=hidden]), select, textarea, button")].filter(element => element.getClientRects().length);
  const next = fields[fields.indexOf(field) + 1];
  if (next && !next.matches(":disabled")) next.focus();
}

/** Setup asks one short question at a time (JITM-09 §2.20): the person, the business, then the follow-up and its preview. */
const STEPS = ["Who to follow up with", "Your business", "The follow-up"];

export function OnboardingForm({ userName, industry, timezone, today, locale, scenarioId, contacts, initialSetup, company, smsSignature, notices }: { userName: string; industry: string | null; timezone: string; today: string; locale: string; scenarioId?: string; contacts: ContactOption[]; initialSetup: JourneySetupValues; company?: string; smsSignature?: string; notices?: ReactNode }) {
  const router = useRouter();
  // One person and one follow-up is the start, in three short steps. All three are in one form, so nothing typed is lost
  // by going back, and only the last step starts the follow-up. A complete Mega-Mix or individual Mixes are a link away.
  const [step, setStep] = useState(0);
  const steps = useRef<HTMLDivElement>(null), moved = useRef(false);
  const goTo = (next: number) => { moved.current = true; setStep(next); };
  const [phone, setPhone] = useState(""), [email, setEmail] = useState("");
  const [missing, setMissing] = useState({ phone: false, email: false });
  const phoneRef = useRef<HTMLInputElement>(null), emailRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (phoneRef.current?.value) setPhone(phoneRef.current.value);
    if (emailRef.current?.value) setEmail(emailRef.current.value);
  }, []);
  const continueSetup = () => {
    const fields = steps.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[data-onboarding-step="${step}"] :is(input, select, textarea)`) ?? [];
    const wrong = [...fields].find(field => field.willValidate && !field.validity.valid);
    if (wrong) { wrong.reportValidity(); return; }
    // Read the live fields so autofill and input before hydration count too.
    if (step === 0 && !contactId) {
      const number = phoneRef.current?.value ?? "";
      const address = emailRef.current?.value ?? "";
      setPhone(number);
      setEmail(address);
      setMissing({ phone: !number.trim(), email: !address.trim() });
    }
    goTo(step + 1);
  };
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo({ top: 0 });
    steps.current?.querySelector<HTMLElement>(`[data-onboarding-step="${step}"] > legend`)?.focus({ preventScroll: true });
  }, [step]);
  const requestId = useRef("");
  const prepareFirstFollowUp = async (previous: FormResult, data: FormData): Promise<FormResult> => {
    requestId.current ||= globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    data.set("requestId", requestId.current);
    const result = await completeOnboardingFormAction(previous, data);
    // What the server can refuse about the person is fixed on the first step, so go there with the message.
    if (result.error && /phone|email|contacts|add a person/i.test(result.error)) setStep(0);
    return result;
  };
  const [setupMode, setSetupMode] = useState<"person" | "journey" | "individual">(initialSetup.preferences.draftSetupMode ?? "person");
  // Each view has its own heading. Switching views brings it into view and focuses it (JITM-10 §2.12); choosing between
  // the pipeline's two options doesn't.
  const heading = useRef<HTMLHeadingElement>(null), switched = useRef(false);
  const switchTo = (mode: "person" | "journey") => { switched.current = true; setSetupMode(mode); };
  useEffect(() => {
    if (!switched.current) return;
    switched.current = false;
    // The Back button precedes the heading. Keep both visible after a long first step.
    heading.current?.closest(".onboarding-card")?.scrollIntoView({ block: "start", behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [setupMode]);
  const [pipelineReview, setPipelineReview] = useState(Boolean(initialSetup.preferences.reviewedAt));
  const [businessType, setBusinessType] = useState(industry ?? "Home services");
  const [selectedTimezone, setSelectedTimezone] = useState(timezone);
  useEffect(() => { const refresh = () => router.refresh(); window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, [router]);
  // An installed app opens a new tab in the browser, which keeps its own sign-in (iOS), so import in place there.
  const [standalone, setStandalone] = useState(false);
  useEffect(() => { setStandalone(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true); }, []);
  const [contactId, setContactId] = useState("");
  const [personName, setPersonName] = useState("");
  const [contactCompany, setContactCompany] = useState("");
  const companyRef = useRef<HTMLInputElement>(null);
  // These are the first fields a new person meets: what they typed or chose before the page's code arrived stays.
  const nameRef = useRef<HTMLInputElement>(null), savedRef = useRef<HTMLSelectElement>(null);
  useEffect(() => { if (nameRef.current?.value) setPersonName(nameRef.current.value); if (companyRef.current?.value) setContactCompany(companyRef.current.value); if (savedRef.current?.value) setContactId(savedRef.current.value); }, []);
  const [businessName, setBusinessName] = useState(company ?? "");
  const [signature, setSignature] = useState(smsSignature ?? userName);
  const [followUpDate, setFollowUpDate] = useState(today);
  const [previewReady, setPreviewReady] = useState(false);
  const onPreviewAvailable = useCallback((available: boolean) => setPreviewReady(available), []);
  const [firstChannel, setFirstChannel] = useState<string | null>(null);
  const onFirstChannel = useCallback((channel: string | null) => setFirstChannel(channel), []);
  const scenario = marketingScenario(scenarioId);
  // A business type with its own journey, such as Real estate, offers that journey's first follow-ups.
  const reasons = onboardingReasons(["business"], businessType, scenario ? scenario.id : null);
  const [choice, setChoice] = useState(scenario ? "suggested" : reasons[0] ?? "");
  const selected = choice === "suggested" && scenario || reasons.includes(choice) ? choice : reasons[0] ?? "";
  // A saved person is previewed with their stored names, as the renderer reads them; a typed name splits as it's saved.
  const saved = contactId ? contacts.find(contact => contact.id === contactId) : undefined;
  const { firstName, lastName } = saved ? { firstName: saved.firstName ?? "", lastName: saved.lastName ?? "" } : splitContactName(personName);
  const choices = [...(scenario ? [{ value: "suggested", label: `${scenario.starterTitle}, from the example you tried` }] : []), ...reasons.map(reason => ({ value: reason, label: reason }))];
  const needsEmail = firstChannel === "EMAIL";
  const needsMethod = firstChannel && (saved
    ? !(needsEmail ? saved.hasEmail : saved.hasPhone)
    : needsEmail ? missing.email : missing.phone);
  const [noting, setNoting] = useState(false);
  const [signing, setSigning] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null), signatureRef = useRef<HTMLInputElement>(null);
  const oneView = setupMode === "person";
  useEffect(() => { if (noting) noteRef.current?.focus(); }, [noting]);
  useEffect(() => { if (signing) signatureRef.current?.focus(); }, [signing]);
  // The signature shows where it's used, in the preview, and opens for editing there. Its value is sent from one hidden
  // field outside the preview, so a preview that's updating or unavailable never drops it.
  const signatureControl = signing
    ? <label className="field onboarding-signature"><span>Sign texts as <small>optional</small></span><input ref={signatureRef} maxLength={160} enterKeyHint="next" value={signature} onChange={event => setSignature(event.target.value)} /></label>
    : <p className="onboarding-signature">Texts are signed “{signature.trim() || userName}”. <button type="button" className="text-button" onClick={() => setSigning(true)} aria-label="Change how you sign texts">Change</button></p>;
  return <>
    <SignUpProgress done={2 + (oneView ? (step + .5) / STEPS.length : pipelineReview ? .75 : .25)} />
    {oneView && step > 0 && <button type="button" className="page-back-link onboarding-back" onClick={() => goTo(step - 1)}><AppIcon name="chevronLeft" />Back</button>}
    {!oneView && <button type="button" className="page-back-link onboarding-back" onClick={() => switchTo("person")}><AppIcon name="chevronLeft" />Start with one person and one follow-up instead</button>}
    <h1 ref={heading} tabIndex={-1}>{oneView ? "Set up your first follow-up" : "Set up a whole pipeline"}</h1>
    {oneView && step === 0 && <p className="onboarding-intro">Add one person and see their first follow-up before anything is sent.</p>}
    {notices}
    <div hidden={oneView} className="onboarding-pipeline">
      <fieldset hidden={pipelineReview} className="onboarding-step-card"><legend className="sr-only">Set up a whole pipeline</legend><div className="form-stack"><label className="checkbox-card"><input type="radio" name="setupMode" checked={setupMode === "journey"} onChange={() => setSetupMode("journey")} /><span><strong>A complete Mega-Mix</strong><small>Your whole pipeline on day one: every follow-up from first inquiry to repeat work, written and connected. Just tweak the wording to sound like you.</small></span></label><label className="checkbox-card"><input type="radio" name="setupMode" checked={setupMode === "individual"} onChange={() => setSetupMode("individual")} /><span><strong>Choose individual Mixes</strong><small>Build your journey one Mix at a time. Preview and customize each one.</small></span></label></div></fieldset>
      <MegaMixSetup initialId={initialSetup.preferences.draftBlueprintId || suggestedMegaMix(industry, scenarioId)} initialSetup={initialSetup} onboarding={{ userName, company, smsSignature }} individual={setupMode === "individual"} active={!oneView} onReview={setPipelineReview} />
    </div>
    <div hidden={!oneView} ref={steps} onKeyDown={nextFieldOnEnter}><ActionForm action={prepareFirstFollowUp} className="form-stack onboarding-one-person" protect={oneView}>
      {/* The first submit button is the form's default for Enter. This hidden one cancels its own click, so Enter never
          starts the follow-up from a field, even one the handler above doesn't move from. */}
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} onClick={event => event.preventDefault()} />
      <RequiredFieldsNote />
      <input type="hidden" name="useCase" value="business" />
      <input type="hidden" name="smsSignature" value={signature} />
      <fieldset className="onboarding-step-card" data-onboarding-step="0" hidden={step !== 0}>
        <legend tabIndex={-1}>{STEPS[0]}</legend>
        {contacts.length > 0 && <label className="field"><span>Choose a saved person</span><select ref={savedRef} name="contactId" value={contactId} onChange={event => setContactId(event.target.value)}><option value="">Add someone new</option>{contacts.map(contact => <option key={contact.id} value={contact.id}>{contactLabel(contact)}</option>)}</select></label>}
        {!contactId && <div className="form-grid onboarding-pair">
          <div className="field full"><label htmlFor="contactName">Name</label><input ref={nameRef} id="contactName" name="contactName" autoComplete="name" placeholder="Jordan Lee" required enterKeyHint="next" value={personName} onChange={event => setPersonName(event.target.value)} /></div>
          <div className="field"><label htmlFor="contactPhone">Mobile phone <small>optional</small></label><input ref={phoneRef} value={phone} onChange={event => setPhone(event.target.value)} id="contactPhone" name="contactPhone" inputMode="tel" autoComplete="tel" placeholder="(555) 555-0123" enterKeyHint="next" aria-describedby="contact-methods-help" /></div>
          <div className="field"><label htmlFor="contactEmail">Email <small>optional</small></label><input ref={emailRef} value={email} onChange={event => setEmail(event.target.value)} id="contactEmail" name="contactEmail" type={step === 0 ? "email" : "text"} inputMode="email" autoComplete="email" enterKeyHint="next" aria-describedby="contact-methods-help" /></div>
          <small id="contact-methods-help">{contactMethodsHint(firstChannel)}</small>
          <div className="field full">
            <label htmlFor="contactCompany">Their company <small>optional</small></label>
            <input ref={companyRef} id="contactCompany" name="contactCompany" autoComplete="section-contact organization" maxLength={CONTACT_NAME_MAX_LENGTH} value={contactCompany} onChange={event => setContactCompany(event.target.value)} />
          </div>
        </div>}
        <details className="onboarding-import">
          <summary>Have a list? Import a file</summary>
          <div className="form-stack">
            <div className="form-actions"><Link className="button" href="/contacts/import?onboarding=1" target={standalone ? undefined : "_blank"} rel={standalone ? undefined : "noopener"}>Import contacts from a file</Link><button className="button" type="button" onClick={() => router.refresh()}>Refresh imported contacts</button></div>
            <small>{standalone ? "File import opens on this screen. Choose Open setup there to come back; answers you haven’t saved here are not kept." : "File import opens in another tab so your setup stays here. Return to this tab after importing; your saved people refresh automatically."}</small>
            <DeviceContactQuickAdd onboarding />
          </div>
        </details>
      </fieldset>
      <fieldset className="onboarding-step-card" data-onboarding-step="1" hidden={step !== 1}>
        <legend tabIndex={-1}>{STEPS[1]}</legend>
        <div className="form-grid onboarding-pair">
          <label className="field"><span>Type of business</span><select name="businessType" value={businessType} onChange={event => setBusinessType(event.target.value)}>{[...new Set([...BUSINESS_TYPES, ...(industry ? [industry] : [])])].map(type => <option key={type}>{type}</option>)}</select></label>
          <label className="field"><span>Business name <small>optional</small></span><input name="businessName" autoComplete="organization" placeholder="Lee Plumbing" maxLength={200} enterKeyHint="next" value={businessName} onChange={event => setBusinessName(event.target.value)} /></label>
        </div>
      </fieldset>
      <fieldset className="onboarding-step-card" data-onboarding-step="2" hidden={step !== 2}>
        <legend tabIndex={-1}>{STEPS[2]}</legend>
        <input type="hidden" name="starterChoice" value={selected === "suggested" ? "suggested" : "choose"} />
        <label className="field"><span>What’s it about?</span><select name="reason" value={selected} onChange={event => setChoice(event.target.value)} required>{choices.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        {/* The note's field is always in the form, so opening it doesn't count as a change (JITM-08 §2.30). */}
        <label className="field" hidden={!noting}><span>What should you remember? <small>optional</small></span><textarea ref={noteRef} name="privateContext" maxLength={1000} rows={2} placeholder="What did you discuss, and what timing or promise matters?" /></label>
        {!noting && <button type="button" className="text-button onboarding-note-toggle" onClick={() => setNoting(true)}>Add a private note</button>}
        <div className="form-grid onboarding-pair">
          <div className="field"><label htmlFor="followUpDate">Follow up on</label><LocalDateInput id="followUpDate" name="followUpDate" initialValue={today} timezone={selectedTimezone} onValueChange={setFollowUpDate} /></div>
          <div className="field onboarding-timezone"><TimezonePicker defaultValue={timezone} onChange={setSelectedTimezone} confirmDetection={timezone === "UTC"} label="Your timezone" /></div>
        </div>
        {step === 2 && needsMethod && (saved
          ? <p className="muted-copy">This person needs {needsEmail ? "an email address" : "a phone number"} for the first follow-up. You can add it in Today after saving.</p>
          : <label className="field" key={needsEmail ? "email" : "phone"}>
            <span>{needsEmail ? "Email for this follow-up" : "Phone for this follow-up"} <small>optional</small></span>
            {/* Keep a single named field per destination. Back and a changed reason retain the latest edit. */}
            <input type={needsEmail ? "email" : "tel"} autoComplete={needsEmail ? "email" : "tel"}
              value={needsEmail ? email : phone}
              onChange={event => (needsEmail ? setEmail : setPhone)(event.target.value)} />
            <small>Leave this blank to save the plan and add it in Today.</small>
          </label>)}
      {/* The preview loads while the first two steps are answered, so the last step opens with it. */}
      <StarterPreview reason={selected === "suggested" ? scenario?.reason ?? reasons[0] : selected} businessType={businessType} scenarioId={selected === "suggested" ? scenario?.id : undefined} details={{ firstName, lastName, contactCompany: saved ? saved.company : contactCompany, company: businessName, smsSignature: signature, ownerName: userName }} firstDate={followUpDate} timezone={selectedTimezone} locale={locale} onAvailable={onPreviewAvailable} onFirstChannel={onFirstChannel}>{signatureControl}</StarterPreview>
      </fieldset>
      <div className="setup-action">{step < 2
        ? <button key="continue" className="button primary" type="button" onClick={continueSetup}>{step === 0 ? "Set up business details" : "Review first follow-up"}</button>
        : <FormSubmitButton key="start" label={firstName ? `Start ${firstName}’s follow-up` : "Start the follow-up"} pendingLabel="Starting the follow-up…" disabled={!previewReady} describedBy={previewReady ? undefined : "starter-preview-status"} />}</div>
      <div className="skip-setup-form onboarding-alternatives"><button className="text-button" type="submit" formAction={skipOnboardingAction} formNoValidate>Skip for now</button>{step === 0 && <button type="button" className="text-button" onClick={() => switchTo("journey")}>Set up a whole pipeline instead</button>}</div>
    </ActionForm></div>
  </>;
}
