"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useTransition } from "react";
import { CalendarSourceFilter } from "@/components/CalendarSourceFilter";
import { localCalendar, type CalendarSource } from "@/lib/calendar-sources";
import { AppIcon } from "@/components/AppIcon";
import {
  calendarFilters, calendarModes, civilDate, followUpLabel, fullDay, monthPreview, positionAppointments,
  type CalendarDay, type CalendarFilter, type CalendarItem, type CalendarMode
} from "@/lib/calendar-window";

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="plan-loading" aria-label="Loading" role="status" /> : null;
}

type Props = {
  sources: CalendarSource[]; hidden: string[];
  mode: CalendarMode; date: string; today: string; locale: string; zone: string; cookie: string;
  previous: string; next: string; days: CalendarDay[]; search: string; overdue: number;
  filter: CalendarFilter; activeGroup?: string; activeItem?: string; selection?: string; viewOnly: boolean;
};

function compactTime(label: string) {
  return label.replace(/:00(?=\s)/g,"").replace(/\s*([AP])M\b/gi,"$1").toLowerCase();
}

function Week({ days, locale, date, today, href, groupHref, remindersOnly }: {
  days: CalendarDay[]; locale: string; date: string; today: string;
  href: (day: string, id?: string) => string; groupHref: (day: string) => string; remindersOnly: boolean;
}) {
  const week = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = week.current?.parentElement;
    const current = week.current?.querySelector(".plan-week-head [aria-current=date]");
    if (!scroller || !current) return;
    // Center the selected date on narrow screens without moving the page or its focus.
    const center = () => {
      if (scroller.scrollWidth <= scroller.clientWidth) return;
      const cell = current.getBoundingClientRect();
      const gutter = current.parentElement?.firstElementChild?.clientWidth ?? 0;
      scroller.scrollLeft += cell.left - scroller.getBoundingClientRect().left + (cell.width - scroller.clientWidth - gutter) / 2;
    };
    const observer = new ResizeObserver(center);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [date]);
  const events = days.flatMap(day => day.items);
  const timed = events.filter(item => !fullDay(item));
  const first = timed.reduce((h,item) => Math.min(h, Math.floor(item.startMinute / 60)), 8);
  const end = timed.reduce((h,item) => Math.max(h, Math.ceil(item.endMinute / 60)), 18);
  const slots = end - first;
  const weekday = (day: CalendarDay) => civilDate(day.key).toLocaleDateString(locale, { timeZone: "UTC", weekday: "short" });
  const label = (item: CalendarItem) => [item.title, item.time, item.calendar].filter(Boolean).join(" · ");
  return <div className="plan-week" ref={week}>
    <div className="plan-hour plan-week-head"><span />{days.map(day =>
      <Link key={day.key} href={href(day.key)} prefetch={false} aria-current={day.key === date ? "date" : undefined}>
        {weekday(day)}<span className="plan-number" data-today={day.key === today}>{Number(day.key.slice(-2))}</span><Pending />
      </Link>)}</div>
    {events.some(fullDay) && <div className="plan-hour plan-all-day"><span>All day</span>
      {days.map(day => <div key={day.key}>{day.items.filter(fullDay).map(item =>
        <Link href={href(day.key, item.id)} key={item.id} prefetch={false} className="plan-chip" data-kind={item.kind} data-cal-color={item.color} title={label(item)}>
          <span>{item.title}</span><Pending />
        </Link>)}</div>)}
    </div>}
    {days.some(day => day.followUps) && <div className="plan-hour plan-counts"><span>Follow-ups</span>
      {days.map(day => <div key={day.key}>{day.followUps > 0 &&
        <Link href={groupHref(day.key)} prefetch={false} data-kind="follow-up" aria-label={weekday(day) + ", " + followUpLabel(day.followUps,locale)}>
          {day.followUps.toLocaleString(locale)}<Pending />
        </Link>}</div>)}
    </div>}
    {!remindersOnly && <div className="plan-hour plan-timeline" style={{ "--hours": slots } as React.CSSProperties}>
      <div className="plan-times">{Array.from({ length: slots }, (_,i) => <span key={i}>
        {(first+i) % 12 || 12} {first+i < 12 ? "AM" : "PM"}
      </span>)}</div>
      {days.map(day => <div key={day.key} className="plan-column" data-selected={day.key === date}>
        {positionAppointments(day.items).map(({ item, column, columns }) => {
          const duration = item.endMinute - item.startMinute;
          return <Link key={item.id} href={href(day.key, item.id)} prefetch={false} className="plan-slot"
            title={label(item)} aria-label={label(item)} data-kind={item.kind} data-cal-color={item.color} data-short={duration < 60} data-tiny={duration < 30} data-overlap={columns > 1}
            style={{
              top: ((item.startMinute - first * 60) / (slots * 60)) * 100 + "%",
              height: (duration / (slots * 60)) * 100 + "%",
              left: (column / columns) * 100 + "%", width: 100 / columns + "%"
            }}>
            <strong>{item.title}</strong>
            <time>{compactTime(item.startLabel)}<span>{compactTime(item.time.slice(item.startLabel.length)).replace(" – ", "–")}</span></time>
            <Pending />
          </Link>;
        })}
      </div>)}
    </div>}
  </div>;
}

