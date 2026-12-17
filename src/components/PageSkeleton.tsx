"use client";

import { usePathname } from "next/navigation";
import { loadingPage, type LoadingShape } from "@/lib/page-loading";
import styles from "./PageSkeleton.module.css";

const ROWS: Record<LoadingShape, number> = { list: 6, form: 4, profile: 4 };

/** The grey shapes alone: they say nothing to assistive technology, so a status beside them has to. */
export function SkeletonRows({ shape = "list" }: { shape?: LoadingShape }) {
  return <div className={styles.rows} data-shape={shape} data-skeleton={shape} aria-hidden="true">
    {shape === "profile" && <div className={styles.lead}><i /><b /></div>}
    {Array.from({ length: ROWS[shape] }, (_, index) => <div key={index} className={styles.row}><i /><span><b /><b /></span></div>)}
  </div>;
}

/**
 * The shared loading screen (JITM-08 §2.32, §2.38): the page's own title and grey rows in the place its content will
 * take, so a tap changes the screen at once. The navigation stays usable while it shows.
 */
export function PageSkeleton() {
  const { title, shape } = loadingPage(usePathname());
  return <div className={`page ${styles.skeleton}`} role="status" aria-live="polite" aria-busy="true">
    <h1><span className="sr-only">Loading </span>{title}</h1>
    <SkeletonRows shape={shape} />
  </div>;
}
