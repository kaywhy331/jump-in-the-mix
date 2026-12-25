"use client";

import { Children, createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import { WhenPicker } from "@/components/WhenPicker";
import { addDays } from "@/lib/when-picker";
import { dateInputInTimezone } from "@/lib/date-input";
import { zoneLabel } from "@/lib/display-labels";

export type RecordChoice = "COMPLETED" | "CONNECTED" | "NO_ANSWER" | "LEFT_VOICEMAIL" | "SKIPPED" | "RESCHEDULED";
export type RecordValues = { outcome: RecordChoice; note: string; visibility: "WORKSPACE" | "PRIVATE"; nextDate?: string; nextTime?: string };
export type Reminder = { title: string; when: string };
const MixReminder = createContext<Reminder | undefined>(undefined);

/** A separate contact pane starts expanded. In the stacked layout people can open it on demand. */
export function ReviewContactDetails({ children }: { children: ReactNode }) {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const pane = window.matchMedia("(min-width: 1700px) and (height > 480px)");
    const sync = () => {
      if (details.current) details.current.open = pane.matches;
    };
    sync();
    pane.addEventListener("change", sync);
    return () => pane.removeEventListener("change", sync);
  }, []);
  return <details ref={details}>{children}</details>;
}

function NextReminder({ reminder }: { reminder: Reminder }) {
  return <span className="review-reminder">
    <AppIcon name="calendar" /><span><strong>Next{reminder.title && ` · ${reminder.title}`}</strong> · {reminder.when}</span>
  </span>;
}

/** Both views stay mounted so switching between the draft and the outcome preserves edits. */
export function TodayReviewPanel({ call, editor, record, reminder, rhythm }: {
  call: boolean; editor: ReactNode; record?: ReactNode; reminder?: Reminder; rhythm?: ReactNode;
}) {
  const [recording, setRecording] = useState(false);
  const [visited, setVisited] = useState(false);
  return <>
    {record && <div role="group" aria-label="Follow-up view" className="review-mode">
      <button type="button" aria-pressed={!recording} onClick={() => setRecording(false)}>
        <AppIcon name={call ? "phone" : "message"} />{call ? "Call guide" : "Message"}
      </button>
      <button type="button" aria-pressed={recording} onClick={() => { setVisited(true); setRecording(true); }}>
        <AppIcon name="check" />Record outcome
      </button>
    </div>}
    <div className="review-draft-pane" hidden={recording}>{editor}</div>
    {visited && <div className="review-record-pane" hidden={!recording}>
      <MixReminder.Provider value={reminder}>{record}</MixReminder.Provider>
    </div>}
    {Children.count(rhythm) > 1 && !recording
      ? <details className="review-dates">
          <summary>{reminder ? <NextReminder reminder={reminder} /> : "Mix dates"}</summary>
          <ol className="review-beat-rhythm" aria-label="Follow-up dates in this Mix">{rhythm}</ol>
        </details>
      : !recording && reminder && <NextReminder reminder={reminder} />}
  </>;
}

type FormProps = {
  call: boolean;
  timeZone: string;
  saving?: boolean;
  privateNotes?: boolean;
  ready?: boolean;
  onSave: (values: RecordValues) => void;
  children?: ReactNode;
};

/** The demo supplies an in-memory handler. Only the signed-in workspace can persist an outcome. */
export function RecordFollowUp({ call, timeZone, saving, privateNotes, ready = true, onSave, children }: FormProps) {
  const group = useId();
  const reminder = useContext(MixReminder);
  const [outcome, choose] = useState<RecordChoice>();
  const [note, setNote] = useState("");
  const [keepPrivate, setPrivate] = useState(false);
  const today = dateInputInTimezone(new Date(), timeZone);
  const [date, setDate] = useState(() => addDays(today, 1));
  const [time, setTime] = useState("10:00");
  const choices: [RecordChoice, string][] = call
    ? [["CONNECTED", "Connected"], ["LEFT_VOICEMAIL", "Left voicemail"], ["NO_ANSWER", "No answer"], ["RESCHEDULED", "Rescheduled"]]
    : [["COMPLETED", "Sent"], ["RESCHEDULED", "Rescheduled"], ["SKIPPED", "Skip Beat"]];
  const reschedule = outcome === "RESCHEDULED";
  return <form className="today-record" onSubmit={event => {
    event.preventDefault();
    if (!outcome || saving || !ready) return;
    onSave({ outcome, note: note.trim(), visibility: keepPrivate ? "PRIVATE" : "WORKSPACE",
      ...(reschedule ? { nextDate: date, nextTime: time } : {}) });
  }}>
    <fieldset disabled={saving}>
      <legend>What happened?</legend>
      <div className="today-choices">{choices.map(([value, label]) =>
        <label key={value}><input type="radio" name={group} required value={value} checked={outcome === value} onChange={() => choose(value)} />{label}</label>
      )}</div>
      {reschedule && <div className="review-reschedule">
        <WhenPicker label="New follow-up" date={date} time={time} minDate={today} timezone={timeZone} noPast
          onChange={v => { setDate(v.date); if (v.time) setTime(v.time); }} />
        <small>Times are {zoneLabel(timeZone)}.</small>
      </div>}
      {outcome && <div className="review-outcome-fields">
        <label className="field"><span>Outcome note <small>Optional</small></span>
          <textarea rows={3} value={note} maxLength={4000} onChange={event => setNote(event.target.value)} />
        </label>
        {privateNotes && note.trim() && <label className="review-private"><input type="checkbox" checked={keepPrivate} onChange={event => setPrivate(event.target.checked)} />Keep note private</label>}
        {children}
        {reminder && !reschedule && <NextReminder reminder={reminder} />}
        <button type="submit" disabled={!ready || saving} className="button primary">{saving ? "Saving…" : reschedule ? "Reschedule follow-up" : outcome === "SKIPPED" ? "Skip this Beat" : "Save outcome"}</button>
      </div>}
    </fieldset>
  </form>;
}
