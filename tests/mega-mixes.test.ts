import { describe, expect, it } from "vitest";
import { MEGA_MIXES, installedMegaMixKeys, matchedMegaMix, megaMixConfiguration, suggestedMegaMix, type MegaMix } from "@/lib/mega-mixes";
import { workflowConfiguration, validateWorkflow } from "@/lib/mix-workflow-config";
import { startWorkflow, advanceWorkflow, observeWorkflow, recordWorkflowDecision } from "@/lib/mix-workflow-engine";
import type { WorkflowDefinition } from "@/lib/mix-workflow-types";

function definition(blueprint: MegaMix): WorkflowDefinition {
  const ids = Object.fromEntries(blueprint.nodes.map(node => [node.key, node.key]));
  return { ...megaMixConfiguration(blueprint, ids, blueprint.id), revision: 1,
    mixes: blueprint.nodes.map(node => ({ id: node.key, name: node.name, status: "ACTIVE", source: "MEGA_MIX", triggerMode: "MANUAL_START",
      steps: node.steps.map((step, i) => ({ ...step, id: `${node.key}-${i}`, versionId: `${node.key}-v-${i}`, plannedAt: null, anchor: "CALENDAR_DAY", offsetMinutes: null, subject: step.subject ?? null, body: step.body ?? null, script: step.script ?? null })) })) };
}

describe("complete journey blueprints", () => {
  it.each(MEGA_MIXES)("$name has a connected, valid graph with bounded return paths", blueprint => {
    const graph = definition(blueprint);
    expect(() => workflowConfiguration({ rules: graph.rules, gatedStepIds: graph.gatedStepIds, intentionalEnds: graph.intentionalEnds })).not.toThrow();
    expect(validateWorkflow(graph, graph)).toEqual([]);
    const reached = new Set(blueprint.roots), visit = [...blueprint.roots];
    while (visit.length) {
      const key = visit.shift();
      for (const route of blueprint.nodes.find(node => node.key === key)!.paths) if (route.to && !reached.has(route.to)) { reached.add(route.to); visit.push(route.to); }
    }
    expect([...reached].sort()).toEqual(blueprint.nodes.map(node => node.key).sort());
    expect(new Set(blueprint.nodes.map(node => node.key)).size).toBe(blueprint.nodes.length);
  });

  it("waits for a real contractor estimate decision, then follows only the selected path", () => {
    const graph = definition(MEGA_MIXES[0]), start = new Date("2026-09-22T10:00:00Z"), completedAt = new Date("2026-10-04T10:00:00Z");
    const state = startWorkflow(graph, { mixId: "estimate", stepId: null }, start.toISOString());
    observeWorkflow(state, state.visits.map(visit => ({ visitId: visit.id, status: "DONE", outcome: "completed", completedAt: completedAt.toISOString() })));
    const now = new Date(completedAt.getTime() + 11_000);
    advanceWorkflow(state, graph, { now, admittedAt: start });
    expect(state.runs.map(run => run.mixId)).toEqual(["estimate"]);
    expect(state.evaluations[0].status).toBe("WAITING");
    recordWorkflowDecision(state, graph, state.evaluations[0].id, "Estimate accepted", now.toISOString());
    advanceWorkflow(state, graph, { now, admittedAt: start });
    expect(state.runs.map(run => run.mixId)).toEqual(["estimate", "booked"]);
    expect(state.runs.some(run => run.mixId === "review")).toBe(false);
  });

  it("closed estimates finish without starting another campaign, including skipped Beats", () => {
    const graph = definition(MEGA_MIXES[0]), start = new Date("2026-09-22T10:00:00Z");
    const state = startWorkflow(graph, { mixId: "estimate", stepId: null }, start.toISOString());
    observeWorkflow(state, state.visits.map(visit => ({ visitId: visit.id, status: "SKIPPED", outcome: null, completedAt: start.toISOString() })));
    const now = new Date(start.getTime() + 11_000);
    advanceWorkflow(state, graph, { now, admittedAt: start });
    expect(state.runs).toHaveLength(1);
    recordWorkflowDecision(state, graph, state.evaluations[0].id, "Close this journey", now.toISOString());
    advanceWorkflow(state, graph, { now, admittedAt: start });
    expect(state.runs).toHaveLength(1);
    expect(state.transitions[0].target).toBeNull();
  });

  it("starts realtor buyers and sellers on their own paths, which meet at the contract", () => {
    const blueprint = MEGA_MIXES.find(item => item.id === "real-estate")!, graph = definition(blueprint), start = new Date("2026-09-29T10:00:00Z");
    expect(blueprint.roots).toEqual(["buyer", "seller"]);
    for (const [offer, next] of [["buyer-offer", "contract"], ["seller-offer", "contract"]]) {
      const state = startWorkflow(graph, { mixId: offer, stepId: null }, start.toISOString());
      observeWorkflow(state, state.visits.map(visit => ({ visitId: visit.id, status: "DONE", outcome: "completed", completedAt: start.toISOString() })));
      const now = new Date(start.getTime() + 11_000);
      advanceWorkflow(state, graph, { now, admittedAt: start });
      expect(state.evaluations[0].status).toBe("WAITING");
      recordWorkflowDecision(state, graph, state.evaluations[0].id, "Offer accepted", now.toISOString());
      advanceWorkflow(state, graph, { now, admittedAt: start });
      expect(state.runs.map(run => run.mixId)).toEqual([offer, next]);
    }
  });

  it("sends a realtor's after-showing text only once a showing is recorded, and returns a failed contract to the right side", () => {
    const graph = definition(MEGA_MIXES.find(item => item.id === "real-estate")!), start = new Date("2026-09-29T10:00:00Z");
    for (const [from, decision, next] of [["search", "Showing done", "showings"], ["contract", "Deal fell through; buyer keeps looking", "search"], ["contract", "Deal fell through; home back on the market", "listed"]]) {
      const state = startWorkflow(graph, { mixId: from, stepId: null }, start.toISOString());
      observeWorkflow(state, state.visits.map(visit => ({ visitId: visit.id, status: "DONE", outcome: "completed", completedAt: start.toISOString() })));
      const now = new Date(start.getTime() + 11_000);
      advanceWorkflow(state, graph, { now, admittedAt: start });
      expect(state.runs.map(run => run.mixId)).toEqual([from]);
      recordWorkflowDecision(state, graph, state.evaluations[0].id, decision, now.toISOString());
      advanceWorkflow(state, graph, { now, admittedAt: start });
      expect(state.runs.map(run => run.mixId)).toEqual([from, next]);
    }
  });

  it("waits six months before a contractor's repeat-work follow-up", () => {
    const graph = definition(MEGA_MIXES[0]), start = new Date("2026-09-22T10:00:00Z");
    const state = startWorkflow(graph, { mixId: "referral", stepId: null }, start.toISOString());
    observeWorkflow(state, [{ visitId: state.visits[0].id, status: "DONE", outcome: "completed", completedAt: start.toISOString() }]);
    advanceWorkflow(state, graph, { now: new Date(start.getTime() + 11_000), admittedAt: start });
    expect(state.transitions[0].status).toBe("WAITING");
    expect(state.runs).toHaveLength(1);
    advanceWorkflow(state, graph, { now: new Date(start.getTime() + 180 * 86400_000), admittedAt: start });
    expect(state.runs.map(run => run.mixId)).toEqual(["referral", "nurture"]);
  });
});

