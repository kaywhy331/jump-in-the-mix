import type { Metadata } from "next";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";

export const metadata: Metadata = { title: "Page not found" };

export default function AppNotFound() {
  return <div className="page"><section className="recovery-page"><div className="recovery-card">
    <span className="recovery-symbol"><AppIcon name="arrowLeft" /></span>
    <h1>Page not found</h1>
    <p>This link may have changed, or the item is no longer available.</p>
    <div className="page-actions"><Link className="button primary" href="/jumps">Go to Today</Link><Link className="recovery-link" href="/help">Get help</Link></div>
  </div></section></div>;
}
