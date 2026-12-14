/**
 * What a loading screen shows before its page arrives (JITM-08 §2.32): the page's own name, and the shape it will have,
 * so the screen the owner tapped for appears at once. Names come from the route alone, never from private data.
 */
export type LoadingShape = "list" | "form" | "profile";
export type LoadingPage = { title: string; shape: LoadingShape };

const PAGES: ReadonlyArray<readonly [pattern: RegExp, title: string, shape: LoadingShape]> = [
  [/^\/jumps$/, "Today", "list"],
  [/^\/contacts$/, "Contacts", "list"],
  [/^\/contacts\/new$/, "Add a contact", "form"],
  [/^\/contacts\/import$/, "Import Contacts", "form"],
  [/^\/contacts\/from-phone$/, "Add from your phone", "form"],
  [/^\/contacts\/archived$/, "Archived Contacts", "list"],
  [/^\/contacts\/custom-fields$/, "Custom contact fields", "list"],
  [/^\/contacts\/duplicates$/, "Duplicate Contacts", "list"],
  [/^\/contacts\/review$/, "Review inquiries", "list"],
  [/^\/contacts\/[^/]+\/edit$/, "Edit contact", "form"],
  [/^\/contacts\/[^/]+$/, "Contact", "profile"],
  [/^\/mixes$/, "Mixes", "list"],
  [/^\/mixes\/new$/, "Create a Mix", "form"],
  [/^\/mixes\/mega$/, "Mixes", "list"],
  [/^\/mixes\/system$/, "Invite people", "form"],
  [/^\/mixes\/[^/]+\/edit$/, "Edit Mix", "form"],
  [/^\/templates$/, "Mixes", "list"],
  [/^\/templates\/journeys$/, "Mega-Mixes", "list"],
  [/^\/templates\/[^/]+\/use$/, "Set up your Mix", "form"],
  [/^\/marketplace$/, "Mixes", "list"],
  [/^\/journey$/, "Journey", "list"],
  [/^\/calendar$/, "Calendar", "list"],
  [/^\/more$/, "More", "list"],
  [/^\/help$/, "Help", "list"],
  [/^\/settings$/, "Settings", "list"],
  [/^\/settings\/business$/, "My business", "list"],
  [/^\/settings\/business\/details$/, "Business details", "form"],
  [/^\/settings\/business\/services$/, "Services", "form"],
  [/^\/settings\/business\/signatures$/, "How messages end", "form"],
  [/^\/settings\/connections$/, "Lead sources", "list"],
  [/^\/settings\/journey$/, "Contact stages", "form"],
  [/^\/settings\/jump-date-types$/, "Saved date types", "list"],
  [/^\/settings\/new-contacts$/, "New contacts", "form"],
  [/^\/settings\/notifications$/, "Notifications", "form"],
  [/^\/settings\/sending$/, "Sending to customers", "form"],
  [/^\/account$/, "My account", "list"],
  [/^\/account\/billing$/, "Plan and billing", "form"],
  [/^\/account\/preferences$/, "Personal preferences", "list"],
  [/^\/account\/preferences\/profile$/, "Profile", "form"],
  [/^\/account\/preferences\/scheduling$/, "Working hours and scheduling", "form"],
  [/^\/account\/preferences\/starting-mixes$/, "Starting Mixes", "form"],
  [/^\/account\/preferences\/quiet-days$/, "Quiet-day check-ins", "form"],
  [/^\/account\/preferences\/phone-numbers$/, "Phone numbers", "form"],
  [/^\/account\/tickets$/, "Support conversations", "list"],
  [/^\/account\/tickets\/[^/]+$/, "Support conversation", "form"]
];

/** The name and shape of the page at `pathname`; an unknown page still keeps a place, with a plain name. */
export function loadingPage(pathname: string | null): LoadingPage {
  const path = (pathname ?? "").replace(/\/+$/, "") || "/";
  const found = PAGES.find(([pattern]) => pattern.test(path));
  return found ? { title: found[1], shape: found[2] } : { title: "Your workspace", shape: "list" };
}
