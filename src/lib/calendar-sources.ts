export const providers = {
  google: "Google Calendar",
  outlook: "Outlook",
  icloud: "Apple Calendar",
  other: "Other calendar",
  file: "Calendar file"
} as const;
export type CalendarProvider = keyof typeof providers;
export const calendarColors = {
  ocean: "Blue", pine: "Teal", iris: "Violet", amber: "Amber",
  berry: "Rose", fern: "Green", clay: "Terracotta", slate: "Slate"
} as const;
export type CalendarColor = keyof typeof calendarColors;
export const colors = Object.keys(calendarColors) as CalendarColor[];
export function isColor(value: string | null): value is CalendarColor {
  return !!value && Object.hasOwn(calendarColors, value);
}
export function isProvider(value: string | null): value is CalendarProvider {
  return !!value && Object.hasOwn(providers, value);
}
export const localCalendar = "local";
export type CalendarSource = {
  id: string; name: string; groupName: string | null; color: CalendarColor | null;
};
export const homeSource: CalendarSource = { id: localCalendar, name: "Jump in the Mix", color: null, groupName: null };
export function calendarSource(row: { id: string; name: string; color: string | null; groupName: string | null }): CalendarSource {
  // Older connections need stable colors even after another calendar is removed.
  const seed = [...row.id].reduce((n, c) => (31 * n + c.charCodeAt(0)) >>> 0, 0);
  return { id: row.id, name: row.name, color: isColor(row.color) ? row.color : colors[seed % colors.length],
    groupName: row.groupName || null };
}
export function suggestedColor(sources: CalendarSource[]) {
  const uses = (key: CalendarColor) => sources.filter(s => s.color === key).length;
  return colors.reduce((best, color) => uses(color) < uses(best) ? color : best);
}
export function groupSources<T extends { groupName: string | null }>(sources: T[]) {
  const groups = new Map<string, T[]>();
  for (const source of sources) {
    const name = source.groupName || "";
    const key = name.toLowerCase();
    const list = groups.get(key) ?? [];
    list.push(source);
    groups.set(key, list);
  }
  return Array.from(groups, ([key, items]) => ({ key, label: items[0].groupName || "", items }))
    .sort((a, b) => !a.key ? 1 : !b.key ? -1 : a.key.localeCompare(b.key));
}

// Persist exclusions, so calendars added later are visible. Never store titles, groups or URLs.
export function hiddenCalendars(raw: string | undefined, sources: CalendarSource[]) {
  if (typeof raw !== "string" || raw.length > 3000 || sources.length < 2) return [];
  const hidden = new Set(raw.split(","));
  return sources.map(source => source.id).filter(id => hidden.has(id));
}

export function fileCalendarName(name: string) {
  return name.replace(/\.ics$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 100);
}
