/**
 * Marks the element the app shell focused after a page change (RouteHeadingFocus). A visually hidden H1 keeps its hidden
 * layout while it holds that focus (base.css), so the move changes nothing the page shows.
 */
export const ROUTE_FOCUS_ATTRIBUTE = "data-route-focus";

/** Keep keyboard focus clear of the app's persistent navigation and save bars. */
export function revealObscuredFocus(control: EventTarget | null) {
  if (!(control instanceof HTMLElement) || !control.matches(":focus-visible")) return;
  const bounds = control.getBoundingClientRect();
  const modal = control.closest("dialog:modal");
  const obscured = Array.from(document.querySelectorAll<HTMLElement>(".sticky-form-actions, .calendar-save-actions, .mobile-nav, .mobile-app-header")).some(overlay => {
    if (overlay.contains(control) || !overlay.checkVisibility() || overlay.closest("dialog:modal") !== modal) return false;
    const position = getComputedStyle(overlay).position;
    if (position !== "fixed" && position !== "sticky") return false;
    const rect = overlay.getBoundingClientRect();
    return bounds.left < rect.right && bounds.right > rect.left && bounds.top < rect.bottom && bounds.bottom > rect.top;
  });
  // Absolutely positioned review actions can be brought to the viewport edge
  // by native Tab scrolling, with the control visible but its 6px ring clipped.
  const review = control.closest(".follow-up-review-sheet");
  const clippedReviewRing = review && (bounds.top < 6 || bounds.bottom > window.innerHeight - 6);
  if (obscured || clippedReviewRing) control.scrollIntoView({ block: "center", behavior: "instant" });
}
