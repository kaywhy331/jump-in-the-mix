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

export type CalendarItem = {
  id: string; kind: "event" | "follow-up"; title: string; detail: string;
  time: string; hour: number | null; endHour?: number;
};
export type CalendarDay = { key: string; items: CalendarItem[] };
