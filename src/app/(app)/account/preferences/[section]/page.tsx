import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { BackLink } from "@/components/BackLink";
import { FormGuard } from "@/components/FormGuard";
import { FormSubmitButton } from "@/components/FormSubmitButton";
import { JourneyPreferencesEditor } from "@/components/JourneyPreferencesEditor";
import { Notice } from "@/components/Notice";
import { SaveBar } from "@/components/SaveBar";
import { SchedulePreview } from "@/components/SchedulePreview";
import { TimezonePicker } from "@/components/TimezonePicker";
import { updateMixActivationPreferenceFormAction, updatePersonalPreferencesFormAction, updatePersonalSchedulingFormAction, updatePhoneRegionFormAction, updateQuietDayPreferenceFormAction } from "@/lib/account-preference-actions";
import { requireWorkspace } from "@/lib/auth";
import { APPOINTMENT_BUFFER_CHOICES, normalizeBufferMinutes } from "@/lib/calendar-availability";
import { initialJourneySetup, readJourneyPreferences } from "@/lib/journey-preferences";
import { formatTimeInput } from "@/lib/mix-broadcast";
import { countPhonesReadAgain } from "@/lib/phone-canonicalization";
import { PHONE_REGIONS, isPhoneRegion, phoneRegionLabel, phoneRegionOrDefault } from "@/lib/phone-number";
import { prisma } from "@/lib/prisma";

/** Each part of Personal preferences is one short screen with its own save (JITM-09 §2.7). */
const SECTIONS = {
  profile: { title: "Profile", intro: "These details apply to your personal account." },
  scheduling: { title: "Working hours and scheduling", intro: "Used when a follow-up or saved date does not specify its own time." },
  "starting-mixes": { title: "Starting Mixes", intro: "Choose what happens when you save a Mix with “Start the Mix” selected." },
  "quiet-days": { title: "Quiet-day check-ins", intro: "A suggestion to reconnect after a quiet stretch. These settings apply to everyone in this workspace. No message is sent and nobody changes stage." },
  "phone-numbers": { title: "Phone numbers", intro: "Numbers saved without a country code are read as this country’s numbers." }
} as const;
type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ journeySetup?: string; phoneRegion?: string }> };
const sectionOf = (value: string) => Object.hasOwn(SECTIONS, value) ? value as keyof typeof SECTIONS : null;

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const section = sectionOf((await params).section);
  return { title: section ? SECTIONS[section].title : "Personal preferences" };
}

