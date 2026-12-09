import { cache } from "react";
import Link from "next/link";
import { WaitlistLink } from "@/components/WaitlistLink";
import { Logo } from "@/components/Logo";
import { AppIcon } from "@/components/AppIcon";
import { OpenAppLink, PublicBrowserSession, PublicExploreMenu, PublicSessionContent } from "@/components/OpenAppLink";
import { AppearanceControl } from "@/components/Appearance";
import { getCurrentSession } from "@/lib/auth";
import { browserScope } from "@/lib/browser-scope";
import { env } from "@/lib/env";

// Match /api/auth/browser-context. React cache is request-scoped, never shared between visitors.
// Only the boolean crosses the client boundary; public pages stay usable if the lookup fails.
export const getPublicSignedInBrowser = cache(async (): Promise<boolean> => {
  try {
    const session = await getCurrentSession();
    const allowed = session && (session.impersonation || !env.requireEmailVerification || session.user.emailVerifiedAt);
    return Boolean(allowed && browserScope(session));
  } catch {
    return false;
  }
});

// One header for every public page (JITM-06 §2.28): the same section links everywhere, Pricing included
// (JITM-09 §2.83). The phone Explore menu holds the same list.
const SECTION_LINKS = [{ href: "/follow-up-templates", label: "Templates" }, { href: "/faq", label: "Questions" }, { href: "/pricing", label: "Pricing" }];

// Keep public destinations available on narrow screens. `current` is the page's own path, marked for assistive technology.
export async function PublicHeader({ scenarioId, current }: { scenarioId?: string; current?: string }) {
  const signedIn = await getPublicSignedInBrowser();
  return <PublicBrowserSession initialSignedIn={signedIn}><header className="public-header">
    <Logo />
    <nav className="public-site-nav" aria-label="Public navigation">
      {SECTION_LINKS.map(link => <Link key={link.href} className="public-section-link" href={link.href} aria-current={link.href === current ? "page" : undefined}>{link.label}</Link>)}
      <AppearanceControl compact labelHidden />
      <PublicSessionContent signedIn={<Link className="button primary" href="/jumps">Open Today</Link>} signedOut={<>
        <OpenAppLink className="public-sign-in" signedIn={false} />
        <WaitlistLink className="button" scenarioId={scenarioId}><span className="public-join-full">Join the waitlist</span><span className="public-join-short" aria-hidden="true">Join</span></WaitlistLink>
      </>} />
    </nav>
    <PublicExploreMenu><summary aria-label="Explore"><AppIcon name="more" /></summary><nav aria-label="Explore the app">{SECTION_LINKS.map(link => <Link key={link.href} href={link.href} aria-current={link.href === current ? "page" : undefined}>{link.label}</Link>)}<OpenAppLink signedIn={signedIn} /><Link href="/contact">Contact support</Link><div className="public-menu-appearance"><AppearanceControl compact /></div></nav></PublicExploreMenu>
  </header></PublicBrowserSession>;
}
