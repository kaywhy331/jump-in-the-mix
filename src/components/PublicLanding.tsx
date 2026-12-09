import Link from "next/link";
import { DemoNote } from "@/components/DemoNote";
import { WaitlistForm } from "@/components/WaitlistForm";
import { ProductDemo } from "@/components/ProductDemo";
import { MixesFor } from "@/components/MixesFor";
import { ProfessionMarks } from "@/components/ProfessionMarks";
import { ProductShots } from "@/components/ProductShots";
import { PublicHeader, getPublicSignedInBrowser } from "@/components/PublicHeader";
import { PublicBrowserSession, PublicSessionContent } from "@/components/OpenAppLink";
import { PublicFooter } from "@/components/PublicFooter";
import { KeepHyphens } from "@/components/KeepHyphens";
import { StructuredData } from "@/components/StructuredData";
import { PRODUCT_DEFINITION, publicStructuredData } from "@/lib/public-seo";

import type { Persona } from "@/lib/persona-mixes";
import { WaitlistLink } from "@/components/WaitlistLink";
import { INVITATIONS_PATH } from "@/lib/invitation-labels";

// One page composition keeps the homepage and profession routes in step.
export async function PublicLanding({ persona }: { persona?: Pick<Persona, "id" | "headline" | "supporting" | "demoCta" | "boundary" | "templates"> }) {
  const signedIn = await getPublicSignedInBrowser();
  return <PublicBrowserSession initialSignedIn={signedIn} key={persona?.id ?? "home"}><div className="public-page homepage">
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <PublicHeader scenarioId={persona?.id} />
    <main id="main-content" tabIndex={-1}>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title">{persona ? <KeepHyphens>{persona.headline}</KeepHyphens> : <>You meant to follow up. <em>Then work happened.</em></>}</h1>
          <p>{persona?.supporting ?? "A client follow-up app for independent professionals. Put the next check-in on a simple plan, with a message ready to make your own. You choose the timing. You review, edit, and send."}</p>
          <p className="hero-vocabulary">A Mix is a reusable follow-up plan. Each Beat is one planned text, email or call in a Mix. Today is your daily list of follow-ups and other items that need you.</p>
          <div className="hero-actions"><PublicSessionContent signedIn={<><Link className="button primary" href="/jumps">Open Today</Link><a className="button" href="#sample" data-demo-trigger>Try the demo</a></>} signedOut={<><a className="button primary" href="#sample" data-demo-trigger>{persona?.demoCta ?? "Try the demo"}</a><WaitlistLink className="button" scenarioId={persona?.id}>Join the waitlist</WaitlistLink></>} /></div>
          <DemoNote />
        </div>
        <ProductDemo scenarioId={persona?.id} />
        <MixesFor current={persona?.id} />
      </section>
      <section id="how-it-works" className="section public-workflow" aria-labelledby="how-it-works-title">
        <div>
          <div className="section-heading"><h2 id="how-it-works-title"><KeepHyphens>Put client follow-up into a rhythm.</KeepHyphens></h2><p>A Mix is a reusable follow-up plan. Each Beat is one scheduled message or call reminder, so the next step has a place in your day.</p></div>
          <ol className="relationship-steps">
            <li><span className="workflow-number">1</span><div><h3>Choose a Mix</h3><p>Start with the kind of follow-up you need: an estimate that’s out, a proposal under review, a client who isn’t ready yet.</p></div></li>
            <li><span className="workflow-number">2</span><div><h3>Set the rhythm</h3><p>Choose when each Beat belongs. Due Beats show up on your Today list, and you can turn on <Link href="/features/follow-up-reminders">reminders</Link> if you want them.</p></div></li>
            <li><span className="workflow-number">3</span><div><h3>Make it yours</h3><p>Review the draft, edit it, and send it from your own text or email app. Then record what happened.</p></div></li>
          </ol>
          <ProductShots />
        </div>
      </section>
      <section className="public-definition" aria-labelledby="own-voice-title">
          <h2 id="own-voice-title">Keep the rhythm. Keep your own voice.</h2>
          <p>A draft is a starting point, not a message you have to send. Review and edit before you send through your usual text or email app. Follow-up planning lives here; the conversation stays with you.</p>
          <p>{PRODUCT_DEFINITION}{persona?.boundary && <> {persona.boundary}</>}</p>
          <p className="public-definition-links">{persona?.templates.map(template => <Link key={template.href} href={template.href}>{template.label}</Link>)}<Link href="/follow-up-templates">Client follow-up templates</Link><Link href="/faq">Questions before you jump in</Link></p>
      </section>
      <ProfessionMarks />
      <PublicSessionContent signedIn={<section className="section"><p><Link href={INVITATIONS_PATH}>Invite people</Link> to Jump in the Mix.</p></section>} signedOut={<section id="waitlist" className="section" aria-labelledby="waitlist-title"><div className="section-heading"><h2 id="waitlist-title" className="speech-bubble speech-bubble--brand"><KeepHyphens>Ready to put one follow-up in the mix?</KeepHyphens></h2><p>Join the waitlist and we’ll email you an invitation as space opens. We invite people in small groups, so we can’t promise a date. A member can also invite you directly. Accounts are free, with no card to enter. Until then, try a three-Beat Mix with a fictional contact: text today, email tomorrow, and a call in one week.</p></div><WaitlistForm scenarioId={persona?.id} /></section>} />
    </main>
    <PublicFooter />
    {!persona && <StructuredData data={publicStructuredData()} />}
  </div></PublicBrowserSession>;
}
