"use client";

import { matchesContact } from "@/lib/contact-identity";
import { ContactCompany } from "@/components/ContactCompany";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { DemoSection } from "@/components/Nav";
import { DemoPortrait } from "@/components/ConversationArt";
import { AppIcon } from "@/components/AppIcon";
import { ContactDetails, ContactDirectoryHeader, ContactNotes, ContactProfileHeader, ContactRow } from "@/components/ContactDirectory";
import { MixBeatPreview } from "@/components/MixBeatPreview";
import { MixLibraryHeader } from "@/components/MixLibraryHeader";
import { MixLibraryNav } from "@/components/MixLibraryNav";
import { MixLibraryShell } from "@/components/MixLibraryShell";
import { MixPeople, MixPreviewPerson, SelectedMix } from "@/components/SelectedMix";
import { DemoToday } from "./DemoToday";
import { dayLabel, display, mix, people, projectTasks, steps, type Change, type Changes, type Person, type Task } from "./sample";

// Only this mounted account owns edits. Neither a signed-in workspace nor another tab
// participates in these actions. Remounting also clears every open sheet and input.
export function DemoAccount() {
  const [visit, setVisit] = useState(0);
  return <Visit key={visit} reset={() => setVisit(value => value + 1)} />;
}

function Visit({ reset }: { reset: () => void }) {
  const [section, setSection] = useState<DemoSection>("/jumps");
  useEffect(() => {
    const previous = document.title;
    const page = section === "/jumps" ? "Today" : section === "/contacts" ? "Contacts" : "Mixes";
    document.title = page + " · Alex’s demo · Jump in the Mix";
    return () => { document.title = previous; };
  }, [section]);
  const [selected, setSelected] = useState<string>();
  const [changes, setChanges] = useState<Changes>({});
  const list = projectTasks(changes);

  function navigate(destination: DemoSection, id?: string) {
    setSelected(id);
    setSection(destination);
    requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      if (destination === "/jumps" && id) return;
      const title = Array.from(document.querySelectorAll<HTMLElement>("#workspace-main h1")).find(element => element.getClientRects().length);
      if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    });
  }

  function change(id: string, patch: Change) {
    setChanges(previous => ({ ...previous, [id]: { ...previous[id], ...patch } }));
  }

  return <AppShell userName="Alex" billingAvailable={false} displayPreferences={display} impersonation={null}
    demo={{ active: section, navigate, reset }}>
    {section === "/jumps" && <DemoToday list={list} selected={selected} change={change} openPerson={id => navigate("/contacts", id)} />}
    {section === "/contacts" && <Contacts list={list} selected={selected} review={id => navigate("/jumps", id)} preview={id => navigate("/mixes", id)} />}
    {section === "/mixes" && <Mixes selected={selected} openPerson={id => navigate("/contacts", id)} />}
  </AppShell>;
}