export default async function PreferenceSectionPage({ params, searchParams }: Props) {
  const [{ section: requested }, query, { user, workspace, impersonation }] = await Promise.all([params, searchParams, requireWorkspace()]);
  const section = sectionOf(requested);
  if (!section) notFound();
  if (impersonation) return <div className="page"><Notice type="info">Preferences are private during a view-only support session.</Notice></div>;
  const [userPreference, schedulingPreference] = await Promise.all([
    prisma.userPreference.findUnique({ where: { userId: user.id } }),
    prisma.workspacePreference.findUnique({ where: { workspaceId: workspace.id } })
  ]);
  const quietHoursStart = schedulingPreference?.quietHoursStart ?? 1200;
  const quietHoursEnd = schedulingPreference?.quietHoursEnd ?? 480;
  // The country for numbers saved without a country code. Choosing another one shows how many saved
  // numbers it reads again before the owner confirms, because calls and automatic texts follow the key.
  const phoneRegion = phoneRegionOrDefault(schedulingPreference?.phoneRegion);
  const regionName = (code: string) => PHONE_REGIONS.find(region => region.code === code)?.name ?? code;
  const ownsWorkspace = workspace.ownerId === user.id;
  const requestedRegion = section === "phone-numbers" && ownsWorkspace && isPhoneRegion(query.phoneRegion) && query.phoneRegion !== phoneRegion ? query.phoneRegion : null;
  const readAgain = requestedRegion ? await countPhonesReadAgain(workspace.id, phoneRegion, requestedRegion) : 0;
  const journey = Boolean(readJourneyPreferences(schedulingPreference?.journeyPreferences)) || query.journeySetup === "1";
  const { title, intro } = SECTIONS[section];

  return <div className="page page--form account-preferences-page">
    <BackLink href="/account/preferences" label="Personal preferences" /><header className="page-header"><div><h1>{title}</h1><p>{intro}</p></div></header>
    {section === "profile" && <ActionForm protect action={updatePersonalPreferencesFormAction} className="form-grid"><label className="field"><span>Display name</span><input name="name" defaultValue={user.name} maxLength={120} required /></label><label className="field"><span>Locale</span><select name="locale" defaultValue={userPreference?.locale ?? "en-US"}><option value="en-US">English · United States</option><option value="en-CA">English · Canada</option><option value="en-GB">English · United Kingdom</option><option value="en-AU">English · Australia</option></select></label><div className="field full"><span className="field-label">Timezone</span><TimezonePicker name="timezone" id="personal-timezone" label="Personal timezone" defaultValue={userPreference?.timezone ?? "UTC"} /></div><SaveBar cancelHref="/account/preferences" saveLabel="Save profile" /></ActionForm>}
    {section === "phone-numbers" && <section id="phone-region">{requestedRegion ? <div className="form-stack"><Notice type="info">Change to {phoneRegionLabel(requestedRegion)}? {readAgain === 0 ? "No saved numbers are read differently." : `${readAgain} saved number${readAgain === 1 ? " is" : "s are"} read again as ${regionName(requestedRegion)} numbers, so calls and automatic texts to ${readAgain === 1 ? "it" : "them"} use the new reading.`} Numbers saved with + and a country code don’t change.</Notice><ActionForm action={updatePhoneRegionFormAction} className="form-stack"><FormGuard forceDirty guardOtherForms /><input type="hidden" name="phoneRegion" value={requestedRegion} /><div className="save-area"><div className="save-bar"><FormSubmitButton label={`Use ${regionName(requestedRegion)}`} pendingLabel="Saving…" /></div><Link className="text-button save-cancel" href="/account/preferences/phone-numbers">Keep {regionName(phoneRegion)}</Link></div></ActionForm></div> : ownsWorkspace ? <form className="form-grid" action="/account/preferences/phone-numbers"><FormGuard guardOtherForms nativeSubmit /><label className="field"><span>Country for phone numbers</span><select name="phoneRegion" defaultValue={phoneRegion}>{PHONE_REGIONS.map(region => <option key={region.code} value={region.code}>{region.name} (+{region.callingCode})</option>)}</select><small>Numbers saved with + and a country code keep their own country.</small></label><SaveBar cancelHref="/account/preferences" label="Review" saveLabel="Review change" /></form> : <p>{phoneRegionLabel(phoneRegion)}. Only the account owner can change this.</p>}</section>}
    {section === "starting-mixes" && <ActionForm protect action={updateMixActivationPreferenceFormAction} className="form-stack"><label className="field"><span>Mix activation</span><select name="mixActivation" defaultValue={userPreference?.reviewMixActivation === false ? "DIRECT" : "REVIEW"}><option value="REVIEW">Review who gets it before activating</option><option value="DIRECT">Activate when I save</option></select><small>You can still review first on any Mix. Activation prepares follow-ups using your existing audience and sending settings.</small></label><SaveBar cancelHref="/account/preferences" saveLabel="Save activation preference" /></ActionForm>}
    {section === "quiet-days" && <ActionForm protect action={updateQuietDayPreferenceFormAction} className="form-stack"><label className="checkbox-row"><input type="checkbox" name="quietDaysEnabled" defaultChecked={schedulingPreference?.quietDaysEnabled ?? false} /><span>Suggest check-ins after quiet days</span></label><label className="field"><span>Quiet days before a suggestion</span><input name="quietDays" type="number" min={1} max={365} required defaultValue={schedulingPreference?.quietDays ?? 60}/></label><p className="muted-copy">A completed follow-up, a logged conversation or completed meeting restarts the period. You can also mark a suggestion completed or skipped. Ordinary notes and simply opening a message do not reset it. People who are already due can appear as soon as this is enabled.</p><Link className="text-link" href="/journey?touchpoint=quiet-days">View check-ins</Link><SaveBar cancelHref="/account/preferences" saveLabel="Save check-in preferences" /></ActionForm>}
    {section === "scheduling" && (journey ? <JourneyPreferencesEditor initial={initialJourneySetup(schedulingPreference, userPreference?.timezone ?? "UTC")} /> : <>
      <ActionForm protect action={updatePersonalSchedulingFormAction} className="form-grid"><label className="field"><span>Default follow-up time</span><input type="time" name="defaultFollowUpTime" defaultValue={formatTimeInput(schedulingPreference?.defaultFollowUpMinutes ?? 600)} required /></label><label className="field"><span>Weekend scheduling</span><select name="weekendScheduling" defaultValue={schedulingPreference?.weekendScheduling ?? "KEEP"}><option value="KEEP">Keep Saturday and Sunday</option><option value="NEXT_MONDAY">Move to next Monday</option><option value="PREVIOUS_FRIDAY">Move to previous Friday</option></select></label><label className="field"><span>Quiet hours begin</span><input type="time" name="quietHoursStart" defaultValue={formatTimeInput(quietHoursStart)} required /></label><label className="field"><span>Quiet hours end</span><input type="time" name="quietHoursEnd" defaultValue={formatTimeInput(quietHoursEnd)} required /></label><label className="field"><span>Buffer between appointments</span><select name="appointmentBufferMinutes" defaultValue={String(normalizeBufferMinutes(schedulingPreference?.appointmentBufferMinutes))}>{APPOINTMENT_BUFFER_CHOICES.map(minutes => <option key={minutes} value={minutes}>{minutes === 0 ? "No buffer · book back to back" : `${minutes} minutes before and after`}</option>)}</select><small>Kept free around each meeting when you book. Time blocks are not padded.</small></label><div className="field full"><SchedulePreview settings timezone={userPreference?.timezone ?? "UTC"} /></div><SaveBar cancelHref="/account/preferences" saveLabel="Save scheduling defaults" /></ActionForm>
      <p><Link className="text-link" href="/account/preferences/scheduling?journeySetup=1">Add working hours and journey preferences</Link></p>
    </>)}
  </div>;
}
