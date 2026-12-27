import { describe, expect, it } from "vitest";
import { matchingChoice, suggestPhoneReview, type OpenReminder } from "./phone-capture";

describe("Phone review suggestions", () => {
  const now = new Date("2026-12-28T17:00:00Z");
  const suggest = (text: string) => suggestPhoneReview({ text }, now, "America/Los_Angeles");
  const prompt = { text: "Check back in two weeks." };
  const visit: OpenReminder = {
    id: "open", title: "Check in", version: "v1", mix: "Estimate", when: "2026-12-28T09:00",
    decisions: [{ ruleId: "choice", outcome: "Revisit later", delayMinutes: 20160, destination: "Follow up", replaces: false }]
  };
  it("offers a time for morning and preserves a specific clock time", () => {
    expect(suggest("Remind me to send Sam the estimate Friday morning.")).toMatchObject({
      name: "Sam", reason: "Send estimate", date: "2027-01-01", time: "09:00", suggestedTime: true
    });
    expect(suggest("Call Sam tomorrow at 3 pm")).toMatchObject({ date: "2026-12-29", time: "15:00", suggestedTime: false });
  });
  it("requires an unambiguous configured path with the requested duration", () => {
    const hint = suggest(prompt.text);
    expect(hint.waitDays).toBe(14);
    expect(hint.date).toBe("2027-01-11");
    expect(matchingChoice([visit], prompt, hint.waitDays)?.choice.destination).toBe("Follow up");
    expect(matchingChoice([visit, visit], prompt, hint.waitDays)).toBeUndefined();
    expect(matchingChoice([visit], { text: "Don't check back in two weeks" }, 14)).toBeUndefined();
    expect(matchingChoice([visit], { text: "Check back in three weeks" }, 21)).toBeUndefined();
    expect(matchingChoice([visit], { text: "Send Sam the quote in two weeks" }, 14)).toBeUndefined();
    expect(matchingChoice([visit], { text: "Don't check back", outcome: "Revisit later" }, null)).toBeUndefined();
    expect(matchingChoice([], prompt, 14)).toBeUndefined();
  });
});
