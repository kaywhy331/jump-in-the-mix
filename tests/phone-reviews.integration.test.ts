import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/lib/prisma";
import { changeConnection, preparePhoneReview, resolveConnection, takePhoneReview, type Owner } from "../src/lib/phone-reviews";
import { openReminders, savePhoneReminder, undoPhoneReminder } from "../src/lib/phone-reminders";
import { POST } from "../src/app/api/webhooks/phone/route";

const local = /^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? "");
describe.skipIf(!local).sequential("Owner-reviewed phone updates", () => {
  let owner: Owner, contactId: string;
  beforeAll(async () => {
    const user = await prisma.user.create({ data: { email: randomUUID() + "@example.test", emailVerifiedAt: new Date(), passwordHash: "fixture", name: "Alex" } });
    const workspace = await prisma.workspace.create({ data: { slug: randomUUID(), ownerId: user.id, name: "Phone",
      members: { create: { userId: user.id, role: "OWNER" } }, profile: { create: {} } } });
    owner = { userId: user.id, workspaceId: workspace.id };
    contactId = (await prisma.contact.create({ data: { workspaceId: workspace.id, displayName: "Sam Carter" } })).id;
  });
  afterAll(async () => {
    if (!owner) return;
    await prisma.workspace.delete({ where: { id: owner.workspaceId } });
    await prisma.user.delete({ where: { id: owner.userId } });
  });
  it("separates read consent, encrypts notes and claims a review only once", async () => {
    const grant = await changeConnection(owner, "shortcut", "draft");
    const auth = "Bearer " + grant.key;
    const invoke = (body: unknown) => POST(new Request("https://example.test/api/webhooks/phone", {
      method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify(body)
    }));
    expect((await invoke({ action: "get_today" })).status).toBe(403);
    expect((await invoke({ action: "send" })).status).toBe(400);
    const text = "Ask Sam about the estimate";
    const response = await invoke({ action: "prepare_follow_up", text });
    expect(response.status).toBe(200);
    const url = new URL((await response.json()).url);
    const id = url.searchParams.get("review")!;
    expect(url.href).not.toContain("Sam");
    const row = await prisma.phoneReview.findUniqueOrThrow({ where: { id } });
    expect(JSON.stringify(row.ciphertext)).not.toContain(text);
    expect(await takePhoneReview({ ...owner, userId: "different" }, id)).toBeNull();
    expect(await takePhoneReview({ ...owner, workspaceId: "different" }, id)).toBeNull();
    const results = await Promise.all([takePhoneReview(owner, id), takePhoneReview(owner, id)]);
    expect(results.filter(Boolean)).toEqual([{ draft: { text }, source: "shortcut" }]);
    const unopened = await preparePhoneReview(owner, { text }, row.connectionId!);
    await changeConnection(owner, "shortcut", "off");
    expect(await takePhoneReview(owner, new URL(unopened).searchParams.get("review")!)).toBeNull();
    expect(await resolveConnection(auth)).toBeNull();
    expect((await invoke({ action: "get_today" })).status).toBe(401);
    expect(await prisma.jump.count({ where: { contactId } })).toBe(0);
  });
  it("saves once, moves the existing task and rejects stale updates or undo", async () => {
    const input = { requestId: randomUUID(), contactId, reason: "Prepare estimate", channel: "SMS", when: "2030-03-08T11:00" };
    const save = () => savePhoneReminder(owner, "UTC", input);
    const [first, retry] = await Promise.all([save(), save()]);
    expect(first).toEqual(retry);
    const [task] = await openReminders(owner.workspaceId, contactId, "UTC");
    expect(task.decisions).toHaveLength(0);
    expect(await prisma.jump.findUnique({ where: { id: first.jumpId } })).toMatchObject({ status: "PENDING", manualOnly: true });
    const move = { ...input, requestId: randomUUID(), when: "2030-03-09T11:00", existing: { id: task.id, version: task.version } };
    expect(await savePhoneReminder(owner, "UTC", move)).toEqual({ jumpId: task.id, moved: true });
    await expect(savePhoneReminder(owner, "UTC", { ...move, requestId: randomUUID() })).rejects.toThrow(/changed/);
    await expect(undoPhoneReminder(owner, input.requestId)).rejects.toThrow(/changed/);
    await undoPhoneReminder(owner, move.requestId);
    expect((await openReminders(owner.workspaceId, contactId, "UTC")).map(r => r.when)).toEqual([input.when]);
    await expect(savePhoneReminder(owner, "UTC", { ...input, requestId: randomUUID() })).rejects.toThrow(/already/);
  });
});
