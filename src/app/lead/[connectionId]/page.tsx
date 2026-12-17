import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PublicLeadForm } from "@/components/PublicLeadForm";
export const metadata = { title: "Let’s get in touch", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function LeadFormPage({ params }: { params: Promise<{ connectionId: string }> }) {
  const { connectionId } = await params;
  const connection = await prisma.intakeConnection.findFirst({ where: { id: connectionId, kind: "HOSTED_FORM", enabled: true }, select: { id: true, workspace: { select: { name: true, profile: { select: { company: true, website: true } } } } } });
  if (!connection) notFound();
  const businessName = connection.workspace.profile?.company || connection.workspace.name;
  return <>
    <a className="public-skip-link" href="#main-content">Skip to content</a>
    <main id="main-content" tabIndex={-1} className="public-lead-page"><div className="public-lead-brand">{businessName}</div><section className="card"><h1>Let’s get in touch</h1><p>Tell {businessName} a little about what you need.</p><PublicLeadForm connectionId={connection.id} eventId={randomUUID()} businessUrl={connection.workspace.profile?.website?.startsWith("https://") ? connection.workspace.profile.website : null} businessName={businessName} /></section><p className="muted-copy">Powered by <Link className="inline-action" href="/">Jump in the Mix</Link></p></main>
  </>;
}
