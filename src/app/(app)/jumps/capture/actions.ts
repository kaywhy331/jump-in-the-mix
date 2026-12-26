"use server";

import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { browserScope } from "@/lib/browser-scope";
import { timezoneForUser } from "@/lib/display-preferences";
import { searchQuickCaptureContacts } from "@/lib/quick-capture";
import { openReminders, savePhoneReminder, undoPhoneReminder } from "@/lib/phone-reminders";
import { allowPhoneAction, takePhoneReview } from "@/lib/phone-reviews";
import { UserFacingError } from "@/lib/user-facing-error";

const id = z.string().min(1).max(160);
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("take"), id }),
  z.object({ action: z.literal("find"), query: z.string().trim().min(1).max(200) }),
  z.object({ action: z.literal("select"), id }),
  z.object({ action: z.literal("save"), data: z.unknown() }),
  z.object({ action: z.literal("undo"), id: z.string().uuid() })
]);

export async function phoneAction(scope: string, input: z.infer<typeof request>) {
  const { session, user, workspace, impersonation } = await requireWorkspace();
  const owner = { userId: user.id, workspaceId: workspace.id };
  const parsed = request.safeParse(input);
  if (!scope || impersonation || scope !== browserScope(session) || !parsed.success) {
    return { kind: "error" as const, message: "Reopen Quick Add in your own account." };
  }
  const command = parsed.data;
  try {
    if (command.action === "take") return { kind: "draft" as const, review: await takePhoneReview(owner, command.id) };
    if (command.action === "find") {
      const matches = await searchQuickCaptureContacts(workspace.id, command.query);
      return { kind: "found" as const, people: matches.filter(person => !person.archived).slice(0, 5) };
    }
    if (command.action === "select") return { kind: "selected" as const,
      reminders: await openReminders(workspace.id, command.id, await timezoneForUser(user.id)) };
    if (command.action === "undo") {
      await undoPhoneReminder(owner, command.id);
      return { kind: "undone" as const };
    }
    if (!await allowPhoneAction(owner)) throw new UserFacingError("Please wait a moment before saving again.");
    return { kind: "saved" as const, ...await savePhoneReminder(owner, await timezoneForUser(user.id), command.data) };
  } catch (error) {
    return { kind: "error" as const, message: error instanceof UserFacingError ? error.message : "Couldn’t confirm the change. Check Today before trying again." };
  }
}
