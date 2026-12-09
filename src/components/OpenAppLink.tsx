"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Start with the request's verified session so hydration keeps the first paint's actions.
 * Recheck with the app's own boundary; a failed/offline check retains that initial answer.
 */
export function useSignedInBrowser(initialSignedIn = false): boolean {
  const [signedIn, setSignedIn] = useState(initialSignedIn);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/browser-context", { cache: "no-store", credentials: "same-origin", signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Browser context unavailable");
        return response.json() as Promise<unknown>;
      })
      .then(result => setSignedIn(Boolean(result && typeof result === "object" && "scope" in result && typeof result.scope === "string")))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return signedIn;
}

const SignedInBrowserContext = createContext<boolean | undefined>(undefined);

// Nested public regions share one request and answer, without browser storage or a shared cache.
export function PublicBrowserSession({ initialSignedIn, children }: { initialSignedIn: boolean; children: ReactNode }) {
  const parent = useContext(SignedInBrowserContext);
  return parent === undefined ? <PublicBrowserSessionState key={String(initialSignedIn)} initialSignedIn={initialSignedIn}>{children}</PublicBrowserSessionState> : children;
}

function PublicBrowserSessionState({ initialSignedIn, children }: { initialSignedIn: boolean; children: ReactNode }) {
  const signedIn = useSignedInBrowser(initialSignedIn);
  return <SignedInBrowserContext.Provider value={signedIn}>{children}</SignedInBrowserContext.Provider>;
}

export function PublicSessionContent({ signedIn, signedOut }: { signedIn: ReactNode; signedOut: ReactNode }) {
  return useContext(SignedInBrowserContext) ? signedIn : signedOut;
}

// Keep the shared header's native disclosure behavior at the client boundary.
export function PublicExploreMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => { if (event.target instanceof Node && !menu.current?.contains(event.target) && menu.current) menu.current.open = false; };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return <details ref={menu} className="public-mobile-menu" onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }} onClick={event => { if (event.target instanceof Element && event.target.closest("a")) event.currentTarget.open = false; }}>{children}</details>;
}

/** "Open Today" for a signed-in visitor on a public page, "Sign in" for everyone else. */
export function OpenAppLink({ signedIn, className }: { signedIn: boolean; className?: string }) {
  signedIn = useContext(SignedInBrowserContext) ?? signedIn;
  return signedIn ? <Link className={className} href="/jumps">Open Today</Link> : <Link className={className} href="/login">Sign in</Link>;
}
