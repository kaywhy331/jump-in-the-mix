import { describe, expect, it } from "vitest";
import { calendarSource, colors, fileCalendarName, groupSources, hiddenCalendars, homeSource, suggestedColor } from "./calendar-sources";

describe("calendar organization", () => {
  const source = (id: string, groupName: string | null, color: string | null = null) => calendarSource({ id, name: id, groupName, color });
  const work = source("site", "Work", "ocean"), crew = source("crew", "work", "iris");
  it("keeps ungrouped calendars last and matches group names across case differences", () => {
    const list = groupSources([source("family", null), work, crew]);
    expect(list.map(g => [g.label, g.items.length])).toEqual([["Work", 2], ["", 1]]);
    expect(suggestedColor([work, crew])).toBe("pine");
    expect(colors).toContain(source("legacy", null).color);
    expect(fileCalendarName("Crew_work.ICS")).toBe("Crew work");
  });
  it("ignores obsolete or unknown exclusions and shows new calendars automatically", () => {
    expect(hiddenCalendars("old,site,site,foreign", [homeSource, work, crew])).toEqual(["site"]);
    expect(hiddenCalendars("local", [homeSource])).toEqual([]);
    expect(hiddenCalendars(undefined, [homeSource, work])).toEqual([]);
  });
});
