import { describe, expect, it } from "vitest";
import { journeyPaths } from "./journey-paths";
import type { WorkflowRule, WorkflowRoute } from "./mix-workflow-types";

const route: WorkflowRoute = {
  id: "go", when: "OUTCOME", label: "Move", outcome: "Ready", delayMinutes: 0,
  target: { mixId: "book", stepId: "visit" }, maxVisits: null, replace: false
};
const rule: WorkflowRule = {
  id: "quote", enabled: true, name: "Follow up", source: { mixId: "estimate", stepId: "check" },
  mode: "CHOICE", routes: [route], join: null
};

describe("Journey path previews", () => {
  it("keeps the source Beat, destination Beat and any wait separate from the recorded outcome", () => {
    expect(journeyPaths([{ ...rule, routes: [{ ...route, delayMinutes: 20160, replace: true }] }])).toMatchObject([{
      step: "check", condition: "You record “Ready”", wait: "After 14 days", endsOtherBeats: true, to: "book", targetStep: "visit"
    }]);
  });
  it("distinguishes elapsed time from a reply and never counts the delay twice", () => {
    const [path] = journeyPaths([{ ...rule, routes: [{ ...route, when: "TIMEOUT", delayMinutes: 60 }] }]);
    expect(path).toMatchObject({ condition: "No outcome recorded for 1 hour", wait: "", label: "No outcome in 1 hour" });
  });
  it("shows an end without inventing a destination and omits disabled rules", () => {
    const end = { ...route, when: "FINISHED" as const, target: null };
    expect(journeyPaths([{ ...rule, enabled: false }, { ...rule, routes: [end] }])).toMatchObject([
      { condition: "The Beat finishes", to: undefined }
    ]);
  });
  it("names the correct finish condition for parallel paths", () => {
    for (const mode of ["ANY", "ALL"] as const) {
      const paths = journeyPaths([{ ...rule, mode: "PARALLEL", join: { mode, target: rule.source, cancelRemaining: false } }]);
      expect(paths[1]).toMatchObject({ from: "book", to: "estimate", targetStep: "check",
        condition: mode === "ALL" ? "All parallel paths finish" : "The first parallel path finishes" });
    }
  });
});
