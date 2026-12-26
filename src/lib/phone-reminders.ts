import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseCalendarTime, localCalendarTime } from "@/lib/calendar-time";
import { createOneTimeFollowUp } from "@/lib/one-time-follow-up";
import { resolveSnooze } from "@/lib/snooze-schedule";
import { workflowDefinition, workflowState } from "@/lib/mix-workflow";
import { workflowDecisionRulesForVisit } from "@/lib/mix-workflow-engine";
import type { OpenReminder } from "@/lib/phone-capture";
import type { Owner } from "@/lib/phone-reviews";
import { UserFacingError } from "@/lib/user-facing-error";
import { hashConnectionToken } from "@/lib/connection-tokens";

const reachable = { archivedAt: null, OR: [{ relationshipState: null }, { relationshipState: { doNotContact: false } }] };
export async function openReminders(workspaceId: string, contactId: string, timezone: string): Promise<OpenReminder[]> {
  const rows = await prisma.jump.findMany({
    where: { workspaceId, contactId, status: "PENDING", contact: { workspaceId, ...reachable } },
    select: { id: true, reason: true, scheduledAt: true, updatedAt: true, workflowVisitId: true,
      mix: { select: { name: true } }, workflowInstance: { select: { workspaceId: true, contactId: true, revision: true, status: true, definition: true, state: true } } },
    orderBy: [{ scheduledAt: "asc" }, { id: "asc" }], take: 12
  });
  return rows.map(row => {
    const run = row.workflowInstance;
    const base = { id: row.id, title: row.reason, version: row.updatedAt.toISOString(), when: localCalendarTime(row.scheduledAt, timezone), mix: row.mix.name };
    if (!run || run.status !== "ACTIVE" || run.contactId !== contactId || run.workspaceId !== workspaceId) return { ...base, decisions: [] };
    const def = workflowDefinition(run.definition);
    const rules = workflowDecisionRulesForVisit(def, workflowState(run.state), row.workflowVisitId)
      .filter(rule => rule.routes.some(route => route.when === "OUTCOME"));
    // Complex parallel decisions stay in Today's full review.
    if (rules.length !== 1 || rules[0].mode !== "CHOICE") return { ...base, decisions: [] };
    const decisions = rules[0].routes.flatMap(route => {
      if (route.when !== "OUTCOME") return [];
      const target = def.mixes.find(m => m.id === route.target?.mixId);
      if (route.target && target?.status !== "ACTIVE") return [];
      const beat = route.target?.stepId ? target?.steps.find(s => s.id === route.target?.stepId) : target?.steps[0];
      return [{ ruleId: rules[0].id, outcome: route.outcome, delayMinutes: route.delayMinutes,
        destination: target ? [target.name, beat?.name].filter(Boolean).join(" · ") : "This path ends", replaces: route.replace }];
    });
    return { ...base, revision: run.revision, decisions };
  });
}

