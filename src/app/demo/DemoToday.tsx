import { useEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/format";
import { dateInputInTimezone } from "@/lib/date-input";
import { channelName, localDateTimeLabel } from "@/lib/display-labels";
import { formatTimeLabel } from "@/lib/when-picker";
import { RecordFollowUp, type RecordValues } from "@/components/TodayReviewPanel";
import { DemoPortrait } from "@/components/ConversationArt";
import { AppIcon } from "@/components/AppIcon";
import { FollowUpActions, FollowUpFields } from "@/components/EditableFollowUpAction";
import { JumpCardFrame } from "@/components/JumpWorkflow";
import { ResultCard } from "@/components/ResultCard";
import { Sheet } from "@/components/Sheet";
import { TodayFrame } from "@/components/TodayNavigation";
import { ReviewOutcomes, TodayTaskCard } from "@/components/TodayTaskCard";
import { TodayQueue, TodayWorkspace } from "@/components/TodayWorkspace";
import { dayLabel, display, mix, type Change, type Draft, type Task } from "./sample";

type Props = {
  list: Task[];
  selected?: string;
  openPerson: (id: string) => void;
  change: (id: string, patch: Change) => void;
};

export function DemoToday({ list, selected, openPerson, change }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const [dateLabel, setDateLabel] = useState("");
  useEffect(() => setDateLabel(formatDate(new Date(), display, { weekday: "long", month: "long", year: undefined })), []);
  const [result, setResult] = useState<{ task: Task; label: string }>();
  const due = list.filter(task => !task.status && !task.day);
  const upcoming = list.filter(task => !task.status && task.day);
  const done = list.filter(task => task.status);
  const moved = result && upcoming.some(item => item.id === result.task.id);
  const nextReminder = result && !moved && upcoming.find(item => item.person.id === result.task.person.id);

  function record(task: Task, update: Change, label: string) {
    document.getElementById(`jump-${task.id}`)?.querySelector<HTMLDialogElement>(".follow-up-review-sheet[open]")?.close();
    change(task.id, update);
    setResult({ task, label });
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[data-demo-result]")?.focus());
  }

  function saveOutcome(task: Task, values: RecordValues) {
    const { nextDate, nextTime, outcome, note } = values;
    if (nextDate && nextTime) {
      const today = dateInputInTimezone(new Date(), display.timeZone);
      const day = (Date.parse(nextDate) - Date.parse(today)) / 86_400_000;
      record(task, { day, time: nextTime, note }, `Rescheduled for ${localDateTimeLabel(nextDate, nextTime, display.locale, new Date(), display.timeZone)}`);
      return;
    }
    if (outcome === "RESCHEDULED") return;
    const labels = {
      COMPLETED: "Marked sent", CONNECTED: "Call connected", LEFT_VOICEMAIL: "Left voicemail",
      NO_ANSWER: "No answer", SKIPPED: "Skipped this Beat"
    };
    record(task, { status: outcome === "SKIPPED" ? "skipped" : "done", note }, labels[outcome]);
  }

  function card(task: Task) {
    const { id, draft, day, person, status, step } = task;
    const call = step.id === "phone";
    const next = due[0]?.id === id;
    const nextBeat = list.find(item => item.person.id === person.id && !item.status && item.day > day);
    const complete = () => record(task, { status: "done" }, call ? "Marked done" : "Marked sent");
    const later = <div className="later-choices">
      <button type="button" className="button primary" onClick={() => record(task, { day: day + 1 }, "Moved one day later")}>
        <AppIcon name="snooze" />{day ? "One day later" : "Tomorrow"}
      </button>
      <button type="button" className="button" onClick={() => record(task, { status: "skipped" }, "Skipped this Beat")}><AppIcon name="skip" />Skip Beat</button>
    </div>;
    return <JumpCardFrame key={id} jumpId={id}>
      <TodayTaskCard id={id} name={person.person} company={person.company} portrait={<DemoPortrait person={person.person} />} channel={step.stepVersion.stepTemplate.channel} directCall={call}
        beatName={step.stepVersion.stepTemplate.name} mixName={mix.name} stage="Quote sent"
        phone={person.phone} email={person.email} notes={person.context} reason={person.label}
        snippet={draft.message} due={day ? undefined : "today"} dueLabel={task.time ? `${dayLabel(day)} · ${formatTimeLabel(task.time)}` : dayLabel(day)}
        isPending={!status} isNext={next} leadsList={next} initiallyOpen={!result && selected === id}
        metadata={status && <><span>{status === "skipped" ? "Skipped" : "Done"}</span>{task.note && <span>{task.note}</span>}</>}
        rhythm={list.filter(item => item.person.id === person.id && !item.status).map(item =>
          <li key={item.id} aria-current={item.id === id ? "step" : undefined}>
            <a href={`#jump-${item.id}`} title={item.step.stepVersion.stepTemplate.name} onClick={event => {
              event.preventDefault();
              if (item.id === id) return;
              event.currentTarget.closest("dialog")?.close();
              const other = document.getElementById(`jump-${item.id}`);
              const group = other?.closest("details");
              if (group) group.open = true;
              other?.querySelector<HTMLButtonElement>("[data-review-trigger]")?.click();
            }}><i aria-hidden="true" />{dayLabel(item.day)}</a>
          </li>)}
        contactAction={<button type="button" className="inline-action" onClick={() => openPerson(person.id)}>Open contact<AppIcon name="chevronRight" className="inline-action-icon" /></button>}
        editor={<Editor task={task} edit={value => change(id, { draft: value })} complete={complete} later={later} />}
        record={<RecordFollowUp key={task.time} call={call} timeZone={display.timeZone} onSave={values => saveOutcome(task, values)} />}
        reminder={nextBeat && { title: nextBeat.step.stepVersion.stepTemplate.name,
          when: `${channelName(nextBeat.step.stepVersion.stepTemplate.channel)} · ${dayLabel(nextBeat.day)}${nextBeat.time ? " at " + formatTimeLabel(nextBeat.time) : ""}` }}
        completedActions={<button className="button small jump-done-action" type="button" onClick={() => record(task, { status: undefined }, "Reopened")} aria-label={`Reopen follow-up with ${person.person}`}><AppIcon name="undo" />Reopen</button>}
        laterChoices={later}
      />
    </JumpCardFrame>;
  }

  return <TodayFrame root={root} viewKey="demo">
    <TodayWorkspace locale={display.locale} daily dateLabel={dateLabel} completedToday={done.filter(task => task.status === "done").length}
      readAt="demo" overdue={0} doneCounts={{ done: true, skipped: true }}
      zero="Nothing due right now." initial={{ overdue: 0, today: due.length, upcoming: upcoming.length, done: done.length }}
      dueGroups={due.map(task => ({
        contactId: task.person.id, name: task.person.person.split(" ")[0], section: "today", jumpIds: [task.id],
        content: <div className="jump-person-group" data-today-contact={task.person.id}>{card(task)}</div>
      }))}
      notices={result && <div className="today-receipt" data-demo-result tabIndex={-1}>
        <AppIcon name="check" />
        <div role="status"><strong>{result.task.person.person}</strong><span>{result.label}</span>
          {nextReminder && <small>Next reminder · {channelName(nextReminder.step.stepVersion.stepTemplate.channel)} · {dayLabel(nextReminder.day)}{nextReminder.time && ` at ${formatTimeLabel(nextReminder.time)}`}</small>}
        </div>
        <button type="button" className="text-button" onClick={() => {
          const { id, day, status, time, note } = result.task;
          change(id, { day, status, time, note });
          setResult(undefined);
          requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("h1")?.focus());
        }}><AppIcon name="undo" />Undo</button>
      </div>}>
      {!due.length && <ResultCard id="day-done" title="You’re done for today" items={done.map(({ id, person, status }) => ({
        id, title: person.person, icon: "check", detail: status === "skipped" ? "Skipped" : "Done", done: true
      }))} />}
      <TodayQueue showUpcoming={upcoming.length > 0 && (!due.length || Boolean(moved))} showCompleted={!due.length && done.length > 0}
        upcomingTitle={upcoming.some(item => item.day > 7) ? "Upcoming" : "Next 7 days"}
        upcoming={upcoming.length ? <div className="jump-list">{upcoming.map(card)}</div> : <p>No upcoming follow-ups.</p>}
        completed={done.length ? <div className="jump-list">{done.map(card)}</div> : <p>No completed follow-ups yet.</p>} />
    </TodayWorkspace>
  </TodayFrame>;
}

