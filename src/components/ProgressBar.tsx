import { AppIcon } from "@/components/AppIcon";
import styles from "./ProgressBar.module.css";

/**
 * One progress bar for every short flow (JITM-08 §2.52): a part for each step, its name below, and a tick on the
 * finished ones. `done` counts finished steps and may be a fraction, so a step with parts of its own fills as they are
 * answered. It is drawn in ink: the accent color belongs to the main button.
 */
export function ProgressBar({ label, steps, done }: { label: string; steps: string[]; done: number }) {
  const value = Math.max(0, Math.min(steps.length, done)), current = Math.min(steps.length - 1, Math.floor(value));
  return <div className={styles.progress} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value / steps.length * 100)}
    aria-valuetext={value >= steps.length ? "All steps done" : `Step ${current + 1} of ${steps.length}: ${steps[current]}`}>
    {steps.map((step, index) => <span key={step} className={styles.step} data-state={value >= index + 1 ? "done" : index === current ? "current" : "next"}>
      <span className={styles.track}><span style={{ width: `${Math.max(0, Math.min(1, value - index)) * 100}%` }} /></span>
      <span className={styles.name}>{value >= index + 1 && <AppIcon name="check" />}{step}</span>
    </span>)}
  </div>;
}

/** The sign-up flow: Create account, Verify email and Setup are its three parts, so setup starts with two done. */
export function SignUpProgress({ done }: { done: number }) {
  return <ProgressBar label="Sign-up progress" steps={["Account", "Verify email", "First follow-up"]} done={done} />;
}
