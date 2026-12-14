export const BEFORE_FORM_NAVIGATION = "jitm:before-form-navigation";

// On a slow connection a page shows before its own code has arrived, so a field can change before its form's guard
// (FormGuard) runs. The account boundary, which reveals the page, notes such fields; the guard asks for them as it starts.
const guarded = new WeakSet<HTMLFormElement>();
const changedEarly = new WeakSet<Element>();

/** Note each field that changes while its form has no guard. Returns the function that stops it. */
export function watchUnguardedChanges(): () => void {
  const note = ({ target }: Event) => {
    const form = (target as Partial<HTMLInputElement> | null)?.form;
    if (form && !guarded.has(form)) changedEarly.add(target as Element);
  };
  document.addEventListener("input", note, true); document.addEventListener("change", note, true);
  return () => { document.removeEventListener("input", note, true); document.removeEventListener("change", note, true); };
}

/** Start guarding a form: true when the person already changed it. */
export function startGuarding(form: HTMLFormElement): boolean {
  guarded.add(form);
  return [...form.elements].map(field => changedEarly.delete(field)).includes(true);
}

export function stopGuarding(form: HTMLFormElement) { guarded.delete(form); }

/** Give mounted draft guards a chance to cancel programmatic navigation. */
export function allowFormNavigation(href: string) {
  return window.dispatchEvent(new CustomEvent(BEFORE_FORM_NAVIGATION, { cancelable: true, detail: { href } }));
}