export function Planner({ sources, hidden, mode, date, today, locale, zone, cookie, previous, next, days, search, selection, activeItem, activeGroup, overdue, viewOnly, filter }: Props) {
  const router = useRouter();
  const [filtering, transition] = useTransition();
  const [visibleExclusions, previewExclusions] = useOptimistic(hidden);
  const fmt = (key: string, options: Intl.DateTimeFormatOptions) => civilDate(key).toLocaleDateString(locale, { timeZone: "UTC", ...options });
  const exclusions: Record<string, string> = hidden.length ? { hide: hidden.join(",") } : {};
  const href = (day: string, view = mode, item?: string) => "/calendar?" + new URLSearchParams({
    date: day, view, filter, ...exclusions, ...(search && { eventq: search }), ...(item && { item })
  });
  const dayLink = (key: string, item?: string) => href(mode === "agenda" ? date : key, mode, item) + (item ? "#calendar-day" : "");
  const groupLink = (key: string) => href(mode === "agenda" ? date : key) + "&followups=" + key + "#calendar-followups";
  const selectedDate = activeGroup ?? (mode === "agenda" && selection ? days.find(d => d.items.some(i => i.id === selection))?.key : undefined) ?? date;
  const shortDate = (key: string) => fmt(key, { month: "short", day: "numeric" });
  const title = mode === "month" ? fmt(date, { month: "long", year: "numeric" })
    : shortDate(days[0].key) + " – " + fmt(days[days.length - 1].key, { day: "numeric", month: "short", year: "numeric" });
  const remember = (key: string, value: string) => {
    if (!viewOnly) document.cookie = key + "=" + value + "; Max-Age=31536000; Path=/calendar; SameSite=Lax";
  };
  const settings = href(selectedDate) + "&settings=1#calendar-connections";
  const update = (value: string, ids: string[]) => {
    const params = new URLSearchParams({ date: selectedDate, view: mode, filter: value, ...(search && { eventq: search }) });
    if (ids.length) params.set("hide", ids.join(","));
    remember(cookie + "-hide", ids.join(","));
    transition(() => {
      previewExclusions(ids);
      router.replace("/calendar?" + params, { scroll: false });
    });
  };
  const filterBy = (value: string) => {
    remember(cookie + "-filter", value);
    update(value, value === "followups" || value === "appointments" ? hidden.filter(id => id !== localCalendar) : hidden);
  };
  const empty = hidden.length ? "No matching items on the visible calendars." : filter === "all" ? "No events or follow-ups in these dates." : "No matching items in these dates.";
  return <>
    <header className="plan-header">
      <h1>Calendar</h1>
      <nav className="flow-tabs" aria-label="Calendar view">
        {calendarModes.map(view => <Link key={view} href={href(selectedDate, view)} prefetch={false} aria-current={mode === view ? "page" : undefined}
          onClick={() => remember(cookie, view)}>
          {view[0].toUpperCase() + view.slice(1)}<Pending />
        </Link>)}
      </nav>
      <details className="calendar-filter-options">
        <summary className="icon-button" aria-label="Find a date or event" title="Find a date or event"><AppIcon name="search" /></summary>
        <form action="/calendar">
          <input type="hidden" name="view" value={mode} />
          <input type="hidden" name="filter" value={filter} />
          {!!hidden.length && <input type="hidden" name="hide" value={hidden.join(",")} />}
          <label className="field"><span>Starting date</span><input type="date" name="date" defaultValue={date} required /></label>
          <label className="field"><span>Find an event</span><input type="search" name="eventq" placeholder="Event, name or company" defaultValue={search} maxLength={160} /></label>
          <button className="button">Show dates</button>
        </form>
      </details>
      {sources.length > 1 || viewOnly ?
        <Link className="icon-button" aria-label="Calendar settings" title="Calendar settings" href={settings}><AppIcon name="settings" /></Link> : null}
      {!viewOnly && <Link className="button primary" href={"/calendar?date=" + selectedDate + "&new=1#schedule-event"}><AppIcon name="plus" />New event</Link>}
    </header>
    <div className="plan-nav">
      <h2>{title}</h2>
      <nav aria-label="Calendar weeks">
        <Link className="icon-button" aria-label={mode === "month" ? "Previous month" : mode === "agenda" ? "Previous four weeks" : "Previous week"} href={href(previous)} prefetch={false}><AppIcon name="chevronLeft" /><Pending /></Link>
        <Link className="icon-button" aria-label={mode === "month" ? "Next month" : mode === "agenda" ? "Next four weeks" : "Next week"} href={href(next)} prefetch={false}><AppIcon name="chevronRight" /><Pending /></Link>
        <Link className="button" href={href(today)}>Today<Pending /></Link>
      </nav>
      <label className="plan-filter" aria-busy={filtering}>
        <AppIcon name="filter" />
        <select aria-label="Show on calendar" key={filter} defaultValue={filter} onChange={e => filterBy(e.target.value)}>
          {Object.entries(calendarFilters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {sources.length > 1 ? <CalendarSourceFilter sources={sources} hidden={visibleExclusions} pending={filtering} settings={settings}
        choose={ids => {
          const type = ids.includes(localCalendar) && (filter === "appointments" || filter === "followups") ? "all" : filter;
          if (type !== filter) remember(cookie + "-filter", type);
          update(type, ids);
        }} /> : !viewOnly && <Link className="button cal-add-link" href={settings} title="Calendar settings"><AppIcon name="calendar" />Add calendar</Link>}
      <span><AppIcon name="clock" />{zone}</span>
    </div>
    {hidden.length > 0 && <div className="cal-hidden-bar">
      <span>{sources.length === hidden.length ? "All calendars hidden" : hidden.length + (hidden.length === 1 ? " calendar hidden" : " calendars hidden")}</span>
      <button type="button" disabled={filtering} onClick={() => update(filter, [])}>Show all calendars</button>
    </div>}
    {search && <Link className="plan-clear" href={"/calendar?date=" + date + "&view=" + mode + "&filter=" + filter + (hidden.length ? "&hide=" + hidden.join(",") : "")}>Clear search “{search}” <AppIcon name="close" /></Link>}
    <section className="plan-dates" aria-label={title} aria-busy={filtering}>
      {mode === "month" ? <div className="plan-month" style={{ "--weeks": days.length / 7 } as React.CSSProperties}>
        {days.slice(0,7).map(({ key }) => <div className="plan-dow" key={key}>
          <span>{fmt(key, { weekday: "short" })}</span><small>{fmt(key, { weekday: "narrow" })}</small>
        </div>)}
        {days.map(({ key, items, followUps }) => <Link key={key} href={dayLink(key)} prefetch={false} data-outside={key.slice(0,7) !== date.slice(0,7)}
          aria-current={date === key ? "date" : undefined} aria-label={[fmt(key, { dateStyle: "full" }), ...items.map(item => [item.title, item.time, item.calendar].filter(Boolean).join(" ")), ...(followUps ? [followUpLabel(followUps,locale)] : [])].join(", ")}>
          <span className="plan-number" data-today={key === today}>{Number(key.slice(-2))}</span>
          {monthPreview(items).map(item => <span key={item.id} className="plan-chip" data-kind={item.kind} data-cal-color={item.color} title={[item.title, item.time, item.calendar].filter(Boolean).join(" · ")}>
            <time>{compactTime(item.startLabel)}</time><span>{item.title}</span>
          </span>)}
          {items.length > 2 && <small>+{items.length - 2} more</small>}
          {followUps > 0 && <span className="plan-tally" data-kind="follow-up">
            <span>{followUpLabel(followUps,locale)}</span><b>{followUps.toLocaleString(locale)}</b>
          </span>}
          <Pending />
        </Link>)}
      </div> : mode === "week" ? <Week days={days} date={date} today={today} locale={locale} href={dayLink} groupHref={groupLink} remindersOnly={filter === "followups"} />
        : <div className="plan-agenda">
        {days.filter(d => d.items.length || d.followUps).map(day => <section key={day.key}>
          <h3>{fmt(day.key, { weekday: "short", day: "numeric", month: "short" })}{day.key === today && <small>Today</small>}</h3>
          <div>{day.items.map(item => <Link key={item.id} prefetch={false} href={dayLink(day.key, item.id)} data-kind={item.kind} data-cal-color={item.color} aria-current={activeItem === item.id ? "true" : undefined}>
            <time>{item.time}</time><strong>{item.title}</strong><span>{item.detail}</span><AppIcon name="chevronRight" /><Pending />
          </Link>)}
          {day.followUps > 0 && <Link className="plan-rollup" href={groupLink(day.key)} prefetch={false} data-kind="follow-up" aria-current={activeGroup === day.key ? "true" : undefined}>
            {followUpLabel(day.followUps,locale)}<AppIcon name="chevronRight" /><Pending />
          </Link>}</div>
        </section>)}
        {overdue > 0 && <Link className="plan-overdue" href="/jumps"><AppIcon name="clock" />
          {overdue.toLocaleString(locale)} overdue {overdue === 1 ? "follow-up" : "follow-ups"}<strong>Review</strong><AppIcon name="chevronRight" />
        </Link>}
      </div>}
      {days.every(day => !day.items.length && !day.followUps) && <p>{empty}</p>}
      <div className="plan-key">
        {(filter === "all" || filter === "events" || filter === "blocks") && <span data-kind="block">Time block</span>}
        {(filter === "all" || filter === "events" || filter === "appointments") && <span data-kind="appointment">Appointment</span>}
        {(filter === "all" || filter === "followups") && <span data-kind="follow-up">Follow-up</span>}
      </div>
    </section>
  </>;
}
