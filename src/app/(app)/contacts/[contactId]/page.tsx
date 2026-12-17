import type { Metadata } from "next";
import { ContactProfile, type ContactProfileSearchParams } from "@/components/ContactProfile";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function generateMetadata({ params }: { params: Promise<{ contactId: string }> }): Promise<Metadata> {
  const [{ contactId }, { workspace }] = await Promise.all([params, requireWorkspace()]);
  const contact = await prisma.contact.findFirst({ where: { id: contactId, workspaceId: workspace.id }, select: { displayName: true } });
  return { title: contact?.displayName || "Page not found" };
}

export default async function ContactDetailPage({ params, searchParams }: { params: Promise<{ contactId: string }>; searchParams: Promise<ContactProfileSearchParams> }) {
  const [{ contactId }, query] = await Promise.all([params, searchParams]);
  return <ContactProfile contactId={contactId} query={query} />;
}
