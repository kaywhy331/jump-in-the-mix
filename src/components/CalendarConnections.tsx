import Link from "next/link";
import type { CalendarConnection } from "@/generated/prisma/client";
import { AppIcon } from "@/components/AppIcon";
import { CalendarConnectionForms, EditCalendar } from "@/components/CalendarConnectionForms";
import { CopyField } from "@/components/CopyField";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Notice } from "@/components/Notice";
import { calendarConnectionAction } from "@/lib/calendar-actions";
import { calendarConnectionStage } from "@/lib/calendar-connection-stages";
import { groupSources, calendarSource, isProvider, providers } from "@/lib/calendar-sources";
import { env } from "@/lib/env";
import { integrationEncryptionConfigured } from "@/lib/integration-crypto";

type Props = {
  connections: CalendarConnection[];
  timezone: string; viewOnly: boolean; subscriptionUrl: string;
  calendarHref: string; review: boolean; format: (value: Date) => string;
};

export function CalendarConnections({ connections, timezone, viewOnly, subscriptionUrl, review, calendarHref, format }: Props) {
  const groups = groupSources(connections);
  const names = groups.map(g => g.label).filter(Boolean);
  const sources = connections.filter(c => calendarConnectionStage(c) === "connected").map(calendarSource);
  return <section className="cal-hub">
    <div className="cal-hub-head">
      <Link className="cal-hub-back" href={calendarHref}><AppIcon name="chevronLeft" />Calendar</Link>
      <h1>Calendar settings</h1>
    </div>
    <details open className="card calendar-connections-panel" id="calendar-connections" data-review={review || undefined}>
      <summary>Calendar connections and sharing</summary>
      <div className="cal-columns" data-empty={!connections.length || undefined}>
        <section className="cal-library">
          <div className="cal-step"><h2>My calendars</h2><small>{sources.length} of 20 connected</small></div>
          {groups.flatMap(group => [
            ...(names.length ? [<h3 key={"group-" + group.key} className="cal-group">{group.label || "Ungrouped"}</h3>] : []),
            ...group.items.map(connection => {
              const connected = calendarConnectionStage(connection) === "connected";
              const source = calendarSource(connection);
              const provider = isProvider(connection.provider) ? connection.provider : null;
              const label = provider && !["file", "other"].includes(provider) ? providers[provider] : "";
              const removal = connected
                ? { trigger: "Disconnect…", title: "Disconnect " + connection.name + "?", description: "Its busy times will be removed here. The original calendar stays unchanged.", action: "Disconnect calendar" }
                : { trigger: "Remove…", title: "Remove " + connection.name + "?", description: "It isn’t connected. You can add the calendar again afterwards.", action: "Remove calendar" };
              return <article className="connection-row" key={connection.id} data-cal-color={source.color}>
                <div className="cal-row-title">
                  <i className="cal-dot" aria-hidden="true"/>
                  <h3>{connection.name}</h3>
                  {label && connection.name !== label && <small>{label}</small>}
                </div>
                <p>{connection.urlEncrypted ? "Subscription" : "Imported file"} · {!connected ? "Not connected" : connection.lastSyncedAt ? "Last updated " + format(connection.lastSyncedAt) : "Not refreshed yet"}</p>
                {!connected ? <p>Adding this calendar didn’t finish. Remove it, then add the calendar again.</p> :
                  connection.lastError && <Notice type="error">{connection.lastError}</Notice>}
                {connected && !!connection.urlEncrypted && !connection.lastError && (!connection.lastSyncedAt || Date.now() - connection.lastSyncedAt.getTime() > 86400000)
                  && <p>Busy times may be out of date. Refresh before booking.</p>}
                {connected && !viewOnly && <EditCalendar source={source} groups={names} />}
                <div className="form-actions">
                  {connected && connection.urlEncrypted && <form action={calendarConnectionAction}>
                    <input type="hidden" name="id" value={connection.id} />
                    <button className="button small" name="intent" value="sync" disabled={viewOnly}>Refresh now</button>
                  </form>}
                  {!viewOnly && <ConfirmDialog trigger={removal.trigger} title={removal.title} description={removal.description}>
                    <form action={calendarConnectionAction}><input type="hidden" name="id" value={connection.id} />
                      <button className="button danger" name="intent" value="disconnect">{removal.action}</button></form>
                  </ConfirmDialog>}
                </div>
              </article>;
            })
          ])}
          {sources.length > 0 && <small>Hidden calendars still protect your time when you book an appointment.</small>}
        </section>
        <CalendarConnectionForms subscriptions={integrationEncryptionConfigured()} timezone={timezone}
          viewOnly={viewOnly} sources={sources} groups={names} />
      </div>
      <details className="cal-outgoing"><summary>Show Jump in the Mix in another calendar</summary>
        <p>Share meetings and time blocks created here. Your provider decides how often to refresh.</p>
        {env.privateTestMode && <Notice type="info">This private test site also requires access credentials. If your provider can’t supply them, download a copy.</Notice>}
        {subscriptionUrl ? <>
          <p>Choose “Add calendar from URL” in your provider. Anyone with this link can read event titles and times.</p>
          <CopyField label="Subscription URL" value={subscriptionUrl} />
          <div className="form-actions">
            <ConfirmDialog trigger="Replace private link…" title="Replace this calendar link?" description="Existing calendar subscriptions will need the new link.">
              <form action={calendarConnectionAction}><button className="button" name="intent" value="rotate">Replace link</button></form>
            </ConfirmDialog>
            <ConfirmDialog trigger="Disable subscription…" title="Disable this calendar link?" description="Calendar apps subscribed with this link stop updating. You can create a new private link later.">
              <form action={calendarConnectionAction}><button className="button" name="intent" value="revoke">Disable subscription</button></form>
            </ConfirmDialog>
          </div>
        </> : <form action={calendarConnectionAction}>
          <button className="button" name="intent" value="subscribe" disabled={!integrationEncryptionConfigured() || viewOnly}>Create private subscription link</button>
        </form>}
      </details>
      <a className="inline-action" href="/api/calendar/export">Download calendar</a>
    </details>
  </section>;
}
