"use client";

import type { ReactNode } from "react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { DOCKED_REVIEW_MEDIA, openSheet } from "@/lib/sheet-layout";
import { useSheetDismiss } from "@/lib/gestures/useSwipe";

export function Sheet({
  trigger,
  title,
  accessibleTitle,
  description,
  leading,
  headerActions,
  children,
  className = "",
  initiallyOpen = false,
  desktopInitiallyOpen = false
}: {
  trigger: ReactNode;
  title: string;
  accessibleTitle?: string;
  description?: string;
  leading?: ReactNode;
  headerActions?: ReactNode;
  children: ReactNode;
  className?: string;
  initiallyOpen?: boolean;
  desktopInitiallyOpen?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [mounted, setMounted] = useState(initiallyOpen);
  const requestedOpen = useRef(initiallyOpen);
  const openedOnce = useRef(false);
  const docked = className.includes("follow-up-review-sheet");
  const hasHeaderActions = Boolean(headerActions);
  const wide = () => docked && window.matchMedia(DOCKED_REVIEW_MEDIA).matches;
  const show = (preserveFocus = false) => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    openSheet(dialog, preserveFocus);
    if (preserveFocus) return;
    // The native dialog lands on its first control, the Close button. Announce the title instead, so
    // what the sheet is for comes before how to leave it. The review's message field is not focused:
    // on a phone that would raise the keyboard over the message and the send buttons.
    titleRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    // The first follow-up's review opens docked on wide screens, unless another review is already there: one remounted by
    // Undo leaves the review Today opened in place.
    if (desktopInitiallyOpen && wide() && !document.querySelector(".follow-up-review-sheet[open]")) setMounted(true);
    if (!docked) return;
    const media = window.matchMedia(DOCKED_REVIEW_MEDIA);
    const adapt = () => {
      const dialog = dialogRef.current;
      if (!dialog?.open) return;
      // The same editor stays mounted when rotating/resizing, retaining its draft.
      const focused = document.activeElement;
      // Reopening the parent puts it above its children in the native top layer.
      // Rebuild the modal stack from the outside in so a nested picker stays usable.
      const nested = Array.from(dialog.querySelectorAll<HTMLDialogElement>("dialog:modal"));
      for (const child of [...nested].reverse()) child.close();
      dialog.close();
      openSheet(dialog);
      for (const child of nested) child.showModal();
      if (focused instanceof HTMLElement && dialog.contains(focused)) focused.focus({ preventScroll: true });
    };
    media.addEventListener("change", adapt);
    return () => media.removeEventListener("change", adapt);
  }, [desktopInitiallyOpen, docked]);

  useEffect(() => {
    if (initiallyOpen) {
      setMounted(true);
      show();
    }
  }, [initiallyOpen]);
  useLayoutEffect(() => {
    // Suspense replays layout effects when revealing retained content. Keeping
    // an editor mounted preserves its draft; it must not reopen a closed sheet.
    if (mounted && !openedOnce.current) {
      openedOnce.current = true;
      // Docking the first follow-up's review was decided after mounting, while the pane was free. A review the owner
      // opened since then keeps the pane: this one stays closed rather than close theirs.
      if (!requestedOpen.current && docked && document.querySelector(".follow-up-review-sheet[open]")) return;
      show(!requestedOpen.current);
    }
  }, [mounted]);

  useLayoutEffect(() => {
    if (!mounted || !docked || !hasHeaderActions) return;
    const dialog = dialogRef.current;
    const panel = dialog?.querySelector<HTMLElement>(":scope > .sheet-panel");
    const header = panel?.querySelector<HTMLElement>(":scope > .sheet-header");
    const body = panel?.querySelector<HTMLElement>(":scope > .sheet-body");
    if (!dialog || !panel || !header || !body) return;
    const measure = () => {
      const field = body.querySelector<HTMLElement>(".speech-bubble--compose");
      // Keep the actions in view while they fit. Enlarged text can make the
      // header and message taller than the sheet; then the header must scroll
      // away too, leaving room for the field's 6px focus ring and 8px clearance.
      const flows = dialog.open && header.getBoundingClientRect().height + (field?.getBoundingClientRect().height ?? 0) + 28 > panel.clientHeight;
      panel.toggleAttribute("data-review-header-flows", flows);
    };
    const observer = new ResizeObserver(measure);
    for (const element of [panel, header, body]) observer.observe(element);
    measure();
    return () => { observer.disconnect(); panel.removeAttribute("data-review-header-flows"); };
  }, [mounted, docked, hasHeaderActions]);

  const open = () => {
    requestedOpen.current = true;
    if (!mounted) { setMounted(true); return; }
    show();
  };
  const close = () => dialogRef.current?.close();
  // On a phone, dragging the handle or header down does what Close does.
  useSheetDismiss(dialogRef, close);
  const restoreTriggerFocus = () => {
    if (dialogRef.current?.open || (docked && document.querySelector(".follow-up-review-sheet[open]"))) return;
    triggerRef.current?.querySelector<HTMLElement>("button, a, [tabindex]")?.focus();
  };

  return (
    <>
      <span ref={triggerRef} className="sheet-trigger" onClick={open}>{trigger}</span>
      {/* A list can contain hundreds of closed sheets. Mount on first use,
          then retain the contents so closing never discards an unsaved draft. */}
      {mounted && <dialog
        ref={dialogRef}
        className={`sheet ${className}`.trim()}
        aria-labelledby={accessibleTitle ? undefined : titleId}
        aria-label={accessibleTitle}
        aria-describedby={description ? descriptionId : undefined}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}
        onClose={restoreTriggerFocus}
        onKeyDown={event => {
          if (event.key === "Escape" && !event.currentTarget.matches(":modal") && (event.target as Element).closest("dialog") === event.currentTarget) {
            event.preventDefault();
            close();
          }
        }}
      >
        <div className="sheet-panel">
          <header className={`sheet-header${headerActions ? " sheet-header--with-actions" : ""}`}>
            {leading}
            <div className="sheet-heading-copy">
              <h2 id={titleId} ref={titleRef} tabIndex={-1}>{title}</h2>
              {description && <p id={descriptionId}>{description}</p>}
            </div>
            {headerActions && <div className="sheet-header-actions">{headerActions}</div>}
            <button className="icon-button" type="button" onClick={close} aria-label={`Close ${accessibleTitle ?? title}`}><AppIcon name="close" /></button>
          </header>
          {/* Today shows follow-up confirmations here, each with its Undo, while this review is open (D70). */}
          {docked && <div className="sheet-momentum" data-sheet-momentum />}
          <div className="sheet-body">{children}</div>
        </div>
      </dialog>}
    </>
  );
}
