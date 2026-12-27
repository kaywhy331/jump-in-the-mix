import Link from "next/link";
import { requireWorkspace } from "@/lib/auth";
import { browserScope } from "@/lib/browser-scope";
import { BackLink } from "@/components/BackLink";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { formatDateTime } from "@/lib/format";
import { PhoneConnectionControl } from "./PhoneConnectionControl";

export const metadata = { title: "Phone & assistants" };

export default async function PhoneSettings() {
  const { session, workspace, user, impersonation } = await requireWorkspace();
  const canConnect = !impersonation && workspace.ownerId === user.id;
  const display = await displayPreferencesForUser(user.id);
  const grants = canConnect ? await prisma.phoneConnection.findMany({
    where: { workspaceId: workspace.id, userId: user.id, expiresAt: { gt: new Date() } },
    select: { kind: true, canRead: true, lastUsedAt: true, expiresAt: true }
  }) : [];
  const link = (path: string) => new URL(path, env.appUrl).href;
  return <div className="page phone-setup">
    <BackLink href="/settings" label="Settings" />
    <h1>Phone &amp; assistants</h1>
    <section className="card">
      <h2>After a call</h2>
      <p>Speak or paste a promise, choose the person and review the reminder.</p>
      {!impersonation && <Link className="button primary" href="/jumps/capture">Try Quick Add</Link>}
      <details><summary>Add a phone shortcut</summary>
        <p>Bookmark <code>{link("/jumps/capture")}</code> or add it to your home screen. On an iPhone, a shortcut with Open URLs can open this page by voice.</p>
        <p>On a supported Android browser, install Jump in the Mix. Share selected text to it, or copy the text and paste it in Quick Add.</p>
      </details>
      <Link href="/settings/notifications">Set up private reminders</Link>
    </section>
    <section className="card">
      <h2>Connected assistants</h2>
      <p>Connections can prepare a draft for one person. You review it in the app before saving. Keys expire after 90 days.</p>
      <p>Drafts are encrypted. Open them within 10 minutes. The app removes a draft when you open it and clears expired drafts during cleanup.</p>
      {canConnect ? (["shortcut", "assistant"] as const).map(kind => {
        const match = grants.find(g => g.kind === kind);
        return <details key={kind}>
          <summary>{kind === "shortcut" ? "Siri Shortcut" : "Desktop assistant"} · {match ? "Connected" : "Set up"}</summary>
          {kind === "shortcut" ? <ol>
            <li>In Shortcuts, create a shortcut with Dictate Text or receive text from the share sheet.</li>
            <li>Use Get Contents of URL with POST to <code>{link("/api/webhooks/phone")}</code>.</li>
            <li>Add an Authorization header with <code>Bearer </code> followed by your key.</li>
            <li>Choose JSON. Set <code>action</code> to <code>prepare_follow_up</code> and <code>text</code> to the input from the first step.</li>
            <li>Get the dictionary value <code>url</code> and use Open URLs to review. Keep this shortcut private.</li>
          </ol> : <>
            <p>Use an assistant that supports a local MCP server. Your assistant can suggest a person, reason, date, time and outcome for review.</p>
            <p><a href="/jump-in-the-mix.mjs" download>Download the connector</a> and run it with Node 20 or later. In the assistant’s local tool settings, use <code>node</code> with the full file path as its argument.</p>
            <p>Set <code>JITM_URL</code> to <code>{env.appUrl}</code> and store the key in the private <code>JITM_KEY</code> environment variable.</p>
          </>}
          <PhoneConnectionControl scope={browserScope(session)!} kind={kind}
            status={match ? { canRead: match.canRead, expires: formatDateTime(match.expiresAt, display),
              used: match.lastUsedAt ? formatDateTime(match.lastUsedAt, display) : null } : null} />
        </details>;
      }) : <p>Only the account owner can connect an assistant.</p>}
    </section>
  </div>;
}
