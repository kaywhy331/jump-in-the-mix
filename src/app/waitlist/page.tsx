import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { Notice } from "@/components/Notice";
import { WaitlistForm, WaitlistSteps } from "@/components/WaitlistForm";
import { getAdmissionPolicy } from "@/lib/admission";
import { verifiedErrorMessage } from "@/lib/form-errors";
import { PublicTrustLinks } from "@/components/PublicTrustLinks";

type SearchParams = { error?: string; sig?: string; submitted?: string; confirmed?: string; scenario?: string };

/** The heading names the state. It is also the document title (JITM-10 §2.22). */
const pageName = (params: SearchParams) => params.confirmed ? "You’re on the waitlist" : params.submitted ? "Check your inbox" : "Join the waitlist";
export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  return { title: pageName(await searchParams) };
}

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const { collectionPaused } = await getAdmissionPolicy();
  const error = verifiedErrorMessage(params);
  const intro = <>
    <div><h1>{pageName(params)}</h1>
    {!params.confirmed && <p>Request access with your email. Accounts are free, with no card to enter.</p>}</div>
    <WaitlistSteps done={params.confirmed ? 2 : params.submitted ? 1 : 0} />
    {error && <Notice type="error">{error}</Notice>}
    {params.submitted && <Notice>If your email needs confirmation, we’ve sent a link. Already confirmed? You’ll keep your place. Already invited? Use your invitation email. <Link className="text-link" href="/waitlist">Change email</Link>.</Notice>}
  </>;
  return <AuthCard>
    {params.confirmed ? <>{intro} <Notice>Your email is confirmed. We’ll email your invitation when space opens for you. We can’t promise a date yet.</Notice></> : collectionPaused ? <>{intro}<Notice>New waitlist requests are paused for a moment. Existing confirmation links still work. <Link className="text-link" href="/contact">Contact support</Link> for help; a reopening date is not yet available.</Notice></> : <WaitlistForm scenarioId={params.scenario} headingLevel="h1">{intro}</WaitlistForm>}
    <p>Have an invitation? Open the personal link in your email or text message. Already a member? <Link className="text-link" href="/login">Sign in</Link>.</p>
    <p><Link className="text-link" href="/waitlist/leave">Leave the waitlist or stop invitation emails</Link>.</p>
    <Link className="text-link" href="/">Back to home</Link>
    <PublicTrustLinks />
  </AuthCard>;
}
