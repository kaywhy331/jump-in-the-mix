"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { DEMO_BEATS, QUOTE_MIX, demoContact, demoDrafts, demoSituations } from "@/lib/demo-workspace";
import { parseDraftSource } from "@/lib/draft-segments";
import { MARKETING_SCENARIOS } from "@/lib/marketing-scenarios";
import { DemoPhoneQr } from "@/components/DemoPhoneQr";
import { ConversationArt, DemoPortrait } from "@/components/ConversationArt";
import { DEMO_MARKER, demoActionUrl, demoHandoff, demoQrPayload, isAppleMobile } from "@/lib/product-demo";

type Practice = { drafts: ReturnType<typeof demoDrafts>; beat: number; view: "edit" | "reply" | "returned" | "recorded"; done: number[] };

function TemplateText({ source }: { source: string }) {
  return parseDraftSource(source, {}).map((part, index) => part.kind === "text"
    ? part.text
    : <span className="mix-preview-token" key={index}>{part.token.slice(2, -2)}</span>);
}

function QuoteTemplate({ beat }: { beat: typeof DEMO_BEATS[number] }) {
  const template = QUOTE_MIX[beat.channel];
  return <details className="mix-preview-template" open={beat.channel === "text"}>
    <summary>
      <strong>Quote follow-up Mix</strong>
      <span>{beat.label} template</span>
    </summary>
    <div>
      {template.subject && <p><strong>Subject</strong> <TemplateText source={template.subject} /></p>}
      <p><TemplateText source={template.message} /></p>
    </div>
  </details>;
}

// Never put an unmarked example on the clipboard. The fallback selects the same marked text.
function CopyExample({ message }: { message: string }) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  const manual = useRef<HTMLTextAreaElement>(null);
  const text = `${DEMO_MARKER}\n\n${message}`;
  useEffect(() => {
    if (status === "manual") { manual.current?.focus(); manual.current?.select(); }
  }, [status]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("manual");
      manual.current?.select();
    }
  }
  return <>
    <button type="button" className="mix-preview-tool" onClick={copy} title={status === "copied" ? "Example copied" : "Copy example"} aria-label={status === "copied" ? "Example copied" : "Copy example"}><AppIcon name={status === "copied" ? "check" : "copy"} /></button>
    {status === "manual" && <label className="mix-preview-manual">Select and copy this example<textarea ref={manual} readOnly rows={4} value={text} onFocus={event => event.currentTarget.select()} /></label>}
  </>;
}

