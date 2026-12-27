import { redirect } from "next/navigation";
import Link from "next/link";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Follow-up reminder" };

export default async function Reminder({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { workspace, user, impersonation } = await requireWorkspace();
  const { ref } = await searchParams;
  // Resolve only a receipt for the signed-in owner. Recheck the original occurrence
  // after unlocking or signing back in, including a change to its scheduled time.
  if (!impersonation && typeof ref === "string" && /^[a-f0-9]{64}$/.test(ref)) {
    const receipt = await prisma.followUpPushDelivery.findFirst({
      where: {
        id: ref, workspaceId: workspace.id, subscription: { userId: user.id, workspaceId: workspace.id },
        jump: { workspaceId: workspace.id, status: "PENDING", scheduledAt: { lte: new Date() },
          contact: { workspaceId: workspace.id, archivedAt: null, OR: [{ relationshipState: null }, { relationshipState: { doNotContact: false } }] } }
      },
      select: { scheduledAt: true, jump: { select: { id: true, scheduledAt: true } } }
    });
    if (receipt && +receipt.scheduledAt === +receipt.jump.scheduledAt) {
      redirect("/jumps?source=push&jump=" + encodeURIComponent(receipt.jump.id));
    }
  }
  return <div className="page"><h1>Follow-up reminder</h1>
    <p>This reminder is no longer current. Check Today for your latest follow-ups.</p>
    <Link href="/jumps" className="button primary">Open Today</Link></div>;
}
