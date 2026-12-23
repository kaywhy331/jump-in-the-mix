import type { ComponentProps, ReactNode } from "react";
import { LiveAttentionSummary, LiveCount, LiveWorkCategories, TodayDueSections, TodayLiveCounts } from "@/components/TodayMomentum";

type WorkspaceProps = ComponentProps<typeof TodayLiveCounts> & {
  locale: string;
  notices?: ReactNode;
  attentionLink?: ReactNode;
  tools?: ReactNode;
};

/** The Today page takes its data and actions from the current workspace. */
export function TodayWorkspace({ locale, notices, attentionLink, tools, children, ...counts }: WorkspaceProps) {
  return <TodayLiveCounts {...counts}>
    {notices}
    <header className="page-header today-page-header">
      <div><h1 tabIndex={-1}>Today</h1><p><LiveAttentionSummary /></p>{attentionLink}</div>
      {tools}
    </header>
    <LiveWorkCategories locale={locale} />
    {children}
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
