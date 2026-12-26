import { describe, expect, it } from "vitest";
import {
  calendarWindow, shiftDay, calendarMode, calendarFilter, followUpLabel, monthPreview, positionAppointments,
  type CalendarItem
} from "@/lib/calendar-window";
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

describe("calendar workload", () => {
  const item = (id: string, startMinute: number, endMinute: number, kind: CalendarItem["kind"] = "appointment"): CalendarItem =>
    ({ id, kind, startMinute, endMinute, title: id, time: "", startLabel: "", detail: "" });

  it("uses a safe filter and localizes daily counts", () => {
    expect(calendarFilter("events")).toBe("events");
    expect(calendarFilter("constructor")).toBe("all");
    expect(calendarFilter()).toBe("all");
    expect(followUpLabel(1, "en-US")).toBe("1 follow-up");
    expect(followUpLabel(1000, "en-US")).toBe("1,000 follow-ups");
    expect(followUpLabel(1000, "de-DE")).toBe("1.000 follow-ups");
  });

  it("reserves a month preview for blocked time while keeping the selected pair chronological", () => {
    const items = [item("Visit", 510, 570), item("Call", 630, 675), item("Travel", 780, 900, "block")];
    expect(monthPreview(items).map(i => i.title)).toEqual(["Visit", "Travel"]);
    expect(items[1].title).toBe("Call");
  });

  it("separates conflicts, reuses a free lane and restores full width when a group ends", () => {
    const items = [
      item("All day", 0, 1440, "block"), item("Later", 660, 720), item("Visit", 540, 640),
      item("Call", 570, 600), item("Travel", 600, 660, "block"), item("Meeting", 620, 630)
    ];
    expect(positionAppointments(items).map(p => [p.item.title, p.column, p.columns])).toEqual([
      ["Visit", 0, 3], ["Call", 1, 3], ["Travel", 1, 3], ["Meeting", 2, 3], ["Later", 0, 1]
    ]);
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
