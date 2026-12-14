"use client";
import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AppIcon } from "@/components/AppIcon";

/**
 * The Mix library's panes. On a phone the list comes first, with only the collection tabs above it; the pane row shows once
 * a Mix is open, led by the way back to the list. On a page that has a `back` control to My Mixes (JITM-BACK-03) that control
 * leads the row instead, and the page's own list is the button beside it; the page shows the same control at the top of its
 * directory, and only one of the two is ever shown.
 */
export function MixLibraryShell({ children, selectedMixId, explicitSelection, back }: { children: ReactNode; selectedMixId?: string; explicitSelection: boolean; back?: ReactNode }) {
  const [pane, setPane] = useState<"library" | "beats" | "details">(explicitSelection ? "beats" : "library");
  useEffect(() => { setPane(explicitSelection ? "beats" : "library"); }, [selectedMixId, explicitSelection]);
  return <div className="mix-library-shell" data-mobile-pane={pane} onClick={event => { const target = event.target as Element; if (target.closest("a.mix-library-item")) setPane("beats"); else if (target.closest("[data-open-pane=details]")) flushSync(() => setPane("details")); }}>
    <nav className="mix-phone-panes" aria-label="Mix workspace panels">
      {/* The directory and its title are hidden precisely when the phone pane controls are shown. */}
      <h1 className="sr-only">Mixes</h1>
      {back}
      <button className={back ? undefined : "mix-pane-back"} type="button" aria-pressed={pane === "library"} onClick={() => setPane("library")}><AppIcon name={back ? "mixes" : "arrowLeft"} />{back ? "List" : "Mixes"}</button>
      <button type="button" aria-pressed={pane === "beats"} disabled={!selectedMixId} onClick={() => setPane("beats")}><AppIcon name="message" />Beats</button>
      <button type="button" aria-pressed={pane === "details"} disabled={!selectedMixId} onClick={() => setPane("details")}><AppIcon name="people" />Details</button>
    </nav>{children}
  </div>;
}
