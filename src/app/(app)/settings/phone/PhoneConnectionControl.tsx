"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useConfirmDialog } from "@/components/useConfirmDialog";
import { configurePhone } from "./actions";

export function PhoneConnectionControl({ kind, scope, status }: { kind: string; scope: string;
  status: { canRead: boolean; expires: string; used: string | null } | null }) {
  const router = useRouter();
  const [confirm, dialog] = useConfirmDialog();
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secret, show] = useState("");
  const [notice, report] = useState("");
  async function change(disconnect: boolean) {
    if (busy) return;
    if (status && !await confirm({ title: disconnect ? "Disconnect this key?" : "Replace this key?",
      description: "The current key will stop working. Unopened drafts from it will be removed. Saved follow-ups stay in place.",
      confirmLabel: disconnect ? "Disconnect" : "Replace key", danger: true })) return;
    setBusy(true); report(""); show("");
    try {
      const result = await configurePhone(scope, kind, disconnect ? "off" : read ? "read" : "draft");
      if ("error" in result) report(result.error);
      else { if ("key" in result && result.key) show(result.key); else report("Disconnected. Your saved work is unchanged."); router.refresh(); }
    } catch { report("Couldn’t confirm the change. Refresh to check this connection."); }
    finally { setBusy(false); }
  }
  return <div className="phone-grant">
    {status && <p>{status.canRead ? "Drafts and summaries" : "Drafts only"} · Expires {status.expires}. {status.used ? "Last used " + status.used : "No requests yet."}</p>}
    {secret ? <>
      <label className="field"><span>Copy your key now. It appears once.</span>
        <input readOnly autoComplete="off" value={secret} onFocus={e => e.currentTarget.select()} /></label>
      <button className="button" onClick={() => show("")}>Hide key</button>
    </> : <>
      <label className="checkbox-label"><input type="checkbox" checked={read} onChange={e => setRead(e.target.checked)} />
        Allow the new key to read Today and explain a person’s Journey</label>
      <p className="muted-copy">This shares names, tasks, dates and recent Beat information with the connected service. Anyone with the key gets that access.</p>
      <div className="card-actions"><button className="button" disabled={busy} onClick={() => change(false)}>{busy ? "Updating…" : status ? "Replace key" : "Create private key"}</button>
        {status && <button className="button" disabled={busy} onClick={() => change(true)}>Disconnect</button>}</div>
    </>}
    <p role="status">{notice}</p>{dialog}
  </div>;
}
