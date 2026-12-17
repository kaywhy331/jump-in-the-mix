export const BEFORE_FORM_NAVIGATION = "jitm:before-form-navigation";

// On a slow connection a page can show before its own code has arrived. What a person changed in a form then would be lost,
// or saved as what the page came with, so a form marked data-form-hold can't be used until its code runs.
const arrived = new WeakSet<HTMLFormElement>();
const formAround = (marker: Element | null) => marker?.closest("form") ?? null;
function setHeld(form: HTMLFormElement, held: boolean) {
  // Fields can belong to the form from elsewhere on the page. Their labels wait too: a press on one reaches its field.
  const elsewhere = ([...form.elements] as HTMLInputElement[]).filter(field => !form.contains(field)).flatMap(field => [field, ...field.labels ?? []]);
  // inert keeps people out; software that fills in forms, such as our browser tests, looks at aria-disabled instead.
  for (const part of [form, ...elsewhere]) {
    part.inert = held;
    if (held) part.setAttribute("aria-disabled", "true"); else part.removeAttribute("aria-disabled");
  }
}

/** Hold each marked form whose code is still on its way, also one that arrives later. Returns the function that stops it. */
export function holdForms(): () => void {
  // React's development build reports an attribute that it didn't write.
  if (process.env.NODE_ENV === "development") return () => {};
  const hold = () => { for (const marker of document.querySelectorAll("[data-form-hold]")) { const form = formAround(marker); if (form && !arrived.has(form)) setHeld(form, true); } };
  hold();
  const observer = new MutationObserver(hold); observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/** The code of the form around this marker is there: it won't be held from here on. */
export function formArrived(marker: Element | null) { const form = formAround(marker); if (form) arrived.add(form); }
/** The form around this marker is ready to use. */
export function releaseForm(marker: Element | null) { const form = formAround(marker); if (form?.inert) setHeld(form, false); }

/** Give mounted draft guards a chance to cancel programmatic navigation. */
export function allowFormNavigation(href: string) {
  return window.dispatchEvent(new CustomEvent(BEFORE_FORM_NAVIGATION, { cancelable: true, detail: { href } }));
}
