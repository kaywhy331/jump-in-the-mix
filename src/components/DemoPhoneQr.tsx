"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AppIcon } from "@/components/AppIcon";

type Props = { channel: "text" | "phone"; person: string; phone: string; code: string; onDone: () => void; onClose: () => void };

// Desktop stand-in for the phone handoff: the same draft or number as a QR code shown on a drawn phone.
// The code is drawn from the module matrix, so no markup is injected; the library loads only when needed.
export function DemoPhoneQr({ channel, person, phone, code, onDone, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const finished = useRef(false);
  const [qr, setQr] = useState<{ size: number; path: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const titleId = useId(), descriptionId = useId();
  const firstName = person.split(" ")[0];
  const text = channel === "text";

  useEffect(() => {
    let live = true;
    import("qrcode").then(({ create }) => {
      const { modules } = create(code, { errorCorrectionLevel: "L" });
      let path = "";
      for (let row = 0; row < modules.size; row++) for (let col = 0; col < modules.size; col++) if (modules.get(row, col)) path += `M${col} ${row}h1v1h-1z`;
      if (live) setQr({ size: modules.size, path });
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [code]);
  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.showModal();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  const close = (done: boolean) => { finished.current = done; dialogRef.current?.close(); };

  return <dialog ref={dialogRef} className="confirm-dialog mix-preview-qr-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => event.stopPropagation()} onClose={event => { event.stopPropagation(); if (finished.current) onDone(); else onClose(); }}>
    <div className="mix-preview-qr-header">
      <h2 id={titleId}>Scan to {text ? "text" : "call"} {firstName}</h2>
      <button className="icon-button" type="button" onClick={() => close(false)} aria-label="Close"><AppIcon name="close" /></button>
    </div>
    <p id={descriptionId} className="mix-preview-qr-lede">{text ? "Opens your phone’s messages app with this draft." : "Opens your phone’s calling app, ready to dial."}</p>
    <div className="mix-preview-phone-frame" aria-hidden="true">
      <div className="mix-preview-phone-screen">
        <span className="mix-preview-island" />
        <span className="mix-preview-phone-app"><AppIcon name={text ? "message" : "phone"} />{text ? "Messages" : "Phone"}</span>
        {qr ? <svg className="mix-preview-qr" viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`} shapeRendering="crispEdges" data-demo-qr={channel}><rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" /><path d={qr.path} fill="#000" /></svg>
          : <span className="mix-preview-qr-pending">{failed ? "No code" : "Drawing the code…"}</span>}
        <span className="mix-preview-phone-caption">{text ? `Text ${firstName}` : `Call ${firstName}`}<small>{phone}</small></span>
      </div>
    </div>
    {failed && <p className="mix-preview-hint" role="alert">The code could not be drawn. Close this and try again.</p>}
    <button className="button primary mix-preview-qr-done" type="button" autoFocus onClick={() => close(true)}>Done</button>
  </dialog>;
}
