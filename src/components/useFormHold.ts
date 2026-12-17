"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";
import { formArrived, releaseForm } from "@/lib/form-navigation";

/** Frees the form around a data-form-hold marker once its own code runs (JITM-08 §2.24). */
export function useFormHold(marker: RefObject<HTMLElement | null>) {
  // Before anything else sees the form, so that one the app itself adds is never held.
  useLayoutEffect(() => formArrived(marker.current), [marker]);
  // After the form's own effects, such as the guard's starting point.
  useEffect(() => releaseForm(marker.current), [marker]);
}
