import { matchesContact } from "@/lib/contact-identity";
import type { WorkflowPerson, WorkflowPosition } from "@/lib/workflow-analytics";

export type ProgressRow = {
  person: WorkflowPerson; current?: WorkflowPosition; attention: boolean; overdue: boolean;
};
export type ProgressCount = { total: number; attention: number; overdue: number; sample: string[] };
export const emptyProgress = (): ProgressCount => ({ total: 0, attention: 0, overdue: 0, sample: [] });

export function currentPositions(person: WorkflowPerson) {
  return person.positions.filter(p => ["active", "waiting", "attention", "paused"].includes(p.status)).sort((a,b) =>
    Number(b.status === "attention") - Number(a.status === "attention") ||
    (a.dueAt ?? "~").localeCompare(b.dueAt ?? "~") || a.mixId.localeCompare(b.mixId));
}

// A date-based Mix may already have all its future Beats prepared. Count the person
// at their next unfinished Beat, once per Mix. Independent work can run in parallel.
export function journeyProgress(people: Iterable<WorkflowPerson>, scope: Set<string>, midnight: number, filter: {
  mix?: string; beat?: string; attention?: boolean; search?: string; includeAll?: boolean;
}) {
  const counts = new Map<string, ProgressCount>();
  const rows: ProgressRow[] = [];
  const search = filter.search?.trim().toLocaleLowerCase();
  const late = (p: WorkflowPosition) => Boolean(p.jumpId && p.dueAt && p.status === "active" && Date.parse(p.dueAt) < midnight);
  const needs = (p: WorkflowPosition) => p.status === "attention" || late(p);
  for (const person of people) {
    const positions = currentPositions(person).filter(p => scope.has(p.mixId));
    const byMix = new Map<string, WorkflowPosition[]>();
    for (const position of positions) {
      const group = byMix.get(position.mixId) ?? [];
      group.push(position);
      byMix.set(position.mixId, group);
    }
    const add = (key: string, list: WorkflowPosition[]) => {
      const count = counts.get(key) ?? emptyProgress();
      count.total++;
      if (list.some(needs)) count.attention++;
      if (list.some(late)) count.overdue++;
      if (count.sample.length < 3) count.sample.push(person.displayName);
      counts.set(key, count);
    };
    if (positions.length) add("all", positions);
    for (const [mix, list] of byMix) {
      add(mix, list);
      if (list[0].stepId) add(list[0].stepId, list);
    }
    const list = filter.mix ? byMix.get(filter.mix) ?? [] : positions;
    const current = list[0], attention = list.some(needs);
    if (!current && (!filter.includeAll || filter.mix) || filter.beat && current?.stepId !== filter.beat ||
        filter.attention && !attention || search && !matchesContact(person, search)) continue;
    rows.push({ person, current, attention, overdue: list.some(late) });
  }
  rows.sort((a,b) => Number(b.attention) - Number(a.attention) ||
    (a.current?.dueAt ?? "~").localeCompare(b.current?.dueAt ?? "~") ||
    a.person.displayName.localeCompare(b.person.displayName) || a.person.id.localeCompare(b.person.id));
  return { counts, rows };
}
