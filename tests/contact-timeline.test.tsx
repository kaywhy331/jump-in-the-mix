import { beforeEach, describe, expect, it, vi } from "vitest";
import { groupTimelineItems } from "../src/components/ContactTimeline";
import { GET } from "../src/app/api/contacts/[contactId]/activity/route";

const db = vi.hoisted(() => ({
  contact: { findFirst: vi.fn() },
  contactActivity: { findMany: vi.fn() },
  jump: { findMany: vi.fn() },
  $queryRaw: vi.fn()
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth", () => ({ getCurrentSession: async () => ({ user: { memberships: [{ workspaceId: "workspace" }] } }) }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: vi.fn() }));
vi.mock("@/lib/request-context", () => ({ getRequestMetadata: vi.fn() }));

const summary = "New project inquiry: decision recorded.";
const event = (id: string, occurredAt: string, isGeneratedEvent = true) => ({
  id, occurredAt, isGeneratedEvent, source: "activity" as const, kind: "CUSTOMER_NOTE" as const,
  summary, visibility: "WORKSPACE" as const, outcome: null, channel: null, nextCommitmentAt: null
});

describe("generated History groups", () => {
  const zone = "America/Los_Angeles";
  it("groups identical generated events across UTC midnight within the same local date", () => {
    const items = [event("later", "2026-12-05T01:00:00Z"), event("earlier", "2026-12-04T23:00:00Z")];
    expect(groupTimelineItems(items, zone)).toEqual([items]);
  });

  it("keeps events on opposite sides of local midnight separate even on the same UTC date", () => {
    const items = [event("after", "2026-12-05T08:01:00Z"), event("before", "2026-12-05T07:59:00Z")];
    expect(groupTimelineItems(items, zone)).toEqual(items.map(item => [item]));
  });

  it("preserves personal notes, unclassified records, exact wording and distinct event fields", () => {
    const first = event("first", "2026-12-04T23:00:00Z");
    const note = event("note", first.occurredAt, false);
    const unknown = { ...event("unknown", first.occurredAt), isGeneratedEvent: undefined };
    const different = { ...first, id: "different", summary: `${summary} ` };
    const privateEvent = { ...first, id: "private", visibility: "PRIVATE" as const };
    const last = { ...first, id: "last" };
    expect(groupTimelineItems([first, note, unknown, different, privateEvent, last], zone)).toEqual([[first, last], [note], [unknown], [different], [privateEvent]]);
  });
});

describe("activity GET classification", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.contact.findFirst.mockResolvedValue({ id: "contact" });
    db.jump.findMany.mockResolvedValue([]);
  });

  it("exposes only a derived flag and distinguishes a generated event from an identical personal note", async () => {
    const metadata = [{ workflowInstanceId: "workflow", requestId: "request" }, { conversation: false }, { unknownMarker: "workflow" }, null, { workflowInstanceId: "" }, { workflowInstanceId: 42 }];
    const activities = metadata.map((value, index) => ({ ...event(String(index), "2026-12-04T23:00:00Z"), occurredAt: new Date("2026-12-04T23:00:00Z"), metadata: value }));
    db.$queryRaw.mockResolvedValue(activities.map(item => ({ id: item.id, source: "activity", key: `activity:${item.id}`, occurredAt: item.occurredAt })));
    db.contactActivity.findMany.mockResolvedValue(activities);
    const response = await GET(new Request("http://localhost/api/contacts/contact/activity"), { params: Promise.resolve({ contactId: "contact" }) });
    if (!response) throw new Error("Expected an activity response");
    const payload = await response.json();
    expect(payload.items.map((item: { isGeneratedEvent: boolean }) => item.isGeneratedEvent)).toEqual([true, false, false, false, false, false]);
    for (const item of payload.items) {
      expect(item.summary).toBe(summary);
      expect(item).not.toHaveProperty("metadata");
      expect(item).not.toHaveProperty("workflowInstanceId");
    }
    expect(groupTimelineItems(payload.items, "America/Los_Angeles")).toHaveLength(6);
    expect(db.contact.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "contact", workspaceId: "workspace" } }));
  });
});
