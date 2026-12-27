import { contactLabel, contactSearchFilters } from "@/lib/contact-identity";
import { cookies } from "next/headers";
import { Planner } from "@/components/Planner";
import { calendarFollowUpCounts, calendarFollowUpPage, followUpPageSize } from "@/lib/calendar-follow-ups";
import { calendarFilter, followUpLabel, calendarMode, calendarWindow, civilDate, shiftDay, type CalendarDay, type CalendarItem } from "@/lib/calendar-window";
import Link from "next/link";
import { workflowContinuation } from "@/lib/workflow-continuation";
import { navigationLabel } from "@/lib/app-navigation";
import { BackLink } from "@/components/BackLink";
import { displayPreferencesForUser } from "@/lib/display-preferences";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import type { Prisma } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { localCalendarTime } from "@/lib/calendar-time";
import { zonedDateTimeToUtc } from "@/lib/jump-schedule";
import { decryptIntegrationCredentials, integrationEncryptionConfigured } from "@/lib/integration-crypto";
import { calendarConnectionAction, cancelCalendarAction, appointmentBindingDeliveryAction, appointmentBindingHoldAction, appointmentOutcomeAction } from "@/lib/calendar-actions";
import { CalendarEntryForm } from "@/components/CalendarEntryForm";
import { CalendarConnectionForms } from "@/components/CalendarConnectionForms";
import { CopyField } from "@/components/CopyField";
import { Notice } from "@/components/Notice";
import { UrlErrorNotice } from "@/components/UrlErrorNotice";
import { ViewOnlySupportNotice } from "@/components/ViewOnlySupportNotice";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { describeBoundPlanOutlook } from "@/lib/step-timing";
import { AppIcon } from "@/components/AppIcon";
import { sendsByItself } from "@/lib/automatic-delivery";
import { zoneLabel } from "@/lib/display-labels";
import { calendarConnectionStage } from "@/lib/calendar-connection-stages";
export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ returnTo?: string; view?: string; filter?: string; followups?: string; item?: string; settings?: string; new?: string; page?: string; days?: string; eventq?: string; savedEvent?: string; date?: string; contact?: string; edit?: string; q?: string; saved?: string; error?: string; at?: string; sig?: string; plan?: string; kept?: string; person?: string; ready?: string; awaitingOutcome?: string; awaitingCompletion?: string; lapsed?: string; held?: string; done?: string; event?: string; binding?: string }> }) {
  const [{ session, workspace, user, impersonation }, query] = await Promise.all([requireWorkspace(), searchParams]);
  const viewOnly = Boolean(impersonation);
  const returnTo = workflowContinuation(query.returnTo);
  // The outer Back (JITM-BACK-02): a valid return address wins, so Back goes exactly where Return to this work goes (the
  // address mode) and is named for that page. Otherwise it returns to the page the owner came from, or opens More.
  // Phones only (JITM-07 §2.8).
  const returnLabel = returnTo ? navigationLabel(returnTo) : null;
  const preference = await prisma.userPreference.findUnique({ where: { userId: user.id } });
  const timezone = preference?.timezone || "UTC";
  const requestedDate = /^\d{4}-\d{2}-\d{2}$/.test(query.date ?? "") ? new Date(`${query.date}T12:00:00Z`) : null;
  const date = requestedDate && requestedDate.getUTCFullYear() >= 2000 && requestedDate.getUTCFullYear() <= 2100 && Number.isFinite(requestedDate.getTime()) && requestedDate.toISOString().slice(0,10) === query.date ? query.date! : localCalendarTime(new Date(), timezone).slice(0,10);
  const preferenceKey = "jitm-calendar-view-" + user.id;
  const preferences = await cookies();
  const mode = calendarMode(query.view ?? preferences.get(preferenceKey)?.value);
  // Linked records and the booking form must stay visible even after filtering.
  const booking = query.new || query.edit || query.contact;
  const filter = booking ? "events" : calendarFilter(query.filter ?? (query.item || query.saved ? "all" : preferences.get(preferenceKey + "-filter")?.value));
  const showReminders = (filter === "all" || filter === "followups") && query.settings !== "1";
  const { start, count: span, previous, next } = calendarWindow(date, mode);
  const today = localCalendarTime(new Date(), timezone).slice(0, 10);
  const boundaries = Array.from({ length: span + 1 }, (_, i) => {
    const d = civilDate(shiftDay(start, i));
    return zonedDateTimeToUtc({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, 0, timezone);
  });
  const displayPreferences = await displayPreferencesForUser(user.id);
  const eventQuery = (query.eventq ?? "").trim().slice(0, 160);
  const match = { contains: eventQuery, mode: "insensitive" as const };
  const eventWhere: Prisma.CalendarEntryWhereInput = {
    workspaceId: workspace.id, canceledAt: null, startsAt: { lt: boundaries[span] }, endsAt: { gt: boundaries[0] },
    ...(filter === "blocks" && { kind: { not: "MEETING" } }),
    ...(filter === "appointments" && { kind: "MEETING" }),
    ...(eventQuery && { OR: [{ title: match }, { contact: { OR: contactSearchFilters(eventQuery) } }] })
  };
  const plans = query.edit || query.new || query.contact ? await prisma.mix.findMany({ where: { workspaceId: workspace.id, status: "ACTIVE", triggerMode: "MANUAL_START", source: { not: "ONE_TIME" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [];
  const [entries, connections, share, requestedEditing, contacts, chosen, dailyCounts] = await Promise.all([
    filter === "followups" || query.settings === "1" ? [] : prisma.calendarEntry.findMany({
      where: eventWhere,
      select: {
        id: true, title: true, startsAt: true, endsAt: true, timezone: true, location: true,
        kind: true, outcome: true, version: true, contactId: true, connectionId: true,
        contact: { select: { displayName: true, company: true } }, connection: { select: { name: true } },
        bindings: { select: { id: true, mix: { select: { name: true } }, heldAt: true, automaticDelivery: true, lastEvaluationError: true } }
      }, orderBy: [{ startsAt: "asc" }, { id: "asc" }]
    }),
    prisma.calendarConnection.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" } }),
    query.settings === "1" ? prisma.calendarPreference.findUnique({ where: { workspaceId: workspace.id } }) : null,
    query.edit ? prisma.calendarEntry.findFirst({ where: { id: query.edit, workspaceId: workspace.id, canceledAt: null, connectionId: null } }) : null,
    (query.edit || query.new || query.contact) ? prisma.contact.findMany({ where: { workspaceId: workspace.id, archivedAt: null, ...(query.q?.trim() ? { OR: contactSearchFilters(query.q.trim().slice(0,160)) } : {}) }, select: { id: true, displayName: true, company: true }, orderBy: [{ displayName: "asc" }, { id: "asc" }], take: 200 }) : [] as { id: string; displayName: string; company: string | null }[],
    query.contact ? prisma.contact.findFirst({ where: { id: query.contact, workspaceId: workspace.id, archivedAt: null }, select: { id: true, displayName: true, company: true } }) : null,
    showReminders ? calendarFollowUpCounts(workspace.id, boundaries, eventQuery) : new Map<number, number>()
  ]);
  // Only a connected calendar refreshes. Any other, such as one whose first refresh failed and could not be removed, is listed as not connected with Remove (JITM-UXS-02-FU2).
  const isConnected = (connection: (typeof connections)[number]) => calendarConnectionStage(connection) === "connected";
  const editing = query.new || query.contact ? null : requestedEditing;
  const editorRequested = Boolean(query.new || chosen || editing);
  const contextId = editing?.contactId ?? chosen?.id;
  const context = contextId ? await prisma.contact.findFirst({ where: { workspaceId: workspace.id, id: contextId, archivedAt: null }, select: { id: true, displayName: true, company: true, publicNotes: true, emails: { orderBy: { isPrimary: "desc" }, take: 1, select: { email: true } }, phones: { orderBy: { isPrimary: "desc" }, take: 1, select: { phone: true } }, journey: { select: { stage: { select: { name: true } } } } } }) : null;
  if (chosen && !contacts.some(contact => contact.id === chosen.id)) contacts.unshift(chosen);
  if (editing?.contactId && !contacts.some(contact => contact.id === editing.contactId)) {
    const contact = await prisma.contact.findFirst({ where: { id: editing.contactId, workspaceId: workspace.id }, select: { id: true, displayName: true, company: true } });
    if (contact) contacts.unshift(contact);
  }
  let subscriptionUrl = "";
  if (query.settings === "1" && share && !impersonation) { try { subscriptionUrl = `${env.appUrl}/api/calendar/feed/${decryptIntegrationCredentials<string>(share.tokenEncrypted)}`; } catch { /* Rotation restores unreadable keys. */ } }
  // The save reports the bound plan beat by beat; the confirmation says only what that gives the owner now.
  const count = (raw?: string) => { const parsed = Number(raw ?? ""); return Number.isInteger(parsed) && parsed > 0 && parsed <= 50 ? parsed : 0; };
  const planNotice = query.plan ? describeBoundPlanOutlook({ ready: count(query.ready), awaitingOutcome: count(query.awaitingOutcome), awaitingCompletion: count(query.awaitingCompletion), lapsed: count(query.lapsed), held: count(query.held) }) : "";
  const timeLabel = (value: Date) => formatTime(value, { locale: displayPreferences.locale, timeZone: timezone });
  const format = (value: Date) => formatDateTime(value, displayPreferences);
  // Confirmations name the event and what happened to it (TRU-07): the one just saved, or the one another action changed.
  const savedEntry = query.saved && query.savedEvent ? await prisma.calendarEntry.findFirst({ where: { id: query.savedEvent.slice(0, 120), workspaceId: workspace.id }, select: { title: true, startsAt: true } }) : null;
  const changedTitle = !query.done ? null : query.binding
    ? (await prisma.appointmentBinding.findFirst({ where: { id: query.binding.slice(0, 120), workspaceId: workspace.id }, select: { calendarEntry: { select: { title: true } } } }))?.calendarEntry.title ?? null
    : query.event ? (await prisma.calendarEntry.findFirst({ where: { id: query.event.slice(0, 120), workspaceId: workspace.id }, select: { title: true } }))?.title ?? null : null;
  // Allowing a visit's follow-ups to send by themselves takes effect only while the account's automatic sending works (CAL-01).
  const automation = query.done === "delivery-on" ? await prisma.automationPreference.findUnique({ where: { workspaceId: workspace.id }, select: { enabled: true, emailEnabled: true, smsEnabled: true } }) : null;
  const sendingChannels = (["SMS", "EMAIL"] as const).filter(channel => sendsByItself(automation, channel)).map(channel => channel === "SMS" ? "texts" : "emails");
  const doneNotices: Record<string, (title: string) => string> = {
    happened: title => `Marked as happened: ${title}.`,
    "no-show": title => `Marked as missed: ${title}.`,
    cleared: title => `Visit outcome cleared: ${title}.`,
    held: title => `Follow-ups for ${title} are on hold.`,
    resumed: title => `Follow-ups for ${title} are back on.`,
    "delivery-on": title => sendingChannels.length ? `${sendingChannels.join(" and ").replace(/^./, letter => letter.toUpperCase())} for ${title} can now send by themselves after your review window.` : `The follow-ups for ${title} can send by themselves once automatic sending is available and on. For now they wait for you on Today.`,
    "delivery-off": title => `The follow-ups for ${title} won’t send by themselves. They wait for you on Today.`,
    canceled: title => `${title} canceled. Any follow-ups lined up with it won’t come due.`
  };
  // A missing record shows no notice rather than a sentence about "this event" (CAL-02).
  const doneNotice = query.done && changedTitle && doneNotices[query.done] ? doneNotices[query.done](changedTitle) : null;
  const localMinute = (at: Date) => {
    const [hours, minutes] = localCalendarTime(at, timezone).slice(11,16).split(":").map(Number);
    return hours * 60 + minutes;
  };
  const days: CalendarDay[] = Array.from({ length: span }, (_, index) => {
    const begin = boundaries[index], end = boundaries[index + 1];
    const items: CalendarItem[] = [];
    for (const entry of entries) {
      if (entry.startsAt >= end || entry.endsAt <= begin) continue;
      const from = entry.startsAt < begin ? begin : entry.startsAt;
      const until = entry.endsAt > end ? end : entry.endsAt;
      const startMinute = localMinute(from);
      let endMinute = until >= end ? 1440 : localMinute(until);
      // An appointment can end in the repeated hour when daylight saving ends.
      if (endMinute <= startMinute) endMinute = Math.min(1440, startMinute + Math.max(1, Math.round((+until - +from) / 60000)));
      const allDay = startMinute === 0 && endMinute === 1440;
      const startLabel = allDay ? "All day" : timeLabel(from);
      items.push({ id: entry.id, kind: entry.kind === "MEETING" ? "appointment" : "block",
        startMinute, endMinute, startLabel, title: entry.title,
        detail: entry.contact ? contactLabel(entry.contact) : entry.location ?? entry.connection?.name ?? (entry.kind === "MEETING" ? "Appointment" : "Time block"),
        time: allDay ? startLabel : startLabel + " – " + timeLabel(until) });
    }
    return { key: shiftDay(start, index), items, followUps: dailyCounts.get(index) ?? 0 };
  });
  const anchor = days.find(day => day.key === date)!;
  const eventDay = (day: CalendarDay) => day.items.some(item => item.id === query.item);
  const selectedEvent = eventDay(anchor) ? anchor : days.find(eventDay);
  const requestedGroup = days.find(day => day.key === query.followups && day.followUps > 0);
  const linkedJump = query.item && !selectedEvent ? query.item : undefined;
  const firstBusy = mode === "agenda" ? days.find(day => day.items.length || day.followUps) : undefined;
  const selected = requestedGroup ?? selectedEvent ?? (linkedJump ? anchor : firstBusy ?? anchor);
  const focus = selected.items.find(item => item.id === query.item) ??
    (mode === "agenda" && !requestedGroup && !linkedJump ? selected.items[0] : undefined);
  const overdue = mode === "agenda" && showReminders && date === today && !eventQuery ? await prisma.jump.count({
    where: { workspaceId: workspace.id, status: "PENDING", scheduledAt: { lt: boundaries[0] }, contact: { archivedAt: null } }
  }) : 0;
  const visible = mode === "agenda" && focus ? [focus] : selected.items;
  const showGroup = selected.followUps > 0 && !(mode === "agenda" && focus);
  const expanded = showGroup && Boolean(requestedGroup || linkedJump || filter === "followups");
  const pageCount = Math.ceil(selected.followUps / followUpPageSize);
  const pageNumber = Math.max(1, Math.min(pageCount, Math.floor(Number(query.page) || 1)));
  const index = days.indexOf(selected);
  const reminders = expanded ? await calendarFollowUpPage(workspace.id, boundaries[index], boundaries[index + 1], eventQuery, pageNumber, linkedJump) : null;
  const params = { date, view: mode, filter, ...(eventQuery && { eventq: eventQuery }) };
  const groupLink = (page: number) => "/calendar?" + new URLSearchParams({
    ...params, ...(page && { followups: selected.key, page: String(page) })
  }) + "#calendar-followups";
  const settingsHref = `/calendar?date=${date}&view=${mode}&settings=1#calendar-connections`;
  const needsCalendarReview = connections.some(connection => isConnected(connection) && (connection.lastError || !connection.lastSyncedAt || Date.now() - connection.lastSyncedAt.getTime() > 24 * 3_600_000));
  return <div className="page calendar-page plan-page">
    {returnTo && returnLabel ? <BackLink href={returnTo} label={returnLabel} phoneOnly returns="address" /> : editorRequested && !chosen ? <BackLink href={`/calendar?date=${date}`} label="Calendar" phoneOnly returns="origin" /> : <BackLink href="/more" label="More" phoneOnly returns="origin" />}
    {impersonation && <ViewOnlySupportNotice message="This support session is view-only. The calendar can be read but not changed." />}
    {returnTo && <Notice type="info"><Link href={returnTo}>{query.saved ? "Return to this work and link the saved appointment" : "Return to this work"}</Link></Notice>}
    {query.saved && <Notice>{savedEntry ? `${query.person ? "Person added. " : ""}${savedEntry.title} saved for ${format(savedEntry.startsAt)}.` : query.person ? "Person added and calendar updated." : "Calendar updated."}{planNotice ? ` ${planNotice}` : ""}{query.kept ? " This person already had that plan running on its own; both continue." : ""}{query.savedEvent && <> No invitation was sent. <a className="inline-action" href={`/api/calendar/export?id=${encodeURIComponent(query.savedEvent)}`}>Download the saved event</a> and share it through your calendar provider.</>}</Notice>}{doneNotice && <Notice>{doneNotice}</Notice>}<UrlErrorNotice params={query} viewer={session} />
    {needsCalendarReview && <Notice type="info">Some connected availability may be out of date. Review <a href={settingsHref} className="inline-action">calendar connections</a> before booking.</Notice>}
    {query.settings !== "1" && <div className="calendar-workspace" data-editing={editorRequested ? "true" : undefined}>
      <section className="calendar-directory">
        {!editorRequested && <Planner filter={filter} activeGroup={requestedGroup?.key} overdue={overdue} mode={mode} cookie={preferenceKey} date={date} today={today} previous={previous} next={next} days={days}
          search={eventQuery} locale={displayPreferences.locale} zone={zoneLabel(timezone)} selection={query.item} activeItem={focus?.id} viewOnly={viewOnly} />}
        {editorRequested && <h1>Calendar</h1>}
        <section key={selected.key + (focus?.id ?? linkedJump ?? "")} id="calendar-day" className="plan-day calendar-agenda" aria-label="Selected day">
          <h2>{formatDate(civilDate(selected.key), { ...displayPreferences, timeZone: "UTC" }, { weekday: "long", year: undefined })}</h2>
          {selected.key === today && <p>Today</p>}
          {!visible.length && !showGroup && <p>{filter === "followups" ? "No follow-ups." : "Nothing scheduled."}</p>}
          {visible.map(item => {
            const entry = entries.find(e => e.id === item.id);
            const person = entry?.contactId;
            return <div key={item.id}>
              <details className="plan-item" data-kind={item.kind} open={focus?.id === item.id}>
                <summary><span><time>{item.time}</time>
                  <strong>{item.title}</strong>
                  <small>{item.detail}</small></span><AppIcon name="chevronRight" /></summary>
                <div className="plan-detail">
                  {entry && <>{entry.kind === "MEETING" && entry.contactId && !entry.connectionId && <div className="calendar-outcome"><span className="status-pill">{entry.outcome === "COMPLETED" ? "Visit happened" : entry.outcome === "NO_SHOW" ? "Visit missed" : "Outcome not recorded"}</span>{(["COMPLETED", "NO_SHOW"] as const).filter(choice => choice !== entry.outcome).map(choice => <form action={appointmentOutcomeAction} className="inline-form" key={choice}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="version" value={entry.version} /><input type="hidden" name="date" value={selected.key} /><input type="hidden" name="days" value={7} /><input type="hidden" name="outcome" value={choice} /><button className="button small" type="submit" disabled={viewOnly}>{choice === "COMPLETED" ? "Visit happened" : "No-show"}</button></form>)}{entry.outcome && <form action={appointmentOutcomeAction} className="inline-form"><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="version" value={entry.version} /><input type="hidden" name="date" value={selected.key} /><input type="hidden" name="days" value={7} /><input type="hidden" name="outcome" value="" /><button className="button small" type="submit" disabled={viewOnly}>Clear outcome</button></form>}</div>}{entry.bindings.map(binding => <div className="calendar-binding" key={binding.id}><span className="status-pill">{binding.mix.name}{binding.heldAt ? " · on hold" : ""}{binding.lastEvaluationError ? " · needs attention" : ""}</span><form action={appointmentBindingHoldAction} className="inline-form"><input type="hidden" name="bindingId" value={binding.id} /><input type="hidden" name="date" value={selected.key} /><input type="hidden" name="days" value={7} /><input type="hidden" name="held" value={binding.heldAt ? "0" : "1"} /><button className="button small" type="submit" disabled={viewOnly}>{binding.heldAt ? "Resume follow-ups" : "Hold follow-ups"}</button></form><form action={appointmentBindingDeliveryAction} className="inline-form"><input type="hidden" name="bindingId" value={binding.id} /><input type="hidden" name="date" value={selected.key} /><input type="hidden" name="days" value={7} /><input type="hidden" name="automaticDelivery" value={binding.automaticDelivery ? "0" : "1"} /><button className="button small" type="submit" disabled={viewOnly}>{binding.automaticDelivery ? "Stop sending automatically" : "Allow automatic sending"}</button></form>{binding.lastEvaluationError && <small className="muted-copy">{binding.lastEvaluationError}</small>}{!entry.outcome && !binding.heldAt && !binding.lastEvaluationError && <small className="muted-copy">Follow-ups after the visit wait until you record how it went.</small>}</div>)}{entries.some(other => other.id !== entry.id && other.startsAt < entry.endsAt && other.endsAt > entry.startsAt) && <span className="status-pill">Overlaps another event</span>}<p><time dateTime={entry.startsAt.toISOString()}>{format(entry.startsAt)}</time> – <time dateTime={entry.endsAt.toISOString()}>{format(entry.endsAt)}</time> · {zoneLabel(timezone)}{entry.timezone !== timezone ? ` (created in ${zoneLabel(entry.timezone)})` : ""}</p>{entry.contact && <Link className="inline-action" href={`/contacts/${entry.contactId}`}>{contactLabel(entry.contact)}</Link>}{entry.connection && <small>{entry.connection.name}</small>}{!entry.connectionId && <div className="form-actions"><Link className="button small" href={`/calendar?edit=${entry.id}&date=${selected.key}#schedule-event`}>Edit</Link><a className="button small" href={`/api/calendar/export?id=${entry.id}`}>Download</a>{!viewOnly && <ConfirmDialog trigger="Cancel event…" title={`Cancel ${entry.title}?`} description="This frees the time. Their stage stays the same."><form action={cancelCalendarAction}><input type="hidden" name="id" value={entry.id} /><input type="hidden" name="version" value={entry.version} /><input type="hidden" name="date" value={selected.key} /><input type="hidden" name="days" value={7} /><button className="button danger">Cancel event</button></form></ConfirmDialog>}</div>}</>}
                  {person && <Link className="button" href={`/journey?contactId=${person}`}><AppIcon name="journey" />Open in Journey</Link>}
                </div>
              </details>
            </div>;
          })}
          {showGroup && <div id="calendar-followups" className="plan-reminders">
            {filter === "followups" ? <h3>{followUpLabel(selected.followUps, displayPreferences.locale)}</h3> :
              <Link className="plan-rollup" data-kind="follow-up" href={groupLink(expanded ? 0 : 1)} prefetch={false} aria-expanded={expanded}>
                {followUpLabel(selected.followUps, displayPreferences.locale)}<AppIcon name={expanded ? "chevronUp" : "chevronDown"} />
              </Link>}
            {reminders?.items.map(jump => {
              const step = jump.mixStep;
              const anytime = step.anchor === "CALENDAR_DAY" && step.sendTimeMinutes === null && !step.plannedAt && !jump.snoozedUntil && !jump.automatedDelivery;
              return <details key={jump.id} className="plan-item" data-kind="follow-up" open={jump.id === linkedJump}>
                <summary><span><time>{anytime ? "Anytime" : timeLabel(jump.scheduledAt)}</time>
                  <strong>{contactLabel(jump.contact)}</strong><small>{jump.mix.name}</small></span><AppIcon name="chevronRight" /></summary>
                <div className="plan-detail">
                  <span>Beat · {jump.stepVersion.stepTemplate.name}</span>
                  {anytime && <small>Reminder at {timeLabel(jump.scheduledAt)}</small>}
                  <Link className="button" href={`/jumps?jump=${jump.id}&range=all&status=pending`}>Review in Today</Link>
                  <Link className="button" href={`/journey?contactId=${jump.contactId}&jump=${jump.id}`}><AppIcon name="journey" />Open in Journey</Link>
                </div>
              </details>;
            })}
            {reminders && pageCount > 1 && <nav aria-label="Follow-up pages">
              {reminders.page > 1 && <Link href={groupLink(reminders.page - 1)} prefetch={false}>Previous</Link>}
              <span>{reminders.page} of {pageCount}</span>
              {reminders.page < pageCount && <Link href={groupLink(reminders.page + 1)} prefetch={false}>Next</Link>}
            </nav>}
          </div>}
        </section>
      </section>
    <section className="card calendar-editor-panel" data-requested={editorRequested ? "true" : undefined} id="schedule-event"><h2 className={editing ? "sr-only" : undefined}>{editing ? `Edit ${editing.title}` : chosen ? `Make time for ${chosen.displayName}` : "New event"}</h2>

      {editorRequested && <CalendarEntryForm viewOnly={viewOnly} returnTo={returnTo} key={`${editing?.id ?? "new"}:${editing?.version ?? 0}:${date}:${chosen?.id ?? ""}`} plans={plans} contacts={contacts} contactId={chosen?.id} timezone={editing?.timezone ?? timezone} locale={preference?.locale || undefined} date={date} entry={editing ? { id: editing.id, version: editing.version, title: editing.title, kind: editing.kind, contactId: editing.contactId, location: editing.location, link: editing.link, details: editing.details, startsAt: localCalendarTime(editing.startsAt, editing.timezone), endsAt: localCalendarTime(editing.endsAt, editing.timezone) } : undefined} />}

    </section>
    {context && <aside className="calendar-contact-context" aria-label={`About ${context.displayName}`}><h2>{contactLabel(context)}</h2><p>{context.journey?.stage.name ?? "No stage"}</p><h3>Reach them</h3>{context.phones[0] && <p><a href={`tel:${context.phones[0].phone}`}>{context.phones[0].phone}</a></p>}{context.emails[0] && <p><a href={`mailto:${context.emails[0].email}`}>{context.emails[0].email}</a></p>}{context.publicNotes && <><h3>Last note</h3><p className="conversation-note">{context.publicNotes}</p></>}<Link className="inline-action" href={`/contacts/${context.id}`}>Open contact<AppIcon name="chevronRight" className="inline-action-icon" /></Link></aside>}
    </div>}
    {query.settings === "1" && <>
      <h1>Calendar settings</h1>
      <Link className="button" href={`/calendar?date=${date}&view=${mode}`}><AppIcon name="chevronLeft" />Calendar</Link>
    <details open className="card calendar-connections-panel" id="calendar-connections" data-review={needsCalendarReview || undefined}><summary>Calendar connections and sharing</summary><h2>Bring your calendars together</h2><p>Google Calendar, Outlook, Apple Calendar, and other iCalendar providers can share availability here. Add a subscription URL for automatic refreshes, or import an .ics file for a snapshot.</p><p className="muted-copy">Incoming calendars show busy time from the past month through the next year. Subscriptions refresh about every 15 minutes. Imported files stay as they were when uploaded. Edit external events in their original calendar.</p>
      {connections.map(connection => {
        const connected = isConnected(connection);
        // Both remove the calendar through the same disconnect action; only the words differ.
        const removal = connected
          ? { trigger: "Disconnect…", title: `Disconnect ${connection.name}?`, description: "Its imported availability will be removed from this calendar.", action: "Disconnect calendar" }
          : { trigger: "Remove…", title: `Remove ${connection.name}?`, description: "It isn’t connected. You can add the calendar again afterwards.", action: "Remove calendar" };
        return <div className="connection-row" key={connection.id}><div><h3>{connection.name}</h3><p>{connection.urlEncrypted ? "Subscription" : "Imported file"} · {!connected ? "Not connected" : connection.lastSyncedAt ? `Last updated ${format(connection.lastSyncedAt)}` : "Not refreshed yet"}</p>{!connected ? <p className="muted-copy">Adding this calendar didn’t finish. Remove it, then add the calendar again.</p> : connection.lastError && <Notice type="error">{connection.lastError}</Notice>}</div><div className="form-actions">{connected && connection.urlEncrypted && <form action={calendarConnectionAction}><input type="hidden" name="id" value={connection.id} /><button className="button small" name="intent" value="sync" disabled={viewOnly}>Refresh now</button></form>}{!viewOnly && <ConfirmDialog trigger={removal.trigger} title={removal.title} description={removal.description}><form action={calendarConnectionAction}><input type="hidden" name="id" value={connection.id} /><button className="button danger" name="intent" value="disconnect">{removal.action}</button></form></ConfirmDialog>}</div></div>;
      })}
      <CalendarConnectionForms subscriptions={integrationEncryptionConfigured()} timezone={timezone} viewOnly={viewOnly} />
      <p><a className="inline-action" href="/api/calendar/export">Download calendar</a></p>
      <details><summary>Show Jump in the Mix in another calendar</summary><p>Subscribe using “Add calendar from URL” in your provider. It will show meetings and time blocks created here. Refresh timing is controlled by your provider; edits travel from Jump in the Mix to that calendar.</p>{env.privateTestMode && <Notice type="info">This private test site also requires its access credentials. Providers that cannot supply them can use the calendar download instead.</Notice>}{subscriptionUrl ? <><p>Anyone with this private link can read event titles and times. Share it only with your calendar provider.</p><CopyField label="Subscription URL" value={subscriptionUrl} /><div className="form-actions"><ConfirmDialog trigger="Replace private link…" title="Replace this calendar link?" description="Existing calendar subscriptions will need the new link."><form action={calendarConnectionAction}><button className="button" name="intent" value="rotate">Replace link</button></form></ConfirmDialog><ConfirmDialog trigger="Disable subscription…" title="Disable this calendar link?" description="Calendar apps subscribed with this link stop updating. You can create a new private link later."><form action={calendarConnectionAction}><button className="button" name="intent" value="revoke">Disable subscription</button></form></ConfirmDialog></div></> : <form action={calendarConnectionAction}><button className="button" name="intent" value="subscribe" disabled={!integrationEncryptionConfigured() || viewOnly}>Create private subscription link</button></form>}<p><a className="inline-action" href="/api/calendar/export">Download an .ics file</a> for a one-time copy instead.</p></details>
    </details></>}
  </div>;
}
