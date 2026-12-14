"use client";

import { useActionState, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { AppIcon } from "@/components/AppIcon";
import { OpenInbox } from "@/components/OpenInbox";
import { FieldError, FieldErrorScope, useFieldValidation } from "@/components/FieldError";
import { EMAIL_FIELD_MESSAGES } from "@/lib/field-validation";
import { joinWaitlistFormAction, type WaitlistFormState } from "@/lib/waitlist-actions";
import { marketingScenarioId } from "@/lib/marketing-scenarios";
import { WAITLIST_EMAIL_REQUESTS_PER_DAY } from "@/lib/waitlist-limits";

function Submit({ submitted }: { submitted: boolean }) {
  const { pending } = useFormStatus();
  return <button className={submitted ? "text-button" : "button primary"} type="submit" disabled={pending}>{pending ? "Sending…" : submitted ? "Send the link again" : "Join the waitlist"}</button>;
}

/** The three steps, with the finished ones ticked: joining is done the moment the request is sent. */
export function WaitlistSteps({ done = 0 }: { done?: number }) {
  return <ol className="waitlist-steps">{["Join with your email.", "Open the confirmation link in your inbox.", "We email invitations in small groups as space opens. We can’t promise a date."].map((step, index) =>
    <li key={step} data-done={index < done || undefined} aria-current={done > 0 && index === done ? "step" : undefined}><span className="waitlist-step-mark" aria-hidden="true">{index < done ? <AppIcon name="check" /> : index + 1}</span><span>{index < done && <span className="sr-only">Done: </span>}{step}</span></li>)}</ol>;
}

const SENT_HEADING = "Check your inbox";

/**
 * The waitlist request. Once it is sent, the whole form becomes "Check your inbox": what was sent, where, and one button
 * that opens that inbox (JITM-08 §2.39). `children` is what the page shows before that, and `headingLevel` fits its outline.
 */
export function WaitlistForm({ scenarioId, headingLevel: Heading = "h3", children }: { scenarioId?: string; headingLevel?: "h1" | "h3"; children?: ReactNode } = {}) {
  const errorId = useId();
  const [scenario, setScenario] = useState(() => marketingScenarioId(scenarioId));
  const [state, action] = useActionState(joinWaitlistFormAction, { status: "idle" as const });
  const form = useRef<HTMLFormElement>(null);
  const { validate, scope } = useFieldValidation(form);
  // The server sends at most WAITLIST_EMAIL_REQUESTS_PER_DAY confirmation emails to an address a day and gives
  // every request the same receipt, so this form counts its own requests per address to say when one more
  // cannot send anything. The count is updated while rendering, so a receipt never shows the previous count.
  const [tally, setTally] = useState<{ counted: WaitlistFormState | null; requests: Record<string, number> }>({ counted: null, requests: {} });
  if (state.status === "submitted" && state.email && tally.counted !== state) {
    setTally({ counted: state, requests: { ...tally.requests, [state.email]: (tally.requests[state.email] ?? 0) + 1 } });
  }
  const overLimit = state.status === "submitted" && Boolean(state.email) && (tally.requests[state.email ?? ""] ?? 0) > WAITLIST_EMAIL_REQUESTS_PER_DAY;
  useEffect(() => {
    const current = document.querySelector("[data-marketing-scenario]")?.getAttribute("data-marketing-scenario");
    if (current) setScenario(marketingScenarioId(current));
    const update = (event: Event) => setScenario(marketingScenarioId((event as CustomEvent<{ scenario?: string }>).detail?.scenario));
    window.addEventListener("jitm:scenario", update);
    return () => window.removeEventListener("jitm:scenario", update);
  }, []);
  const [editing, setEditing] = useState<WaitlistFormState | null>(null);
  const sent = state.status === "submitted" && editing !== state;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (sent) { heading.current?.scrollIntoView({ block: "nearest" }); heading.current?.focus({ preventScroll: true }); } }, [sent]);
  // On the waitlist's own page this heading is the H1, so the tab takes its name too (JITM-10 §2.22).
  useEffect(() => {
    if (!sent || Heading !== "h1") return;
    const before = document.title, shown = before.replace(/^.*(?= \| )/, SENT_HEADING);
    document.title = shown;
    // Leaving the page has already set the next page's title by now, so only this form's own title is taken back.
    return () => { if (document.title === shown) document.title = before; };
  }, [sent, Heading]);
  return <>
    {sent && <div className="waitlist-sent">
      <Heading ref={heading} tabIndex={-1}>{SENT_HEADING}</Heading>
      <div aria-live="polite">{overLimit
        ? <p role="alert" className="inline-form-error">No new email was sent. This address has reached today’s limit of {WAITLIST_EMAIL_REQUESTS_PER_DAY} confirmation emails. Check your spam folder, or request another tomorrow.</p>
        : <p>If <strong>{state.email}</strong> needs confirmation, we’ve sent a link. If you’re already confirmed or invited, your place is unchanged.</p>}</div>
      <WaitlistSteps done={1} />
      <OpenInbox email={state.email} />
    </div>}
    {!sent && children}
    <form ref={form} action={action} onSubmit={validate} className={sent ? "waitlist-resend" : "form-stack"}><FieldErrorScope value={scope}>
      {scenario && <input type="hidden" name="scenario" value={scenario} />}
      <div aria-live="polite">{state.status === "error" && <p id={errorId} role="alert" className="inline-form-error">{state.message}</p>}</div>
      <label className="field" hidden={sent}><span>Email address</span><input key={state.email} name="email" type="email" autoComplete="email" maxLength={254} defaultValue={state.email} aria-invalid={state.status === "error" || undefined} aria-describedby={state.status === "error" ? errorId : undefined} required /></label>
      <FieldError name="email" messages={EMAIL_FIELD_MESSAGES} />
      {sent && <p>Nothing there? Check your spam folder. We send up to {WAITLIST_EMAIL_REQUESTS_PER_DAY} confirmation emails to an address each day.</p>}
      <div className={sent ? "waitlist-resend-actions" : "form-stack"}><Submit submitted={sent} />{sent && <button className="text-button" type="button" onClick={() => setEditing(state)}>Use another email</button>}</div>
    </FieldErrorScope></form>
  </>;
}
