import { describe, expect, it } from "vitest";
import { journeyOutline } from "@/lib/journey-outline";
import { journeyPaths } from "@/lib/journey-paths";
import type { WorkflowRule } from "@/lib/mix-workflow-types";

const edge = (from: string, to: string, label = "Done", limit: number | null = null) => ({from, to, label, limit});
const target = (mixId: string, stepId: string | null = null) => ({ mixId, stepId });

describe("Journey outline", () => {
  it("follows the start, then the branches in rule order, with independent Mixes last", () => {
    const rows = journeyOutline(["annual", "estimate", "visit", "later", "booked", "inquiry"], [
      edge("inquiry", "visit"), edge("visit", "estimate"),
      edge("estimate", "booked", "Accepted"), edge("estimate", "later", "Maybe")
    ]);
    expect(rows.map(r => r.id)).toEqual(["inquiry", "visit", "estimate", "booked", "later", "annual"]);
    expect(rows.map(r => r.depth)).toEqual([0, 0, 0, 1, 1, 0]);
    expect(rows[3]).toMatchObject({ via: "estimate", label: "Accepted", rails: [0] });
    expect(rows[4]).toMatchObject({ via: "estimate", label: "Maybe", rails: [] });
    expect(rows[5].standalone).toBe(true);
  });

  it("keeps all connections, with references for merges and bounded returns", () => {
    const rows = journeyOutline(["C", "B", "A", "D"], [
      edge("A", "B"), edge("A", "C"), edge("B", "D"), edge("C", "D"), edge("D", "A", "Again", 1)
    ]);
    expect(rows.filter(r => !r.reference).map(r => r.id)).toEqual(["A", "B", "D", "C"]);
    expect(rows.filter(r => r.reference).map(r => r.id)).toEqual(["A", "D"]);
    expect(rows.filter(r => r.via)).toHaveLength(5);
  });

  it("covers cycles without repeating cards and folds duplicate paths only in the outline", () => {
    const rows = journeyOutline(["A", "B"], [edge("A","B","Yes"), edge("A","B","Maybe"), edge("B","A")]);
    expect(rows.map(r => r.id)).toEqual(["A", "B", "A"]);
    expect(rows[1].label).toBe("2 paths");
    expect(rows.at(-1)?.reference).toBe(true);
  });

  it("does not leak filtered names or create an extra card for a self-transition", () => {
    const rows = journeyOutline(["A"], [edge("A","A"), edge("A","B"), edge("C","A")]);
    expect(rows).toEqual([{id:"A",depth:0,rails:[],standalone:true}]);
  });
});

describe("Journey previews", () => {
  const rule: WorkflowRule = {
    id: "rule", name: "Estimate", enabled: true, source: target("A","check"), mode: "CHOICE", join: null,
    routes: [
      { id: "won", label: "Won", when: "OUTCOME", outcome: "Accepted", target: target("B","call"), delayMinutes: 60, replace: true, maxVisits: 2 },
      { id: "timeout", label: "Late", when: "TIMEOUT", outcome: "", target: target("C"), delayMinutes: 4320, replace: false, maxVisits: null },
      { id: "end", label: "Stop", when: "OUTCOME", outcome: "Declined", target: null, delayMinutes: 0, replace: false, maxVisits: null }
    ]
  };

  it("keeps source and target Beats, real outcomes, waits and ends without double counting the timeout", () => {
    const result = journeyPaths([rule, { ...rule, enabled: false }]);
    expect(result).toHaveLength(3);
    expect(result[0]).toMatchObject({step:"check",targetStep:"call",condition:"You record “Accepted”",wait:"After 1 hour",endsOtherBeats:true,limit:2});
    expect(result[1]).toMatchObject({condition:"No outcome recorded for 3 days",wait:""});
    expect(result[2]).toMatchObject({label:"Declined",to:undefined});
  });

  it("preserves both parallel paths and their join", () => {
    const result = journeyPaths([{...rule,mode:"PARALLEL",join:{mode:"ALL",target:target("D"),cancelRemaining:false},routes:rule.routes.slice(0,2)}]);
    expect(result.filter(row => row.to === "D").map(r => r.from)).toEqual(["B","C"]);
    expect(result[1].condition).toBe("All parallel paths finish");
  });
});
