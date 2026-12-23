import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { DemoNote } from "@/components/DemoNote";
import { WaitlistForm } from "@/components/WaitlistForm";
import { ProductDemo } from "@/components/ProductDemo";
import { FollowUpStory } from "@/components/FollowUpStory";
import { demoLoginAction } from "@/lib/auth-actions";
import { MixesFor } from "@/components/MixesFor";
import { ProfessionMarks } from "@/components/ProfessionMarks";
import { ProductShots } from "@/components/ProductShots";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { KeepHyphens } from "@/components/KeepHyphens";
import { StructuredData } from "@/components/StructuredData";
import { PRODUCT_DEFINITION, publicStructuredData } from "@/lib/public-seo";

import type { Persona } from "@/lib/persona-mixes";
import { WaitlistLink } from "@/components/WaitlistLink";

// One page composition keeps the homepage and profession routes in step.
export function PublicLanding({ persona }: { persona?: Pick<Persona, "id" | "headline" | "supporting" | "demoCta" | "boundary" | "templates"> }) {
  const localDemo = process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "true"
    && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.APP_URL ?? "");
  return <div className="public-page homepage" key={persona?.id ?? "home"}>
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <PublicHeader scenarioId={persona?.id} />
    <main id="main-content" tabIndex={-1}>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">{persona ? <KeepHyphens>{persona.headline}</KeepHyphens> : <>You meant to <br />follow up. <em>Then <br />work <span className="hero-underline">happened.<svg aria-hidden="true" viewBox="0 0 323 22" preserveAspectRatio="none"><path d="M4 17Q103 -6 314 7Q333 11 309 13Q133 6 8 22Q0 22 4 17Z" /></svg></span></em></>}</h1>
          <p>{persona?.supporting ?? "A client follow-up app for independent professionals. See who’s due for a check-in, make the draft your own, and send it yourself."}</p>
          <div className="hero-actions">
            <a className="button primary" href="#sample" data-demo-trigger><AppIcon name="play" />{persona?.demoCta ?? "Try the demo"}</a>
            <WaitlistLink className="hero-waitlist" scenarioId={persona?.id}>Join the waitlist <AppIcon name="arrowUp" /></WaitlistLink>
          </div>
          <DemoNote showIcon />
          <p className="hero-vocabulary">A <strong>Mix</strong> is a reusable follow-up plan. Each <strong>Beat</strong> is one text, email or call. <strong>Today</strong> lists what’s due.</p>
        </div>
        {persona ? <ProductDemo scenarioId={persona.id} /> : <FollowUpStory localAccess={localDemo && <form action={demoLoginAction} className="story-local">
          <button type="submit" className="text-link">Explore the full app with sample data <AppIcon name="chevronRight" /></button>
        </form>} />}
        <MixesFor current={persona?.id} />
      </section>
      {!persona && <ProductDemo workspace localAccess={localDemo ? <form action={demoLoginAction} className="practice-local">
        <button className="button" type="submit">Open the sample app <AppIcon name="external" /></button>
        <p>Local preview only. Changes in this account stay on this computer.</p>
      </form> : null} />}
      <section id="how-it-works" className="section public-workflow" aria-labelledby="how-it-works-title">
        <div>
          <div className="section-heading"><p className="workflow-intro">How it works</p><h2 id="how-it-works-title"><KeepHyphens>Put client follow-up into a rhythm.</KeepHyphens></h2></div>
          <ol className="relationship-steps">
            <li><span className="workflow-number">1</span><div><h3>Choose a Mix</h3><p>Pick a follow-up plan for a quote you sent, a proposal under review or a client who asked for more time.</p></div></li>
            <li><span className="workflow-number">2</span><div><h3>Set the rhythm</h3><p>Choose when each Beat belongs. Due Beats show up on your Today list, and you can turn on <Link href="/features/follow-up-reminders">reminders</Link> if you want them.</p></div></li>
            <li><span className="workflow-number">3</span><div><h3>Make it yours</h3><p>Review the draft, edit it, and send it from your own text or email app. Then record what happened.</p></div></li>
          </ol>
          <ProductShots />
        </div>
      </section>
      <section className="public-definition" aria-labelledby="own-voice-title">
          <h2 id="own-voice-title">Keep the rhythm. Keep your own voice.</h2>
          <p>{PRODUCT_DEFINITION}</p>
          {persona?.boundary && <p>{persona.boundary}</p>}
          <p className="public-definition-links">{persona?.templates.map(template => <Link key={template.href} href={template.href}>{template.label}</Link>)}<Link href="/follow-up-templates">Client follow-up templates</Link><Link href="/faq">Questions before you jump in</Link></p>
      </section>
      <ProfessionMarks />
      <section id="waitlist" className="section" aria-labelledby="waitlist-title"><div className="section-heading"><h2 id="waitlist-title" className="speech-bubble speech-bubble--brand"><KeepHyphens>Ready to put one follow-up in the mix?</KeepHyphens></h2><p>Join the waitlist and we’ll email you an invitation as space opens. We invite people in small groups, so we can’t promise a date. A member can also invite you directly. Accounts are free, with no card to enter. Until then, try a three-Beat Mix with a fictional contact: text today, email tomorrow, and a call in one week.</p></div><WaitlistForm scenarioId={persona?.id} /></section>
    </main>
    <PublicFooter />
    {!persona && <StructuredData data={publicStructuredData()} />}
  </div>;
}
