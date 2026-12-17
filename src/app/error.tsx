"use client";

import Link from "next/link";

export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <>
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <main id="main-content" tabIndex={-1} className="recovery-page"><div className="recovery-card">
      <h1>We couldn’t open this page.</h1>
      <p>Try loading it again. If the problem continues, we’re here to help.</p>
      <div className="page-actions"><button className="button primary" type="button" onClick={retry}>Try again</button><Link className="recovery-link" href="/contact">Get help</Link></div>
    </div></main>
  </>;
}
