import { contactCompany, type ContactIdentity } from "@/lib/contact-identity";

export function ContactCompany({ contact }: { contact: ContactIdentity }) {
  const company = contactCompany(contact);
  return company ? <span className="contact-company">{company}</span> : null;
}
