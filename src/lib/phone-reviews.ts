import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashConnectionToken } from "@/lib/connection-tokens";
import { decryptIntegrationCredentials, encryptIntegrationCredentials } from "@/lib/integration-crypto";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";

export const phoneKind = z.enum(["shortcut", "assistant"]);
export const draftSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  name: z.string().trim().max(160).optional(),
  reason: z.string().trim().max(200).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  outcome: z.string().trim().max(160).optional()
}).strict();
export type PhoneDraft = z.infer<typeof draftSchema>;
export type Owner = { workspaceId: string; userId: string };

export async function changeConnection(owner: Owner, kind: z.infer<typeof phoneKind>, access: "off" | "draft" | "read") {
  const key = randomBytes(32).toString("base64url");
  return prisma.$transaction(async tx => {
    const [workspace] = await tx.$queryRaw<{ownerId:string}[]>`SELECT "ownerId" FROM "Workspace" WHERE id = ${owner.workspaceId} FOR NO KEY UPDATE`;
    if (workspace?.ownerId !== owner.userId) throw new Error("Only the owner can manage connections.");
    await tx.phoneConnection.deleteMany({ where: { ...owner, kind } });
    const expiresAt = new Date(Date.now() + 90 * 86400000);
    if (access !== "off") await tx.phoneConnection.create({ data: {
      ...owner, kind, canRead: access === "read", tokenHash: hashConnectionToken(key), expiresAt
    } });
    await tx.auditLog.create({ data: { workspaceId: owner.workspaceId, actorType: "USER", actorUserId: owner.userId,
      action: "phone.connection." + access, entityType: "PhoneConnection", source: "settings.phone", metadata: { kind } } });
    return access === "off" ? { removed: true } : { key, expiresAt: expiresAt.toISOString() };
  });
}

export async function resolveConnection(authorization: string | null) {
  const key = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];
  if (!key) return null;
  const grant = await prisma.phoneConnection.findUnique({
    where: { tokenHash: hashConnectionToken(key) },
    select: { id: true, workspaceId: true, userId: true, expiresAt: true, canRead: true, kind: true,
      user: { select: { suspendedAt: true, emailVerifiedAt: true } }, workspace: { select: { ownerId: true } } }
  });
  if (!grant || grant.expiresAt <= new Date() || grant.user.suspendedAt || grant.workspace.ownerId !== grant.userId ||
      !grant.user.emailVerifiedAt || !phoneKind.safeParse(grant.kind).success) return null;
  if (!await prisma.workspaceMember.count({ where: { userId: grant.userId, workspaceId: grant.workspaceId, role: "OWNER" } })) return null;
  return grant;
}

export async function allowPhoneAction(owner: Owner) {
  return (await consumeRateLimit({ scope: "api.phone", identifiers: [owner.workspaceId, owner.userId], limit: 90, windowMs: 3600000, blockMs: 60000 })).allowed;
}

export async function preparePhoneReview(owner: Owner, draft: PhoneDraft, connectionId?: string) {
  const value = draftSchema.parse(draft);
  const review = await prisma.phoneReview.create({ data: {
    userId: owner.userId, workspaceId: owner.workspaceId, connectionId,
    ciphertext: encryptIntegrationCredentials(value), expiresAt: new Date(Date.now() + 10 * 60000)
  }, select: { id: true } });
  return new URL("/jumps/capture?review=" + review.id, env.appUrl).href;
}

// A review id is only a locator. Claim once in a signed-in browser, never on link prefetch.
export async function takePhoneReview(owner: Owner, id: string) {
  if (!z.string().uuid().safeParse(id)) return null;
  return prisma.$transaction(async tx => {
    const now = new Date();
    const where = { id, workspaceId: owner.workspaceId, userId: owner.userId, expiresAt: { gt: now } };
    const review = await tx.phoneReview.findFirst({ where, include: {
      connection: { select: { userId: true, workspaceId: true, kind: true, expiresAt: true, workspace: { select: { ownerId: true } } } }
    } });
    if (!review) return null;
    const source = review.connection;
    if (source && (source.expiresAt <= now || source.userId !== owner.userId || source.workspaceId !== owner.workspaceId || source.workspace.ownerId !== owner.userId)) return null;
    const draft = draftSchema.parse(decryptIntegrationCredentials(review.ciphertext));
    if ((await tx.phoneReview.deleteMany({ where })).count !== 1) return null;
    return { draft, source: source?.kind ?? "share" };
  });
}
