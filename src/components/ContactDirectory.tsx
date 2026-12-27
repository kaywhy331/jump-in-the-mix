import type { ComponentProps, ReactNode } from "react";
import { AppIcon } from "@/components/AppIcon";
import { ClampedText } from "@/components/ClampedText";
import { CONTACT_MIX_FILTERS, type ContactMixStatus } from "@/lib/contact-mix-status-labels";

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

export function ContactDirectoryHeader({ actions, query, filters, children, onSearch }: {
  actions?: ReactNode;
  query: string;
  filters?: ReactNode;
  children?: ReactNode;
  onSearch?: (query: string) => void;
}) {
  return <>
    <header className="contacts-page-header">
      <h1>Contacts</h1>
      {actions && <div className="contacts-page-actions">{actions}</div>}
    </header>
    <div className="contact-search-row">
      <form className="contact-header-search live-search-form" data-live-filter={onSearch ? "false" : "true"}
        action={onSearch ? undefined : "/contacts"} method="get"
        onSubmit={onSearch ? event => event.preventDefault() : undefined}>
        <AppIcon name="search" /><input name="q" type="search" defaultValue={query} placeholder="Name or company" aria-label="Search contacts" autoComplete="off"
          onChange={onSearch ? event => onSearch(event.target.value) : undefined} />
        {children}
      </form>{filters}
    </div>
  </>;
}

type DirectoryContact = {
  displayName: string;
  stageName?: string | null;
  mixStatus: ContactMixStatus;
  nextJump: string | null;
  nextJumpOverdue: boolean;
  doNotContact: boolean;
};

export function ContactRow({ contact, name, portrait, selection, selectionMode, isSelected, current, missingMethod, actions, onClick }: {
  contact: DirectoryContact;
  name: ReactNode;
  portrait?: ReactNode;
  selection?: ReactNode;
  selectionMode?: boolean;
  isSelected?: boolean;
  current?: boolean;
  missingMethod?: ReactNode;
  actions?: ReactNode;
  onClick?: ComponentProps<"article">["onClick"];
}) {
  return <article className={`contact-row contact-select-row ${selectionMode ? "selection-mode" : ""} ${isSelected ? "selected" : ""} ${current ? "contact-current" : ""} ${contact.doNotContact ? "do-not-contact" : ""}`} onClick={onClick}>
    {selection}
    <div className="contact-main">
      <div className="avatar">{portrait ?? (initials(contact.displayName) || "?")}</div>
      <div><h3>{name}</h3>
        <p className="contact-row-summary"><span>{contact.stageName ?? "No stage"}</span><span className="contact-summary-separator" aria-hidden="true"> · </span>{(contact.mixStatus === "no-mix" || contact.mixStatus === "no-mix-needed") && <><span className={contact.mixStatus === "no-mix" ? "contact-no-mix" : "contact-no-mix-needed"}>{CONTACT_MIX_FILTERS[contact.mixStatus]}</span>{(contact.nextJump || missingMethod) && <span className="contact-summary-separator" aria-hidden="true"> · </span>}</>}{missingMethod ?? (contact.doNotContact ? <span>Do not contact</span> : contact.nextJump ? <span className={`contact-row-next${contact.nextJumpOverdue ? " overdue-text" : ""}`}>{contact.nextJump}</span> : contact.mixStatus === "in-mix" ? <span>In a Mix</span> : null)}</p>
      </div>
    </div>
    <div className="table-actions">{actions}</div>
  </article>;
}

export function ContactNotes({ publicNotes, privateNotes, edit }: { publicNotes?: string | null; privateNotes?: string | null; edit?: ReactNode }) {
  return <section className="contact-notes" aria-labelledby="contact-notes-heading">
    <div className="contact-section-heading"><h2 id="contact-notes-heading">Notes to remember</h2>{edit}</div>
    {publicNotes ? <ClampedText className="note-copy" text={publicNotes} what="notes" /> : !privateNotes && <p className="contact-empty-copy">No notes yet.</p>}
    {privateNotes && <div className="private-note"><strong>Private</strong><ClampedText className="note-copy" text={privateNotes} what="private notes" /></div>}
  </section>;
}

export function ContactProfileHeader({ back, initials, heading, company, chips, children }: {
  back?: ReactNode;
  initials: ReactNode;
  heading: ReactNode;
  company?: ReactNode;
  chips: ReactNode;
  children: ReactNode;
}) {
  return <header className="contact-profile-header">
    <div className="contact-detail-header-actions">{back}</div>
    <span className="person-initials profile-avatar" aria-hidden="true">{initials}</span>
    <div className="profile-identity">{heading}{company}
      <div className="contact-identity-chips">{chips}</div>
    </div>
    {children}
  </header>;
}

export function ContactDetails({ edit, rows, children }: { edit?: ReactNode; rows: ReactNode; children?: ReactNode }) {
  return <aside className="contact-profile-details">
    <div className="contact-section-heading"><h2>Details</h2>{edit}</div>
    <div className="contact-details-rows">{rows}</div>
    {children}
  </aside>;
}
