import { projectDraftSource } from "./draft-segments";
import { MARKETING_SCENARIOS, type MarketingScenarioId } from "./marketing-scenarios";

// Browser-only illustration; these dates do not change real starter Mix schedules.
export const DEMO_BEATS = [
  { channel: "text", label: "Text", icon: "message", day: 0, due: "Today", action: "Open text" },
  { channel: "email", label: "Email", icon: "email", day: 1, due: "Tomorrow", action: "Open email" },
  { channel: "phone", label: "Call", icon: "phone", day: 7, due: "In 1 week", action: "Call" }
] as const;
type DemoDraft = { subject: string; message: string };
export const QUOTE_MIX: Record<typeof DEMO_BEATS[number]["channel"], DemoDraft> = {
  text: {
    subject: "",
    message: "Hi {{First Name}}, it’s {{My First Name}}. Did my quote come through? I’m happy to go over it with you."
  },
  email: {
    subject: "Your quote from {{My First Name}}",
    message: "Hi {{First Name}},\nAny questions about the price or timing? I can give you a call this week.\n{{Email Signature}}"
  },
  phone: {
    subject: "",
    message: "• Ask {{First Name}} if now is a good time.\n• Answer questions about the quote.\n• If they’re ready, pick a start date."
  }
};

export type DemoPerson = "John Rivera" | "Sam Taylor" | "Jordan Lee" | typeof MARKETING_SCENARIOS[number]["person"];
export type DemoSituation = {
  id: string;
  label: string;
  person: DemoPerson;
  context: string;
} & ({ mix: "quote"; reply: string } | { mix: "profession"; topic: string });

export const HOME_DEMO_SITUATIONS: readonly DemoSituation[] = [
  {
    mix: "quote", id: "client", label: "Kitchen repair", person: "John Rivera",
    context: "John asked for a quote to fix his kitchen cabinets.",
    reply: "Got it, thanks, Alex! Let’s get started tomorrow."
  },
  {
    mix: "quote", id: "personal", label: "New shelves", person: "Sam Taylor",
    context: "Sam wants shelves in the new house.",
    reply: "Got it! Does that include painting the shelves?"
  },
  {
    mix: "quote", id: "door-repair", label: "Front door repair", person: "Jordan Lee",
    context: "Jordan’s front door sticks every morning.",
    reply: "Yes, thanks! Could you fix the front door on Friday?"
  }
];

// IDs preserve the existing allowlisted waitlist preference.
const professionSituations: Record<MarketingScenarioId, readonly [string, string, string, string][]> = {
  "real-estate": [
    ["not-ready", "Not ready yet", "Asked you to check back about a possible move.", "your plans for a possible move"],
    ["open-house", "After the open house", "You met at an open house and discussed what matters in a home.", "what you are looking for in a home"],
    ["after-closing", "After closing", "Recently moved in and is getting settled.", "how you are settling into your home"]
  ],
  consulting: [
    ["proposal-sent", "Proposal sent", "Is reviewing your proposal for improving the onboarding process.", "the onboarding proposal"],
    ["milestone", "Revisit a milestone", "Wanted to revisit onboarding after the new managers were hired.", "onboarding your new managers"],
    ["handover", "After the handover", "Your project has wrapped up and the team is using the new process.", "how the new process is working"],
    ["went-quiet", "Went quiet", "You discussed a project but have not caught up recently.", "the project we discussed"]
  ],
  photography: [
    ["pricing-sent", "Pricing sent", "Was comparing shorter coverage with the full-day package.", "the photography packages"],
    ["after-gallery", "After the gallery", "Has received the photo gallery and is choosing favorites.", "your photo gallery"],
    ["vendor-thanks", "Vendor thank-you", "You worked together at a recent event.", "the event we worked on together"]
  ],
  painting: [
    ["estimate-sent", "Estimate sent", "Was comparing painting the bedrooms with the full interior.", "the two options in your painting estimate"],
    ["deferred", "Waiting on the flooring", "Asked you to check back when the flooring work was finished.", "the timing of your painting project"],
    ["job-done", "Job done", "The painting is finished and you want to check how it looks.", "how the finished painting looks"]
  ],
  recruiting: [
    ["candidate-timing", "Candidate’s timing", "Asked you to reconnect after annual planning.", "your plans after annual planning"],
    ["client-plans", "Client’s hiring plans", "Wanted to revisit hiring once the budget was clearer.", "your hiring plans"],
    ["honest-update", "Honest update", "Is waiting for an update on the next stage of an interview.", "the next stage of your interview"]
  ]
};
export function demoSituations(scenarioId?: string): readonly DemoSituation[] {
  const persona = MARKETING_SCENARIOS.find(item => item.id === scenarioId);
  if (!persona) return HOME_DEMO_SITUATIONS;
  return professionSituations[persona.id].map(([id, label, context, topic]) => ({
    mix: "profession", id, label, person: persona.person, context, topic
  }));
}

export function demoDrafts(situation: DemoSituation): DemoDraft[] {
  const firstName = situation.person.split(" ")[0];
  if (situation.mix === "quote") {
    const values = { "{{First Name}}": firstName, "{{My First Name}}": "Alex", "{{Email Signature}}": "Alex" };
    return DEMO_BEATS.map(({ channel }) => {
      const template = QUOTE_MIX[channel];
      return {
        subject: projectDraftSource(template.subject, values) ?? "",
        message: projectDraftSource(template.message, values) ?? ""
      };
    });
  }
  const { topic } = situation;
  return [
    { subject: "", message: `Hi ${firstName}, I wanted to follow up on ${topic}. Is now a good time to pick up our conversation?` },
    { subject: `Following up on ${topic}`, message: `Hi ${firstName},\nI wanted to check in about ${topic}. Would a quick call this week work for you?\nJamie` },
    { subject: "", message: `• Ask ${firstName} if this is a good time to talk.\n• Catch up on ${topic}.\n• Listen, answer questions, and agree on the next step.` }
  ];
}
export function demoContact(situation: DemoSituation) {
  return { phone: "(202) 555-0142", email: `${situation.person.toLowerCase().replaceAll(" ", ".")}@example.invalid` };
}
