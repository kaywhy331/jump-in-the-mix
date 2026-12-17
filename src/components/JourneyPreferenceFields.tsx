"use client";
import { TimezonePicker } from "@/components/TimezonePicker";
import { COMMUNICATION_CHOICES, WORK_DAYS, type JourneySetupValues } from "@/lib/journey-preferences";
import { formatTimeInput, parseTimeInput } from "@/lib/mix-broadcast";
import { timeOfDayLabel, zoneLabel } from "@/lib/display-labels";
import { APPOINTMENT_BUFFER_CHOICES } from "@/lib/calendar-availability";
import styles from "./JourneySetup.module.css";

type FieldsProps = { value: JourneySetupValues; onChange: (value: JourneySetupValues) => void; id: string };

function TimeField({ label, name, minutes, onMinutes }: { label: string; name: string; minutes: number; onMinutes: (minutes: number) => void }) {
  return <label className="field"><span>{label}</span><input type="time" name={name} value={Number.isFinite(minutes) ? formatTimeInput(minutes) : ""} required onChange={event => onMinutes(parseTimeInput(event.target.value) ?? NaN)} /></label>;
}

/**
 * The journey's preferences in three short parts, so no screen asks for more than five things at once (JITM-08 §2.20).
 * Every part stays in its form when it is closed or hidden: a save always sends the whole set.
 * detectTimezone: only onboarding may adopt the device zone, and only while the account still holds the UTC default;
 * the account preferences editor never switches a saved zone on its own.
 */
export function WorkingHoursFields({ value, onChange, id, detectTimezone = false }: FieldsProps & { detectTimezone?: boolean }) {
  const p = value.preferences;
  const preference = (change: Partial<typeof p>) => onChange({ ...value, preferences: { ...p, ...change } });
  return <div className="form-stack">
    <fieldset className={styles.days}><legend>Working days</legend><div>{[1, 2, 3, 4, 5, 6, 0].map(day => <label key={day}><input type="checkbox" name="workDay" value={day} aria-label={WORK_DAYS[day]} checked={p.workDays.includes(day)} onChange={event => preference({ workDays: event.target.checked ? [...p.workDays, day] : p.workDays.filter(item => item !== day) })} /><span>{WORK_DAYS[day].slice(0, 3)}</span></label>)}</div></fieldset>
    <div className={styles.pair}>
      <TimeField label="Open from" name="workStart" minutes={p.workStart} onMinutes={workStart => preference({ workStart })} />
      <TimeField label="Close at" name="workEnd" minutes={p.workEnd} onMinutes={workEnd => preference({ workEnd })} />
    </div>
    <TimezonePicker key={id} id={`${id}-timezone`} defaultValue={value.timezone} confirmDetection={detectTimezone} onChange={timezone => { if (timezone !== value.timezone) onChange({ ...value, timezone }); }} />
  </div>;
}

export function CommunicationFields({ value, onChange, id }: FieldsProps) {
  const p = value.preferences;
  const preference = (change: Partial<typeof p>) => onChange({ ...value, preferences: { ...p, ...change } });
  return <div className="form-stack">
    <label className="field"><span>Preferred communication</span><select aria-label="Preferred communication" aria-describedby={`${id}-communication-help`} name="communication" value={p.communication} onChange={event => preference({ communication: event.target.value as typeof p.communication })}>{Object.entries(COMMUNICATION_CHOICES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><small id={`${id}-communication-help`}>The recommended Mix uses texts, emails and calls. Your preference sets message types in new Mega-Mixes. Check-in calls stay as calls. Review each person’s preferences before sending.</small></label>
    <label className="field"><span>Space between follow-ups</span><select aria-label="Space between follow-ups" aria-describedby={`${id}-pace-help`} name="pace" value={p.pace} onChange={event => preference({ pace: event.target.value as typeof p.pace })}><option value="RECOMMENDED">Use the recommended delays</option><option value="RELAXED">More space · double the wait</option></select><small id={`${id}-pace-help`}>For example, a 3-day wait becomes 6 days. Steps waiting for your decision still wait for you.</small></label>
  </div>;
}

export function QuietTimeFields({ value, onChange }: FieldsProps) {
  const p = value.preferences;
  return <div className="form-stack">
    <TimeField label="Preferred follow-up time" name="defaultFollowUpTime" minutes={value.defaultFollowUpMinutes} onMinutes={defaultFollowUpMinutes => onChange({ ...value, defaultFollowUpMinutes })} />
    <div className={styles.pair}>
      <TimeField label="Quiet time starts" name="quietHoursStart" minutes={value.quietHoursStart} onMinutes={quietHoursStart => onChange({ ...value, quietHoursStart })} />
      <TimeField label="Quiet time ends" name="quietHoursEnd" minutes={value.quietHoursEnd} onMinutes={quietHoursEnd => onChange({ ...value, quietHoursEnd })} />
    </div>
    <label className="field"><span>Space around appointments</span><select name="appointmentBufferMinutes" value={value.appointmentBufferMinutes} onChange={event => onChange({ ...value, appointmentBufferMinutes: Number(event.target.value) })}>{[...new Set([...APPOINTMENT_BUFFER_CHOICES, value.appointmentBufferMinutes])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n ? `${n} minutes before and after` : "No buffer"}</option>)}</select></label>
    <label className="checkbox-card"><input type="checkbox" name="avoidAppointments" checked={p.avoidAppointments} onChange={event => onChange({ ...value, preferences: { ...p, avoidAppointments: event.target.checked } })} /><span>Keep follow-up reminders clear of appointments on my calendar</span></label>
    <small>Flexible follow-ups move to your next available time. Exact appointment reminders and dates you set yourself keep their timing. Matching quiet-time start and end means no quiet time.</small>
  </div>;
}

/** Working days as the owner reads them: "Every day", "Weekdays", or the days in order. */
function workDaysLabel(days: number[]): string {
  const chosen = [1, 2, 3, 4, 5, 6, 0].filter(day => days.includes(day));
  if (chosen.length === 7) return "Every day";
  if (chosen.length === 5 && chosen.every(day => day >= 1 && day <= 5)) return "Weekdays";
  return chosen.map(day => WORK_DAYS[day].slice(0, 3)).join(", ");
}

export function JourneyPreferenceSummary({ value }: { value: JourneySetupValues }) {
  const p = value.preferences;
  return <dl className={styles.summary}>
    <div><dt>Communication</dt><dd>{COMMUNICATION_CHOICES[p.communication]}</dd></div>
    <div><dt>Spacing</dt><dd>{p.pace === "RELAXED" ? "Double the recommended delays" : "Recommended delays"}</dd></div>
    <div><dt>Working hours</dt><dd>{workDaysLabel(p.workDays)} · {timeOfDayLabel(p.workStart)}–{timeOfDayLabel(p.workEnd)} · {zoneLabel(value.timezone)}</dd></div>
    <div><dt>Follow-ups</dt><dd>Prefer {timeOfDayLabel(value.defaultFollowUpMinutes)}{value.quietHoursStart !== value.quietHoursEnd ? ` · Quiet from ${timeOfDayLabel(value.quietHoursStart)} to ${timeOfDayLabel(value.quietHoursEnd)}` : " · No quiet time"}</dd></div>
    <div><dt>Appointments</dt><dd>{p.avoidAppointments ? "Move reminders around calendar appointments" : "Keep reminders within working hours"} · {value.appointmentBufferMinutes ? `${value.appointmentBufferMinutes}-minute buffer` : "No buffer"}</dd></div>
  </dl>;
}
