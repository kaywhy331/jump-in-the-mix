import { describe, expect, it } from "vitest";
import { PERSONAS, persona } from "../src/lib/persona-mixes";
import { MARKETING_SCENARIOS } from "../src/lib/marketing-scenarios";

describe("persona mixes", () => {
  it("covers every marketing scenario with its own landing page", () => {
    expect(PERSONAS.map(item => item.id).sort()).toEqual([...MARKETING_SCENARIOS.map(item => item.id)].sort());
    for (const item of PERSONAS) expect(persona(item.slug)).toBe(item);
    expect(persona("not-a-profession")).toBeNull();
  });
  it("gives each persona several multi-beat mixes with unique ids", () => {
    for (const item of PERSONAS) {
      expect(item.mixes.length).toBeGreaterThanOrEqual(2);
      expect(new Set(item.mixes.map(mix => mix.id)).size).toBe(item.mixes.length);
      for (const mix of item.mixes) {
        expect(mix.steps.length).toBeGreaterThanOrEqual(2);
        for (const step of mix.steps) {
          expect(["text", "email", "phone"]).toContain(step.channel);
          if (step.channel === "email") expect(step.subject).toBeTruthy();
          expect(step.timing.length).toBeGreaterThan(0);
        }
      }
    }
  });
  it("personalises through placeholders rather than hardcoded fictional names", () => {
    for (const item of PERSONAS) for (const mix of item.mixes) for (const step of mix.steps) {
      if (step.channel !== "phone") expect(step.message).toContain("{{First Name}}");
      expect(step.message).not.toMatch(/\b(Chris|Jordan|Morgan|Avery|Taylor|Alex|Priya|Jamie|Sam)\b/);
    }
  });
});


describe("built-in call talk tracks", () => {
  const calls = PERSONAS.flatMap(persona => persona.mixes.flatMap(mix => mix.steps.filter(step => step.channel === "phone").map(step => ({ id: `${persona.id}/${mix.id}/${step.title}`, script: step.message }))));
  it("covers the complete call inventory, including inherited calls", () => {
    expect(calls).toHaveLength(7);
    expect(new Set(calls.map(call => call.id)).size).toBe(calls.length);
  });
  it.each(calls)("$id gives the owner a complete spoken conversation", ({ script }) => {

    const lines = script.trim().split("\n");
    const words = script.trim().split(/\s+/u);
    expect(words.length).toBeGreaterThanOrEqual(40);
    expect(words.length).toBeLessThanOrEqual(70);
    // JITM-04 §2.22: private coaching wraps the owner's spoken wording.
    expect(lines[0]).toBe("Say hello and check it's a good time to talk");
    expect(lines.at(-1)).toBe("Agree the next step before you hang up");
    expect(lines[1]).toMatch(/^Hi, I[’']m /u);
    const questions = lines.slice(2, -2);
    expect(questions.length).toBeGreaterThanOrEqual(2);
    expect(questions.length).toBeLessThanOrEqual(3);
    for (const question of questions) expect(question).toMatch(/^[^?]+\?$/u);
    expect(script.match(/\?/gu)).toHaveLength(questions.length);
    expect(lines.at(-2)).toMatch(/^(Thanks|I’ll|Let’s) .+\.$/u);
    expect(script).not.toMatch(/\b(snooze|record|choose|mark done|reminder|workflow)\b/iu);
    // The original call notes contain no merge fields; keep that contract.
    expect(script.match(/\{\{[^}]+\}\}/gu) ?? []).toEqual([]);
  });
});
