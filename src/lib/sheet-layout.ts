export const DOCKED_REVIEW_MEDIA = "(min-width: 768px) and (height > 480px)";

export function isDockedReview(dialog: HTMLDialogElement) {
  return dialog.classList.contains("follow-up-review-sheet") && window.matchMedia(DOCKED_REVIEW_MEDIA).matches;
}

/** Retain each editor while allowing only one desktop review to occupy the pane. */
export function openSheet(dialog: HTMLDialogElement, preserveFocus = false) {
  if (dialog.open) return;
  if (isDockedReview(dialog)) {
    const focused = document.activeElement;
    const scroll = { left: window.scrollX, top: window.scrollY };
    document.querySelectorAll<HTMLDialogElement>(".follow-up-review-sheet[open]").forEach(other => {
      if (other !== dialog) other.close();
    });
    dialog.show();
    if (preserveFocus) {
      if (focused instanceof HTMLElement && focused !== document.body) focused.focus({ preventScroll: true });
      else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.scrollTo({ ...scroll, behavior: "instant" });
    }
  } else dialog.showModal();
}

/** Open a sheet again in place, with its nested pickers and its focus: for a new layout, or after the page moved it. */
export function reopenSheet(dialog: HTMLDialogElement) {
  const focused = document.activeElement;
  // Reopening the parent puts it above its children in the native top layer.
  // Rebuild the modal stack from the outside in so a nested picker stays usable.
  const nested = Array.from(dialog.querySelectorAll<HTMLDialogElement>("dialog[open]"));
  for (const child of [...nested].reverse()) child.close();
  dialog.close();
  openSheet(dialog);
  for (const child of nested) child.showModal();
  if (focused instanceof HTMLElement && dialog.contains(focused)) focused.focus({ preventScroll: true });
}

/** Moving an open dialog to another place in the page drops it out of the browser's top layer, so the list shows through it. */
export function lostTopLayer(dialog: HTMLDialogElement) {
  return dialog.open && !dialog.matches(":modal") && !isDockedReview(dialog);
}
