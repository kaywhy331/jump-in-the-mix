"use client";

import type { ReactNode } from "react";

/** A folded part of a form with required fields. It opens when one is missing, so the browser can point to it. */
export function RequiredDetails({ summary, open = false, children }: { summary: string; open?: boolean; children: ReactNode }) {
  return <details open={open} onInvalidCapture={event => { event.currentTarget.open = true; }}><summary>{summary}</summary>{children}</details>;
}
