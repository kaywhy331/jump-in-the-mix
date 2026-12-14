"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { MARKETING_SCENARIOS } from "@/lib/marketing-scenarios";

type Placement = "header" | "hero" | "sample" | "workflow" | "closing" | "footer" | "registration";
type PublicEvent = {
  name: "homepage_view" | "sample_engaged" | "handoff_requested" | "qr_requested" | "signup_start" | "registration_view" | "signup_submit";
  placement?: Placement;
  channel?: "text" | "email" | "phone";
};

// A collector can subscribe before hydration. No provider, network request,
// identifier, cookie, draft text, or form value is introduced by this adapter.
export function PublicConversionEvents() {
  const pathname = usePathname();
  useEffect(() => {
    const profession = MARKETING_SCENARIOS.find(item => pathname === `/for/${item.slug}`)?.slug;
    if (pathname !== "/" && pathname !== "/register" && !profession) return;
    if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return;
    let engaged = false;
    const emit = (event: PublicEvent) => window.dispatchEvent(new CustomEvent("jitm:conversion", {
      detail: { ...event, version: "relationships-v1", ...(profession ? { route: profession } : {}), viewport: matchMedia("(max-width: 760px)").matches ? "compact" : "wide" }
    }));
    emit({ name: pathname === "/register" ? "registration_view" : "homepage_view" });
    const engage = () => { if (!engaged) { engaged = true; emit({ name: "sample_engaged", placement: "sample" }); } };
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest(".product-demo") && target.closest("button, a, input, summary, select, textarea")) engage();
      const scan = target.closest<HTMLButtonElement>(".product-demo button[data-demo-scan]")?.dataset.demoScan;
      if (scan === "text" || scan === "phone") emit({ name: "qr_requested", placement: "sample", channel: scan });
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (!link) return;
      const channel = link.dataset.demoNative;
      if (link.closest(".product-demo") && (
        (channel === "text" && link.protocol === "sms:") ||
        (channel === "email" && link.protocol === "mailto:") ||
        (channel === "phone" && link.protocol === "tel:")
      )) emit({ name: "handoff_requested", placement: "sample", channel });
      // Scenario links have a query. Compare the destination only and never emit its parameters.
      if (link.origin === window.location.origin && (link.pathname === "/register" || link.pathname === "/waitlist")) {
        const placements: [string, Placement][] = [[".public-header", "header"], [".hero-actions", "hero"], [".product-demo", "sample"], [".today-preview", "workflow"], [".public-control", "closing"], [".public-footer", "footer"]];
        const placement = placements.find(([selector]) => link.closest(selector))?.[1];
        emit({ name: "signup_start", ...(placement ? { placement } : {}) });
      }
    };
    const input = (event: Event) => { if (event.target instanceof Element && event.target.closest(".product-demo")) engage(); };
    const submit = (event: SubmitEvent) => {
      if (pathname === "/register" && event.target instanceof HTMLFormElement && event.target.matches("form.registration-form")) emit({ name: "signup_submit", placement: "registration" });
    };
    document.addEventListener("click", click, true);
    document.addEventListener("input", input, true);
    document.addEventListener("submit", submit, true);
    return () => {
      document.removeEventListener("click", click, true);
      document.removeEventListener("input", input, true);
      document.removeEventListener("submit", submit, true);
    };
  }, [pathname]);
  return null;
}