// Memory-only practice: no storage, account actions or delivery claims. Like a Beat in the app, the
// action is an ordinary anchor to the visitor's own app; a click only proves a handoff was requested,
// so the demo then asks what happened, as the app's return tray does.
export function ProductDemo({ scenarioId, heading = "Try a 3-step Mix", workspace = false, localAccess }: {
  scenarioId?: string; heading?: string; workspace?: boolean; localAccess?: ReactNode;
} = {}) {
  const choices = demoSituations(scenarioId);
  const [selected, setSelected] = useState(choices[0].id);
  const [practices, setPractices] = useState<Record<string, Practice>>({});
  const [ready, setReady] = useState(false);
  const [apple, setApple] = useState(false);
  // Computers without a built-in texting/calling app show a code to scan for those Beats instead.
  const [desktop, setDesktop] = useState(false);
  const [scanning, setScanning] = useState(false);
  const example = choices.find(item => item.id === selected) ?? choices[0];
  const key = `${scenarioId ?? "home"}~${example.id}`;
  const initial: Practice = { drafts: demoDrafts(example), beat: 0, view: "edit", done: [] };
  const practice = practices[key] ?? initial;
  const beat = DEMO_BEATS[practice.beat];
  const reply = example.mix === "quote" ? example.reply : undefined;
  const firstName = example.person.split(" ")[0];
  const contact = demoContact(example);
  const update = (patch: Partial<Practice>) => setPractices(current => ({ ...current, [key]: { ...(current[key] ?? initial), ...patch } }));
  const edit = (patch: Partial<Practice["drafts"][number]>) => update({ drafts: practice.drafts.map((value, index) => index === practice.beat ? { ...value, ...patch } : value) });
  const field = useRef<HTMLTextAreaElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const focusStep = useRef(false);
  const reviews = useRef<HTMLDivElement>(null);
  const uid = useId();
  const selection = MARKETING_SCENARIOS.some(item => item.id === scenarioId) ? key : undefined;
  const nextBeat = DEMO_BEATS.findIndex((_, index) => !practice.done.includes(index));

  const returnTimer = useRef<number | undefined>(undefined);
  // Same outcome choices as the app's return tray.
  const outcomes = beat.channel === "phone"
    ? [["Connected", true], ["Left voicemail", true], ["No answer", true], ["Did not call", false]] as const
    : [["Sent", true], ["Not sent", false]] as const;

  useEffect(() => {
    const { userAgent, platform, maxTouchPoints } = navigator;
    const mac = /Macintosh|Mac OS X/.test(userAgent) || platform === "MacIntel";
    // Apple Messages, on iPhone, iPad and Mac, reads the body after "&".
    setApple(isAppleMobile(userAgent, platform, maxTouchPoints) || mac);
    setDesktop(demoHandoff(userAgent, platform, maxTouchPoints, window.matchMedia("(hover: hover) and (pointer: fine)").matches) === "scan");
    setReady(true);
  }, []);
  useEffect(() => { if (selection) window.dispatchEvent(new CustomEvent("jitm:scenario", { detail: { scenario: selection } })); }, [selection]);
  useEffect(() => { if (focusStep.current) { stepHeading.current?.focus(); focusStep.current = false; } }, [practice.view, practice.beat, key]);
  useEffect(() => {
    const trigger = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>('[data-demo-trigger][href="#sample"]');
      if (link) {
        event.preventDefault();
        window.clearTimeout(returnTimer.current);
        const target = choices.find(item => item.id === link.dataset.demoClient) ?? example;
        const targetKey = `${scenarioId ?? "home"}~${target.id}`;
        setSelected(target.id);
        setPractices(current => {
          const saved = current[targetKey];
          return { ...current, [targetKey]: {
            ...saved, drafts: saved?.drafts ?? demoDrafts(target), done: saved?.done ?? [], beat: 0, view: "edit"
          } };
        });
        requestAnimationFrame(() => { (field.current?.disabled ? stepHeading.current : field.current)?.focus(); field.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); });
      }
    };
    document.addEventListener("click", trigger, true);
    return () => document.removeEventListener("click", trigger, true);
  }, [key]);
  useEffect(() => () => window.clearTimeout(returnTimer.current), []);
  // Each draft grows with its text, so a long email and its signature never scroll inside a fixed box (M-12).
  // Browsers with field-sizing: content do this in CSS; elsewhere the boxes are fitted here, again on resize.
  useLayoutEffect(() => {
    const panels = reviews.current;
    if (!panels || CSS.supports("field-sizing", "content")) return;
    const fit = () => panels.querySelectorAll("textarea").forEach(area => {
      area.style.height = "auto";
      area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
    });
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(panels);
    return () => observer.disconnect();
  }, [practice.drafts, key]);
  const go = (view: Practice["view"], index = practice.beat) => { window.clearTimeout(returnTimer.current); focusStep.current = true; update({ view, beat: index }); };
  // The anchor's default action hands off to the device; the outcome question follows, as in the app.
  const handOff = () => { window.clearTimeout(returnTimer.current); returnTimer.current = window.setTimeout(() => go("returned"), 900); };
  const record = () => { focusStep.current = true; update({ view: "recorded", done: [...new Set([...practice.done, practice.beat])] }); };
  // Undo changes only this demo record; it cannot recall a message or call made elsewhere.
  const undo = () => { focusStep.current = true; update({ view: "edit", done: practice.done.filter(index => index !== practice.beat) }); };

  function choose(id: string) {
    window.clearTimeout(returnTimer.current);
    focusStep.current = true;
    setSelected(id);
  }

  function nextConversation() {
    const next = choices[(choices.indexOf(example) + 1) % choices.length];
    const nextKey = `${scenarioId ?? "home"}~${next.id}`;
    setPractices(current => current[nextKey]
      ? { ...current, [nextKey]: { ...current[nextKey], beat: 0, view: "edit" } }
      : current);
    choose(next.id);
  }

  function reset() {
    window.clearTimeout(returnTimer.current);
    setPractices(current => ({ ...current, [key]: initial }));
    requestAnimationFrame(() => field.current?.focus());
  }

  const review = <section className="product-demo mix-preview" id="sample" aria-label={heading} data-marketing-scenario={selection} aria-busy={!ready}>
    {!workspace && <ConversationArt />}
    <header className="mix-preview-header">
      <div className="mix-preview-person">
        <DemoPortrait person={example.person} />
        <div><h2>{example.person}</h2><p>Fictional contact</p></div>
      </div>
      <label className="mix-preview-situation">
        <span className="sr-only">Situation</span>
        <select value={example.id} disabled={!ready} onChange={event => choose(event.target.value)}>
          {choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <AppIcon name="chevronDown" />
      </label>
      <button type="button" className="mix-preview-tool" title="Reset example. Edits also clear on refresh." aria-label="Reset example" disabled={!ready} onClick={reset}><AppIcon name="refresh" /></button>
    </header>
    <div ref={reviews} className="mix-preview-reviews">
      {DEMO_BEATS.map((beat, index) => {
        const active = practice.view === "edit" && practice.beat === index;
        const recorded = practice.done.includes(index);
        const draft = practice.drafts[index];
        const nativeUrl = ready && draft.message.trim() && (beat.channel !== "email" || draft.subject.trim()) ? demoActionUrl(beat.channel, draft.subject, draft.message, apple, contact) : null;
        const canPreview = reply && beat.channel === "text";
        const handoffStyle = canPreview ? "button" : "button primary";
        const scan = desktop && beat.channel !== "email";
        const hint = scan ? "Scan with your phone" : beat.channel === "phone" ? "Notes stay here" : "Opens in your app";
        const destination = beat.channel === "email" ? contact.email : contact.phone;
        return <div key={beat.channel} className="mix-preview-review" aria-labelledby={`${uid}-step-${index}`} aria-hidden={!active} inert={!active}>
          {example.mix === "quote" ? <QuoteTemplate key={active ? "visible" : "hidden"} beat={beat} /> : <p className="mix-preview-context">{example.context}</p>}
          <h3 className="mix-preview-beat" id={`${uid}-step-${index}`} ref={active ? stepHeading : undefined} tabIndex={-1}>
            <AppIcon name={index === 0 ? "bell" : beat.icon} />
            {index === 0 ? "Follow-up due today" : `${beat.label} ${beat.due.toLowerCase()}`}
          </h3>
          {beat.channel === "email" && <label className="field"><span>Subject</span><input value={draft.subject} maxLength={200} disabled={!active || !ready || recorded} onChange={event => edit({ subject: event.target.value })} /></label>}
          <label className="mix-preview-draft">
            <span aria-hidden="true"><AppIcon name="edit" />{beat.channel === "phone" ? "Call notes" : "Draft"} for {firstName}</span>
            <span className="sr-only">{beat.channel === "phone" ? "Call notes" : "Message"} to {example.person}</span>
            <textarea ref={active ? field : undefined} value={draft.message} onChange={event => edit({ message: event.target.value })} maxLength={1500} rows={2} disabled={!active || !ready || recorded} />
          </label>
          {recorded ? <><p>This Beat is already recorded in the demo.</p><button className="button" type="button" onClick={undo}>Undo recorded outcome</button></> : <>
            <div className="mix-preview-tools">
              {nativeUrl && scan
                ? <button className={handoffStyle} type="button" aria-haspopup="dialog" data-demo-scan={beat.channel} onClick={() => setScanning(true)}><AppIcon name="smartphone" />{beat.action}</button>
                : nativeUrl
                ? <a className={handoffStyle} href={nativeUrl} data-demo-native={beat.channel} onClick={handOff}><AppIcon name={beat.icon} />{beat.action}</a>
                : <button className={handoffStyle} type="button" disabled><AppIcon name={beat.icon} />{beat.action}</button>}
              {beat.channel !== "phone" && ready && draft.message.trim() && <CopyExample key={`${key}:${draft.message}`} message={draft.message} />}
              {canPreview && <button type="button" className="button primary" disabled={!nativeUrl} onClick={() => go("reply")}>Preview reply <AppIcon name="chevronRight" /></button>}
            </div>
            <p className="mix-preview-hint">{hint} <span>{destination}</span></p>
          </>}
          {active && scanning && nativeUrl && beat.channel !== "email" && <DemoPhoneQr channel={beat.channel} person={example.person} phone={contact.phone} code={demoQrPayload(beat.channel, draft.message, contact) ?? nativeUrl}
            onDone={() => { setScanning(false); go("returned"); }} onClose={() => setScanning(false)} />}
        </div>;
      })}
      {practice.view === "reply" && reply && <div className="mix-preview-review mix-preview-reply">
        <h3 ref={stepHeading} tabIndex={-1}>A sample reply from {firstName}</h3>
        <div className="mix-preview-history">
          <p className="speech-bubble mix-preview-outgoing">{practice.drafts[0].message}</p>
          <p className="speech-bubble mix-preview-incoming">{reply}</p>
        </div>
        <p className="mix-preview-explanation">Nothing was sent. In real life, replies stay in your own messages. Jump in the Mix doesn’t read them.</p>
        <div className="mix-preview-tools">
          <button type="button" className="button" onClick={() => go("edit")}>Back to draft</button>
          <button type="button" className="button primary" onClick={nextConversation}>Next conversation <AppIcon name="chevronRight" /></button>
        </div>
      </div>}
      {(practice.view === "returned" || practice.view === "recorded") && <div className="mix-preview-review" aria-labelledby={`${uid}-outcome`}>
        <p className="mix-preview-beat">Beat {practice.beat + 1} of 3{practice.beat > 0 && " · Upcoming"}</p>
        <h3 id={`${uid}-outcome`} ref={stepHeading} tabIndex={-1}>{practice.view === "recorded" ? "Recorded in this demo" : `How did the ${beat.channel === "phone" ? "call" : beat.label.toLowerCase()} with ${example.person.split(" ")[0]} go?`}</h3>
        {practice.view === "returned" && <>
          <p className="mix-preview-hint">Opening an app does not send it. Record what happened.</p>
          <div className="mix-preview-actions">{outcomes.map(([label, done]) => <button key={label} className={done && (label === "Sent" || label === "Connected") ? "button primary" : "button"} type="button" onClick={done ? record : () => go("edit")}>{label}</button>)}</div>
        </>}
        {practice.view === "recorded" && <>
          <p className="mix-preview-outcome" role="status"><AppIcon name="check" />{beat.label} marked {beat.channel === "phone" ? "called" : "sent"} in the demo. {beat.channel === "phone" ? "No call was placed by this demo." : "Nothing was sent by this demo."} Undo changes only this demo record; it cannot recall a message or call.</p>
          <button className="text-button" type="button" onClick={undo}>Undo recorded outcome</button>
          {nextBeat >= 0 ? <><p className="mix-preview-hint">Still on the plan: {DEMO_BEATS[nextBeat].label.toLowerCase()} {DEMO_BEATS[nextBeat].due.toLowerCase()}. You can preview it now.</p><button className="button primary mix-preview-primary" type="button" onClick={() => go("edit", nextBeat)}>Review {DEMO_BEATS[nextBeat].label.toLowerCase()} · {DEMO_BEATS[nextBeat].due.toLowerCase()}</button></> : <p>You tried all three Beats in this example.</p>}
          <Link className={nextBeat >= 0 ? "text-button" : "button primary mix-preview-primary"} href={selection ? `/waitlist?scenario=${encodeURIComponent(selection)}` : "/waitlist"}>Join the waitlist</Link>
          <p className="mix-preview-hint">Confirm your email, then wait for an invitation. Free account, no card.</p>
        </>}
      </div>}

    </div>
    <footer className="mix-preview-plan">
      <span className="sr-only">3 Beats in one reusable follow-up plan</span>
      {practice.done.includes(0) && <p className="mix-preview-complete">Today’s Beat done</p>}
      <ol className="mix-preview-rhythm" aria-label="Mix schedule">
        {DEMO_BEATS.map((item, index) => <li key={item.channel}><button type="button" disabled={!ready} aria-current={practice.beat === index ? "step" : undefined} onClick={() => go(practice.done.includes(index) ? "recorded" : "edit", index)} data-demo-beat={item.channel} data-due-day={item.day}>
          <AppIcon name={practice.done.includes(index) ? "check" : item.icon} /><strong>{item.label}</strong><span>{item.due}</span>{practice.done.includes(index) && <small>Done in demo</small>}
        </button></li>)}
      </ol>
    </footer>
    <noscript><p>This example needs JavaScript to edit and try. The Mix is text today, email tomorrow, and a call in one week. Opening a draft in your own text, email or phone app also needs JavaScript. You can still <Link href="/waitlist">join the waitlist</Link>.</p></noscript>
  </section>;

  if (!workspace) return review;
  return <section className="practice-workspace" aria-label="Fictional workspace">
    {review}
    <div className="practice-list">
      <p className="practice-label">Alex’s sample workspace · Today</p>
      <h2>One Mix, three clients</h2>
      <p>Alex sent three quotes. Switch clients to see how the same template fills in each person’s name.</p>
      <div role="group" aria-label="Fictional contacts">
        {choices.map(item => {
          const saved = practices[`home~${item.id}`];
          return <button key={item.id} type="button" disabled={!ready} aria-pressed={item.id === selected}
            onClick={() => { choose(item.id); requestAnimationFrame(() => reviews.current?.scrollIntoView({ block: "nearest" })); }}>
            <DemoPortrait person={item.person} />
            <span><strong>{item.person}</strong><span>{item.context}</span></span>
            <AppIcon name={saved?.done.includes(0) ? "check" : "chevronRight"} />
            {saved?.done.includes(0) && <span className="sr-only">Today’s Beat done</span>}
          </button>;
        })}
      </div>
      <p className="practice-reset">Edits stay with each client until you refresh.</p>
      {localAccess}
    </div>
  </section>;
}
