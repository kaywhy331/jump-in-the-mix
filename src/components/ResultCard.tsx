"use client";

import Link from "next/link";
import type { ReactNode, Ref } from "react";
import { AppIcon, type AppIconName } from "@/components/AppIcon";
import styles from "./ResultCard.module.css";

export type ResultItem = { id: string; icon: AppIconName; title: string; detail?: string; done?: boolean };

/**
 * What the person just got, said at the moment it happens (JITM-08 §2.51): a short title, the facts, and at most one
 * next step. Used where a flow ends: a plan made in setup, the day's follow-ups done, a person or an event saved.
 */
export function ResultCard({ id, title, items = [], level = "h2", headingRef, children }: { id: string; title: string; items?: ResultItem[]; level?: "h2" | "h3"; headingRef?: Ref<HTMLHeadingElement>; children?: ReactNode }) {
  const Heading = level;
  return <section className={styles.card} aria-labelledby={id}>
    <Heading id={id} ref={headingRef} tabIndex={-1}>{title}</Heading>
    {items.length > 0 && <ul className={styles.items}>{items.map(item => <li key={item.id}>
      <span className={styles.icon} aria-hidden="true"><AppIcon name={item.done ? "check" : item.icon} /></span>
      <span><strong>{item.title}</strong>{item.detail && <span>{item.detail}</span>}</span>
    </li>)}</ul>}
    {children && <div className={styles.actions}>{children}</div>}
  </section>;
}

/** Opens a follow-up's review where its card is on this page, or loads the page that has it. */
export function OpenReview({ jumpId, children }: { jumpId: string; children: ReactNode }) {
  return <Link className="button primary" href={`/jumps?jump=${encodeURIComponent(jumpId)}&range=all`} onClick={event => {
    const trigger = document.querySelector<HTMLElement>(`[data-jump-workflow="${CSS.escape(jumpId)}"] .sheet-trigger > [data-review-trigger]`);
    if (!trigger || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    trigger.click();
  }}>{children}</Link>;
}
