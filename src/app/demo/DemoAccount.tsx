"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { DemoPortrait } from "@/components/ConversationArt";
import { DemoTemplateText } from "@/components/DemoTemplateText";
import { Logo } from "@/components/Logo";
import { DEMO_BEATS, HOME_DEMO_SITUATIONS, QUOTE_MIX, demoContact, demoDrafts } from "@/lib/demo-workspace";
import styles from "./demo.module.css";

// Only the visitor’s view changes. All data comes from the fictional homepage examples.
const sections = [
  { label: "Today", icon: "home" },
  { label: "Contacts", icon: "contacts" },
  { label: "Mixes", icon: "mixes" }
] as const;
type Section = typeof sections[number]["label"];

export function DemoAccount() {
  const [section, setSection] = useState<Section>("Today");
  const [person, setPerson] = useState(HOME_DEMO_SITUATIONS[0]);
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const detail = useRef<HTMLHeadingElement>(null);
  const beat = DEMO_BEATS[step];
  const draft = demoDrafts(person)[step];
  const template = QUOTE_MIX[beat.channel];
  const contact = demoContact(person);
  const mixes = section === "Mixes";
  const today = section === "Today";

  function showSection(next: Section) {
    setSection(next);
    if (next === "Today") setStep(0);
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }

  function showDetails() {
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView({ block: window.matchMedia("(width < 768px)").matches ? "start" : "nearest", behavior: "instant" });
    });
  }

  return <div className={styles.account}>
    <a className="public-skip-link" href="#demo-content">Skip to content</a>
    <header className={styles.header}>
      <Logo />
      <div className={styles.identity}>
        <strong>Alex’s demo account</strong>
        <span><AppIcon name="eye" />View only</span>
      </div>
      <Link href="/" className="button" prefetch={false}>Exit demo <AppIcon name="close" /></Link>
    </header>

    <nav className={styles.nav} aria-label="Demo account">
      {sections.map(item => <button key={item.label} type="button" aria-current={item.label === section ? "page" : undefined}
        onClick={() => showSection(item.label)}>
        <AppIcon name={item.icon} />{item.label}
      </button>)}
    </nav>

    <main id="demo-content" tabIndex={-1} className={styles.content}>
      <div className={styles.list}>
        <h1 ref={heading} tabIndex={-1}>{section}</h1>
        <p>{mixes ? "Quote follow-up" : `${HOME_DEMO_SITUATIONS.length} ${today ? "follow-ups due today" : "fictional clients"}`}</p>
        <div role="group" aria-label={mixes ? "Quote follow-up Beats" : "Clients"}>
          {mixes ? DEMO_BEATS.map((item, index) =>
            <button key={item.channel} type="button" aria-pressed={step === index} onClick={() => { setStep(index); showDetails(); }}>
              <span className={styles.channel}><AppIcon name={item.icon} /></span>
              <span><strong>{item.label}</strong><small>Beat {index + 1} · {item.due}</small></span>
              <AppIcon name="chevronRight" />
            </button>
          ) : HOME_DEMO_SITUATIONS.map(item =>
            <button key={item.id} type="button" aria-pressed={item.id === person.id} onClick={() => { setPerson(item); showDetails(); }}>
              <DemoPortrait person={item.person} />
              <span><strong>{item.person}</strong><small>{item.label}</small></span>
              <AppIcon name={today ? "message" : "chevronRight"} />
            </button>
          )}
        </div>
      </div>
      <section className={styles.detail} aria-labelledby="demo-detail">
        <div className={styles.title}>
          {mixes ? <span className={styles.channel}><AppIcon name="mixes" /></span> : <DemoPortrait person={person.person} />}
          <div>
            <h2 id="demo-detail" ref={detail} tabIndex={-1}>{mixes ? "Quote follow-up" : person.person}</h2>
            <p>{mixes ? "One Mix for all three clients" : "Fictional client"}</p>
          </div>
        </div>
        {section === "Contacts" ? <>
          <dl className={styles.contact}>
            <dt>Phone</dt><dd>{contact.phone}</dd>
            <dt>Email</dt><dd>{contact.email}</dd>
            <dt>Mix</dt><dd>Quote follow-up</dd>
          </dl>
          <h3>Last note</h3>
          <p className={styles.note}>{person.context}</p>
          <button className="button primary" type="button" onClick={() => showSection("Today")}>View today’s draft <AppIcon name="chevronRight" /></button>
        </> : <>
          {today && <>
            <h3>Quote follow-up</h3>
            <ol className={styles.timeline} aria-label="Mix schedule">
              {DEMO_BEATS.map((item, index) => <li key={item.channel} aria-current={index === 0 ? "step" : undefined}>
                <strong>{item.label}</strong><span>{item.due}</span>
              </li>)}
            </ol>
          </>}
          {mixes && <>
            <h3>{beat.label} template</h3>
            <div className={styles.template}>
              {template.subject && <p><strong>Subject </strong><DemoTemplateText source={template.subject} /></p>}
              <p><DemoTemplateText source={template.message} /></p>
            </div>
            <div className={styles.people} role="group" aria-label="Preview for">
              {HOME_DEMO_SITUATIONS.map(item => <button type="button" key={item.id} aria-pressed={item.id === person.id}
                onClick={() => setPerson(item)}><DemoPortrait person={item.person} />{item.person.split(" ")[0]}</button>)}
            </div>
          </>}
          <div aria-live="polite" aria-atomic="true">
            <h3>{beat.channel === "phone" ? "Call notes" : beat.label + " draft"} for {person.person.split(" ")[0]}</h3>
            <div className={`speech-bubble speech-bubble--soft ${styles.draft}`}>
              {draft.subject && <p><strong>Subject </strong>{draft.subject}</p>}
              <p>{draft.message}</p>
            </div>
          </div>
          {today && <button type="button" className="button primary" onClick={() => showSection("Mixes")}>
            <AppIcon name="mixes" />See how this Mix works
          </button>}
        </>}
        <p className={styles.hint}>This demo uses fictional contacts. Editing, sending and calling are turned off.</p>
      </section>
    </main>
  </div>;
}
