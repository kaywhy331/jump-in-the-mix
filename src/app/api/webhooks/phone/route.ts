import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { allowPhoneAction, draftSchema, preparePhoneReview, resolveConnection } from "@/lib/phone-reviews";
import { env } from "@/lib/env";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { readNextActions } from "@/lib/next-action-reader";
import { readWorkflowPeople } from "@/lib/mix-workflow-analytics";
import { readWorkflowDefinition, workflowDefinition } from "@/lib/mix-workflow";
import { currentPositions } from "@/lib/journey-progress";
import { journeyReason } from "@/lib/journey-reason";
import { formatDateTime } from "@/lib/format";

const commands = z.discriminatedUnion("action", [
  draftSchema.extend({ action: z.literal("prepare_follow_up") }),
  z.object({ action: z.literal("get_today") }).strict(),
  z.object({ action: z.literal("explain_journey"), name: z.string().trim().min(1).max(160) }).strict()
]);
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

// Bearer-only transport for a personal shortcut or the owner's local MCP adapter.
// The grant cannot complete, send, reschedule or create customer records.
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({ error: "Send a JSON request." }, 415);
  const owner = await resolveConnection(request.headers.get("authorization"));
  if (!owner) return reply({ error: "Reconnect this shortcut or assistant in Settings." }, 401);
  if (!await allowPhoneAction(owner)) return reply({ error: "Please try again later." }, 429);
  const parsed = commands.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: "Check the action and use one short request." }, 400);
  const command = parsed.data;
  if (!owner.canRead && command.action !== "prepare_follow_up") return reply({ error: "This connection only prepares drafts." }, 403);
  const { workspaceId, userId } = owner;
  const now = new Date();
  const used = await prisma.phoneConnection.updateMany({ where: { id: owner.id, workspaceId, userId, expiresAt: { gt: now } }, data: { lastUsedAt: now } });
  if (!used.count) return reply({ error: "This connection is no longer active." }, 401);
  if (command.action === "prepare_follow_up") {
    const { action, ...draft } = command;
    const url = await preparePhoneReview(owner, draft, owner.id);
    return reply({ action, url, message: "Open the link within 10 minutes to review. No follow-up has been saved." });
  }
  const display = await displayPreferencesForUser(userId);
  if (command.action === "get_today") {
    const work = await readNextActions(workspaceId, { now, timeZone: display.timeZone });
    const due = work.items.filter(item => item.timing !== "future" && item.status !== "done" && item.status !== "skipped");
    return reply({ state: work.state, count: due.length, timeZone: display.timeZone, items: due.slice(0, 10).map(item => ({
      name: item.contactName, task: item.title, timing: item.timing, due: item.dueAt && formatDateTime(item.dueAt, display),
      url: new URL(item.href, env.appUrl).href
    })) });
  }
  const matches = await prisma.contact.findMany({
    where: { workspaceId, archivedAt: null, displayName: { equals: command.name, mode: "insensitive" } }, take: 2, select: { id: true, displayName: true }
  });
  if (matches.length !== 1) return reply({ message: "Use the exact saved name or choose the person in Journey.", url: new URL("/journey?view=people", env.appUrl).href });
  const contact = matches[0];
  const person = (await readWorkflowPeople(workspaceId, { now, contactId: contact.id })).get(contact.id);
  const current = person && currentPositions(person)[0];
  const saved = current?.instanceId ? await prisma.mixWorkflowInstance.findFirst({
    where: { workspaceId, contactId: contact.id, id: current.instanceId }, select: { definition: true }
  }) : null;
  const definition = saved ? workflowDefinition(saved.definition) : await readWorkflowDefinition(prisma, workspaceId);
  const last = current && await prisma.jump.findFirst({
    where: { workspaceId, contactId: contact.id, mixId: current.mixId, workflowInstanceId: current.instanceId,
      status: { in: ["SKIPPED", "DONE"] }, completedAt: { not: null } },
    orderBy: [{ completedAt: "desc" }, { id: "desc" }],
    select: { status: true, completedAt: true, stepVersion: { select: { stepTemplate: { select: { name: true } } } } }
  });
  return reply({ name: contact.displayName, ...journeyReason(current, definition, last?.completedAt ? {
    name: last.stepVersion.stepTemplate.name, at: last.completedAt, skipped: last.status === "SKIPPED"
  } : undefined, display, now), url: new URL("/journey?contactId=" + contact.id, env.appUrl).href });
}