const input = z.object({
  requestId: z.string().uuid(), contactId: z.string().min(1).max(160), reason: z.string().trim().min(1).max(200),
  when: z.string().max(16), channel: z.enum(["PHONE_CALL", "EMAIL", "SMS"]),
  existing: z.object({ id: z.string().min(1).max(160), version: z.string().datetime() }).optional()
}).strict();
const savedSchema = z.object({
  jumpId: z.string(), version: z.string(), prior: z.object({ when: z.string(), snooze: z.string().nullable() }).nullable(),
  hash: z.string(), undone: z.boolean()
});
const conflict = "This reminder has changed. Open Today to review the latest version.";
export async function savePhoneReminder(owner: Owner, timezone: string, value: unknown) {
  const parsed = input.safeParse(value);
  if (!parsed.success) throw new UserFacingError("Check the person, reminder and time.");
  const data = parsed.data;
  const { userId, workspaceId } = owner;
  const key = "phone-reminder:" + userId + ":" + data.requestId;
  const hash = hashConnectionToken(JSON.stringify(data));
  const scheduledAt = parseCalendarTime(data.when, timezone);
  const result = await prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR NO KEY UPDATE`;
    const receipt = await tx.idempotencyKey.findUnique({ where: { workspaceId_key: { workspaceId, key } } });
    if (receipt) {
      const previous = savedSchema.parse(receipt.response);
      if (previous.hash !== hash || previous.undone) throw new UserFacingError("This review was already used. Check Today before starting another.");
      return previous;
    }
    if (+scheduledAt <= Date.now()) throw new UserFacingError("Choose a future time for this reminder.");
    const contact = await tx.contact.findFirst({ where: { workspaceId, id: data.contactId, ...reachable }, select: { id: true } });
    if (!contact) throw new UserFacingError("Choose an active contact who accepts follow-ups.");
    const pending = { workspaceId, contactId: contact.id, status: "PENDING" as const };
    let jumpId: string;
    let prior = null;
    if (data.existing) {
      const current = await tx.jump.findFirst({ where: { ...pending, id: data.existing.id, updatedAt: new Date(data.existing.version) } });
      if (!current) throw new UserFacingError(conflict);
      const move = resolveSnooze({ chosen: scheduledAt, baseScheduledAt: current.baseScheduledAt ?? (current.snoozedUntil ? null : current.scheduledAt) });
      if (!move.ok || scheduledAt <= current.scheduledAt) throw new UserFacingError("Choose a time later than the current follow-up.");
      prior = { when: current.scheduledAt.toISOString(), snooze: current.snoozedUntil?.toISOString() ?? null };
      jumpId = current.id;
      const changed = await tx.jump.updateMany({ where: { ...pending, id: jumpId, updatedAt: current.updatedAt },
        data: { scheduledAt: move.scheduledAt, snoozedUntil: move.scheduledAt } });
      if (!changed.count) throw new UserFacingError(conflict);
    } else {
      if (await tx.jump.count({ where: { ...pending, reason: { equals: data.reason, mode: "insensitive" } } })) {
        throw new UserFacingError("This person already has that follow-up. Move it instead or choose a different task.");
      }
      const call = data.channel === "PHONE_CALL";
      jumpId = await createOneTimeFollowUp(tx, { workspaceId, contactId: contact.id, actorUserId: userId,
        scheduledAt, reason: data.reason, channel: data.channel, key,
        content: { subject: data.channel === "EMAIL" ? "Following up" : null,
          body: call ? null : "Hi {{First Name}}, I wanted to follow up on our last conversation. Is this still a good time?",
          script: call ? data.reason : null } });
    }
    const jump = await tx.jump.findUniqueOrThrow({ where: { id: jumpId }, select: { updatedAt: true } });
    const response = { jumpId, version: jump.updatedAt.toISOString(), prior, hash, undone: false };
    await tx.idempotencyKey.create({ data: { workspaceId, key, response, expiresAt: new Date(Date.now() + 86400000) } });
    await tx.auditLog.create({ data: { workspaceId, actorUserId: userId, actorType: "USER", entityType: "Jump", entityId: jumpId,
      action: prior ? "phone.snooze" : "phone.reminder", source: "quick-add" } });
    return response;
  });
  return { jumpId: result.jumpId, moved: !!result.prior };
}

export async function undoPhoneReminder({ userId, workspaceId }: Owner, requestId: string) {
  const key = "phone-reminder:" + userId + ":" + requestId;
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR NO KEY UPDATE`;
    const receipt = await tx.idempotencyKey.findUnique({ where: { workspaceId_key: { workspaceId, key } } });
    if (!receipt || receipt.expiresAt <= new Date()) throw new UserFacingError("The undo window has closed.");
    const record = savedSchema.parse(receipt.response);
    if (record.undone) return;
    const changed = await tx.jump.updateMany({
      where: { workspaceId, id: record.jumpId, status: "PENDING", updatedAt: new Date(record.version),
        ...(record.prior ? {} : { manualOnly: true, mix: { source: "ONE_TIME" } }) },
      data: record.prior ? { scheduledAt: new Date(record.prior.when), snoozedUntil: record.prior.snooze && new Date(record.prior.snooze) || null } : { status: "CANCELED" }
    });
    if (!changed.count) throw new UserFacingError(conflict);
    await tx.idempotencyKey.update({ where: { id: receipt.id }, data: { response: { ...record, undone: true } } });
    await tx.auditLog.create({ data: { workspaceId, actorType: "USER", actorUserId: userId, entityType: "Jump", entityId: record.jumpId, action: "phone.undo", source: "quick-add" } });
  });
}
