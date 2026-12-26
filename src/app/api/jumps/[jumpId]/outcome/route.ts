import { applyJourneyEvent } from "@/lib/journey";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { timezoneForUser } from "@/lib/display-preferences";
import type { Channel, ContactActivityVisibility, JumpOutcome, Prisma } from "@/generated/prisma/client";
import { browserScope } from "@/lib/browser-scope";
import { getCurrentSession } from "@/lib/auth";
import { attachAttemptOutcome, parseAttemptPayload, recordJumpAttempt } from "@/lib/jump-attempts";
import { logicalDateKey, zonedDateTimeToUtc } from "@/lib/jump-schedule";
import { createOneTimeFollowUp } from "@/lib/one-time-follow-up";
import { prisma } from "@/lib/prisma";
import { queueWorkflowForJump, workflowDefinition, workflowState } from "@/lib/mix-workflow";
import { workflowDecisionRulesForVisit } from "@/lib/mix-workflow-engine";
import { mixEndQuestion } from "@/lib/mix-end-question";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getRequestMetadata } from "@/lib/request-context";

const OUTCOMES: JumpOutcome[] = [
  "COMPLETED",
  "CONNECTED",
  "LEFT_VOICEMAIL",
  "NO_ANSWER",
  "NOT_SENT",
  "WRONG_NUMBER",
  "RESCHEDULED",
  "SKIPPED",
  "REOPENED"
];

const CHANNELS: Channel[] = ["SMS", "EMAIL", "PHONE_CALL", "VOICEMAIL", "WHATSAPP"];

const COMPLETE_OUTCOMES: JumpOutcome[] = [
  "COMPLETED",
  "CONNECTED",
  "LEFT_VOICEMAIL",
  "NO_ANSWER",
  "WRONG_NUMBER",
  "RESCHEDULED"
];

type OutcomePayload = {
  review?: unknown;
  outcome?: string;
  note?: string;
  visibility?: string;
  nextDate?: string;
  nextTime?: string;
  requestId?: string;
  attemptId?: unknown;
  attempt?: unknown;
  workflowDecisions?: Array<{ ruleId: string; outcome: string }>;
};

// What the recorded outcome can say about the preparation behind it. "attempt" links the exact
// content that was opened; "unavailable" means nothing was recorded or recoverable; "mismatch"
// means the device held a different payload than the stored attempt, which is left untouched.
type PreparationEvidence = "attempt" | "unavailable" | "mismatch";
const EVIDENCE: PreparationEvidence[] = ["attempt", "unavailable", "mismatch"];
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type StoredResponse = {
  status: "PENDING" | "DONE" | "SKIPPED";
  updatedAt?: string;
  activityId: string;
  nextCommitmentAt: string | null;
  jumpDateId: string | null;
  nextJumpId?: string | null;
  attempt?: { id: string; evidence: PreparationEvidence };
};

function clean(value: unknown, maximum: number): string {
  return typeof value === "string" ? value.trim().slice(0, maximum) : "";
}

function validLogicalDate(value: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== day) return null;
  return { year, month, day };
}

function timeMinutes(value: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(value)) return null;
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

function jsonResponse(value: Prisma.JsonValue | null): StoredResponse | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const object = value as Record<string, unknown>;
  if (!["PENDING", "DONE", "SKIPPED"].includes(String(object.status))) return null;
  const attempt = object.attempt && typeof object.attempt === "object" && !Array.isArray(object.attempt) ? object.attempt as Record<string, unknown> : null;
  return {
    status: object.status as StoredResponse["status"],
    ...(typeof object.updatedAt === "string" ? { updatedAt: object.updatedAt } : {}),
    activityId: String(object.activityId ?? ""),
    nextCommitmentAt: typeof object.nextCommitmentAt === "string" ? object.nextCommitmentAt : null,
    jumpDateId: typeof object.jumpDateId === "string" ? object.jumpDateId : null,
    nextJumpId: typeof object.nextJumpId === "string" ? object.nextJumpId : null,
    ...(attempt && typeof attempt.id === "string" && EVIDENCE.includes(attempt.evidence as PreparationEvidence)
      ? { attempt: { id: attempt.id, evidence: attempt.evidence as PreparationEvidence } }
      : {})
  };
}

