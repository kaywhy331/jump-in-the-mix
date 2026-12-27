export const calendarModes = ["month", "week", "agenda"] as const;
export type CalendarMode = typeof calendarModes[number];

export function calendarMode(value?: string): CalendarMode {
  return value === "week" || value === "agenda" ? value : "month";
}

// Move civil dates in UTC. Convert each boundary to the user's zone separately, even across DST.
export const civilDate = (key: string) => new Date(key + "T12:00:00Z");
export const dateKey = (day: Date) => day.toISOString().slice(0, 10);
export function shiftDay(date: string, delta: number) {
  const day = civilDate(date);
  day.setUTCDate(day.getUTCDate() + delta);
  return dateKey(day);
}

export function calendarWindow(date: string, view: CalendarMode) {
  const day = civilDate(date);
  const first = date.slice(0, 8) + "01";
  const monthDays = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
  const pad = civilDate(first).getUTCDay();
  const start = view === "month" ? shiftDay(first, -pad) : view === "week" ? shiftDay(date, -day.getUTCDay()) : date;
  const count = view === "month" ? Math.ceil((pad + monthDays) / 7) * 7 : view === "week" ? 7 : 28;
  function move(direction: number) {
    if (view !== "month") return shiftDay(date, count * direction);
    const target = civilDate(first);
    target.setUTCMonth(day.getUTCMonth() + direction + 1, 0);
    target.setUTCDate(Math.min(day.getUTCDate(), target.getUTCDate()));
    return dateKey(target);
  }
  return { start, count, previous: move(-1), next: move(1) };
}

export const calendarFilters = {
  all: "All activity",
  events: "Appointments & blocks",
  appointments: "Appointments",
  blocks: "Blocks",
  followups: "Follow-ups"
} as const;
export type CalendarFilter = keyof typeof calendarFilters;
export function calendarFilter(value?: string): CalendarFilter {
  return value && Object.hasOwn(calendarFilters, value) ? value as CalendarFilter : "all";
}

export function followUpLabel(n: number, locale: string) {
  return n.toLocaleString(locale) + (n === 1 ? " follow-up" : " follow-ups");
}

export type CalendarItem = {
  color?: import("./calendar-sources").CalendarColor | null; calendar?: string;
  id: string; kind: "appointment" | "block"; title: string; detail: string;
  time: string; startLabel: string; startMinute: number; endMinute: number;
};
export type CalendarDay = { key: string; items: CalendarItem[]; followUps: number };
export const fullDay = (item: CalendarItem) => item.startMinute === 0 && item.endMinute === 1440;

export function monthPreview(items: CalendarItem[]) {
  // Reserve space for busy time before filling the remaining places with appointments.
  return [...items].sort((a,b) => Number(b.kind === "block") - Number(a.kind === "block"))
    .slice(0,2).sort((a,b) => a.startMinute - b.startMinute);
}

type Placement = { item: CalendarItem; column: number; columns: number };

/** Share width within each group of colliding appointments. End times are exclusive. */
export function positionAppointments(items: CalendarItem[]): Placement[] {
  const placed: Placement[] = [];
  let ends: number[] = [];
  let group = 0;
  const finish = () => {
    for (let i = group; i < placed.length; i++) placed[i].columns = ends.length;
    group = placed.length;
    ends = [];
  };
  for (const item of items.filter(item => !fullDay(item)).sort((a,b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute)) {
    if (ends.every(end => end <= item.startMinute)) finish();
    const available = ends.findIndex(end => end <= item.startMinute);
    const column = available === -1 ? ends.length : available;
    ends[column] = item.endMinute;
    placed.push({ item, column, columns: 1 });
  }
  finish();
  return placed;
}
