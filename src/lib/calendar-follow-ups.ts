import { contactSearchFilters } from "@/lib/contact-identity";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

// Reuse the calendar's civil-day boundaries, including 23- and 25-hour days.
// Only one count per day crosses the database boundary on the overview.
export async function calendarFollowUpCounts(workspaceId: string, boundaries: Date[], search: string) {
  const windows = boundaries.slice(1).map((end, i) => Prisma.sql`(
    ${i}::int,
    ${boundaries[i].toISOString()}::timestamptz AT TIME ZONE 'UTC',
    ${end.toISOString()}::timestamptz AT TIME ZONE 'UTC'
  )`);
  const like = "%" + search + "%";
  const rows = await prisma.$queryRaw<Array<{ day: number; total: number }>>(Prisma.sql`
    SELECT w.day, count(*)::int AS total
    FROM (VALUES ${Prisma.join(windows)}) AS w(day, lo, hi)
    JOIN "Jump" j ON j."scheduledAt" >= w.lo AND j."scheduledAt" < w.hi
    JOIN "Contact" c ON c.id = j."contactId" AND c."workspaceId" = j."workspaceId"
    ${search ? Prisma.sql`
      JOIN "Mix" m ON m.id = j."mixId"
      JOIN "StepVersion" v ON v.id = j."stepVersionId"
      JOIN "StepTemplate" t ON t.id = v."stepTemplateId"
    ` : Prisma.empty}
    WHERE j."workspaceId" = ${workspaceId} AND j.status = 'PENDING' AND c."archivedAt" IS NULL
    ${search ? Prisma.sql`AND (j.reason ILIKE ${like} OR c."displayName" ILIKE ${like} OR c.company ILIKE ${like} OR m.name ILIKE ${like} OR t.name ILIKE ${like})` : Prisma.empty}
    GROUP BY w.day
  `);
  return new Map(rows.map(row => [row.day, row.total]));
}

export const followUpPageSize = 20;

export async function calendarFollowUpPage(workspaceId: string, start: Date, end: Date, search: string, page: number, focus?: string) {
  const match = { contains: search, mode: "insensitive" as const };
  const where: Prisma.JumpWhereInput = {
    workspaceId, status: "PENDING", scheduledAt: { gte: start, lt: end }, contact: { workspaceId, archivedAt: null },
    ...(search && { OR: [{ reason: match }, { contact: { OR: contactSearchFilters(search) } }, { mix: { name: match } }, { stepVersion: { stepTemplate: { name: match } } }] })
  };
  // Today and Journey can link directly to a reminder past the first page.
  if (focus) {
    const jump = await prisma.jump.findFirst({ where: { ...where, id: focus }, select: { scheduledAt: true } });
    if (jump) {
      const preceding = await prisma.jump.count({ where: { ...where, AND: [{ OR: [
        { scheduledAt: { lt: jump.scheduledAt } }, { scheduledAt: jump.scheduledAt, id: { lt: focus } }
      ] }] } });
      page = Math.floor(preceding / followUpPageSize) + 1;
    }
  }
  const items = await prisma.jump.findMany({
    where, orderBy: [{ scheduledAt: "asc" }, { id: "asc" }], skip: (page - 1) * followUpPageSize, take: followUpPageSize,
    select: {
      id: true, contactId: true, scheduledAt: true, snoozedUntil: true, contact: { select: { displayName: true, company: true } },
      mix: { select: { name: true } }, stepVersion: { select: { stepTemplate: { select: { name: true } } } },
      mixStep: { select: { sendTimeMinutes: true, plannedAt: true, anchor: true } }, automatedDelivery: { select: { id: true } }
    }
  });
  return { items, page };
}
