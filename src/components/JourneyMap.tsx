"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import type { journeyOutline } from "@/lib/journey-outline";
import type { ProgressCount } from "@/lib/journey-progress";

type Node = {
  id: string; name: string; beats: number; status: string; href: string; count: ProgressCount;
};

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

const phone = "(max-width: 767px)";
function trackPhone(update: () => void) {
  const screen = window.matchMedia(phone);
  screen.addEventListener("change", update);
  return () => screen.removeEventListener("change", update);
}

function usePhoneLayout() {
  return useSyncExternalStore(trackPhone, () => window.matchMedia(phone).matches, () => false);
}

export function JourneyMix({ name, actions, children }: { name: string; actions: ReactNode; children: ReactNode }) {
  const inline = usePhoneLayout();
  return <section className="route-sequence" id="mix-details" aria-labelledby="selected-mix" tabIndex={-1}>
    <div className={inline ? "sr-only" : "route-title"}>
      <h2 id="selected-mix">{name}</h2>
      {!inline && actions}
    </div>
    {children}
    {inline && <footer className="route-title">{actions}</footer>}
  </section>;
}

export function JourneyMap({ nodes, outline, current, selected, closeHref, flat, children }: {
  nodes: Node[]; outline: ReturnType<typeof journeyOutline>; current: string; selected: boolean;
  closeHref: string; flat: boolean; children: ReactNode;
}) {
  const inline = usePhoneLayout();
  const frame = useRef<HTMLDivElement>(null);
  const focusDestination = useRef<string | null>(null);
  const activeId = !inline || selected ? current : undefined;
  const byId = new Map(nodes.map(node => [node.id, node]));
  const rows: typeof outline = flat ? nodes.map(node => ({ id: node.id, depth: 0, rails: [] })) : outline;
  useEffect(() => {
    const active = frame.current?.querySelector<HTMLElement>(".route-node[aria-current]");
    if (!active) return;
    if (inline) active.scrollIntoView({ block: "start", behavior: "instant" });
    else {
      const list = active.closest(".route-scroll")!;
      const bounds = list.getBoundingClientRect(), item = active.getBoundingClientRect();
      if (item.top < bounds.top || item.bottom > bounds.bottom) list.scrollTop += item.top - bounds.top - 12;
      const panel = frame.current?.querySelector(".route-sequence");
      if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [activeId, inline, flat]);

  // Keyboard users can continue in the new panel without tabbing through the rest of the map.
  useEffect(() => {
    if (focusDestination.current === window.location.href) {
      frame.current?.querySelector<HTMLElement>("#mix-details")?.focus({ preventScroll: true });
      focusDestination.current = null;
    }
  }, [children]);

  return <div className="route-flow" ref={frame} onClickCapture={event => {
    focusDestination.current = null;
    if (event.detail || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest<HTMLAnchorElement>("a.route-node, a.route-reference, a.route-option, .route-sources a");
    if (!link || link.getAttribute("aria-expanded") === "true") return;
    if (link.href === window.location.href) frame.current?.querySelector<HTMLElement>("#mix-details")?.focus();
    else focusDestination.current = link.href;
  }}>
    <section className="route-scroll" aria-label={flat ? "All Mixes" : "Journey map"}>
      {rows.map((row, index) => {
        const node = byId.get(row.id)!;
        const active = !row.reference && node.id === activeId;
        const depth = Math.min(row.depth, 3);
        const source = row.via && byId.get(row.via);
        const separate = row.standalone && !rows[index - 1]?.standalone && index > 0;
        return <div key={row.via ? row.via + ":" + row.id : row.id}>
          {separate && <h3 className="route-separate">Other Mixes</h3>}
          <div className="route-position" data-linked={!flat && !row.standalone}
            style={{ "--depth": depth } as CSSProperties}>
            {!flat && !row.standalone && <span className="route-wire" aria-hidden="true">
              {row.rails.map(level => <span className="route-rail" key={level} style={{ "--level": level } as CSSProperties} />)}
              {row.via && <span className={row.fork && row.depth <= 3 ? "route-elbow" : "route-in"} />}
              {row.next && <span className="route-out" />}
              <span className="route-dot" data-active={active} />
            </span>}
            <Link href={active && inline ? closeHref + "#mix-" + node.id : node.href} scroll={false}
              id={row.reference ? undefined : "mix-" + node.id} prefetch={false}
              className={row.reference ? "route-reference" : "route-node"}
              aria-current={active ? "true" : undefined}
              aria-expanded={inline && !row.reference ? active : undefined}
              aria-controls={active ? "mix-details" : undefined}>
              <span>
                <strong>{row.reference && "See "}{node.name}</strong>
                <small className={row.label ? "route-condition" : undefined}>
                  {node.status !== "ACTIVE" && (node.status === "ARCHIVED" ? "Archived · " : "Paused · ")}
                  {source && <span className={row.depth > 3 ? "" : "sr-only"}>From {source.name} · </span>}
                  {row.label && row.label !== node.name ? row.label : node.beats + (node.beats === 1 ? " Beat" : " Beats")}
                </small>
              </span>
              {!row.reference && <span className="route-count">
                {!!node.count.attention && <span title={node.count.attention === 1 ? "1 needs attention" : node.count.attention + " need attention"}>
                  <AppIcon name="clock" /><span className="sr-only">{node.count.attention} need{node.count.attention === 1 && "s"} attention. </span>
                </span>}
                <AppIcon name="people" />{node.count.total}
                <span className="sr-only">{node.count.total === 1 ? " person" : " people"}</span></span>}
              <AppIcon name={inline && !row.reference ? active ? "chevronUp" : "chevronDown" : "chevronRight"} />
            </Link>
          </div>
          {inline && active && children}
        </div>;
      })}
    </section>
    {!inline && children}
  </div>;
}
