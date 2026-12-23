import type { Metadata } from "next";
import Link from "next/link";
import { FaqDeepLink } from "@/components/FaqDeepLink";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { publicPageMetadata } from "@/lib/public-seo";
import { formatDollars, planById } from "@/lib/plans";

export const metadata: Metadata = publicPageMetadata({
  path: "/faq",
  title: "Client follow-up questions",
  description: "How Mixes, sending, replies, your data, cost and invitations work in Jump in the Mix. You review every follow-up and stay in control of the conversation."
});

// The questions that used to close the homepage, on a page of their own with the same shell.
// Each answer states what the product does today; nothing here describes reply reading or
// automatic sending as the default.
export default function FaqPage() {
  return <div className="public-page">
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <PublicHeader current="/faq" />
    <main id="main-content" tabIndex={-1}>
      <section className="section public-questions standalone" id="questions" aria-labelledby="questions-title">
        <div className="section-heading"><h1 id="questions-title" className="public-title">A little clarity before you start.</h1><p>How Mixes, sending, replies, your data, cost and invitations work. You stay in control of the conversation.</p></div>
        <FaqDeepLink />
        <div className="public-faq">
          <section id="demo" aria-labelledby="demo-title">
            <h2 id="demo-title">What happens when I try the demo?</h2>
            <p>In <Link href="/demo">Alex’s demo account</Link>, try Today, Contacts and Mixes with fictional clients. Edit a draft, mark a follow-up done or move it to tomorrow. Nothing is sent, and refreshing clears your changes.</p>
            <p><Link href="/#sample">Practice with a fictional contact.</Link> The demo sends nothing itself. If you choose to open the draft in your own text, email or phone app, the recipient is a non-working example and you decide whether to send or call. Free accounts, no card; access is by invitation from a member, or from the waitlist as space opens.</p>
          </section>
          <details id="what-is-a-mix"><summary>What is a Mix?</summary><p>A Mix is a reusable follow-up plan for one kind of conversation, such as an estimate that’s out for a decision. Each Beat inside it is one scheduled message or call step. You choose the Mix, set the timing, and make each message your own.</p></details>
          <details><summary>Will Jump in the Mix be sending messages for me?</summary><p>You review your follow-ups and send them through your own messaging app. Automatic sending is off during the beta. Personal invitations appear in Today for you to review and send through your own text or email app.</p></details>
          <details id="replies"><summary>Does it know when someone replies?</summary><p>No. Jump in the Mix doesn’t read your messages or watch for replies. You decide whether a response changes the plan and whether another message is appropriate, and you record whether each Beat was sent, not sent, or skipped.</p></details>
          <details id="phone-number"><summary>Do I need a new phone number?</summary><p>No. A text follow-up opens in your phone’s own messaging app with the draft ready, so it comes from the number you already use. On a computer, copy the draft into whichever app you use.</p></details>
          <details id="your-data"><summary>How can I control my data?</summary><p>Keep contact details, notes, and follow-up history together. In Settings, open Data &amp; privacy to export your data or delete your account. Private notes stay out of text messages and emails.</p></details>
          <details id="cost"><summary>Does it cost anything to join?</summary><p>Not during the beta. Joining the waitlist and creating your account are free, and no card is required. Paid plans haven’t started yet. When they do, the plans are Free ({formatDollars(planById("FREE").monthlyCents)}), Plus ({formatDollars(planById("PLUS").monthlyCents)} a month) and Pro ({formatDollars(planById("PRO").monthlyCents)} a month), and you’re charged only if you choose a paid plan. <Link href="/pricing">See the plans</Link>.</p></details>
          <details><summary>How do invitations work?</summary><p>Accounts are by invitation. A member can invite you: each member has three personal invitations to share by text or email. Or join the waitlist: we email invitations from it in small groups as space opens, so we can’t promise a date. Either way, your invitation is a personal link that creates one free account.</p></details>
        </div>
      </section>
    </main>
    <PublicFooter />
  </div>;
}
