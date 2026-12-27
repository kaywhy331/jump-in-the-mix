import type { WorkflowRule } from "@/lib/mix-workflow-types";

function duration(minutes: number) {
  const [amount, unit] = minutes % 1440 === 0 ? [minutes / 1440, "day"] :
    minutes % 60 === 0 ? [minutes / 60, "hour"] : [minutes, "minute"];
  return amount + " " + unit + (amount === 1 ? "" : "s");
}

// These are possible paths. Only the workflow engine decides whether a path runs.
export function journeyPaths(rules: WorkflowRule[]) {
  return rules.filter(rule => rule.enabled).flatMap(rule => rule.routes.flatMap(route => {
    const delay = route.delayMinutes ? duration(route.delayMinutes) : "";
    const outcome = route.outcome || route.label;
    const label = route.when === "OUTCOME" ? outcome :
      route.when === "TIMEOUT" ? "No outcome in " + delay : route.label || rule.name;
    const condition = route.when === "OUTCOME" ? "You record “" + outcome + "”" :
      route.when === "TIMEOUT" ? "No outcome recorded for " + delay :
        rule.source.stepId ? "The Beat finishes" : "The Mix finishes";
    const path = {
      from: rule.source.mixId, step: rule.source.stepId, to: route.target?.mixId, targetStep: route.target?.stepId,
      label, condition, wait: route.when !== "TIMEOUT" && delay ? "After " + delay : "",
      endsOtherBeats: route.replace
    };
    if (!rule.join || !route.target) return [path];
    return [path, {
      from: route.target.mixId, step: null, to: rule.join.target.mixId, targetStep: rule.join.target.stepId,
      label: rule.join.mode === "ALL" ? "All finished" : "First finished",
      condition: rule.join.mode === "ALL" ? "All parallel paths finish" : "The first parallel path finishes",
      wait: "", endsOtherBeats: false
    }];
  }));
}
