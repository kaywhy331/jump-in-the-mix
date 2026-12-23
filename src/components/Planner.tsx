"use client";

import Link, { useLinkStatus } from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { calendarModes, civilDate, type CalendarDay, type CalendarItem, type CalendarMode } from "@/lib/calendar-window";

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="plan-loading" aria-label="Loading" role="status" /> : null;
}

type Props = {
  mode: CalendarMode; date: string; today: string; locale: string; zone: string; cookie: string;
  previous: string; next: string; days: CalendarDay[]; search: string; overdue: number; activeItem?: string; selection?: string; viewOnly: boolean;
};

export function Planner({ mode, date, today, locale, zone, cookie, previous, next, days, search, selection, activeItem, overdue, viewOnly }: Props) {
  const fmt = (key: string, options: Intl.DateTimeFormatOptions) => civilDate(key).toLocaleDateString(locale, { timeZone: "UTC", ...options });
  const href = (day: string, view = mode, item?: string) => "/calendar?" + new URLSearchParams({
    date: day, view, ...(search && { eventq: search }), ...(item && { item })
  });
  const dayLink = (key: string, item?: string) => href(mode === "agenda" ? date : key, mode, item) + (item ? "#calendar-day" : "");
  const selectedDate = mode === "agenda" && selection ? days.find(d => d.items.some(i => i.id === selection))?.key ?? date : date;
  const firstWeek = days.slice(0, 7);
  const shortDate = (key: string) => fmt(key, { month: "short", day: "numeric" });
  const title = mode === "month" ? fmt(date, { month: "long", year: "numeric" })
    : shortDate(days[0].key) + " – " + fmt(days[days.length - 1].key, { day: "numeric", month: "short", year: "numeric" });
  const stamp = (key: string) => <span className="plan-number" data-today={key === today}>{Number(key.slice(-2))}</span>;
  const eventLabel = (item: CalendarItem) => <span key={item.id} className="plan-chip" data-kind={item.kind}>
    <span>{item.title}</span>{mode === "week" && item.hour !== null && <small>{item.time}</small>}
  </span>;
  const header = (day: CalendarDay) => <Link key={day.key} href={dayLink(day.key)} prefetch={false} aria-current={day.key === date ? "date" : undefined}>
    {fmt(day.key, { weekday: "short" })}{stamp(day.key)}<Pending />
  </Link>;
  const hours = days.flatMap(d => d.items.flatMap(i => i.hour === null ? [] : [i.hour, i.endHour ?? i.hour]));
  const from = hours.reduce((a, b) => Math.min(a, b), 8);
  const until = hours.reduce((a, b) => Math.max(a, b), 17);
  const weekRow = (hour: number | null) => <div className="plan-hour" key={hour ?? "any"}>
    <span>{hour === null ? "Anytime" : (hour % 12 || 12) + (hour < 12 ? " AM" : " PM")}</span>
    {days.map(day => <div key={day.key} data-selected={day.key === date}>
      {day.items.filter(item => item.hour === hour || hour !== null && item.hour !== null && item.hour < hour && (item.endHour ?? -1) >= hour).map(item =>
        <Link key={item.id} href={dayLink(day.key, item.id)} prefetch={false} title={item.title + " · " + item.time} className={item.hour === hour ? "" : "continued"}>
          {eventLabel(item)}<Pending />
        </Link>)}
    </div>)}
  </div>;
  return <>
    <header className="plan-header">
      <h1>Calendar</h1>
      <nav className="flow-tabs" aria-label="Calendar view">
        {calendarModes.map(view => <Link key={view} href={href(selectedDate, view)} prefetch={false} aria-current={mode === view ? "page" : undefined}
          onClick={() => { if (!viewOnly) document.cookie = cookie + "=" + view + "; Max-Age=31536000; Path=/calendar; SameSite=Lax"; }}>
          {view[0].toUpperCase() + view.slice(1)}<Pending />
        </Link>)}
      </nav>
      <details className="calendar-filter-options">
        <summary className="icon-button" aria-label="Find a date or event" title="Find a date or event"><AppIcon name="search" /></summary>
        <form action="/calendar">
          <input type="hidden" name="view" value={mode} />
          <label className="field"><span>Starting date</span><input type="date" name="date" defaultValue={date} required /></label>
          <label className="field"><span>Find an event</span><input type="search" name="eventq" defaultValue={search} maxLength={160} /></label>
          <button className="button">Show dates</button>
        </form>
      </details>
      <Link className="icon-button" aria-label="Calendar settings" title="Calendar settings" href={href(date) + "&settings=1#calendar-connections"}><AppIcon name="settings" /></Link>
      {!viewOnly && <Link className="button primary" href={"/calendar?date=" + selectedDate + "&new=1#schedule-event"}><AppIcon name="plus" />New event</Link>}
    </header>
    <div className="plan-nav">
      <h2>{title}</h2>
      <nav aria-label="Calendar weeks">
        <Link className="icon-button" aria-label={mode === "month" ? "Previous month" : mode === "agenda" ? "Previous four weeks" : "Previous week"} href={href(previous)} prefetch={false}><AppIcon name="chevronLeft" /><Pending /></Link>
        <Link className="icon-button" aria-label={mode === "month" ? "Next month" : mode === "agenda" ? "Next four weeks" : "Next week"} href={href(next)} prefetch={false}><AppIcon name="chevronRight" /><Pending /></Link>
        <Link className="button" href={href(today)}>Today<Pending /></Link>
      </nav>
      <span><AppIcon name="clock" />{zone}</span>
    </div>
    {search && <Link className="plan-clear" href={"/calendar?date=" + date + "&view=" + mode}>Clear search “{search}” <AppIcon name="close" /></Link>}
    <section className="plan-dates" aria-label={title}>
      {mode === "month" ? <div className="plan-month" style={{ "--weeks": days.length / 7 } as React.CSSProperties}>
        {firstWeek.map(({ key }) => <div className="plan-dow" key={key}>
          <span>{fmt(key, { weekday: "short" })}</span><small>{fmt(key, { weekday: "narrow" })}</small>
        </div>)}
        {days.map(({ key, items }) => <Link key={key} href={dayLink(key)} prefetch={false} data-outside={key.slice(0,7) !== date.slice(0,7)}
          aria-current={date === key ? "date" : undefined} aria-label={fmt(key, { dateStyle: "full" }) + ", " + items.length + (items.length === 1 ? " item" : " items")}>
          {stamp(key)}{items.slice(0, 2).map(eventLabel)}{items.length > 2 && <small>+{items.length - 2} more</small>}
          <Pending />
        </Link>)}
      </div> : mode === "week" ? <div className="plan-week">
        <div className="plan-hour plan-week-head"><span />{days.map(header)}</div>
        {days.some(d => d.items.some(i => i.hour === null)) && weekRow(null)}
        {Array.from({ length: until - from + 1 }, (_, i) => weekRow(from + i))}
      </div> : <div className="plan-agenda">
        {overdue > 0 && <Link className="plan-overdue" href="/jumps"><AppIcon name="clock" />
          {overdue} overdue {overdue === 1 ? "follow-up" : "follow-ups"}<strong>Review</strong><AppIcon name="chevronRight" />
        </Link>}
        {days.filter(d => d.items.length).map(day => <section key={day.key}>
          <h3>{fmt(day.key, { weekday: "short", day: "numeric", month: "short" })}{day.key === today && <small>Today</small>}</h3>
          <div>{day.items.map(item => <Link key={item.id} prefetch={false} href={dayLink(day.key, item.id)} data-kind={item.kind} aria-current={activeItem === item.id ? "true" : undefined}>
            <time>{item.time}</time><strong>{item.title}</strong><span>{item.detail}</span><AppIcon name="chevronRight" /><Pending />
          </Link>)}</div>
        </section>)}
      </div>}
      {days.every(day => !day.items.length) && <p>No events or follow-ups in these dates.</p>}
      <div className="plan-key"><span data-kind="event">Appointment or block</span><span data-kind="follow-up">Follow-up</span></div>
    </section>
  </>;
}
