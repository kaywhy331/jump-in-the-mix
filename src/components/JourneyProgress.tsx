import { ContactCompany } from "@/components/ContactCompany";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { BackLink } from "@/components/BackLink";
import { Sheet } from "@/components/Sheet";
import { JourneyMap, JourneyMix, JourneyRefresh, JourneyScope } from "@/components/JourneyMap";
import { readWorkflowPeople } from "@/lib/mix-workflow-analytics";
import { readWorkflowDefinition, workflowDefinition } from "@/lib/mix-workflow";
import { readJourneyPersonFocus } from "@/lib/journey-person-focus";
import { currentPositions, emptyProgress, journeyProgress } from "@/lib/journey-progress";
import { readNextActions } from "@/lib/next-action-reader";
import { prisma } from "@/lib/prisma";
import { formatDateTime, initials, type DisplayFormatPreferences } from "@/lib/format";
import { localCalendarTime } from "@/lib/calendar-time";
import { zonedDateTimeToUtc } from "@/lib/jump-schedule";
import { journeyPaths } from "@/lib/journey-paths";
import { journeyOutline } from "@/lib/journey-outline";
import type { WorkflowDefinition } from "@/lib/mix-workflow-types";

export type JourneyQuery = {
  megaMix?: string; mix?: string; contactId?: string; touchpoint?: string; q?: string;
  start?: string; label?: string; work?: string; tools?: string; beat?: string; view?: string;
  archived?: string; attention?: string; page?: string; jump?: string; roster?: string;
};

const peopleLabel = (n: number) => n === 1 ? "1 person" : n + " people";
const attentionLabel = (n: number) => n === 1 ? "1 needs attention" : n + " need attention";
function beatName(def: WorkflowDefinition, mixId: string, stepId: string | null) {
  return def.mixes.find(m => m.id === mixId)?.steps.find(s => s.id === stepId)?.name;
}

