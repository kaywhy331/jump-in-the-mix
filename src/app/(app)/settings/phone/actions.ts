"use server";

import { requireWorkspace } from "@/lib/auth";
import { browserScope } from "@/lib/browser-scope";
import { allowPhoneAction, changeConnection, phoneKind } from "@/lib/phone-reviews";
import { integrationEncryptionConfigured } from "@/lib/integration-crypto";

export async function configurePhone(scope: string, kind: string, access: "off" | "draft" | "read") {
  const { workspace, user, session, impersonation } = await requireWorkspace();
  const parsed = phoneKind.safeParse(kind);
  if (!parsed.success || !["off", "draft", "read"].includes(access) || impersonation ||
    workspace.ownerId !== user.id || scope !== browserScope(session)) return { error: "Sign in as the owner to manage this connection." };
  if (access !== "off" && (!user.emailVerifiedAt || !integrationEncryptionConfigured())) return { error: "Verify your email and check that encrypted reviews are available." };
  const owner = { userId: user.id, workspaceId: workspace.id };
  if (access !== "off" && !await allowPhoneAction(owner)) return { error: "Please wait before creating another connection." };
  return changeConnection(owner, parsed.data, access);
}
