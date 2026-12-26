/** Contact labels are for the owner's screens only. Never use them to address a message. */
export type ContactIdentity = { displayName: string; company?: string | null };

function comparable(text: string) {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

// Company-only records already use the company as their display name.
export function contactCompany({ displayName, company }: ContactIdentity) {
  const label = company?.trim();
  return label && comparable(label) !== comparable(displayName) ? label : null;
}

export function contactLabel(contact: ContactIdentity | { contactName: string; company?: string | null }) {
  const displayName = "displayName" in contact ? contact.displayName : contact.contactName;
  const company = contactCompany({ displayName, company: contact.company });
  return company ? `${displayName} · ${company}` : displayName;
}

export function matchesContact(contact: ContactIdentity, query: string) {
  const needle = comparable(query);
  return comparable(contact.displayName).includes(needle) || comparable(contact.company ?? "").includes(needle);
}

/** Use the same two fields in workspace-scoped directory queries. */
export function contactSearchFilters(query: string) {
  const match = { contains: query, mode: "insensitive" as const };
  return [{ displayName: match }, { company: match }];
}
