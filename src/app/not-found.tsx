import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { getCurrentSession } from "@/lib/auth";

// The page part of the title matches the H1 (JITM-10 §2.22).
export const metadata: Metadata = { title: "Page not found" };

export default async function NotFound() {
  const signedIn = Boolean(await getCurrentSession().catch(() => null));
  return <>
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <main id="main-content" tabIndex={-1} className="recovery-page"><div className="recovery-card">
      <span className="recovery-symbol"><AppIcon name="arrowLeft" /></span>
      <h1>Page not found</h1>
      <p>This link may have changed, or the item is no longer available.</p>
      <div className="page-actions"><Link className="button primary" href={signedIn ? "/jumps" : "/"}>{signedIn ? "Go to Today" : "Go to home"}</Link><Link className="recovery-link" href={signedIn ? "/help" : "/contact"}>Contact support</Link></div>
    </div></main>
  </>;
}
