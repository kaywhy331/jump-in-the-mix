"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { DOCKED_REVIEW_MEDIA } from "@/lib/sheet-layout";

/** One pair in reading order after Mark sent. Only its visual position changes.
 * Measure intrinsic controls so enlarged text never depends on fixed offsets. */
export function ReviewOutcomeActions({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const group = root.current;
    const pair = group?.querySelector<HTMLElement>(".review-secondary-actions");
    const sheet = group?.closest<HTMLDialogElement>(".follow-up-review-sheet");
    const header = sheet?.querySelector<HTMLElement>(":scope > .sheet-panel > .sheet-header");
    const heading = header?.querySelector<HTMLElement>(".sheet-heading-copy");
    const close = header?.querySelector<HTMLElement>(".icon-button");
    if (!pair || !sheet || !header || !heading || !close) return;
    const desktop = window.matchMedia(`${DOCKED_REVIEW_MEDIA} and (min-width: 1200px)`);
    const layout = () => {
      if (!sheet.open) return;
      if (!desktop.matches) {
        delete sheet.dataset.reviewHeaderPair;
        return;
      }
      sheet.dataset.reviewHeaderPair = "";
      const width = header.getBoundingClientRect().width;
      pair.style.setProperty("--review-pair-max", `${width}px`);
      const pairBox = pair.getBoundingClientRect();
      const styles = getComputedStyle(header);
      const gap = parseFloat(styles.columnGap);
      const space = parseFloat(getComputedStyle(pair).columnGap);
      const closeWidth = close.getBoundingClientRect().width;
      const avatar = header.querySelector<HTMLElement>(".review-person-avatar");
      const avatarWidth = avatar?.getBoundingClientRect().width ?? 0;
      const floor = 9 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const wraps = width - avatarWidth - gap * 2 - pairBox.width - space - closeWidth < floor;
      header.style.setProperty("--review-pair-reserve", `${wraps ? closeWidth + gap : pairBox.width + space + closeWidth + gap}px`);
      header.style.setProperty("--review-pair-below", `${wraps ? pairBox.height + space : 0}px`);
      const rowHeight = Math.max(heading.getBoundingClientRect().height, avatar?.getBoundingClientRect().height ?? 0, close.getBoundingClientRect().height);
      const top = header.getBoundingClientRect().top - sheet.getBoundingClientRect().top + parseFloat(styles.paddingTop);
      pair.style.top = `${top + (wraps ? rowHeight + space : 0)}px`;
      pair.style.right = `${parseFloat(styles.marginRight) + (wraps ? 0 : closeWidth + space)}px`;
      sheet.dataset.reviewPairRow = wraps ? "2" : "1";
    };
    const sizes = new ResizeObserver(layout);
    [header, heading, pair, close].forEach(element => sizes.observe(element));
    const opened = new MutationObserver(layout);
    opened.observe(sheet, { attributes: true, attributeFilter: ["open"] });
    desktop.addEventListener("change", layout);
    layout();
    return () => { sizes.disconnect(); opened.disconnect(); desktop.removeEventListener("change", layout); delete sheet.dataset.reviewHeaderPair; delete sheet.dataset.reviewPairRow; };
  }, []);
  return <div className="review-outcome-actions" ref={root}>{mark}<span className="review-secondary-actions">{children}</span></div>;
}
