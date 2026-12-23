import type { ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import { Sheet } from "@/components/Sheet";
import { TodayReviewSheet } from "@/components/TodayReviewPlacement";
import { TodayReviewPanel, type Reminder } from "@/components/TodayReviewPanel";
import { channelName } from "@/lib/display-labels";

type Task = {
  id: string;
  name: string;
  channel: string;
  directCall: boolean;
  beatName?: string;
  mixName?: string;
  stage?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  reason?: string | null;
  snippet: ReactNode;
  due?: "overdue" | "today";
  dueLabel: string;
  time?: string;
  dueWhen?: string;
  isPending: boolean;
  isNext: boolean;
  leadsList: boolean;
  initiallyOpen?: boolean;
  metadata?: ReactNode;
  related?: ReactNode;
  reviewDetails?: ReactNode;
  rhythm?: ReactNode;
  editor: ReactNode;
  record?: ReactNode;
  reminder?: Reminder;
  contactAction: ReactNode;
  contextLinks?: ReactNode;
  completedActions?: ReactNode;
  laterChoices: ReactNode;
  moreOptions?: ReactNode;
};

export function TodayTaskCard({
  id, name, channel, directCall, beatName, mixName, stage, phone, email, notes, reason, snippet,
  due, dueLabel, time, dueWhen = "", isPending, isNext, leadsList, initiallyOpen,
  metadata, related, reviewDetails, rhythm, editor, record, reminder, contactAction, contextLinks, completedActions, laterChoices, moreOptions
}: Task) {
  const overdue = due === "overdue";
  return (
  <article id={`jump-${id}`} className={`jump-card jump-task-card ${isNext ? "next-follow-up" : ""} ${leadsList ? "jump-card-lead" : ""} ${isPending ? "" : "jump-task-complete"}`} data-today-due={isPending ? due : undefined}>
    <div className="jump-card-main"><span className="person-initials jump-person-avatar" aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("")}</span>
      {isNext && <span className="eyebrow">Next up</span>}
      <div className="jump-card-heading"><h3>{name}</h3>{(time || dueLabel !== "Today") && <span title={dueLabel} className={isPending && overdue ? "due-pill overdue" : "due-pill"}>{time ?? dueLabel}</span>}<span className="channel-pill">{channelName(channel)}</span></div>
      <p className="jump-task-line">{channelName(channel)} · {!beatName ? "One-time follow-up" : <><span className="sr-only">Beat: </span>{beatName}</>}</p>
      <div className="jump-meta">{metadata}{reason && <span>{reason}</span>}{mixName && <span>{mixName}</span>}</div>
      <p className="jump-snippet">{snippet}</p>
        {related}
      </div>
      <div className="jump-primary-action">
        {isPending && <TodayReviewSheet className="follow-up-review-sheet" initiallyOpen={initiallyOpen} desktopInitiallyOpen={isNext}
          trigger={<button className="button jump-channel-action jump-open-card" type="button" data-review-trigger aria-label={`Review ${directCall ? "call" : "message"} for ${name}${dueWhen}`} />}
          title={name} accessibleTitle={`Follow up with ${name}`}
          description={<><span className="review-mix-name">{mixName ?? reason ?? stage ?? "Follow-up"}</span>
            {mixName && reason && <> · <span className="review-reason">{reason}</span></>}
          </>}
          leading={<span className="review-person-avatar" aria-hidden="true">{name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("")}</span>}>
          <div className="review-workspace">
            <div className="review-composer">
              {(time || dueLabel !== "Today") && <small className={`review-time${overdue ? " review-due-late" : ""}`}>{time ? `Today · ${time}` : dueLabel}</small>}
              {reviewDetails}
              <TodayReviewPanel call={directCall} editor={editor} record={record} rhythm={rhythm} reminder={reminder} />
            </div>
            <aside className="review-person-context" aria-label={`About ${name}`}>
              <details><summary>Contact details{notes ? " and notes" : ""}</summary>
                {stage && (mixName || reason) && <p>{stage}</p>}
                {phone && <p>{phone}</p>}{email && <p>{email}</p>}{notes && <><h3>Contact notes</h3><p className="conversation-note">{notes}</p></>}
                {contextLinks}
              </details>{contactAction}
            </aside>
          </div>
        </TodayReviewSheet>}
        <div className="jump-completion-actions">
          {!isPending && completedActions}
          {isPending && <Sheet
            trigger={<button className="button small" type="button" aria-label={`More options for ${name}${dueWhen}`}><AppIcon name="more" /></button>}
            title={`Follow up with ${name}`}
            description="Move it to a better day, or skip it."
          >
            {laterChoices}
            {moreOptions}
          </Sheet>}
        </div>
      </div>
    </article>
  );
}

export function ReviewOutcomes({ complete, laterChoices }: { complete: ReactNode; laterChoices: ReactNode }) {
  return <div className="review-outcome-actions">{complete}<Sheet trigger={<button className="button small" type="button" aria-label="Later"><AppIcon name="snooze" />Later</button>} title="Do this later" description="Move it to a better day, or skip it.">{laterChoices}</Sheet></div>;
}
