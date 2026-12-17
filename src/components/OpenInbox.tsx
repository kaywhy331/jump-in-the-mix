import { inboxLink } from "@/lib/inbox-link";

/** The one main action after an email is sent: open the inbox it went to. Nothing shows for an unknown provider. */
export function OpenInbox({ email }: { email?: string | null }) {
  const inbox = inboxLink(email);
  return inbox ? <a className="button primary" href={inbox.href} target="_blank" rel="noopener noreferrer">Open {inbox.name}<span className="sr-only"> (opens a new tab)</span></a> : null;
}
