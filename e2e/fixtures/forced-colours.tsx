import { createRoot } from "react-dom/client";
import { AppearanceControl } from "../../src/components/Appearance";
import { MixLibraryTabs } from "../../src/components/MixLibraryHeader";
import { MixLibraryNav } from "../../src/components/MixLibraryNav";
import { MixLibraryShell } from "../../src/components/MixLibraryShell";
import { WorkflowJourney } from "../../src/components/WorkflowJourney";
import { emptyWorkflow } from "../../src/lib/mix-workflow-types";
import { summarizeWorkflowPeople } from "../../src/lib/workflow-analytics";
import type { WorkflowGraphView } from "../../src/lib/mix-workflow-view";
import "../../src/styles/index.css";

// Real controls and stylesheet order, with synthetic records and no database.
// The spec replaces only Next navigation and answers the Journey read endpoint.
const mixes: WorkflowGraphView["mixes"] = ["Check in", "Follow up"].map((name, index) => ({
  id: `fixture-mix-${index}`, name, status: "ACTIVE", source: "CUSTOM", triggerMode: "MANUAL_START",
  pending: 0, completed: 0, createdAt: "2026-01-01T00:00:00.000Z",
  steps: [{ id: `fixture-beat-${index}`, name: "Say hello", dayOffset: 0, anchor: "CALENDAR_DAY", channel: "SMS" }]
}));
const initial: WorkflowGraphView = {
  analytics: summarizeWorkflowPeople([]), revision: 1, historical: false,
  configuration: emptyWorkflow(), mixes, canEdit: true, metrics: {}, instances: [],
  instanceTotal: 0, people: [], issues: [], updatedAt: "2026-01-01T00:00:00.000Z", megaMixes: []
};
// Expose the exact synthetic response to the request interceptor, not a production endpoint.
Object.assign(window, { forcedColoursData: initial });

function Fixture() {
  const path = location.pathname;
  if (path === "/settings") return <main className="container"><div className="page settings-page"><h1>Settings</h1><AppearanceControl /></div></main>;
  if (path === "/journey") return <main className="container"><WorkflowJourney initial={initial} initialMixId={mixes[0].id} displayPreferences={{ locale: "en-US", timeZone: "UTC" }} /></main>;
  const selected = new URLSearchParams(location.search).get("mix") ?? mixes[0].id;
  return <main className="container"><MixLibraryShell selectedMixId={selected} explicitSelection={new URLSearchParams(location.search).has("mix")}>
    <aside className="mix-library-directory" aria-label="Mix library"><h1>Mixes</h1>
      <MixLibraryTabs current="mixes" />
      <MixLibraryNav mixes={mixes} selected={selected} href={id => `/mixes?mix=${id}`} />
    </aside>
    <div className="mix-edit-columns">
      <section className="mix-editor-workspace" aria-label="Beats"><h2>Synthetic Beats</h2></section>
      <aside className="mix-context-pane" aria-label="Details"><h2>Synthetic details</h2></aside>
    </div>
  </MixLibraryShell></main>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
