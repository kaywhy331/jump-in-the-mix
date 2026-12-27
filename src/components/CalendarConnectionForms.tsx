"use client";
import { Fragment, startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Notice } from "@/components/Notice";
import { AppIcon } from "@/components/AppIcon";
import { TimezonePicker } from "@/components/TimezonePicker";
import { addCalendarConnectionAction, organizeCalendarAction, type CalendarConnectionState } from "@/lib/calendar-actions";
import { calendarColors, colors, fileCalendarName, providers, suggestedColor,
  type CalendarColor, type CalendarProvider, type CalendarSource } from "@/lib/calendar-sources";
import { UNCONFIRMED_SAVE, isNavigationSignal } from "@/lib/unconfirmed-save";

const instructions = {
  google: {
    href: "https://calendar.google.com/calendar/r/settings",
    link: "Open Google Calendar settings",
    steps: ["On a computer, choose a calendar under Settings for my calendars.",
      "Open Integrate calendar. Copy the secret address in iCal format."],
    note: "Keep the address private. If your organization hides it, ask your administrator or import a file."
  },
  outlook: {
    href: "https://outlook.office.com/calendar/options/calendar/sharedCalendars",
    link: "Open Outlook settings",
    steps: ["In Outlook on the web, open Settings → Calendar → Shared calendars.",
      "Under Publish a calendar, choose a calendar and the least detail you need. Select Publish and copy the ICS link."],
    note: "Anyone with a published link can see the details you allow. If publishing is unavailable, import a file."
  },
  icloud: {
    href: "https://support.apple.com/guide/iphone/iph7613c4fb/ios",
    link: "View Apple’s sharing guide",
    steps: ["On iPhone, open Calendar → Calendars. Tap the info button for the iCloud calendar.",
      "If sharing is appropriate, turn on Public Calendar and copy the link from Share Link."],
    note: "Anyone with that link can read the calendar. For a private calendar, keep sharing off and import a file instead."
  }
};

function SetupGuide({ provider }: { provider: CalendarProvider }) {
  if (provider === "file") return <p>Import one copy of your busy times. A file won’t refresh when the original calendar changes.</p>;
  if (provider === "other") return <p>Copy the iCal or ICS subscription link from your calendar’s sharing settings. Keep this link private.</p>;
  const guide = instructions[provider];
  return <div className="cal-guide">
    <a target="_blank" rel="noopener noreferrer" href={guide.href}>{guide.link} ↗</a>
    {provider === "outlook" && <a className="cal-personal" href="https://outlook.live.com/calendar/options/calendar/sharedCalendars" target="_blank" rel="noopener noreferrer">Use a personal Outlook account ↗</a>}
    <ol>{guide.steps.map(step => <li key={step}>{step}</li>)}</ol>
    <p>{guide.note}</p>
  </div>;
}

function OrganizeFields({ initialColor, group, groups }: {
  initialColor: CalendarColor; group?: string | null; groups: string[]
}) {
  const [color, choose] = useState(initialColor);
  const options = useId();
  return <>
    <label className="field"><span>Group (optional)</span>
      <input name="groupName" list={options} defaultValue={group ?? ""} maxLength={60} placeholder="Business, team or personal" autoComplete="off" />
    </label>
    <datalist id={options}>{groups.map(name => <option key={name} value={name} />)}</datalist>
    <fieldset className="cal-colors"><legend>Color · {calendarColors[color]}</legend>
      <div>{colors.map(key => <label key={key} data-cal-color={key} title={calendarColors[key]}>
        <input type="radio" name="color" value={key} checked={key === color} aria-label={calendarColors[key]}
          onChange={() => choose(key)} />
        <span aria-hidden="true">{key === color && <AppIcon name="check" />}</span>
      </label>)}</div>
    </fieldset>
  </>;
}

function submitForm(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
}

export function EditCalendar({ source, groups }: { source: CalendarSource; groups: string[] }) {
  const [state, action, pending] = useActionState<CalendarConnectionState, FormData>(async (previous, data) => {
    try { return await organizeCalendarAction(previous, data); }
    catch (cause) { if (isNavigationSignal(cause)) throw cause; return { error: UNCONFIRMED_SAVE }; }
  }, {});
  return <details className="cal-edit">
    <summary>Organize</summary>
    <form action={action} onSubmit={submitForm(action)} onReset={event => event.preventDefault()} className="form-stack">
      <input type="hidden" name="id" value={source.id} />
      <label className="field"><span>Calendar name</span>
        <input name="name" defaultValue={source.name} maxLength={100} required />
      </label>
      <OrganizeFields initialColor={source.color ?? "ocean"} group={source.groupName} groups={groups} />
      <button className="button primary" disabled={pending}>{pending ? "Saving…" : "Save calendar details"}</button>
      {(state.notice || state.error) && <Notice type={state.error ? "error" : "success"}>{state.notice || state.error}</Notice>}
    </form>
  </details>;
}