/**
 * A Mix that ended here with nothing after it asks what's next for the person (JITM-09 §2.77). A promised next
 * follow-up already answers that. A replay asks again, since its caller lost the first answer. The question is
 * advisory: if it can't be read, the outcome stands.
 */
async function withMixEnd(workspaceId: string, jumpId: string, result: StoredResponse) {
  const mixEnd = !result.nextJumpId && (result.status === "DONE" || result.status === "SKIPPED")
    ? await mixEndQuestion(workspaceId, jumpId).catch(() => null)
    : null;
  return { ...result, mixEnd };
}

function responseJson(value: StoredResponse): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

// Keep the established JSON response shape; carry the row version as response metadata.
function outcomeJson(value: StoredResponse & { duplicate?: boolean; mixEnd?: unknown }) {
  const { updatedAt, ...body } = value;
  return NextResponse.json(body, { headers: updatedAt ? { "X-JITM-Jump-Updated-At": updatedAt } : {} });
}

export async function POST(request: Request, { params }: { params: Promise<{ jumpId: string }> }) {
  const session = await getCurrentSession();
  const membership = session?.user.memberships[0];
  if (!session || !membership) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (session.impersonation) return NextResponse.json({ error: "Administrator support sessions are view-only." }, { status: 403 });

  const requestMetadata = await getRequestMetadata();
  const limit = await consumeRateLimit({
    scope: "api.jump-outcome",
    identifiers: [membership.workspaceId, session.user.id, requestMetadata.ipAddress],
    limit: 90,
    windowMs: 60 * 1000,
    blockMs: 5 * 60 * 1000
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many follow-up updates. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const payload = await request.json().catch(() => null) as OutcomePayload | null;
  const outcome = clean(payload?.outcome, 40).toUpperCase() as JumpOutcome;
  if (!OUTCOMES.includes(outcome)) return NextResponse.json({ error: "Choose a valid outcome." }, { status: 400 });

  const parsedReview = z.object({
    scope: z.string(), version: z.string().datetime(), contactId: z.string(), revision: z.number().int().optional()
  }).strict().optional().safeParse(payload?.review);
  if (!parsedReview.success || (parsedReview.data && (parsedReview.data.scope !== browserScope(session) ||
    !["COMPLETED", "REOPENED"].includes(outcome)))) {
    return NextResponse.json({ error: "Open this follow-up again in your account." }, { status: 409 });
  }
  const review = parsedReview.data;
  const note = clean(payload?.note, 4000) || null;
  const visibility: ContactActivityVisibility = payload?.visibility === "PRIVATE" ? "PRIVATE" : "WORKSPACE";
  const requestId = clean(payload?.requestId, 120) || randomUUID();
  const { jumpId } = await params;
  const idempotencyKey = `jump-outcome:${jumpId}:${requestId}`;

  const existingResponse = await prisma.idempotencyKey.findUnique({
    where: { workspaceId_key: { workspaceId: membership.workspaceId, key: idempotencyKey } },
    select: { response: true }
  });
  const replay = jsonResponse(existingResponse?.response ?? null);
  if (replay) return outcomeJson({ ...await withMixEnd(membership.workspaceId, jumpId, replay), duplicate: true });

  const jump = await prisma.jump.findFirst({
    where: { id: jumpId, workspaceId: membership.workspaceId },
    include: {
      contact: { select: { id: true, displayName: true } },
      workspace: { include: { profile: true } },
      stepVersion: { include: { stepTemplate: true } }
    }
  });
  if (!jump) return NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
  // A refusal carries the follow-up's current status so a retry after a lost response can tell
  // "already recorded" apart from a real conflict.
  if (jump.status === "CANCELED") return NextResponse.json({ error: "This follow-up is no longer active.", status: jump.status }, { status: 409 });
  const decisionInput = z.array(z.object({ ruleId: z.string().min(1).max(160), outcome: z.string().min(1).max(160) }).strict()).max(50).safeParse(payload?.workflowDecisions ?? []);
  if (!decisionInput.success) return NextResponse.json({ error: "Choose valid journey outcomes." }, { status: 400 });
  const decisions = decisionInput.data;
  if (decisions.length) {
    const instance = jump.workflowInstanceId ? await prisma.mixWorkflowInstance.findFirst({ where: { id: jump.workflowInstanceId, workspaceId: membership.workspaceId } }) : null;
    const state = instance ? workflowState(instance.state) : null, definition = instance ? workflowDefinition(instance.definition) : null;
    const rules = definition && state ? workflowDecisionRulesForVisit(definition, state, jump.workflowVisitId) : [];
    if (!instance || instance.status !== "ACTIVE" || new Set(decisions.map(item => item.ruleId)).size !== decisions.length || decisions.some(choice => !rules.some(rule => rule.id === choice.ruleId && rule.routes.some(route => route.when === "OUTCOME" && route.outcome === choice.outcome)))) return NextResponse.json({ error: "These outcomes do not belong to this active Beat. Refresh its journey choices." }, { status: 400 });
  }

  const timezone = await timezoneForUser(session.user.id);
  const rawNextDate = clean(payload?.nextDate, 10);
  const rawNextTime = clean(payload?.nextTime, 5) || "10:00";
  const nextLogicalDate = rawNextDate ? validLogicalDate(rawNextDate) : null;
  const nextMinutes = rawNextDate ? timeMinutes(rawNextTime) : null;
  if (rawNextDate && (!nextLogicalDate || nextMinutes === null)) {
    return NextResponse.json({ error: "Choose a valid next follow-up date and time." }, { status: 400 });
  }
  if (outcome === "RESCHEDULED" && !nextLogicalDate) {
    return NextResponse.json({ error: "Choose when the rescheduled follow-up should happen." }, { status: 400 });
  }
  const nextCommitmentAt = nextLogicalDate && nextMinutes !== null
    ? zonedDateTimeToUtc(nextLogicalDate, nextMinutes, timezone)
    : null;
  if (nextCommitmentAt && nextCommitmentAt <= new Date()) {
    return NextResponse.json({ error: "The next follow-up must be in the future." }, { status: 400 });
  }

  // The tray records against the attempt it opened. When that attempt was never acknowledged the
  // same payload travels again and is created or acknowledged under the create-once rule; a
  // refused mismatch still records the owner's outcome, marked, with the stored row untouched.
  const attemptId = typeof payload?.attemptId === "string" && UUID_V4.test(payload.attemptId) ? payload.attemptId.toLowerCase() : null;
  let evidence: PreparationEvidence = "unavailable";
  if (attemptId) {
    if (payload?.attempt !== undefined && payload?.attempt !== null) {
      try {
        const attemptPayload = parseAttemptPayload(payload.attempt);
        if (attemptPayload.id !== attemptId) throw new RangeError("The attempt does not match its id.");
        const recorded = await recordJumpAttempt({ workspaceId: membership.workspaceId, jumpId: jump.id, payload: attemptPayload });
        evidence = recorded.ok ? "attempt" : recorded.reason === "mismatch" ? "mismatch" : "unavailable";
      } catch {
        evidence = "unavailable";
      }
    } else {
      const known = await prisma.jumpAttempt.findFirst({ where: { id: attemptId, workspaceId: membership.workspaceId, jumpId: jump.id }, select: { id: true } });
      evidence = known ? "attempt" : "unavailable";
    }
  }

  try {
    const result = await prisma.$transaction(async (tx): Promise<StoredResponse> => {
      const already = await tx.idempotencyKey.findUnique({
        where: { workspaceId_key: { workspaceId: membership.workspaceId, key: idempotencyKey } },
        select: { response: true }
      });
      const duplicate = jsonResponse(already?.response ?? null);
      if (duplicate) return duplicate;

      const checked = review ? {
        updatedAt: new Date(review.version), contactId: review.contactId,
        contact: { workspaceId: membership.workspaceId, archivedAt: null,
          OR: [{ relationshipState: null }, { relationshipState: { doNotContact: false } }] }
      } : {};
      if (review) {
        if (!jump.workflowInstanceId || review.revision === undefined || (outcome === "COMPLETED" && decisions.length !== 1)) {
          throw new Error("Reopen the active Beat to review its choices.");
        }
        const current = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "MixWorkflowInstance"
          WHERE id = ${jump.workflowInstanceId} AND "workspaceId" = ${membership.workspaceId}
          AND "contactId" = ${review.contactId} AND revision = ${review.revision} AND status = 'ACTIVE' FOR UPDATE`;
        if (!current.length) throw new Error("This Journey changed. Review the latest Beat in Today.");
      }
      let nextStatus: StoredResponse["status"];
      if (outcome === "REOPENED") {
        const updated = await tx.jump.updateMany({
          where: { id: jump.id, workspaceId: membership.workspaceId, ...checked, status: { in: ["DONE", "SKIPPED"] } },
          data: { status: "PENDING", completedAt: null, completionMethod: null }
        });
        if (updated.count !== 1) throw new Error("This follow-up is not available to reopen.");
        nextStatus = "PENDING";
      } else if (outcome === "RESCHEDULED" && jump.workflowInstanceId && nextCommitmentAt) {
        const updated = await tx.jump.updateMany({ where: { id: jump.id, workspaceId: membership.workspaceId, status: "PENDING" }, data: { scheduledAt: nextCommitmentAt, snoozedUntil: nextCommitmentAt, completedAt: null, completionMethod: null } });
        if (updated.count !== 1) throw new Error("This follow-up is no longer pending.");
        nextStatus = "PENDING";
      } else if (outcome === "NOT_SENT") {
        if (jump.status !== "PENDING") throw new Error("This follow-up is no longer pending.");
        nextStatus = "PENDING";
      } else if (outcome === "SKIPPED") {
        const updated = await tx.jump.updateMany({
          where: { id: jump.id, workspaceId: membership.workspaceId, status: "PENDING" },
          data: { status: "SKIPPED", completedAt: new Date(), completionMethod: "outcome:skipped" }
        });
        if (updated.count !== 1) throw new Error("This follow-up is no longer pending.");
        nextStatus = "SKIPPED";
      } else {
        const updated = await tx.jump.updateMany({
          where: { id: jump.id, workspaceId: membership.workspaceId, ...checked, status: "PENDING" },
          data: { status: "DONE", completedAt: new Date(), completionMethod: `outcome:${outcome.toLowerCase()}` }
        });
        if (updated.count !== 1 || !COMPLETE_OUTCOMES.includes(outcome)) throw new Error("This follow-up is no longer pending.");
        nextStatus = "DONE";
      }

      if (outcome === "CONNECTED") await applyJourneyEvent(tx, { workspaceId: membership.workspaceId, contactId: jump.contactId, eventKey: `call:${jump.id}:${requestId}`, eventType: "CONVERSATION_STARTED", source: "Connected call", actorUserId: session.user.id });
      await queueWorkflowForJump(tx, membership.workspaceId, jump.id, nextStatus === "DONE" || nextStatus === "SKIPPED" ? decisions : undefined, requestId);

      // The next promise is one follow-up at exactly the chosen time, whatever plan the person is on.
      // It carries the same channel and wording forward; the owner can change the draft on Today.
      let nextJumpId: string | null = null;
      if (nextCommitmentAt && !(outcome === "RESCHEDULED" && jump.workflowInstanceId)) {
        const snapshot = (jump.templateSnapshot && typeof jump.templateSnapshot === "object" && !Array.isArray(jump.templateSnapshot) ? jump.templateSnapshot : {}) as Record<string, unknown>;
        const text = (value: unknown) => typeof value === "string" ? value : null;
        const channel = CHANNELS.includes(snapshot.channel as Channel) ? snapshot.channel as Channel : jump.stepVersion.stepTemplate.channel;
        const content = text(snapshot.subject) !== null || text(snapshot.body) !== null || text(snapshot.script) !== null
          ? { subject: text(snapshot.subject), body: text(snapshot.body), script: text(snapshot.script) }
          : { subject: jump.stepVersion.subject, body: jump.stepVersion.body, script: jump.stepVersion.script };
        const reason = outcome === "RESCHEDULED" ? jump.reason : note ? `Next follow-up · ${note.slice(0, 180)}` : "Next follow-up";
        nextJumpId = await createOneTimeFollowUp(tx, {
          workspaceId: membership.workspaceId,
          contactId: jump.contactId,
          actorUserId: session.user.id,
          scheduledAt: nextCommitmentAt,
          reason,
          channel,
          content,
          key: `jump-outcome-next:${jump.id}:${requestId}`
        });
      }

      const activity = await tx.contactActivity.create({
        data: {
          workspaceId: membership.workspaceId,
          contactId: jump.contactId,
          jumpId: jump.id,
          actorUserId: session.user.id,
          kind: "JUMP_OUTCOME",
          outcome,
          channel: jump.stepVersion.stepTemplate.channel,
          visibility,
          summary: note,
          nextCommitmentAt,
          metadata: {
            jumpReason: jump.reason,
            ...(decisions.length && ["DONE", "SKIPPED"].includes(nextStatus) ? { workflowDecisions: decisions } : {}),
            contactName: jump.contact.displayName,
            previousStatus: jump.status,
            nextStatus,
            userAgent: requestMetadata.userAgent,
            ...(attemptId ? { attemptId, preparationEvidence: evidence } : {})
          }
        }
      });
      if (attemptId && evidence === "attempt") {
        await attachAttemptOutcome(tx, { workspaceId: membership.workspaceId, jumpId: jump.id, attemptId, outcomeActivityId: activity.id, recordedAt: new Date() });
      }

      await tx.auditLog.create({
        data: {
          workspaceId: membership.workspaceId,
          actorType: "USER",
          actorUserId: session.user.id,
          action: outcome === "REOPENED" ? "jump.reopen" : "jump.outcome",
          entityType: "Jump",
          entityId: jump.id,
          source: "today.outcome",
          metadata: { outcome, nextStatus, activityId: activity.id, nextJumpId, logicalDate: nextLogicalDate ? logicalDateKey(nextLogicalDate) : null }
        }
      });

      const version = await tx.jump.findFirstOrThrow({ where: { id: jump.id, workspaceId: membership.workspaceId }, select: { updatedAt: true } });
      const response: StoredResponse = {
        status: nextStatus,
        updatedAt: version.updatedAt.toISOString(),
        activityId: activity.id,
        nextCommitmentAt: nextCommitmentAt?.toISOString() ?? null,
        jumpDateId: null,
        nextJumpId,
        ...(attemptId ? { attempt: { id: attemptId, evidence } } : {})
      };
      await tx.idempotencyKey.create({
        data: {
          workspaceId: membership.workspaceId,
          key: idempotencyKey,
          response: responseJson(response),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        }
      });
      return response;
    });

    return outcomeJson(await withMixEnd(membership.workspaceId, jump.id, result));
  } catch (error) {
    const duplicate = await prisma.idempotencyKey.findUnique({
      where: { workspaceId_key: { workspaceId: membership.workspaceId, key: idempotencyKey } },
      select: { response: true }
    });
    const replayAfterRace = jsonResponse(duplicate?.response ?? null);
    if (replayAfterRace) return outcomeJson({ ...await withMixEnd(membership.workspaceId, jump.id, replayAfterRace), duplicate: true });
    // The status read before the transaction can be stale when another request finished first; the
    // refusal reports what the follow-up is now, falling back to that read if the lookup fails.
    const current = await prisma.jump.findFirst({ where: { id: jump.id, workspaceId: membership.workspaceId }, select: { status: true, updatedAt: true } }).catch(() => null);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The follow-up outcome could not be saved.", status: current?.status ?? jump.status },
      { status: 409, headers: current ? { "X-JITM-Jump-Updated-At": current.updatedAt.toISOString() } : {} }
    );
  }
}
