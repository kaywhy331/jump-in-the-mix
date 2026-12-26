import { DEMO_BEATS, HOME_DEMO_SITUATIONS, QUOTE_MIX, demoContact, demoDrafts } from "@/lib/demo-workspace";

export const display = { locale: "en-US", timeZone: "America/Los_Angeles" };
export const mix = { id: "quote", name: "Quote follow-up", status: "ACTIVE" };
const channels = { text: "SMS", email: "EMAIL", phone: "PHONE_CALL" };
const names = { text: "Check the quote arrived", email: "Ask about questions", phone: "Talk through the quote" };

export const steps = DEMO_BEATS.map(({ channel, day }) => {
  const { message, subject } = QUOTE_MIX[channel];
  return {
    id: channel, anchor: "CALENDAR_DAY" as const, dayOffset: day, plannedAt: null, sendTimeMinutes: null, offsetMinutes: null,
    stepVersion: {
      subject: subject || null, body: channel === "phone" ? null : message, script: channel === "phone" ? message : null,
      stepTemplate: { name: names[channel], channel: channels[channel] }
    }
  };
});

// The same Mix started on different days. All three methods are due on the first visit.
export const people = HOME_DEMO_SITUATIONS.map((person, index) => ({
  ...person, ...demoContact(person), phone: `(202) 555-014${index + 2}`, displayName: person.person,
  company: person.id === "door-repair" ? "Cedar Lane Properties" : null,
  drafts: demoDrafts(person), start: -DEMO_BEATS[index].day
}));

export type Person = typeof people[number];
export type Draft = Person["drafts"][number];
export type Change = { draft?: Draft; status?: "done" | "skipped"; day?: number; time?: string; note?: string };
export type Changes = Record<string, Change>;

export const tasks = people.flatMap(person => steps.map((step, index) => ({
  id: `${person.id}-${step.id}`, person, step, original: person.drafts[index], day: person.start + step.dayOffset
})));

export function projectTasks(changes: Changes) {
  return tasks.map(task => {
    const change = changes[task.id];
    return { ...task, day: change?.day ?? task.day, draft: change?.draft ?? task.original, status: change?.status, time: change?.time, note: change?.note };
  }).filter(task => task.day >= 0).sort((a, b) => a.day - b.day);
}

export type Task = ReturnType<typeof projectTasks>[number];

export function dayLabel(day: number) {
  if (day === 0) return "Today";
  if (day === 1) return "Tomorrow";
  return day < 0 ? `${-day}d ago` : `In ${day} days`;
}