type SetupProps = { subscriptions: boolean; timezone: string; viewOnly: boolean; sources: CalendarSource[]; groups: string[] };
const badges = { google: "G", outlook: "O", icloud: "31", other: "↗", file: "↓" };
const titles = { ...providers, other: "Other calendar link", file: "Import a calendar file" };

export function CalendarConnectionForms(props: SetupProps) {
  const [selected, select] = useState<CalendarProvider>();
  return <section className="cal-setup">
    <div className="cal-step"><h2>Add a calendar</h2><small>Step {selected ? 2 : 1} of 2</small></div>
    <progress aria-label="Calendar setup" max={2} value={selected ? 2 : 1} />
    {!props.subscriptions ? <p>Live connections need encrypted storage. You can still import a calendar file.</p> :
      !selected && <p>Choose a provider to bring in busy times. You can add several calendars from the same provider.</p>}
    <fieldset className="cal-providers" aria-label="Calendar provider" disabled={props.viewOnly}>
      {(Object.keys(providers) as CalendarProvider[]).map(key => (props.subscriptions || key === "file") &&
        <details key={key} hidden={!!selected && selected !== key} open={selected === key}
          onToggle={e => { const open = e.currentTarget.open; select(current => open ? key : current === key ? undefined : current); }}>
          <summary>
            <span className="cal-provider-icon" data-provider={key} aria-hidden="true">{badges[key]}</span>
            <strong>{titles[key]}</strong>
            {selected === key ? <span className="cal-change">Change</span> : <AppIcon name="chevronRight" />}
          </summary>
          <ConnectionForm {...props} provider={key} reset={() => select(undefined)} />
        </details>
      )}
    </fieldset>
    {!selected && props.subscriptions && <small>Links refresh about every 15 minutes. Files are a one-time copy.</small>}
  </section>;
}

function defaultName(provider: CalendarProvider, sources: CalendarSource[]) {
  if (provider === "other" || provider === "file") return "";
  const base = providers[provider];
  let name: string = base;
  for (let i = 2; sources.some(s => s.name === name); i++) name = base + " " + i;
  return name;
}

type FormState = CalendarConnectionState & { added: number };
function ConnectionForm({ provider, timezone, sources, groups, reset }: SetupProps & { provider: CalendarProvider; reset: () => void }) {
  const file = provider === "file";
  const [zone, setZone] = useState(timezone);
  const [state, action, pending] = useActionState<FormState, FormData>(async (previous, data) => {
    try { const result = await addCalendarConnectionAction({}, data); return { ...result, added: previous.added + (result.notice ? 1 : 0) }; }
    catch (cause) { if (isNavigationSignal(cause)) throw cause; return { error: UNCONFIRMED_SAVE, added: previous.added }; }
  }, { added: 0 });
  const message = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.notice) setZone(timezone);
    if (state.error || state.notice) {
      message.current?.focus({ preventScroll: true });
      message.current?.scrollIntoView({ block: "center" });
    }
  }, [state, timezone]);
  return <form className="form-stack" action={action} onSubmit={submitForm(action)} onReset={event => event.preventDefault()}>
    <SetupGuide provider={provider} />
    {(state.error || state.notice) && <div ref={message} tabIndex={-1}>
      <Notice type={state.error ? "error" : "success"}>{state.error || state.notice}</Notice>
      {state.notice && <button type="button" className="button" onClick={reset}>Add another calendar</button>}
    </div>}
    <input type="hidden" name="intent" value={file ? "import" : "connect"} />
    <input type="hidden" name="provider" value={provider} />
    <Fragment key={state.added}>
      <label className="field"><span>{file ? "Imported calendar name" : "Calendar name"}</span>
        <input name="name" ref={name} maxLength={100} defaultValue={defaultName(provider, sources)} placeholder="For example, Field visits" required />
      </label>
      {file ? <label className="field"><span>iCalendar file</span>
        <input name="file" type="file" accept=".ics,text/calendar" required onChange={e => {
          if (name.current && !name.current.value.trim()) name.current.value = fileCalendarName(e.target.files?.[0]?.name ?? "");
        }} />
      </label> : <label className="field"><span>{provider === "other" ? "iCalendar subscription URL" : "Calendar link"}</span>
        <input name="url" type="text" placeholder="Paste the calendar link" maxLength={4096} autoComplete="off"
          autoCapitalize="none" inputMode="url" spellCheck={false} required />
      </label>}
      <OrganizeFields initialColor={suggestedColor(sources)} groups={groups} />
      <details className="cal-zone"><summary>Time zone · {zone}</summary>
        <TimezonePicker name="timezone" id={"zone-" + provider} label="Calendar timezone" defaultValue={timezone} onChange={setZone} />
      </details>
    </Fragment>
    <small>Includes the past month and next year of busy times. Edit events in the original calendar.</small>
    <button className="button primary" disabled={pending}>
      {file ? pending ? "Importing…" : "Import availability" : pending ? "Connecting…" : "Connect calendar"}
    </button>
  </form>;
}
