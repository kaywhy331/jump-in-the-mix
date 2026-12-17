import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  consumeRateLimit: vi.fn(),
  getRequestMetadata: vi.fn(),
  findUnique: vi.fn(),
  transaction: vi.fn(),
  updateMany: vi.fn(),
  activityCreate: vi.fn()
}));

vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: mocks.consumeRateLimit }));
vi.mock("@/lib/request-context", () => ({ getRequestMetadata: mocks.getRequestMetadata }));
vi.mock("@/lib/review-requests", () => ({
  hashReviewToken: (token: string) => `hash:${token}`,
  reviewResponseStatus: (rating: number) => (rating >= 4 ? "HAPPY" : "NEEDS_ATTENTION")
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    reviewRequest: { findUnique: mocks.findUnique },
    $transaction: mocks.transaction
  }
}));

import { PATCH } from "../src/app/api/reviews/[token]/route";

describe("PATCH /api/reviews/[token]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.consumeRateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
    mocks.getRequestMetadata.mockResolvedValue({ ipAddress: "203.0.113.10", userAgent: "vitest" });
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      reviewRequest: { updateMany: mocks.updateMany },
      contactActivity: { create: mocks.activityCreate }
    }));
  });

  it("marks a READY review request as OPENED once and records activity", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "req-1",
      workspaceId: "ws-1",
      contactId: "c-1",
      status: "READY",
      expiresAt: new Date(Date.now() + 60_000)
    });
    const res = await PATCH(new Request("https://jumpinthemix.com/api/reviews/tok", { method: "PATCH" }), {
      params: Promise.resolve({ token: "tok" })
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ opened: true });
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.activityCreate).toHaveBeenCalledTimes(1);
  });

  it("is a no-op when already OPENED", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "req-1",
      workspaceId: "ws-1",
      contactId: "c-1",
      status: "OPENED",
      expiresAt: new Date(Date.now() + 60_000)
    });
    const res = await PATCH(new Request("https://jumpinthemix.com/api/reviews/tok", { method: "PATCH" }), {
      params: Promise.resolve({ token: "tok" })
    });
    expect(res.status).toBe(200);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});