function Editor({ task, edit, complete, later }: {
  task: Task;
  edit: (draft?: Draft) => void;
  complete: () => void;
  later: React.ReactNode;
}) {
  const { person, draft, step } = task;
  const call = step.id === "phone";
  const email = step.id === "email";
  const label = call ? "Mark done" : "Mark sent";
  const preview = call ? "Practice call" : email ? "Preview email" : "Preview text";
  const recipient = email ? person.email : person.phone;
  const mark = (previewing: boolean) => <button type="button" className={previewing ? "button primary" : "button small"} aria-label={`${label} for ${person.person}`} onClick={complete}><AppIcon name="check" />{label}</button>;
  return <div className="editable-follow-up">
    <FollowUpFields channel={step.stepVersion.stepTemplate.channel} subject={draft.subject} content={draft.message}
      editSubject={subject => edit({ ...draft, subject })} editContent={message => edit({ ...draft, message })} />
    <FollowUpActions hint={<>To {recipient}. This demo won’t {call ? "place a call" : "send a message"}.</>}>
        <Sheet title={preview} className="demo-handoff"
          leading={<span className="review-person-avatar"><DemoPortrait person={person.person} /></span>}
          description={`${person.person} · ${recipient}`} trigger={
          <button type="button" className="button primary jump-channel-action"><AppIcon name={call ? "phone" : email ? "email" : "message"} />{preview}</button>
        }>
          <div className="demo-preview-copy" data-channel={step.id}>
            {email && <strong>{draft.subject}</strong>}
            {call && <strong>Call notes</strong>}
            <p>{draft.message}</p>
          </div>
          <p className="muted-copy">{call ? "Practice only. This won’t call anyone." : "This demo won’t send a message."}</p>
          <div className="sheet-actions">{mark(true)}</div>
        </Sheet>
        <ReviewOutcomes complete={<span>{mark(false)}</span>} laterChoices={later} />
    </FollowUpActions>
    {draft !== task.original && <div className="review-draft-status">
      <small className="muted-copy">Edited in this tab</small>
      <button type="button" className="text-button" onClick={() => edit()}>Discard edits</button>
    </div>}
  </div>;
}
