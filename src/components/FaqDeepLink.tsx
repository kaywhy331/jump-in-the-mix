"use client";

import { useEffect } from "react";

function linkedAnswer(hash: string): HTMLDetailsElement | null {
  let id: string;
  try { id = decodeURIComponent(hash.slice(1)); } catch { return null; }
  const target = id ? document.getElementById(id) : null;
  return target instanceof HTMLDetailsElement && target.closest(".public-faq") ? target : null;
}

/** Adds fragment navigation to the server-rendered FAQ's native disclosures. */
export function FaqDeepLink() {
  useEffect(() => {
    let frame = 0;
    const reveal = (target: HTMLDetailsElement | null) => {
      cancelAnimationFrame(frame);
      if (!target) return;
      target.open = true;
      // Let native hash/history navigation and the opened disclosure settle
      // before placing scroll and focus, without waiting for URL completion.
      frame = requestAnimationFrame(() => {
        if (!target.isConnected) return;
        const summary = target.querySelector("summary");
        // Keep the focus target clear of viewport edges, including fractional
        // mobile scroll positions and answers taller than the viewport.
        (summary ?? target).scrollIntoView({ block: "center", behavior: "instant" });
        summary?.focus({ preventScroll: true });
      });
    };
    const revealCurrent = () => reveal(linkedAnswer(window.location.hash));
    const follow = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.download || (link.target && link.target !== "_self")) return;
      if (link.origin !== location.origin || link.pathname !== location.pathname || link.search !== location.search) return;
      const target = linkedAnswer(link.hash);
      if (!target) return;
      // Prevent Next Link from re-appending #hash on same-document clicks; manage single-fragment history directly.
      event.preventDefault();
      if (window.location.hash !== link.hash) {
        window.history.pushState(null, "", `${link.pathname}${link.search}${link.hash}`);
      }
      reveal(target);
    };
    revealCurrent();
    window.addEventListener("hashchange", revealCurrent);
    window.addEventListener("popstate", revealCurrent);
    document.addEventListener("click", follow, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", revealCurrent);
      window.removeEventListener("popstate", revealCurrent);
      document.removeEventListener("click", follow, true);
    };
  }, []);
  return null;
}
