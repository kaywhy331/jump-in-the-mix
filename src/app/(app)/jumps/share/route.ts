import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { allowPhoneAction, preparePhoneReview } from "@/lib/phone-reviews";

export async function POST(request: Request) {
  const fallback = () => NextResponse.redirect(new URL("/jumps/capture?paste=1", env.appUrl), 303);
  const session = await getCurrentSession();
  const workspaceId = session?.user.memberships[0]?.workspaceId;
  if (!workspaceId || !session || session.impersonation || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) return fallback();
  const owner = { workspaceId, userId: session.user.id };
  if (!await allowPhoneAction(owner)) return fallback();
  try {
    const body = await request.formData();
    const text = String(body.get("text") || body.get("title") || "").trim();
    if (!text || text.length > 2000) return fallback();
    return NextResponse.redirect(await preparePhoneReview(owner, { text }), 303);
  } catch { return fallback(); }
}
