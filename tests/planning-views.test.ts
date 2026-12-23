import { describe, expect, it } from "vitest";
import { calendarWindow, shiftDay, calendarMode } from "@/lib/calendar-window";
import { journeyProgress } from "@/lib/journey-progress";
import type { WorkflowPerson, WorkflowPosition } from "@/lib/workflow-analytics";

describe("calendar navigation", () => {
  it("includes complete Sunday weeks and clamps the day in a shorter month", () => {
    expect(calendarMode(undefined)).toBe("month");
    expect(calendarWindow("2028-01-31","month")).toMatchObject({ start:"2027-12-26", next:"2028-02-29", previous:"2027-12-31", count:42 });
    expect(calendarWindow("2026-03-08","week")).toMatchObject({ start:"2026-03-08", count:7, next:"2026-03-15" });
    expect(shiftDay("2026-12-31",1)).toBe("2027-01-01");
    expect(calendarWindow("2026-12-31","agenda")).toMatchObject({ start:"2026-12-31", count:28, next:"2027-01-28" });
  });
});

const pos: WorkflowPosition = { mixId:"a", stepId:"first", instanceId:null, status:"active", reason:"Ready", dueAt:"2026-12-22T08:00:00Z", jumpId:"j" };
const person: WorkflowPerson = { id:"one", displayName:"Taylor", stageId:"none", stageName:"None", positions:[
  {...pos, stepId:"later", status:"waiting", dueAt:"2026-12-30T08:00:00Z"},
  {...pos, stepId:"done", status:"completed", dueAt:null},
  pos, { ...pos, mixId:"b", stepId:"other", status:"attention", dueAt:null },
] };
const midnight = Date.parse("2026-12-23T08:00:00Z");
describe("progress counts", () => {
  it("counts people once across parallel Mixes and once at the next Beat", () => {
    const { counts, rows } = journeyProgress([person], new Set(["a","b"]), midnight, { mix:"a", beat:"first" });
    expect(counts.get("all")).toMatchObject({total:1, attention:1, overdue:1});
    expect(counts.get("a")?.total).toBe(1);
    expect(counts.get("other")?.total).toBe(1);
    expect(counts.has("later")).toBe(false);
    expect(counts.has("done")).toBe(false);
    expect(rows[0].current?.stepId).toBe("first");
  });
  it("keeps scoped counts independent of roster filtering and respects the local day", () => {
    const { counts, rows } = journeyProgress([person], new Set(["a"]), Date.parse(pos.dueAt!), { attention:true });
    expect(counts.get("all")).toMatchObject({total:1, attention:0, overdue:0});
    expect(rows).toHaveLength(0);
    expect(counts.has("b")).toBe(false);
    expect(journeyProgress([person], new Set(["a"]), midnight, { beat:"later" }).rows).toHaveLength(0);
  });
});
