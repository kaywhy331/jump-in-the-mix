import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getPublicSignedInBrowser } from "@/components/PublicHeader";
import { OpenAppLink, PublicBrowserSession } from "@/components/OpenAppLink";

// The footer shared by the homepage, the profession pages, the FAQ page and the template and
// feature pages. Ordinary links, so every public page is reachable without a header menu.
export async function PublicFooter() {
  const signedIn = await getPublicSignedInBrowser();
  return <PublicBrowserSession initialSignedIn={signedIn}><footer className="public-footer"><Logo /><p>A little follow-through goes a long way.</p><nav aria-label="Footer navigation"><Link href="/#how-it-works">How it works</Link><Link href="/follow-up-templates">Follow-up templates</Link><Link href="/features/follow-up-reminders">Follow-up reminders</Link><Link href="/faq">Questions</Link><Link href="/pricing">Pricing</Link><Link href="/faq#your-data">Your data</Link><OpenAppLink signedIn={signedIn} /></nav><nav className="public-trust-links" aria-label="Policies and support"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/security">Security</Link><Link href="/contact">Contact &amp; support</Link></nav></footer></PublicBrowserSession>;
}