export async function JourneyProgress({ workspaceId, query, display, canEdit }: {
  workspaceId: string; query: JourneyQuery; display: DisplayFormatPreferences; canEdit: boolean;
}) {
  const now = new Date();
  const [year, month, day] = localCalendarTime(now, display.timeZone).slice(0, 10).split("-").map(Number);
  const midnight = zonedDateTimeToUtc({ year, month, day }, 0, display.timeZone).getTime();
  const ages = new Map<string, number[]>();
  const [def, people, groups] = await Promise.all([
    readWorkflowDefinition(prisma, workspaceId),
    readWorkflowPeople(workspaceId, { now, onRun: (id, at) => {
      const days = (now.getTime() - Date.parse(at)) / 86400000;
      if (Number.isFinite(days) && days >= 0) {
        const samples = ages.get(id) ?? [];
        samples.push(days);
        ages.set(id, samples);
      }
    } }),
    prisma.megaMixPipeline.findMany({ where: { workspaceId }, orderBy: { name: "asc" },
      select: { id: true, name: true, members: { select: { mixId: true } } } })
  ]);
  const group = groups.find(g => g.id === query.megaMix);
  const scope = group?.id ?? (query.megaMix === "none" ? "none" : "");
  const grouped = new Set((group ? [group] : groups).flatMap(g => g.members.map(m => m.mixId)));
  const inScope = (id: string) => !scope || (scope === "none" ? !grouped.has(id) : grouped.has(id));
  const mix = def.mixes.find(m => m.id === query.mix && inScope(m.id));
  const beat = mix?.steps.find(s => s.id === query.beat);
  const person = people.get(query.contactId ?? "");
  const view = query.view;
  const directory = !mix && view === "people", insights = !mix && view === "insights";
  const showRoster = !!mix && (!!beat || query.roster === "1");
  const showAll = query.archived === "1";
  const search = query.q?.trim().slice(0,160) ?? "";
  const attention = query.attention === "1";
  const { rows, counts } = journeyProgress(people.values(), new Set(def.mixes.filter(m => inScope(m.id)).map(m => m.id)), midnight,
    { mix: mix?.id, beat: beat?.id, attention, search, includeAll: directory && !scope && !mix });
  const count = (id: string) => counts.get(id) ?? emptyProgress();
  const mixes = def.mixes.filter(m => inScope(m.id) && (showAll || m.status !== "ARCHIVED" || count(m.id).total || mix === m));
  const transitions = journeyPaths(def.rules);
  const outline = journeyOutline(mixes.map(m => m.id), transitions.flatMap(t => t.to ? [{ ...t, to: t.to }] : []));
  const current = mix ?? mixes.find(m => count(m.id).attention) ??
    (view === "list" ? mixes[0] : mixes.find(m => m.id === outline[0]?.id));
  const base = { ...(scope && { megaMix: scope }), ...(showAll && { archived: "1" }) };
  const href = (values: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...base, ...values });
    return params.size ? "/journey?" + params : "/journey";
  };
  const origin: Record<string, string> = view === "list" || view === "map" ? { view } : {};
  const mixHref = (id: string, stepId?: string | null) => {
    const params = { ...origin, mix: id, ...(stepId && { beat: stepId }) };
    return inScope(id) ? href(params) : "/journey?" + new URLSearchParams(params);
  };
  const detail: Record<string,string> = mix ? { ...origin, mix: mix.id, ...(beat ? { beat: beat.id } : { roster: "1" }) } : { view: "people" };
  const filter = { ...detail, ...(attention && { attention: "1" }), ...(search && { q: search }) };
  const size = 12;
  const page = Math.max(1, Math.min(Math.ceil(rows.length / size), Math.floor(Number(query.page) || 1)));
  const shown = rows.slice((page - 1) * size, page * size);
  const participants = person ? [person.id] : directory || showRoster ? shown.map(r => r.person.id) : [];
  const actions = participants.length ? (await readNextActions(workspaceId, { now, timeZone: display.timeZone, contactIds: participants })).items : [];
  const compact = !!mix || !directory;
  const roster = <section className="route-people" aria-label="People">
    <div className="route-title">
      <h2>{compact ? beat ? "People at “" + beat.name + "”" : "People in this Mix" : "People"} <small>{rows.length}</small></h2>
      {mix && <Link className="button" href={mixHref(mix.id)} scroll={false}><AppIcon name="chevronLeft" />All Beats</Link>}
      {attention && <Link href={href(detail)}>Clear filter</Link>}
      {search && <Link href={href(detail)}>Clear search</Link>}
    </div>
    {!compact && <div className="route-row route-labels"><span>Name</span><span>Current Mix</span><span>Beat</span><span>Next action</span><span>Due</span></div>}
    {!shown.length && <p>{search || attention ? "No matching people." : "No one here yet."}</p>}
    {shown.map(row => {
      const { person: contact, current } = row;
      const next = actions.find(action => action.contactId === contact.id && (!mix || action.mixId === mix.id));
      const due = current?.dueAt ?? next?.dueAt;
      const title = current && beatName(def, current.mixId, current.stepId);
      return <Link key={contact.id} prefetch={false} className="route-row" href={href({ ...filter, contactId: contact.id })}>
        <strong><i>{initials(contact.displayName)}</i><span>{contact.displayName}<ContactCompany contact={contact} /></span></strong>
        {!compact && <span>{def.mixes.find(m => m.id === current?.mixId)?.name ?? "—"}</span>}
        {!beat && <span>{title ?? current?.reason ?? "—"}</span>}
        {!compact && <span>{next?.title ?? current?.reason ?? "—"}</span>}
        <span data-alert={row.attention}>{row.overdue ? "Overdue · " : ""}{due ? formatDateTime(due, display) : row.attention ? "Needs attention" : "—"}</span>
        <AppIcon name="chevronRight" />
      </Link>;
    })}
    {rows.length > size && <nav className="route-title">{page > 1 && <Link className="button" href={href({ ...filter, page: String(page-1) })}>Previous</Link>}
      <span>{page} of {Math.ceil(rows.length/size)}</span>{page * size < rows.length && <Link className="button" href={href({ ...filter, page: String(page+1) })}>Next</Link>}</nav>}
  </section>;
  const startable = mixes.filter(m => m.status === "ACTIVE" && m.source !== "ONE_TIME");
  const start = canEdit && !person && !mix && <div className="route-start">
    {startable.length === 1 ? <Link className="button primary" href={href({ mix: startable[0].id, start: "1" })}><AppIcon name="plus" />Start someone</Link>
      : startable.length ? <Sheet title="Start someone" trigger={<button type="button" className="button primary"><AppIcon name="plus" />Start someone</button>}>
        <nav className="contact-tools-links">{startable.map(m => <Link key={m.id} href={href({ mix: m.id, start: "1" })}>{m.name}</Link>)}</nav>
      </Sheet> : <Link href="/templates/journeys" className="button primary">Add a Mega-Mix</Link>}
  </div>;
  const total = count("all");
  const selection: Record<string, string> = showRoster ? { ...filter, ...(page > 1 && { page: String(page) }) }
    : mix ? { mix: mix.id } : {};
  const controls = <div className="route-tools">
    <nav className="flow-tabs" aria-label="Journey view">
      <Link href={href({ ...selection, view: "map" })} aria-current={!directory && !insights && view !== "list" ? "page" : undefined}>Map</Link>
      <Link href={href({ ...selection, view: "list" })} className="route-list-toggle" aria-current={view === "list" ? "page" : undefined}>List</Link>
      <Link href={href({ view: "people" })} aria-current={directory ? "page" : undefined}>People</Link>
    </nav>
    <span>{peopleLabel(total.total)} in {mixes.length} {mixes.length === 1 ? "Mix" : "Mixes"}</span>
    {mixes.length > 1 && !!total.attention && !attention && <Link className="route-alert" href={href({ view: "people", attention: "1" })}><AppIcon name="clock" />{attentionLabel(total.attention)}</Link>}
    <Link className="route-insights" aria-current={insights ? "page" : undefined} href={href({ view: "insights" })}>Insights</Link>
    {canEdit && <Link className="button" href={href({ tools: "setup", ...(mix && { mix: mix.id }) })}><AppIcon name="edit" />Edit flow</Link>}
  </div>;
  const sequence = (target: WorkflowDefinition["mixes"][number]) => {
    const exits = transitions.filter(t => t.from === target.id);
    const sources = [...new Set(exits.map(t => t.step))];
    const arrivals = new Set(transitions.filter(t => t.to === target.id && t.from !== target.id).map(t => t.from));
    const inbound = def.mixes.filter(m => arrivals.has(m.id));
    const totalHere = count(target.id).total;
    const hasChoices = exits.some(t => t.to);
    const outcomeBased = exits.some(t => t.recorded);
    const editable = canEdit && target.source !== "ONE_TIME" && target.status !== "ARCHIVED";
    return <JourneyMix name={target.name} actions={<>
        {editable && <Link className="button" href={"/mixes/" + target.id + "/edit"}><AppIcon name="edit" />Edit Mix</Link>}
        {canEdit && startable.includes(target) && <div className="route-start">
          <Link className="button primary" href={href({ mix: target.id, start: "1" })}><AppIcon name="plus" />Start someone</Link>
        </div>}
      </>}>
      {(inbound.length > 1 || (inbound.length === 1 && (view === "list" || !inScope(inbound[0].id)))) && <div className="route-sources">
        <span>From</span>{inbound.map(m => <Link href={mixHref(m.id)} scroll={false} key={m.id}>{m.name}</Link>)}
      </div>}
      {showRoster ? <div id="in-beat" tabIndex={-1}>{roster}</div> : <>
        <div className="route-subhead">
          <h3>People by Beat</h3>
          {totalHere ? <Link href={href({ ...origin, mix: target.id, roster: "1" }) + "#in-beat"}>
            View {peopleLabel(totalHere)}<AppIcon name="chevronRight" />
          </Link> : <span>No one here yet</span>}
        </div>
        {target.steps.length ? <ol className="route-beats">{target.steps.map((step,i) => {
          const c = count(step.id);
          return <li key={step.id}><Link prefetch={false} href={mixHref(target.id, step.id) + "#in-beat"}>
            <i>{i+1}</i><strong>{step.name}</strong>
            <span>{c.total ? peopleLabel(c.total) : "Empty"}{!!c.attention && <small>{attentionLabel(c.attention)}</small>}</span>
            <AppIcon name="chevronRight" />
          </Link></li>;
        })}</ol> : <p>This Mix has no Beats yet.</p>}
      </>}
      <section className="route-exits">
        <div className="route-subhead">
          <h3>What happens next</h3>
          {editable && <Link href={href({ tools: "setup", mix: target.id })}>Edit connections</Link>}
        </div>
        {exits.length ? <>
          {hasChoices && <p>Preview a Mix without moving anyone.{outcomeBased && " Record outcomes in Today."}</p>}
          {sources.map(source => <div key={source ?? "mix"} className="route-options">
            {source && <h4>After “{beatName(def, target.id, source) ?? "this Beat"}”</h4>}
            {exits.filter(t => t.step === source).map((t,i) => {
              const destination = def.mixes.find(m => m.id === t.to);
              const nextBeat = destination && t.targetStep && beatName(def, destination.id, t.targetStep);
              const content = <>
                <span>{t.condition}
                  {t.parallel && <small>Other matches can run too.</small>}
                  {t.endsOtherBeats && <small>Other unfinished Beats in this Mix stop.</small>}
                  {t.limit !== null && <small>Up to {t.limit} {t.limit === 1 ? "visit" : "visits"}</small>}
                </span>
                <span className="route-arrow" aria-hidden="true">→</span>
                <span>{t.wait && <small>{t.wait}</small>}
                  <strong>{destination?.name ?? (t.to ? "Mix unavailable" : "This path ends")}</strong>
                  {destination && t.targetStep && <small>{nextBeat ?? "Beat unavailable"}</small>}
                  {destination && destination.status !== "ACTIVE" && <small>{destination.status === "ARCHIVED" ? "Archived" : "Paused"}</small>}
                  {destination && !inScope(destination.id) && <small>Outside this view</small>}
                </span>
                {destination && <AppIcon name="chevronRight" />}
              </>;
              return destination ? <Link key={i} className="route-option" scroll={false} prefetch={false}
                href={mixHref(destination.id, nextBeat ? t.targetStep : null)}>{content}</Link>
                : <div key={i} className="route-option">{content}</div>;
            })}
          </div>)}
        </> : <p>No next Mix is connected.</p>}
      </section>
    </JourneyMix>;
  };
  const profile = async (contact: NonNullable<typeof person>) => {
    const active = currentPositions(contact);
    const picked = active.find(p => p.jumpId && p.jumpId === query.jump);
    const current = active.find(p => p.mixId === (picked?.mixId ?? mix?.id) && (!beat || p.stepId === beat.id)) ?? active[0];
    const run = current?.instanceId;
    const [history, focus, saved] = await Promise.all([
      prisma.jump.findMany({ where: { workspaceId, contactId: contact.id, status: { in: ["DONE","SKIPPED"] }, completedAt: { not: null } },
        select: { id: true, mixId: true, workflowInstanceId: true, completedAt: true, status: true, stepVersion: { select: { stepTemplate: { select: { name: true } } } } },
        orderBy: [{ completedAt: "desc" }, { id: "desc" }], take: 8 }),
      readJourneyPersonFocus(workspaceId, contact.id),
      run ? prisma.mixWorkflowInstance.findFirst({ where: { id: run, contactId: contact.id, workspaceId }, select: { definition: true } }) : null
    ]);
    const definition = saved ? workflowDefinition(saved.definition) : def;
    const currentMix = definition.mixes.find(m => m.id === current?.mixId);
    const step = currentMix?.steps.find(s => s.id === current?.stepId);
    const next = actions.find(action => action.jumpId && action.jumpId === current?.jumpId) ?? actions[0];
    const selected = actions.find(action => action.jumpId && action.jumpId === query.jump);
    const when = current ? current.dueAt : next?.dueAt;
    const jumpId = current ? current.jumpId : next?.jumpId;
    const upcoming = journeyPaths(definition.rules).filter(t => t.from === currentMix?.id && t.to && (!t.step || t.step === step?.id));
    const scheduled = active.filter(p => p !== current && p.mixId === currentMix?.id && p.instanceId === run && p.dueAt && p.jumpId);
    const appointment = actions.find(a => a.kind === "appointment" && a.dueAt);
    const otherActions = actions.filter(a => a !== appointment && (!a.jumpId || a.jumpId !== jumpId || a !== next));
    const actionTitle = (action: typeof actions[number]) => {
      const position = active.find(p => p.jumpId && p.jumpId === action.jumpId);
      return position && beatName(position.instanceId === run ? definition : def, position.mixId, position.stepId) || action.title;
    };
    const prior = focus?.paths.filter(p => p.instanceId === run && (p.status === "STARTED" || p.status === "FINISHED")) ?? [];
    const steps = history.filter(entry => entry.workflowInstanceId === (run ?? null) && entry.mixId === currentMix?.id && entry.status === "DONE").slice(0, 2).reverse();
    return <section className="route-person">
      <div className="route-title"><i>{initials(contact.displayName)}</i><h2>{contact.displayName}<ContactCompany contact={contact} /></h2>
        <Link className="button" href={"/contacts/" + contact.id}>Open contact</Link></div>
      <div className="route-track">
        {prior.map((p,i) => <div key={i}><i><AppIcon name="check" /></i><strong>{definition.mixes.find(m => m.id === p.source.mixId)?.name}</strong>
          <small>{definition.rules.flatMap(r => r.routes).find(route => route.id === p.id)?.label ?? "Recorded"}</small></div>)}
        {steps.map(entry => <div key={entry.id}><i><AppIcon name="check" /></i><strong>{entry.stepVersion.stepTemplate.name}</strong><small>{formatDateTime(entry.completedAt!, display)}</small></div>)}
        <div className="route-current"><i /><strong>{currentMix?.name ?? "No active Mix"}</strong>
          <small>{step && currentMix ? "Beat " + (currentMix.steps.indexOf(step)+1) + " of " + currentMix.steps.length : current?.reason}</small></div>
        {scheduled.slice(0, 2).map(p => <div className="route-scheduled" key={p.jumpId}><i />
          <strong>{beatName(definition, p.mixId, p.stepId) ?? "Follow-up"}</strong>
          <small>Scheduled · {formatDateTime(p.dueAt!, display)}</small>
        </div>)}
        {!!upcoming.length && <div className="route-future"><small>Possible next Mixes</small>
          {upcoming.map((t,i) => <Link key={i} href={mixHref(t.to!, t.targetStep)}>{definition.mixes.find(m => m.id === t.to)?.name}<small>{t.label}</small></Link>)}</div>}
      </div>
      <div className="route-duo">
        <section><h3>Recent activity</h3>
          {!history.length && <p>No completed follow-ups yet.</p>}
          {history.map(item => <p key={item.id}>{item.stepVersion.stepTemplate.name} · {item.status === "DONE" ? "Completed" : "Skipped"}<small>{formatDateTime(item.completedAt!, display)}</small></p>)}
          <Link href={"/contacts/" + contact.id}>View history</Link>
        </section>
        <section><h3>{step ? "Current Beat" : "Next action"}</h3>
          <h2>{step?.name ?? current?.reason ?? next?.title ?? "No follow-up scheduled"}</h2>
          {when && <p><AppIcon name="calendar" /> {formatDateTime(when, display)}</p>}
          {when && jumpId && <Link className="button primary" href={"/calendar?date=" + localCalendarTime(new Date(when),display.timeZone).slice(0,10) + "&item=" + jumpId + "#calendar-day"}>Open in Calendar</Link>}
          {currentMix && <Link className="button" href={mixHref(currentMix.id)}>View all Beats</Link>}
          {selected && selected.jumpId !== jumpId && <p>Selected in Calendar <strong>{picked && beatName(definition, picked.mixId, picked.stepId) || selected.title}</strong></p>}
          {next && jumpId && next.jumpId === jumpId && <Link className="button" href={next.href}>Review in Today</Link>}
          {appointment && <Link className="route-action" href={appointment.href}><span>{appointment.title}<small>{formatDateTime(appointment.dueAt!, display)}</small></span>View appointment<AppIcon name="chevronRight" /></Link>}
          {!!otherActions.length && <details className="route-upcoming"><summary>Other actions ({otherActions.length})</summary>
          {otherActions.map(action => <Link key={action.id} className="route-action" href={action.href}>
            <span>{actionTitle(action)}<small>{action.dueAt ? formatDateTime(action.dueAt, display) : action.detail}</small></span>{action.action}<AppIcon name="chevronRight" /></Link>)}
          </details>}
          <Link className="button" href={href({ contactId: contact.id, tools: "progress", ...(run ? { work: run } : {}) })}>Manage work</Link>
        </section>
      </div>
    </section>;
  };
  const nodes = mixes.map(m => ({ id: m.id, href: mixHref(m.id), name: m.name, status: m.status, beats: m.steps.length, count: count(m.id) }));
  return <div className="page routes-page" data-mode={view || "auto"}>
    <JourneyRefresh />
    <header className="route-header">
      <BackLink href="/more" label="More" phoneOnly returns="origin" />
      <h1>Journey</h1>
      {!person && !!groups.length && <JourneyScope scope={scope} options={groups.map(({id,name}) => ({id,name}))} />}
      <form action="/journey" role="search" className="route-search">
        {Object.entries(base).map(([key,value]) => <input key={key} type="hidden" name={key} value={value} />)}
        <input type="hidden" name="view" value="people" />
        <button type="submit" aria-label="Search"><AppIcon name="search" /></button>
        <input name="q" type="search" placeholder="Name or company" aria-label="Find a person" defaultValue={search} maxLength={160} />
      </form>
      <Sheet trigger={<button type="button" className="icon-button" aria-label="More Journey tools"><AppIcon name="more" /></button>} title="Journey tools">
        <nav className="contact-tools-links">
          <Link href={href({ view: "insights" })}>Insights</Link>
          {canEdit && <Link href={href({ tools: "setup" })}>Edit flow</Link>}
          <Link href={href({ tools: "progress" })}>Detailed progress</Link>
          <Link href={href({ tools: "results" })}>Results</Link>
          <Link href={href({ touchpoint: "quiet-days" })}>Just saying hello</Link>
          <Link href={href({ archived: showAll ? "0" : "1" })}>{showAll ? "Hide archived" : "Include archived"}</Link>
          <Link href="/mixes/mega">Manage Mega-Mixes</Link>
        </nav>
      </Sheet>
      {person && <Link className="button" href={href(filter)}><AppIcon name="chevronLeft" />{mix?.name ?? "People"}</Link>}
      {(directory || insights || !current || !startable.length) && start}
    </header>
    {!person && controls}
    {query.contactId && !person && <p>This person is unavailable.</p>}
    {person ? await profile(person)
      : directory ? roster : insights ? <section className="route-insight">
        <h2>Insights</h2>
        <div><strong>Mix</strong><strong>People</strong><strong>Overdue</strong><strong>Avg. time</strong></div>
        {nodes.sort((a,b) => b.count.overdue - a.count.overdue).map(node => {
          const samples = ages.get(node.id);
          return <Link key={node.id} href={node.href}><strong>{node.name}</strong><span>{node.count.total}</span><span>{node.count.overdue}</span>
            <span>{samples ? (samples.reduce((a,b) => a+b,0)/samples.length).toFixed(1) + " days" : "—"}</span></Link>;
        })}
        <small>Average time uses active runs with a recorded start. A dash means no start is available.</small>
      </section> : !current ? <p>No Mixes in this view.</p> :
        <JourneyMap nodes={nodes} outline={outline} current={current.id} selected={!!mix}
          closeHref={href(origin)} flat={view === "list"}>{sequence(current)}</JourneyMap>}
  </div>;
}