describe("installed Mega-Mixes", () => {
  it("lists an installation from the earlier Real estate version by its own stages", () => {
    const v1 = { inquiry: "m1", discovery: "m2", proposal: "m3", delivery: "m4", handover: "m5", aftercare: "m6", referral: "m7", nurture: "m8", concern: "m9", later: "m10", quiet: "m11" };
    expect(installedMegaMixKeys({ blueprintId: "real-estate", version: 1, mixIds: v1 }).sort()).toEqual(Object.keys(v1).sort());
    const current = MEGA_MIXES.find(item => item.id === "real-estate")!;
    const ids = Object.fromEntries(current.nodes.map(node => [node.key, `mix-${node.key}`]));
    expect(installedMegaMixKeys({ blueprintId: "real-estate", version: current.version, mixIds: ids })).toEqual(current.nodes.map(node => node.key));
  });
});

describe("the Mega-Mix suggested after the one-person start", () => {
  it("names the Mega-Mix that the marketing example or a single matching business type points to", () => {
    expect(matchedMegaMix(null, "real-estate~not-ready")).toBe("real-estate");
    expect(matchedMegaMix("Professional services", "photography")).toBe("photographer");
    expect(matchedMegaMix("Home services")).toBe("contractor");
    expect(matchedMegaMix("Real estate", null)).toBe("real-estate");
  });

  it("names none when several Mega-Mixes share the business type or none fits it", () => {
    expect(matchedMegaMix("Professional services")).toBeNull();
    expect(matchedMegaMix("Insurance & finance")).toBeNull();
    expect(matchedMegaMix("Other")).toBeNull();
    expect(matchedMegaMix(null, null)).toBeNull();
  });

  it("keeps the Mega-Mix that onboarding and the library preselect unchanged", () => {
    expect(suggestedMegaMix("Professional services")).toBe("consultant");
    expect(suggestedMegaMix("Insurance & finance")).toBe("contractor");
    expect(suggestedMegaMix(null, "consulting~proposal-sent")).toBe("consultant");
    expect(suggestedMegaMix("Real estate")).toBe("real-estate");
  });
});


