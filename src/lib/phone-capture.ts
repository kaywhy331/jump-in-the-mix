import { inferQuickCaptureReview } from "@/lib/quick-add-capture";
import type { PhoneDraft } from "@/lib/phone-reviews";

export type PhoneChoice = {
  ruleId: string; outcome: string; destination: string; delayMinutes: number; replaces: boolean;
};
export type OpenReminder = {
  id: string; version: string; title: string; when: string; mix: string;
  decisions: PhoneChoice[]; revision?: number;
};

const numbers: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
export function suggestPhoneReview(draft: PhoneDraft, now: Date, timezone: string) {
  const text = draft.text.trim().replace(/\bin (one|two|three|four|five|six|seven|eight|nine|ten) (days?|weeks?)\b/gi,
    (_, number: string, unit: string) => "in " + numbers[number.toLowerCase()] + " " + unit);
  const result = inferQuickCaptureReview(text, now, timezone);
  const send = text.match(/\bsend\s+([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,2}?)\s+(?:the|a|an|their)\s+(estimate|quote|invoice|proposal|contract|photos?)\b/iu);
  const name = draft.name || send?.[1] || result.name;
  const period = text.match(/\b(morning|afternoon|evening)\b/i)?.[1]?.toLowerCase();
  const slot = period === "morning" ? "09:00" : period === "afternoon" ? "14:00" : period === "evening" ? "18:00" : "";
  const time = draft.time || result.followUp.time;
  const date = draft.date || result.followUp.date || result.dateValue || "";
  return {
    name: /^(?:him|her|them|someone|me|us|you)$/i.test(name) ? "" : name,
    reason: (draft.reason || (send ? "Send " + send[2].toLowerCase() : result.followUp.reason) || "Follow up").slice(0, 200),
    date, time: time || slot, suggestedTime: !time && !!slot, channel: send && result.followUp.channel === "PHONE_CALL" ? "EMAIL" : result.followUp.channel,
    waitDays: requestedDays(text)
  };
}
function requestedDays(text: string) {
  const match = text.match(/\bin\s+(\d{1,3})\s+(days?|weeks?)\b/i);
  return match ? Number(match[1]) * (/week/i.test(match[2]) ? 7 : 1) : null;
}

// Suggestions are never commands. Offer a single unambiguous, configured outcome.
export function matchingChoice(reminders: OpenReminder[], draft: PhoneDraft, days: number | null) {
  const matches = reminders.flatMap(reminder => reminder.decisions.map((choice, index) => ({ reminder, choice, index })))
    .filter(({ choice }) => {
      const name = choice.outcome.trim().toLowerCase();
      if (days !== null && choice.delayMinutes !== days * 1440) return false;
      if (/\b(not|never|don’t|don't|won't|cannot)\b/i.test(draft.text)) return false;
      if (draft.outcome) return name === draft.outcome.trim().toLowerCase();
      return name === draft.text.trim().toLowerCase() || (days !== null && /\b(check back|reach out|try again|later|revisit|follow[ -]?up|reconnect|get back|contact me)\b/i.test(draft.text) && /\b(revisit|check back|later|reconnect|follow up)\b/i.test(name));
    });
  return matches.length === 1 ? matches[0] : undefined;
}
