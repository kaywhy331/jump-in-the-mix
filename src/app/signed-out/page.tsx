import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { getCurrentSession } from "@/lib/auth";
import { SignedOutCleanup } from "@/components/SignedOutCleanup";

// The page part of the title matches the H1 (JITM-10 §2.22).
export const metadata: Metadata = { title: "You’re signed out" };

export default async function SignedOutPage({ searchParams }: { searchParams: Promise<{ everywhere?: string }> }) {
  if (await getCurrentSession()) redirect("/jumps");
  const { everywhere } = await searchParams;
  return <AuthCard><SignedOutCleanup /><h1>You’re signed out</h1><p>{everywhere ? "All your sessions have been signed out." : "Your session on this browser has ended."}</p><a className="button primary" href="/login">Sign in</a><div className="auth-footer"><a href="/">Back to home</a></div></AuthCard>;
}
