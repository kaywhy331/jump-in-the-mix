import { ContactCompany } from "@/components/ContactCompany";
import { journeyReason } from "@/lib/journey-reason";
import Link from "next/link";
import { AppIcon } from "@/components/AppIcon";
import { BackLink } from "@/components/BackLink";
import { Sheet } from "@/components/Sheet";
import { JourneyMap, JourneyRefresh, JourneyScope } from "@/components/JourneyMap";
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
import type { WorkflowDefinition } from "@/lib/mix-workflow-types";

export type JourneyQuery = {
  megaMix?: string; mix?: string; contactId?: string; touchpoint?: string; q?: string;
  start?: string; label?: string; work?: string; tools?: string; beat?: string; view?: string;
  archived?: string; attention?: string; page?: string; jump?: string;
};

const peopleLabel = (n: number) => n === 1 ? "1 person" : n + " people";
const attentionLabel = (n: number) => n === 1 ? "1 needs attention" : n + " need attention";
const beatLabel = (n: number) => n === 1 ? "1 Beat" : n + " Beats";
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
  const directory = view === "people", insights = view === "insights";
  const showAll = query.archived === "1";
  const search = query.q?.trim().slice(0,160) ?? "";
  const attention = query.attention === "1";
  const { rows, counts } = journeyProgress(people.values(), new Set(def.mixes.filter(m => inScope(m.id)).map(m => m.id)), midnight,
    { mix: mix?.id, beat: beat?.id, attention, search, includeAll: directory && !scope && !mix });
  const count = (id: string) => counts.get(id) ?? emptyProgress();
  const mixes = def.mixes.filter(m => inScope(m.id) && (showAll || m.status !== "ARCHIVED" || count(m.id).total));
  const ids = new Set(mixes.map(m => m.id));
  const rules = def.rules.filter(rule => rule.enabled);
  const transitions = journeyPaths(rules);
  const connections = transitions.flatMap(t => t.to && t.to !== t.from && ids.has(t.from) && ids.has(t.to)
    ? [{ from: t.from, to: t.to, label: t.label }] : []);
  const paths = connections.filter((p,i) => connections.findIndex(item => item.from === p.from && item.to === p.to) === i).map(p => {
    const labels = new Set(connections.filter(c => c.from === p.from && c.to === p.to).map(c => c.label));
    return labels.size > 1 ? { ...p, label: labels.size + " paths" } : p;
  });
  const base = { ...(scope && { megaMix: scope }), ...(showAll && { archived: "1" }) };
  const href = (values: Record<string, string> = {}) => {
    const params = new URLSearchParams({ ...base, ...values });
    return params.size ? "/journey?" + params : "/journey";
  };
  const origin: Record<string, string> = view === "list" || view === "map" || insights ? { view } : {};
  const back = href(origin);
  const mixHref = (id: string, stepId?: string | null) => {
    const destination = { ...origin, mix: id, ...(stepId && { beat: stepId }) };
    return inScope(id) ? href(destination) : "/journey?" + new URLSearchParams(destination);
  };
  const detail: Record<string,string> = mix ? { ...origin, mix: mix.id, ...(beat && { beat: beat.id }) } : { view: "people" };
  const filter = { ...detail, ...(attention && { attention: "1" }), ...(search && { q: search }) };
  const size = 12;
  const page = Math.max(1, Math.min(Math.ceil(rows.length / size), Math.floor(Number(query.page) || 1)));
  const shown = rows.slice((page - 1) * size, page * size);
  const participants = person ? [person.id] : directory || mix || mixes.length === 1 ? shown.map(r => r.person.id) : [];
  const actions = participants.length ? (await readNextActions(workspaceId, { now, timeZone: display.timeZone, contactIds: participants })).items : [];
  const compact = !!mix || !directory;
  const roster = <section className="route-people" aria-label="People">
    <div className="route-title">
      <h2>{!compact ? "People" : beat ? "People at “" + beat.name + "”" : "People in this Mix"} <small>{rows.length}</small></h2>
      {beat && mix && <Link href={mixHref(mix.id)}>All Beats</Link>}
      {attention && <Link href={href(detail)}>Clear filter</Link>}
      {search && <Link href={href(detail)}>Clear search</Link>}
    </div>
    {compact && !!shown.length && <p className="route-hint">Choose a person to review their next follow-up.</p>}
    {!compact && <div className="route-row route-labels"><span>Name</span><span>Current Mix</span><span>Beat</span><span>Next action</span><span>Due</span></div>}
    {!shown.length && <p>{search || attention ? "No matching people." : "No one here yet."}</p>}
    {shown.map(row => {
      const { person: contact, current } = row;
      const next = actions.find(action => action.contactId === contact.id && (!mix || action.mixId === mix.id));
      const due = current?.dueAt ?? next?.dueAt;
      const title = current && beatName(def, current.mixId, current.stepId);
      return <Link key={contact.id} prefetch={false} className="route-row" href={href({ ...filter, ...(page > 1 && { page: String(page) }), contactId: contact.id })}>
        <strong><i>{initials(contact.displayName)}</i><span>{contact.displayName}<ContactCompany contact={contact} /></span></strong>
        {!compact && <span>{def.mixes.find(m => m.id === current?.mixId)?.name ?? "—"}</span>}
        <span>{title ?? current?.reason ?? "—"}</span>
        {!compact && <span>{next?.title ?? current?.reason ?? "—"}</span>}
        <span data-alert={row.attention}>{row.overdue ? "Overdue · " : ""}{due ? formatDateTime(due, display) : row.attention ? "Needs attention" : "—"}</span>
        <AppIcon name="chevronRight" />
      </Link>;
    })}
    {rows.length > size && <nav className="route-title">{page > 1 && <Link className="button" href={href({ ...filter, page: String(page-1) })}>Previous</Link>}
      <span>{page} of {Math.ceil(rows.length/size)}</span>{page * size < rows.length && <Link className="button" href={href({ ...filter, page: String(page+1) })}>Next</Link>}</nav>}
  </section>;
  const startable = mixes.filter(m => m.status === "ACTIVE" && m.source !== "ONE_TIME");
  const start = canEdit && !person && (!mix || startable.includes(mix)) && <div className="route-start">
    {mix || startable.length === 1 ? <Link className="button primary" href={href({ mix: (mix ?? startable[0]).id, start: "1" })}><AppIcon name="plus" />Start someone</Link>
      : startable.length ? <Sheet title="Start someone" trigger={<button type="button" className="button primary"><AppIcon name="plus" />Start someone</button>}>
        <nav className="contact-tools-links">{startable.map(m => <Link key={m.id} href={href({ mix: m.id, start: "1" })}>{m.name}</Link>)}</nav>
      </Sheet> : <Link href="/templates/journeys" className="button primary">Add a Mega-Mix</Link>}
  </div>;
  const total = count("all");
  const controls = <div className="route-tools">
    <nav className="flow-tabs" aria-label="Journey view">
      <Link href={href({ view: "map" })} aria-current={!directory && !insights && view !== "list" ? "page" : undefined}>Map</Link>
      <Link href={href({ view: "list" })} aria-current={view === "list" ? "page" : undefined}>List</Link>
      <Link href={href({ view: "people" })} aria-current={directory ? "page" : undefined}>People</Link>
    </nav>
    <span>{peopleLabel(total.total)} in {mixes.length} {mixes.length === 1 ? "Mix" : "Mixes"}</span>
    {mixes.length > 1 && !!total.attention && !attention && <Link className="route-alert" href={href({ view: "people", attention: "1" })}><AppIcon name="clock" />{attentionLabel(total.attention)}</Link>}
    <Link className="route-insights" aria-current={insights ? "page" : undefined} href={href({ view: "insights" })}>Insights</Link>
    {canEdit && <Link className="button" href={href({ tools: "setup" })}><AppIcon name="edit" />Edit flow</Link>}
  </div>;
  const sequence = (target: WorkflowDefinition["mixes"][number]) => {
    const exits = transitions.filter(t => t.from === target.id);
    const sources = [...new Set(exits.map(t => t.step))];
    return <>
      <section className="route-sequence">
        <div className="route-title"><h2>{target.name}</h2>
          {canEdit && target.source !== "ONE_TIME" && target.status !== "ARCHIVED" && <Link className="button" href={"/mixes/" + target.id + "/edit"}><AppIcon name="edit" />Edit Mix</Link>}
        </div>
        {target.steps.length ? <p className="route-hint">Choose a Beat to see who’s there.</p> : <p>This Mix has no Beats yet.</p>}
        <ol className="route-beats">{target.steps.map((step,i) => {
          const c = count(step.id);
          return <li key={step.id}><Link prefetch={false} aria-current={beat?.id === step.id ? "step" : undefined} href={mixHref(target.id, step.id) + "#in-beat"}>
            <i>{i+1}</i><strong>{step.name}</strong><span>{c.total ? peopleLabel(c.total) : "No one here"}</span>
            {!!c.attention && <small><AppIcon name="clock" />{attentionLabel(c.attention)}</small>}
          </Link></li>;
        })}</ol>
      </section>
      <section className="route-exits">
        <div className="route-title">
          <h3>What happens next</h3>
          {canEdit && <Link href={href({ tools: "setup", mix: target.id })}>Edit connections</Link>}
        </div>
        {exits.length ? <>
          <p className="route-hint">Preview a Mix here. Record the person’s outcome in Today.</p>
          {sources.map(source => <section key={source ?? "mix"} className="route-options">
            <h4>{source ? "After “" + (beatName(def, target.id, source) ?? "Unavailable Beat") + "”" : "After this Mix"}</h4>
            {exits.filter(t => t.step === source).map((t,i) => {
              const destination = def.mixes.find(m => m.id === t.to);
              const nextBeat = destination && t.targetStep && beatName(def, destination.id, t.targetStep);
              return <div className="route-option" key={i}>
                <span>{t.condition}{t.endsOtherBeats && <small>Other unfinished Beats in this Mix stop.</small>}</span>
                <span aria-hidden="true">→</span>
                <span>{t.wait && <small>{t.wait}</small>}
                  {destination ? <Link href={mixHref(destination.id, nextBeat ? t.targetStep : null)}>
                    <span>{destination.name}
                      {t.targetStep && <small>{nextBeat ?? "Beat unavailable"}</small>}
                      {destination.status !== "ACTIVE" && <small>{destination.status === "ARCHIVED" ? "Archived" : "Paused"}</small>}
                    </span><AppIcon name="chevronRight" />
                  </Link> : t.to ? "Mix unavailable" : "This path ends"}
                </span>
              </div>;
            })}
          </section>)}
        </> : <p className="route-hint">No active connections lead to another Mix.</p>}
      </section>
    </>;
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
    const review = jumpId && next?.jumpId === jumpId ? next : undefined;
    const scheduled = active.filter(p => p !== current && p.mixId === currentMix?.id && p.instanceId === run && p.dueAt && p.jumpId);
    const appointment = actions.find(a => a.kind === "appointment" && a.dueAt);
    const otherActions = actions.filter(a => a !== appointment && (!a.jumpId || a.jumpId !== jumpId || a !== next));
    const actionTitle = (action: typeof actions[number]) => {
      const position = active.find(p => p.jumpId && p.jumpId === action.jumpId);
      return position && beatName(position.instanceId === run ? definition : def, position.mixId, position.stepId) || action.title;
    };
    const prior = focus?.paths.filter(p => p.instanceId === run && (p.status === "STARTED" || p.status === "FINISHED")) ?? [];
    const last = history.find(row => row.workflowInstanceId === (run ?? null) && row.mixId === current?.mixId);
    const why = journeyReason(current, definition, last?.completedAt ? {
      name: last.stepVersion.stepTemplate.name, at: last.completedAt, skipped: last.status === "SKIPPED"
    } : undefined, display, now);
    const steps = history.filter(entry => entry.workflowInstanceId === (run ?? null) && entry.mixId === currentMix?.id && entry.status === "DONE").slice(0, 2).reverse();
    return <section className="route-person">
      <div className="route-title"><i>{initials(contact.displayName)}</i><h2>{contact.displayName}<ContactCompany contact={contact} /></h2>
        <Link className="button" href={"/contacts/" + contact.id}>Open contact</Link></div>
      <details className="route-upcoming route-reason">
        <summary>Why is {contact.displayName} here?</summary>
        <p>{why.lastEvent}</p>
        <p><strong>{why.current}</strong> · {why.timing}</p>
        {!!upcoming.length && <p>Possible next Mixes come from {saved ? "the rules saved when this work started" : "your current connections"}. A path is only a possibility until its condition is met.</p>}
      </details>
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
          {upcoming.map((t,i) => <Link key={i} href={mixHref(t.to!, t.targetStep)}>{definition.mixes.find(m => m.id === t.to)?.name ?? "Mix unavailable"}<small>{t.condition}{t.wait && " · " + t.wait}</small></Link>)}</div>}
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
          {review && <Link className="button primary" href={review.href}>Review in Today</Link>}
          {when && jumpId && <Link className={review ? "button" : "button primary"} href={"/calendar?date=" + localCalendarTime(new Date(when),display.timeZone).slice(0,10) + "&item=" + jumpId + "#calendar-day"}>Open in Calendar</Link>}
          <Link className="button" href={"/jumps/capture?person=" + contact.id}>Review a reply</Link>
          {currentMix && <Link className="button" href={mixHref(currentMix.id)}>View all Beats</Link>}
          {selected && selected.jumpId !== jumpId && <p>Selected in Calendar <strong>{picked && beatName(definition, picked.mixId, picked.stepId) || selected.title}</strong></p>}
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
  const nodes = mixes.map(m => ({ id: m.id, href: href({ view: insights ? "insights" : "map", mix: m.id }), name: m.name, status: m.status, beats: m.steps.length, count: count(m.id) }));
  const single = mix ?? (mixes.length === 1 ? mixes[0] : undefined);
  return <div className="page routes-page" data-mode={view || "auto"}>
    <JourneyRefresh />
    <header className="route-header">
      <BackLink href="/more" label="More" phoneOnly returns="origin" />
      <h1>Journey</h1>
      {!mix && !person && !!groups.length && <JourneyScope scope={scope} options={groups.map(({id,name}) => ({id,name}))} />}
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
      {(person || mix) && <Link className="button" href={person ? href({ ...filter, ...(page > 1 && { page: String(page) }) }) : back}><AppIcon name="chevronLeft" />{person ? mix?.name ?? "People" : view === "list" ? "Back to list" : insights ? "Back to Insights" : "Back to map"}</Link>}
      {!mix && start}
    </header>
    {!person && !mix && controls}
    {query.contactId && !person && <p>This person is unavailable.</p>}
    {person ? await profile(person) : mix ? <div className="route-split">{sequence(mix)}<div id="in-beat" tabIndex={-1}>{roster}{start}</div></div>
      : directory ? roster : insights ? <section className="route-insight">
        <h2>Insights</h2>
        <div><strong>Mix</strong><strong>People</strong><strong>Overdue</strong><strong>Avg. time</strong></div>
        {nodes.sort((a,b) => b.count.overdue - a.count.overdue).map(node => {
          const samples = ages.get(node.id);
          return <Link key={node.id} href={node.href}><strong>{node.name}</strong><span>{node.count.total}</span><span>{node.count.overdue}</span>
            <span>{samples ? (samples.reduce((a,b) => a+b,0)/samples.length).toFixed(1) + " days" : "—"}</span></Link>;
        })}
        <small>Average time uses active runs with a recorded start. A dash means no start is available.</small>
      </section> : !mixes.length ? <p>No Mixes in this view.</p> : <>
        <div className="route-list"><p className="route-hint">Choose a Mix to see its Beats and people.</p>{nodes.map(node => <Link key={node.id} href={href({ view: "list", mix: node.id })} prefetch={false}>
          <i>{node.count.total}</i><strong>{node.name}<small>{beatLabel(node.beats)}{node.count.attention > 0 && " · " + attentionLabel(node.count.attention)}</small></strong><AppIcon name="chevronRight" />
        </Link>)}</div>
        <div className="route-map">{single ? <div className="route-split">{sequence(single)}<div id="in-beat">{roster}</div></div>
          : <JourneyMap nodes={nodes} paths={paths} rules={rules} />}</div>
      </>}
  </div>;
}
