import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireWorkspace } from "@/lib/auth";
import { browserScope } from "@/lib/browser-scope";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { BackLink } from "@/components/BackLink";
import { PhoneCapture } from "./PhoneCapture";

export const metadata = { title: "Quick Add · Phone", referrer: "no-referrer" as const };

export default async function CapturePage({ searchParams }: {
  searchParams: Promise<{ review?: string; paste?: string; person?: string }>
}) {
  const { session, user, impersonation, workspace } = await requireWorkspace();
  const [params, display] = await Promise.all([searchParams, displayPreferencesForUser(user.id)]);
  const reviewId = typeof params.review === "string" ? params.review : "";
  const scope = browserScope(session);
  const person = !impersonation && !reviewId && typeof params.person === "string" ?
    await prisma.contact.findFirst({ where: { workspaceId: workspace.id, id: params.person, archivedAt: null }, select: { displayName: true, company: true } }) : null;
  return <div className="page phone-capture">
    <div className="phone-links">
      <BackLink href="/jumps" label="Today" />
      <Link href="/settings/phone">Phone settings</Link>
    </div>
    {impersonation || !scope ? <p>Sign in to your own account to review a follow-up.</p> :
      <PhoneCapture key={scope + reviewId + person?.displayName} initialName={person?.displayName} initialCompany={person?.company} scope={scope} reviewId={reviewId} paste={!!params.paste} timezone={display.timeZone} locale={display.locale} />}
  </div>;
}
