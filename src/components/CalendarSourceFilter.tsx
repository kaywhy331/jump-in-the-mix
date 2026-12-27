"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { groupSources, type CalendarSource } from "@/lib/calendar-sources";

type Props = {
  sources: CalendarSource[];
  hidden: string[];
  choose: (ids: string[]) => void;
  settings: string;
  pending: boolean;
};

export function CalendarSourceFilter({ sources, hidden, choose, settings, pending }: Props) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(e: Event) {
      const el = panel.current;
      if (el?.open && e.target instanceof Node && !el.contains(e.target)) el.open = false;
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !panel.current?.open) return;
      panel.current.open = false;
      panel.current.querySelector("summary")?.focus();
    }
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);
  const visible = sources.filter(s => !hidden.includes(s.id));
  function toggle(items: CalendarSource[], show: boolean) {
    const next = new Set(hidden);
    for (const item of items) {
      if (show) next.delete(item.id);
      else next.add(item.id);
    }
    choose([...next]);
  }
  function only(items: CalendarSource[]) {
    const keys = new Set(items.map(s => s.id));
    if (panel.current) {
      panel.current.open = false;
      panel.current.querySelector("summary")?.focus();
    }
    choose(sources.filter(s => !keys.has(s.id)).map(s => s.id));
  }
  function row(source: CalendarSource) {
    return <div key={source.id} className="cal-filter-row" data-cal-color={source.color}>
      <label>
        <input type="checkbox" checked={!hidden.includes(source.id)}
          onChange={e => toggle([source], e.target.checked)} />
        <i aria-hidden="true" className="cal-dot" />
        <span>{source.name}</span>
      </label>
      <button type="button" aria-label={"Show only " + source.name} onClick={() => only([source])}>Only</button>
    </div>;
  }
  return <details className="cal-source-filter" ref={panel}>
    <summary data-filtered={hidden.length > 0 || undefined}>
      <span className="cal-mini-key" aria-hidden="true">{visible.slice(0,3).map(s =>
        <i className="cal-dot" key={s.id} data-cal-color={s.color} />)}</span>
      {hidden.length ? "Calendars " + visible.length + "/" + sources.length : "All calendars"}
    </summary>
    <div className="cal-picker" aria-busy={pending}>
      <div className="cal-filter-top"><strong>Show calendars</strong>
        <button type="button" onClick={() => choose([])} disabled={!hidden.length}>Show all</button>
      </div>
      <div className="cal-options">
        {row(sources[0])}
        {groupSources(sources.slice(1)).map(group => <div key={group.key} className="cal-filter-group">
          {group.label && <div className="cal-filter-row">
            <label>
              <input type="checkbox" aria-label={"Group " + group.label}
                checked={group.items.every(s => !hidden.includes(s.id))}
                ref={el => { if (el) el.indeterminate = group.items.some(s => hidden.includes(s.id)) && group.items.some(s => !hidden.includes(s.id)); }}
                onChange={e => toggle(group.items, e.target.checked)} />
              <strong>{group.label}</strong>
            </label>
            <button type="button" aria-label={"Show only group " + group.label} onClick={() => only(group.items)}>Only</button>
          </div>}
          {group.items.map(row)}
        </div>)}
      </div>
      <small>Hidden calendars still count when checking for conflicts.</small>
      <Link href={settings}>Add or manage calendars</Link>
    </div>
  </details>;
}