describe("built-in call talk tracks", () => {
  const calls = MEGA_MIXES.flatMap(mix => mix.nodes.flatMap(node => node.steps.filter(step => step.channel === "PHONE_CALL").map(step => ({ id: `${mix.id}/${node.key}/${step.name}`, script: step.script! }))));
  it("covers the complete call inventory, including inherited calls", () => {
    expect(calls).toHaveLength(43);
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

describe("next-step hints preserve saved decisions", () => {
  const choices = [
    ["contractor", "later", "Ready to discuss the project", "inquiry"],
    ["contractor", "later", "Estimate sent; ready to revisit", "estimate"],
    ["contractor", "later", "Booked job ready to resume", "booked"],
    ["real-estate", "later", "Ready to talk about buying", "buyer-consult"],
    ["real-estate", "later", "Ready to talk about selling", "listing-consult"],
    ["consultant", "later", "Ready to resume", "discovery"],
    ["photographer", "later", "Ready to resume", "discovery"],
    ["recruiter", "candidate-later", "Ready to reconnect", "candidate"],
    ["recruiter", "client-later", "Ready to reconnect", "client"],
    ["real-estate", "listing-consult", "Listing agreed", "listed"]
  ];
  it.each(choices)("%s/%s keeps the legacy %s decision reaching %s", (id, source, legacy, target) => {
    const current = MEGA_MIXES.find(mix => mix.id === id)!;
    const saved = structuredClone(current);
    // Model the original persisted configuration, not a migration of that data.
    const savedPath = saved.nodes.find(node => node.key === source)!.paths.find(path => path.to === target)!;
    savedPath.label = legacy;
    const before = definition(saved), after = definition(current);
    const withoutCopy = (graph: WorkflowDefinition) => graph.rules.map(rule => ({ ...rule, routes: rule.routes.map(({ label: _label, outcome: _outcome, ...route }) => route) }));
    expect(withoutCopy(after)).toEqual(withoutCopy(before));
    for (const graph of [before, after]) {
      const rule = graph.rules.find(item => item.source.mixId === source)!;
      const route = rule.routes.find(item => item.target?.mixId === target)!;
      expect(new Set(rule.routes.map(item => item.outcome)).size).toBe(rule.routes.length);
      expect(route.outcome).toBe(route.label);
      const start = new Date("2026-09-22T10:00:00Z");
      const state = startWorkflow(graph, { mixId: source, stepId: null }, start.toISOString());
      observeWorkflow(state, state.visits.map(visit => ({ visitId: visit.id, status: "DONE", outcome: "completed", completedAt: start.toISOString() })));
      const now = new Date(start.getTime() + 11_000);
      advanceWorkflow(state, graph, { now, admittedAt: start });
      recordWorkflowDecision(state, graph, state.evaluations[0].id, route.outcome, now.toISOString());
      advanceWorkflow(state, graph, { now, admittedAt: start });
      expect(state.runs.map(run => run.mixId)).toEqual([source, target]);
    }
  });
  it.each(choices)("%s/%s keeps the hint on %s", (id, source, legacy, target) => {
    const path = MEGA_MIXES.find(mix => mix.id === id)!.nodes.find(node => node.key === source)!.paths.find(path => path.to === target)!;
    expect(path.label).toBe(`${legacy} — ${legacy === "Listing agreed" ? "agreement signed" : "at the agreed time"}`);
  });
});

it("keeps the service-specific completion milestone in the call wording", () => {
  for (const [id, milestone] of [["consultant", "Delivery complete"], ["photographer", "Shoot completed"]]) {
    const call = MEGA_MIXES.find(mix => mix.id === id)!.nodes.find(node => node.key === "delivery")!.steps.find(step => step.channel === "PHONE_CALL")!;
    expect(call.script).toContain(milestone);
  }
});
