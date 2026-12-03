import { createRoot } from "react-dom/client";
import { Sheet } from "../../src/components/Sheet";
import { Logo } from "../../src/components/Logo";
import { AppIcon } from "../../src/components/AppIcon";
import { NAV_LINKS } from "../../src/lib/app-navigation";
import { WorkflowJourney } from "../../src/components/WorkflowJourney";
import journeyStyles from "../../src/components/WorkflowJourney.module.css";
import { emptyWorkflow } from "../../src/lib/mix-workflow-types";
import { summarizeWorkflowPeople } from "../../src/lib/workflow-analytics";
import type { WorkflowGraphView } from "../../src/lib/mix-workflow-view";
import "../../src/styles/index.css";

// Synthetic shell/queue markup mirrors AppShell and jumps/page; the review sheet,
// Journey graph are real components. No server actions or data reads.
const initial: WorkflowGraphView = {
  analytics: summarizeWorkflowPeople([]), revision: 1, historical: false,
  configuration: emptyWorkflow(), canEdit: true, metrics: {}, instances: [],
  instanceTotal: 0, people: [], issues: [], updatedAt: "2026-01-01T00:00:00.000Z", megaMixes: [],
  mixes: [{ id: "fixture-mix", name: "Check in", status: "ACTIVE", source: "CUSTOM", triggerMode: "MANUAL_START", pending: 0, completed: 0, createdAt: "2026-01-01T00:00:00.000Z", steps: [{ id: "fixture-beat", name: "Say hello", dayOffset: 0, anchor: "CALENDAR_DAY", channel: "SMS" }] }]
};
Object.assign(window, { workspaceFixtureData: initial });

function Nav() {
  return <nav className="app-nav" aria-label="Primary navigation">{NAV_LINKS.map((link, index) => <span key={link.href} className={link.kind === "desktop" ? "nav-desktop-item" : index === 2 ? "nav-with-quick-add" : undefined}>
    {index === 2 && <button className="nav-quick-add" aria-label="Quick Add"><AppIcon name="plus" /></button>}
    <a className={`nav-link nav-${link.kind}${location.pathname === link.href ? " active" : ""}`} href={link.href}><AppIcon name={link.icon} /><span>{link.label}</span></a>
  </span>)}</nav>;
}

function Today() {
  const empty = new URLSearchParams(location.search).has("empty");
  return <div className="page today-page">
    <header className="page-header today-page-header"><div><h1>Today</h1><p>Synthetic follow-up workspace</p></div></header>
    <div className="today-review-placeholder"><h2>Choose a follow-up</h2><p>Review its wording here.</p></div>
    {empty ? <p>No follow-ups due.</p> : <div className="jump-list"><div data-jump-workflow="fixture-follow-up"><article className="jump-card jump-task-card">
      <div><div className="jump-card-heading"><h3>Alex Example</h3></div><p className="jump-meta">Check in · Say hello</p><p className="jump-snippet">How did the visit go?</p></div>
      <div className="jump-primary-action"><Sheet title="Alex Example" className="follow-up-review-sheet" trigger={<button className="button">Review</button>}>
        <div className="review-workspace"><div className="review-message-workspace"><label className="speech-bubble speech-bubble--compose"><span>Message</span><textarea defaultValue="Hi Alex, how did the visit go?" /></label><button className="button primary">Open text app</button></div><aside className="review-person-context"><h3>About Alex</h3><p>Synthetic contact notes.</p></aside></div>
      </Sheet></div>
    </article></div></div>}
  </div>;
}

createRoot(document.getElementById("root")!).render(<div className="app-shell">
  <a className="public-skip-link" href="#workspace-main">Skip to content</a>
  <aside className="sidebar"><Logo /><Nav /></aside>
  <header className="mobile-app-header"><Logo /></header>
  <main className="app-main" id="workspace-main" tabIndex={-1}>{location.pathname === "/journey"
    ? <div className={`page ${journeyStyles.page}`}><WorkflowJourney initial={initial} initialMixId="fixture-mix" displayPreferences={{ locale: "en-US", timeZone: "UTC" }} /></div>
    : <Today />}</main>
  <div className="mobile-nav"><Nav /></div>
</div>);