function Contacts({ list, selected, review, preview }: {
  list: Task[]; selected?: string; review: (id: string) => void; preview: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(selected);
  const matches = people.filter(person => matchesContact(person, query));
  const person = matches.find(item => item.id === openId) ?? matches[0];
  const next = person && list.find(task => task.person.id === person.id && !task.status);
  function select(id?: string) {
    setOpenId(id);
    requestAnimationFrame(() => {
      if (id) document.getElementById("contact-profile-heading")?.focus();
      else document.getElementById(`contact-${openId}`)?.focus();
    });
  }
  return <div className="page contacts-page" data-profile-open={openId ? "" : undefined}>
    <div className="contacts-workspace"><section className="contacts-directory" aria-label="Contact directory">
      <ContactDirectoryHeader query={query} onSearch={setQuery} />
      <div className="contact-list-summary"><span role="status">{matches.length} {matches.length === 1 ? "person" : "people"}</span></div>
      <div className="contact-list selectable-contact-list">
        {matches.map(person => {
          const next = list.find(task => task.person.id === person.id && !task.status);
          return <ContactRow key={person.id} portrait={<DemoPortrait person={person.person} />} contact={{
            displayName: person.person, stageName: "Quote sent", mixStatus: "in-mix",
            nextJump: next ? dayLabel(next.day) : "No pending Beat", nextJumpOverdue: false, doNotContact: false
          }} current={person.id === (openId ?? matches[0]?.id)} name={
            <button id={`contact-${person.id}`} type="button" className="contact-open" onClick={() => select(person.id)}>{person.person}<ContactCompany contact={person} /></button>
          } />;
        })}
        {!matches.length && <p>No contacts matched. Try a different name.</p>}
      </div>
    </section>
    {person && <section className="contacts-selected" aria-label="Selected contact">
      <div className="page contact-detail-page contact-profile-embedded">
        <ContactProfileHeader company={<ContactCompany contact={person} />} initials={<DemoPortrait person={person.person} />}
          back={<button type="button" className="text-button" onClick={() => select()}><AppIcon name="chevronLeft" />Contacts</button>}
          heading={<h2 id="contact-profile-heading" tabIndex={-1}>{person.person}</h2>}
          chips={<><span className="contact-stage-chip">Quote sent</span><span>{mix.name}</span></>}>
          <div className="contact-profile-quick-actions">
            {next && <button type="button" className="button primary" onClick={() => review(next.id)}><AppIcon name="eye" />Review follow-up</button>}
            <button type="button" className="button" onClick={() => preview(person.id)}><AppIcon name="mixes" />Preview Mix</button>
          </div>
        </ContactProfileHeader>
        <ContactNotes publicNotes={person.context} />
        <ContactDetails rows={<>
          <div className="contact-detail-row"><AppIcon name="phone" /><span>{person.phone}</span><small>phone</small></div>
          <div className="contact-detail-row"><AppIcon name="email" /><span>{person.email}</span><small>email</small></div>
        </>} />
      </div>
    </section>}
    </div>
  </div>;
}

function wording(person: Person) {
  return Object.fromEntries(steps.map(({ id }, index) => {
    const { subject, message } = person.drafts[index];
    return [id, {
      recipient: id === "email" ? person.email : person.phone, warnings: [],
      subject: subject || null, body: id === "phone" ? null : message, script: id === "phone" ? message : null
    }];
  }));
}

function Mixes({ selected, openPerson }: { selected?: string; openPerson: (id: string) => void }) {
  const [personId, setPersonId] = useState(selected ?? "");
  const person = people.find(item => item.id === personId);
  return <div className="page mixes-page mix-workspace-page">
    <MixLibraryShell selectedMixId={mix.id} explicitSelection={Boolean(selected)}>
      <aside className="mix-library-directory" aria-label="Mix library">
        <MixLibraryHeader current="mixes" demo />
        <div className="mix-library-total"><span>1 Mix</span></div>
        <MixLibraryNav mixes={[{ ...mix, people: people.length, steps }]} selected={mix.id} href={() => "#selected-mix"} canEdit={false} />
      </aside>
      <SelectedMix name={mix.name} status={mix.status} context={<>
        <section><h3><AppIcon name="clock" />Starts</h3><p>When you start it or a connected path arrives.</p></section>
        <MixPeople count={people.length}>{people.map(item => <li key={item.id}>
          <button type="button" className="text-button" onClick={() => openPerson(item.id)}>{item.person}</button>
        </li>)}</MixPeople>
      </>}>
        <p className="mix-selected-description">Follow up after sending a quote.</p>
        <details open><summary>Preview for a person</summary>
          <MixPreviewPerson people={people} selected={personId} onSelect={setPersonId} />
        </details>
        <MixBeatPreview steps={steps} gatedStepIds={[]} timezone={display.timeZone} locale={display.locale}
          triggerMode="MANUAL_START" wording={person && wording(person)} contactName={person?.person} />
      </SelectedMix>
    </MixLibraryShell>
  </div>;
}
