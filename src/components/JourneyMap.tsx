"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { initials } from "@/lib/format";
import { layoutWorkflow } from "@/lib/mix-workflow-layout";
import type { WorkflowRule } from "@/lib/mix-workflow-types";
import type { ProgressCount } from "@/lib/journey-progress";

type Node = {
  id: string; name: string; beats: number; status: string; href: string; count: ProgressCount;
};
type Path = { from: string; to: string; label: string };

export function JourneyRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && !document.activeElement?.closest("form,dialog")) router.refresh();
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("jitm:workflow-updated", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("jitm:workflow-updated", refresh);
    };
  }, [router]);
  return null;
}

export function JourneyScope({ scope, options }: { scope: string; options: { id: string; name: string }[] }) {
  const router = useRouter();
  return <select aria-label="Show Mega-Mix" value={scope} onChange={e => router.push("/journey?megaMix=" + encodeURIComponent(e.target.value))}>
    <option value="">All Mixes</option>
    {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    <option value="none">Not in a Mega-Mix</option>
  </select>;
}

function NodeCard({ node }: { node: Node }) {
  const { count } = node;
  return <Link className="route-node" title={node.name} href={node.href} prefetch={false}>
    <strong>{node.name}</strong><AppIcon name="chevronRight" />
    <small>{node.beats} {node.beats === 1 ? "Beat" : "Beats"}{node.status !== "ACTIVE" && (node.status === "ARCHIVED" ? " · Archived" : " · Paused")}</small>
    <span className="route-here"><b>{count.total}</b> here
      <span aria-hidden="true">{count.sample.map((name, i) => <i key={i}>{initials(name)}</i>)}</span>
    </span>
    <small data-alert={!!count.attention}>{count.attention ? <><AppIcon name="clock" />{count.attention} need{count.attention === 1 && "s"} attention</> : count.total > 0 ? "On track" : ""}</small>
  </Link>;
}

// Reuse the editor's cycle-safe ranking. Straight runs use the gap between
// cards. Long paths and returns get separate lanes outside the columns.
export function JourneyMap({ nodes, paths, rules }: { nodes: Node[]; paths: Path[]; rules: WorkflowRule[] }) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const beatCount = nodes.reduce((sum, n) => sum + n.beats, 0);
  const vertical = width > 0 && width < 860;
  const w = vertical ? 148 : 190, h = vertical ? 190 : 148;
  const linked = new Set(paths.flatMap(p => [p.from, p.to]));
  const connected = nodes.filter(n => linked.has(n.id));
  const loose = nodes.filter(n => !linked.has(n.id));
  // Keep the first route from each source aligned before laying out branches.
  const ordered = new Set<string>();
  const walk = (id: string) => {
    if (ordered.has(id)) return;
    ordered.add(id);
    for (const route of paths) if (route.from === id) walk(route.to);
  };
  for (const n of connected) if (!paths.some(p => p.to === n.id)) walk(n.id);
  for (const n of connected) walk(n.id);
  const ranked = [...ordered].map(id => connected.find(n => n.id === id)!);
  const { nodes: boxes, width: length, height: breadth } = layoutWorkflow(ranked.map(n => ({ id: n.id, steps: [] })), rules, {
    gap: 36, padding: 36, ports: {}, nodes: Object.fromEntries(nodes.map(n => [n.id, { width: w, height: h }])),
    labels: { gap: { width: vertical ? 24 : 48, height: 24 } }
  });
  const byId = new Map(boxes.map(box => [box.id, box]));
  let lanes = 0;
  const edges = paths.map(({ from, to, label }) => {
    const a = byId.get(from)!, b = byId.get(to)!;
    const x = a.x + w, y = a.y + h / 2, end = b.x, dest = b.y + h / 2;
    const siblings = paths.filter(p => p.to === to);
    const index = siblings.findIndex(p => p.from === from);
    const mid = (x + end) / 2 + (index - (siblings.length - 1)/2) * 16;
    const direct = end > x && end - x < w;
    const lane = direct ? 0 : -40 * lanes++;
    const point = (u: number, v: number) => vertical ? v + "," + u : u + "," + v;
    const d = direct ? "M" + point(x, y) + " L" + point(mid,y) + " L" + point(mid,dest) + " L" + point(end - 4,dest)
      : "M" + point(x,y) + " L" + point(x+20,y) + " L" + point(x+20,lane) + " L" + point(end-20,lane) + " L" + point(end-20,dest) + " L" + point(end-4,dest);
    const cross = direct ? siblings.length > 1 ? y : dest : lane;
    return { d, label, left: vertical ? cross : mid, top: vertical ? mid : cross };
  });
  const buffer = 40 * lanes;
  const totalW = vertical ? breadth + buffer : length, totalH = vertical ? length : breadth + buffer;
  const zoom = scale ?? Math.max(.72, Math.min(1, (width || totalW) / totalW));
  return <div className="route-canvas" ref={frame}>
    {!paths.length ? <div className="route-independent">{nodes.map(node => <NodeCard key={node.id} node={node} />)}</div> :
      <div className="route-scroll" role="region" tabIndex={0} aria-label="Scrollable journey diagram">
        <div style={{ width: totalW * zoom, height: totalH * zoom, margin: "auto", overflow: "hidden" }}>
          <div className="route-graph" style={{ width: totalW, height: totalH, transform: "scale(" + zoom + ")" }}>
            <div style={{ position: "absolute", left: vertical ? buffer : 0, top: vertical ? 0 : buffer }}>
              <svg width={vertical ? breadth : length} height={vertical ? length : breadth} aria-hidden="true">
                <defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1 L8 5 L1 9" fill="none" stroke="currentColor" strokeWidth="1.5" /></marker></defs>
                {edges.map((e,i) => <path key={i} d={e.d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" markerEnd="url(#tip)" />)}
              </svg>
              {edges.map((e,i) => <span className="route-condition" key={i} title={e.label} style={{ left: e.left, top: e.top }}>{e.label}</span>)}
              {boxes.map((box,i) => <div className="route-position" key={box.id} style={{ left: vertical ? box.y : box.x, top: vertical ? box.x : box.y }}>
                <NodeCard node={ranked[i]} />
              </div>)}
            </div>
          </div>
        </div>
        {!!loose.length && <div className="route-independent">{loose.map(node => <NodeCard key={node.id} node={node} />)}</div>}
      </div>}
    <footer>
      {paths.length > 0 && <div>
        <button type="button" aria-label="Zoom out" onClick={() => setScale(Math.max(.3, zoom - .1))}>−</button>
        <button type="button" aria-label="Reset zoom" onClick={() => setScale(1)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Zoom in" onClick={() => setScale(Math.min(1.6, zoom + .1))}>+</button>
        <button type="button" onClick={() => setScale(Math.min(1, width / totalW, (frame.current!.clientHeight - 72) / totalH))}>Fit map</button>
      </div>}
      <span>{nodes.length} Mixes · {beatCount} {beatCount === 1 ? "Beat" : "Beats"}</span>
    </footer>
  </div>;
}
