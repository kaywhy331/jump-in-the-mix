"use client";

import { ContactCompany } from "@/components/ContactCompany";
import { contactLabel } from "@/lib/contact-identity";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { VoiceNoteButton } from "@/components/VoiceNoteButton";
import { matchingChoice, suggestPhoneReview, type OpenReminder } from "@/lib/phone-capture";
import type { PhoneDraft } from "@/lib/phone-reviews";
import type { QuickCaptureContact } from "@/lib/quick-capture-input";
import { phoneAction } from "./actions";

const retry = "Couldn’t reach Jump in the Mix. Check Today before trying again.";
const delayLabel = (minutes: number) => !minutes ? "On completion" :
  minutes % 1440 === 0 ? "After " + minutes / 1440 + (minutes === 1440 ? " day" : " days") :
  minutes % 60 === 0 ? "After " + minutes / 60 + (minutes === 60 ? " hour" : " hours") : "After " + minutes + " min";

type Props = { scope: string; reviewId: string; paste: boolean; initialName?: string; initialCompany?: string | null; timezone: string; locale: string };
type Receipt = { id: string; title: string; detail: string; version?: string; outcome: boolean };

export function PhoneCapture({ scope, reviewId, paste, initialName, initialCompany, timezone, locale }: Props) {
  const timeLabel = (when: string) => new Date(when + ":00Z").toLocaleString(locale, {
    timeZone: "UTC", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true
  });
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<PhoneDraft>({ text: "" });
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<QuickCaptureContact[]>([]);
  const [finding, setFinding] = useState(false);
  const [person, setPerson] = useState<QuickCaptureContact>();
  const [reminders, setReminders] = useState<OpenReminder[]>([]);
  const [mode, setMode] = useState("new");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [channel, setChannel] = useState("PHONE_CALL");
  const [receipt, setReceipt] = useState<Receipt>();
  const [stale, setStale] = useState(false);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(!!reviewId);
  const [error, setError] = useState("");
  const requestId = useRef("");
  const started = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [now, setNow] = useState(0);
  const hint = suggestPhoneReview(draft, new Date(now), timezone);
  const suggested = matchingChoice(reminders, draft, hint.waitDays);
  const [task, row, route] = mode.split("/");
  const existing = reminders[Number(row)];
  const choice = existing?.decisions[Number(route)];
  const due = choice && new Date(Date.now() + choice.delayMinutes * 60000);
  const dueDate = due?.toLocaleDateString("sv-SE", { timeZone: timezone });
  const mismatch = choice && ((hint.waitDays !== null && hint.waitDays * 1440 !== choice.delayMinutes) ||
    (hint.date && hint.date !== dueDate));

  useEffect(() => {
    if (!reviewId || started.current) return;
    started.current = true;
    void phoneAction(scope, { action: "take", id: reviewId }).then(result => {
      if (result.kind === "draft" && result.review) {
        setDraft(result.review.draft);
        setSource(result.review.source);
      } else setError("This draft has expired, was already opened or belongs to another account. Paste the text to start again.");
    }).catch(() => setError(retry)).finally(() => setBusy(false));
  }, [reviewId, scope]);

  useEffect(() => { if (step > 1) heading.current?.focus(); }, [step]);

  useEffect(() => {
    if (step !== 2 || !query.trim()) return;
    let stale = false;
    const timer = setTimeout(() => {
      void phoneAction(scope, { action: "find", query }).then(result => {
        if (stale) return;
        if (result.kind === "found") setPeople(result.people);
        if (result.kind === "error") setError(result.message);
      }).catch(() => { if (!stale) setError(retry); }).finally(() => { if (!stale) setFinding(false); });
    }, 220);
    return () => { clearTimeout(timer); stale = true; };
  }, [query, scope, step]);

  // A call, a message or a return from the lock screen can outlive the open task.
  // Recheck the selection on resume and keep the note for a fresh review.
  useEffect(() => {
    if (step !== 3 || !person || busy) return;
    let active = true;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      setChecking(true);
      try {
        const result = await phoneAction(scope, { action: "select", id: person.id });
        if (!active) return;
        if (result.kind !== "selected" || JSON.stringify(result.reminders) !== JSON.stringify(reminders)) setStale(true);
      } catch { if (active) setStale(true); }
      finally { if (active) setChecking(false); }
    };
    document.addEventListener("visibilitychange", refresh);
    return () => { active = false; document.removeEventListener("visibilitychange", refresh); };
  }, [step, person, scope, reminders, busy]);

  function search(value: string) {
    setQuery(value); setPeople([]); setFinding(!!value.trim()); setError("");
  }
  function review() {
    const instant = new Date();
    const fields = suggestPhoneReview(draft, instant, timezone);
    setNow(+instant);
    search(initialName || fields.name);
    setReason(fields.reason); setDate(fields.date); setTime(fields.time);
    setChannel(["EMAIL", "SMS"].includes(fields.channel) ? fields.channel : "PHONE_CALL");
    setStep(2);
  }
  async function select(match: QuickCaptureContact) {
    setBusy(true); setError("");
    try {
      const result = await phoneAction(scope, { action: "select", id: match.id });
      if (result.kind === "error") return setError(result.message);
      if (result.kind !== "selected") return;
      const list = result.reminders;
      const matchChoice = matchingChoice(list, draft, hint.waitDays);
      const same = list.filter(r => r.title.trim().toLowerCase() === reason.trim().toLowerCase());
      const suggestedMode = matchChoice ? "outcome/" + list.indexOf(matchChoice.reminder) + "/" + matchChoice.index :
        same.length === 1 ? "move/" + list.indexOf(same[0]) : "new";
      setStale(false); setChecking(false); setMode(suggestedMode); setPerson(match); setReminders(list);
      requestId.current = crypto.randomUUID();
      setStep(3);
    } catch { setError(retry); }
    finally { setBusy(false); }
  }

  async function record(undo: boolean) {
    const response = await fetch("/api/jumps/" + encodeURIComponent(existing.id) + "/outcome", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestId: (undo ? "undo-" : "") + requestId.current, outcome: undo ? "REOPENED" : "COMPLETED",
        review: { scope, contactId: person!.id, version: undo ? receipt?.version : existing.version,
          revision: existing.revision },
        workflowDecisions: undo ? [] : [{ ruleId: choice.ruleId, outcome: choice.outcome }]
      })
    });
    if (!response.ok) throw new Error("The follow-up may have changed. Review the current Beat in Today.");
    const result = await response.json();
    if (result.status !== (undo ? "PENDING" : "DONE")) throw new Error(retry);
    return response.headers.get("X-JITM-Jump-Updated-At") || undefined;
  }

  async function save() {
    if (busy || !person || stale || checking) return;
    setBusy(true); setError("");
    try {
      if (choice) {
        const version = await record(false);
        setReceipt({ id: existing.id, title: choice.outcome, detail: choice.destination + " · " + delayLabel(choice.delayMinutes), version, outcome: true });
      } else {
        const when = date + "T" + time;
        const result = await phoneAction(scope, { action: "save", data: {
          requestId: requestId.current, contactId: person.id, when, channel, reason: existing?.title || reason,
          existing: existing && { id: existing.id, version: existing.version }
        } });
        if (result.kind === "error") return setError(result.message);
        if (result.kind !== "saved") return;
        setReceipt({ id: result.jumpId, title: (result.moved ? "Moved · " : "") + (existing?.title || reason),
          detail: timeLabel(when) + " · " + timezone, outcome: false });
      }
      setStep(4);
    } catch (e) { setError(e instanceof Error && e.message.startsWith("The follow-up") ? e.message : retry); }
    finally { setBusy(false); }
  }

  async function undo() {
    setBusy(true); setError("");
    try {
      if (receipt?.outcome) await record(true);
      else {
        const result = await phoneAction(scope, { action: "undo", id: requestId.current });
        if (result.kind === "error") return setError(result.message);
      }
      setStep(5);
    } catch { setError("Couldn’t undo this change. Review the latest follow-up in Today."); }
    finally { setBusy(false); }
  }

  const personName = person ? contactLabel(person) : undefined;
  const labels = ["What did you agree to?", "Who is this for?", "Review follow-up", receipt?.outcome ? "Outcome recorded" : "Reminder saved", "Change undone"];
  return <section className="card phone-flow" aria-busy={busy}>
    <div className="phone-links">
      <strong>Quick Add</strong>
      {step < 4 && <span>Step {step} of 3</span>}
    </div>
    <progress value={Math.min(3, step)} max={3} aria-label="Review progress" />
    <h1 ref={heading} tabIndex={-1}>{labels[step - 1]}</h1>
    {step === 1 && <>
      {initialName && <p>Reply from <strong>{contactLabel({ displayName: initialName, company: initialCompany })}</strong></p>}
      {paste && <p>Sharing didn’t transfer the text. Paste the part you want to use.</p>}
      {source && <p>{source === "share" ? "Shared text" : source === "shortcut" ? "From your shortcut" : "Assistant draft"} · Check the wording before continuing.</p>}
      <label className="field"><span>Reply or note</span>
        <textarea rows={4} id="phone-note" disabled={busy} value={draft.text} maxLength={2000}
          onChange={e => { setDraft({ text: e.target.value }); setSource(""); setError(""); }}
          placeholder="Remind me to send Sam the estimate Friday morning." />
      </label>
      <div className="phone-links"><VoiceNoteButton targetId="phone-note" label="Speak" /><small>Nothing is sent.</small></div>
      <button className="button primary" disabled={busy || !draft.text.trim()} onClick={review}>{busy ? "Opening draft…" : "Find contact"}</button>
    </>}
    {step === 2 && <>
      <label className="field"><span>Name, company, phone or email</span>
        <input type="search" maxLength={200} autoComplete="off" value={query} onChange={e => search(e.target.value)} disabled={busy} />
      </label>
      {finding && <p role="status">Looking for contacts…</p>}
      {people.length > 0 && <div className="phone-matches">{people.map(match =>
        <button key={match.id} disabled={busy} onClick={() => select(match)}>
          <strong>{match.displayName}</strong><ContactCompany contact={match} />
          <small>{match.phone || match.email || "No contact details"}</small>
        </button>)}</div>}
      {!people.length && !finding && query.trim() && !error && <p>No active match. <Link href="/contacts/new">Add a contact</Link></p>}
      <button className="button" disabled={busy} onClick={() => { setStep(1); setError(""); }}>Edit note</button>
    </>}
    {step === 3 && <form className="phone-review" onSubmit={e => { e.preventDefault(); void save(); }}>
      <div className="phone-links"><strong>{personName}</strong><button type="button" className="button" disabled={busy}
        onClick={() => { setError(""); setStep(2); }}>Change person</button></div>
      <details><summary>Original note</summary><p>{draft.text}</p></details>
      {stale && <div role="alert" className="notice info">
        Check the latest follow-ups before saving. <button type="button" className="button" disabled={busy}
          onClick={() => person && void select(person)}>Refresh choices</button>
      </div>}
      {reminders.length > 0 && <label className="field"><span>What should happen?</span>
        <select disabled={busy} value={mode} onChange={e => { setMode(e.target.value); setError(""); }}>
          <option value="new">Set a new reminder</option>
          <optgroup label="Move a follow-up">{reminders.map((item, i) =>
            <option key={item.id} value={"move/" + i}>{item.title} · {timeLabel(item.when)}</option>)}</optgroup>
          {reminders.map((item, i) => item.decisions.length > 0 && <optgroup key={item.id} label={"Complete " + item.title}>
            {item.decisions.map((decision, j) => <option key={j} value={"outcome/" + i + "/" + j}>{decision.outcome}</option>)}
          </optgroup>)}
        </select>
      </label>}
      {choice ? <>
        <div className="phone-summary">
          <small>{choice === suggested?.choice ? "Suggested outcome" : "Selected outcome"} · {existing.mix}</small>
          <strong>Complete “{existing.title}”</strong>
          <span>{choice.destination === "This path ends" ? choice.destination : "Next · " + choice.destination}</span>
          <span>{delayLabel(choice.delayMinutes)}{choice.delayMinutes > 0 && " · " + due?.toLocaleDateString(locale, { timeZone: timezone, dateStyle: "medium" })}</span>
          {choice.replaces && <small>This replaces the current path.</small>}
        </div>
        {mismatch && <p role="alert">The note suggests {hint.date || hint.waitDays + " days"}. Choose a reminder to keep that timing or confirm the Mix timing below.</p>}
        <button className="button primary" disabled={busy || stale || checking} type="submit">{busy ? "Saving…" : mismatch ? "Use Mix timing and complete" : "Complete and record outcome"}</button>
      </> : <>
        {task === "move" ? <p className="phone-summary">{existing.mix} · {existing.title}<br />Currently {timeLabel(existing.when)}</p> :
          <>
            <label className="field"><span>Reminder</span><input value={reason} disabled={busy} required maxLength={200} onChange={e => setReason(e.target.value)} /></label>
            <label className="field"><span>How to follow up</span><select value={channel} disabled={busy} onChange={e => setChannel(e.target.value)}>
              <option value="PHONE_CALL">Call</option><option value="SMS">Text</option><option value="EMAIL">Email</option>
            </select></label>
          </>}
        <div className="phone-date">
          <label className="field"><span>Date</span><input required type="date" value={date} disabled={busy} onChange={e => setDate(e.target.value)} /></label>
          <label className="field"><span>{hint.suggestedTime && time === hint.time ? "Suggested time" : "Time"}</span>
            <input type="time" required disabled={busy} value={time} onChange={e => setTime(e.target.value)} /></label>
        </div>
        <small>{timezone} · You’ll send any message yourself.</small>
        <button className="button primary" disabled={busy || stale || checking} type="submit">{busy ? "Saving…" : existing ? "Move reminder" : "Save reminder"}</button>
      </>}
    </form>}
    {receipt && person && step >= 4 && <>
      <div className="phone-summary"><strong>{personName}</strong>{step === 4 ?
        <><span>{receipt.title}</span><span>{receipt.detail}</span></> :
        <span>{receipt.outcome ? "Follow-up reopened." : existing ? "Restored to " + timeLabel(existing.when) : "Reminder canceled."}</span>}</div>
      {step === 4 && (!receipt.outcome || receipt.version) && <button className="button" onClick={undo} disabled={busy}>{busy ? "Undoing…" : "Undo"}</button>}
      {step === 4 ? <Link className="button primary" href={receipt.outcome ? "/journey?contactId=" + person.id : "/jumps?jump=" + receipt.id + "&range=all"}>
        {receipt.outcome ? "View Journey" : "View follow-up"}</Link> : <Link className="button primary" href="/jumps">Back to Today</Link>}
    </>}
    {error && <div role="alert" className="notice error">{error} <Link href="/jumps">Open Today</Link></div>}
  </section>;
}
