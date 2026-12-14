/**
 * The web inbox for an email address at a well-known provider, so "check your email" can be one tap (JITM-08 §2.39).
 * Only the provider's own front page is linked: nothing about the person is in the URL. Any other domain gets null.
 */
const INBOXES: { domains: string[]; name: string; href: string }[] = [
  { domains: ["gmail.com", "googlemail.com"], name: "Gmail", href: "https://mail.google.com/mail/" },
  { domains: ["outlook.com", "hotmail.com", "live.com", "msn.com"], name: "Outlook", href: "https://outlook.live.com/mail/" },
  { domains: ["icloud.com", "me.com", "mac.com"], name: "iCloud Mail", href: "https://www.icloud.com/mail/" },
  { domains: ["yahoo.com", "ymail.com"], name: "Yahoo Mail", href: "https://mail.yahoo.com/" },
  { domains: ["aol.com"], name: "AOL Mail", href: "https://mail.aol.com/" },
  { domains: ["proton.me", "protonmail.com"], name: "Proton Mail", href: "https://mail.proton.me/" }
];

export function inboxLink(email: string | null | undefined): { name: string; href: string } | null {
  const domain = (email ?? "").trim().toLowerCase().split("@").at(-1) ?? "";
  const inbox = (email ?? "").includes("@") ? INBOXES.find(item => item.domains.includes(domain)) : undefined;
  return inbox ? { name: inbox.name, href: inbox.href } : null;
}
