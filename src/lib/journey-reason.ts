import type { WorkflowPosition } from "@/lib/workflow-analytics";
import type { WorkflowDefinition } from "@/lib/mix-workflow-types";
import { formatDateTime, type DisplayFormatPreferences } from "@/lib/format";

export function journeyReason(position: WorkflowPosition | undefined, definition: WorkflowDefinition,
  last: { name: string; at: Date; skipped: boolean } | undefined, display: DisplayFormatPreferences, now: Date) {
  const mix = definition.mixes.find(row => row.id === position?.mixId);
  const beat = mix?.steps.find(row => row.id === position?.stepId);
  const lastEvent = last ? (last.skipped ? "Skipped " : "Completed ") + last.name + " · " + formatDateTime(last.at, display) : "No earlier follow-up recorded for this work.";
  if (!position) return { lastEvent, current: "No active Mix.", timing: "No current Beat." };
  const current = [mix?.name || "Mix unavailable", beat?.name].filter(Boolean).join(" · ");
  const due = position.dueAt && formatDateTime(position.dueAt, display);
  const timing = position.status === "paused" ? "This work is paused." :
    position.status === "attention" ? "Needs attention · " + position.reason :
    position.jumpId && due ? (Date.parse(position.dueAt!) <= now.getTime() ? "Still open · Due " : "Scheduled for ") + due :
    [position.reason, due].filter(Boolean).join(" · ") || "No time recorded.";
  return { lastEvent, current, timing };
}
