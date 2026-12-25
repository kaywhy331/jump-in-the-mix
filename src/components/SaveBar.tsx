"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { FormSubmitButton } from "@/components/FormSubmitButton";

/**
 * The footer of an existing form; saving and validation stay with that form. On phones Save alone stays above the
 * navigation, at full width in thumb reach, and Cancel waits as a text link at the end of the form (JITM-08 §2.23).
 */
export function SaveBar({ cancelHref, saveLabel = "Save", label = saveLabel, pendingLabel = "Saving…", disabled = false, describedBy }: {
  cancelHref: string; saveLabel?: string; label?: string; pendingLabel?: string; disabled?: boolean; describedBy?: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = bar.current?.closest("form");
    const reveal = (event: FocusEvent) => {
      const field = event.target;
      if (!(field instanceof HTMLElement) || bar.current?.contains(field) || !field.matches(":focus-visible")) return;
      const bounds = field.getBoundingClientRect();
      const obscured = [...document.querySelectorAll(".save-bar, .mobile-nav, .mobile-app-header")].some(overlay => {
        const rect = overlay.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && bounds.left < rect.right && bounds.right > rect.left && bounds.top < rect.bottom && bounds.bottom > rect.top;
      });
      if (obscured) field.scrollIntoView({ block: "center", behavior: "instant" });
    };
    form?.addEventListener("focusin", reveal);
    return () => form?.removeEventListener("focusin", reveal);
  }, []);
  return <div className="save-area">
    <div className="save-bar" ref={bar}><FormSubmitButton label={label} ariaLabel={saveLabel} pendingLabel={pendingLabel} disabled={disabled} describedBy={describedBy} /></div>
    <Link className="text-button save-cancel" href={cancelHref}>Cancel</Link>
  </div>;
}
