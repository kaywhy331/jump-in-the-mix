import { contactLabel } from "@/lib/contact-identity";
import type { ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import { mixStatusLabel } from "@/lib/display-labels";

export function SelectedMix({ name, status, tools, context, children }: {
  name: string;
  status: string;
  tools?: ReactNode;
  context: ReactNode;
  children: ReactNode;
}) {
  return <div className="mix-edit-columns">
    <section id="selected-mix" className="mix-editor-workspace" aria-label="Selected Mix">
      <header className="mix-selected-header">
        <div><h2>{name}</h2><span className="status-pill">{mixStatusLabel(status)}</span></div>
        {tools}
      </header>
      {children}
    </section>
    <aside className="mix-context-pane" aria-label="People and Journey connections">{context}</aside>
  </div>;
}

export function MixPeople({ count, children, action }: { count: number; children: ReactNode; action?: ReactNode }) {
  return <section><h3><AppIcon name="people" />People</h3><strong className="mix-context-count">{count}</strong>
    {count ? <ul>{children}</ul> : <p>No one in this Mix yet.</p>}{action}
  </section>;
}

export function MixPreviewPerson({ people, selected, onSelect }: {
  people: { id: string; displayName: string; company?: string | null }[];
  selected: string;
  onSelect?: (id: string) => void;
}) {
  return <label className="field"><span>Person for preview</span>
    <select name="previewContact" defaultValue={selected} onChange={onSelect ? event => onSelect(event.target.value) : undefined}>
      <option value="">Show template fields</option>
      {people.map(person => <option value={person.id} key={person.id}>{contactLabel(person)}</option>)}
    </select>
  </label>;
}
