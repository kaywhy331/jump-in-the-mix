"use client";
import { useId, useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { SaveBar } from "@/components/SaveBar";
import { CommunicationFields, QuietTimeFields, WorkingHoursFields } from "@/components/JourneyPreferenceFields";
import { saveJourneyPreferencesAction } from "@/lib/mega-mix-actions";
import { timeOfDayLabel } from "@/lib/display-labels";
import { COMMUNICATION_CHOICES, type JourneySetupValues } from "@/lib/journey-preferences";
import styles from "./JourneySetup.module.css";

export function JourneyPreferencesEditor({ initial }: { initial: JourneySetupValues }) {
  const [value, setValue] = useState(initial), id = useId();
  // An invalid time in a closed part opens that part, so the browser can show what to fix (JITM-08 §2.53).
  return <ActionForm action={saveJourneyPreferencesAction} protect><div className="form-stack" onInvalidCapture={event => { const part = (event.target as HTMLElement).closest("details"); if (part) part.open = true; }}>
    <p>Working hours apply to flexible follow-ups throughout your account. Communication and spacing choices apply when adding a new Mega-Mix; your existing wording and delays stay as you set them.</p>
    <WorkingHoursFields id={id} value={value} onChange={setValue} />
    <details className={styles.more}><summary><span><strong>Quiet time and appointments</strong><small>Around {timeOfDayLabel(value.defaultFollowUpMinutes || 0)}</small></span></summary><QuietTimeFields id={id} value={value} onChange={setValue} /></details>
    <details className={styles.more}><summary><span><strong>Messages and spacing</strong><small>{COMMUNICATION_CHOICES[value.preferences.communication]}</small></span></summary><CommunicationFields id={id} value={value} onChange={setValue} /></details>
    <SaveBar cancelHref="/account/preferences" saveLabel="Save journey preferences" />
  </div></ActionForm>;
}
