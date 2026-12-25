import type { ComponentProps, ReactNode } from "react";
import { DailyProgress, LiveAttentionSummary, LiveCount, LiveWorkCategories, TodayDueSections, TodayLiveCounts, TodayStart } from "@/components/TodayMomentum";

type WorkspaceProps = ComponentProps<typeof TodayLiveCounts> & {
  locale: string;
  dateLabel?: string;
  daily?: boolean;
  preparing?: boolean;
  completedToday?: number;
  notices?: ReactNode;
  attentionLink?: ReactNode;
  tools?: ReactNode;
};

/** The Today page takes its data and actions from the current workspace. */
export function TodayWorkspace({ locale, dateLabel, daily, preparing, completedToday, notices, attentionLink, tools, children, ...counts }: WorkspaceProps) {
  const showProgress = daily && counts.initial.overdue + counts.initial.today + (completedToday ?? counts.initial.done) > 0;
  return <TodayLiveCounts {...counts}>
    {notices}
    <header className="page-header today-page-header">
      <div><h1 tabIndex={-1}>Today</h1>
        {dateLabel && <span className="today-date">{dateLabel}</span>}
        {!(preparing && counts.nextActions?.state === "preparing" && !counts.nextActions.attentionCount) && <p className={showProgress ? "sr-only" : undefined}><LiveAttentionSummary /></p>}{attentionLink}
      </div>
      {tools}
    </header>
    {daily ? <DailyProgress locale={locale} completedToday={completedToday} /> : <LiveWorkCategories locale={locale} />}
    {children}
    {daily && <TodayStart />}
  </TodayLiveCounts>;
}

export function TodayQueue({ afterDue, upcomingTitle = "Next 7 days", upcoming, showUpcoming, completed, showCompleted }: {
  afterDue?: ReactNode;
  upcomingTitle?: string;
  upcoming: ReactNode;
  showUpcoming: boolean;
  completed: ReactNode;
  showCompleted: boolean;
}) {
  return <>
    <TodayDueSections />
    {afterDue}
    <details className="today-queue-group" data-today-section="upcoming" open={showUpcoming || undefined}>
      <summary>{upcomingTitle} <span><LiveCount name="upcoming" /></span></summary>
      {upcoming}
    </details>
    <details className="today-queue-group" open={showCompleted || undefined}>
      <summary>Done <span><LiveCount name="done" /></span></summary>
      {completed}
    </details>
  </>;
}
