import { createRoot } from "react-dom/client";
import { AdminDraftProvider } from "../../src/components/AdminDraftProvider";
import { AdminEditorNavigation } from "../../src/components/AdminEditorNavigation";
import { LibraryDraftForm } from "../../src/components/LibraryDraftForm";
import { EMPTY_LIBRARY_CONTENT } from "../../src/lib/library-content";
import "../../src/styles/index.css";

// The real staff library editor (section jumps, draft form and its "Find incomplete fields" list) in the
// staff shell's structure, without a database. The spec answers the draft provider's staff session check;
// its build replaces only the router and the server save action, which the scroll paths never call.
// Ten Beats make the form taller than the window at every tested size, so its title can start out of view.
const content = { ...EMPTY_LIBRARY_CONTENT, steps: Array.from({ length: 10 }, (_, index) => ({ ...EMPTY_LIBRARY_CONTENT.steps[0], name: `Check-in ${index + 1}`, dayOffset: index * 7, body: "A synthetic check-in message." })) };
function Fixture() {
  return <AdminDraftProvider scope="fixture"><div className="staff-shell">
    <main id="main-content" tabIndex={-1} className="container"><div className="page admin-template-editor-page">
      <header className="page-header"><div><h1>Review a synthetic library Mix</h1></div></header>
      <AdminEditorNavigation prefix="library" />
      <details id="library-draft" className="card admin-editor-section admin-editor-disclosure" open><summary><h2>Edit the next draft</h2></summary>
        <LibraryDraftForm id="fixture" revision={1} content={content} />
      </details>
      <details id="library-review" className="card admin-editor-section admin-editor-disclosure"><summary><h2>Preview and publish · draft 1</h2></summary><p>Synthetic saved preview.</p></details>
      <section id="library-history" className="card admin-editor-section"><details className="admin-editor-disclosure"><summary><h2>Version history</h2></summary><p>Synthetic version 1.</p></details></section>
      {/* Room below the last section, so a jump to it can reach the top of the window. */}
      <div aria-hidden="true" style={{ blockSize: "100vh" }} />
    </div></main>
  </div></AdminDraftProvider>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
