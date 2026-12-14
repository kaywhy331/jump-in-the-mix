export const BEFORE_FORM_NAVIGATION = "jitm:before-form-navigation";

// On a slow connection a page shows before its own code has arrived, so a form can be used before its guard (FormGuard)
// runs. The account boundary, which reveals the page, notes each such change and save; the guard takes them over.
const guarded = new WeakSet<HTMLFormElement>();
const changedEarly = new WeakSet<Element>();
const savedEarly = new WeakMap<HTMLFormElement, HTMLElement | null>();

/** Note what happens in a form while its guard is still on its way. Returns the function that stops it. */
export function watchUnguardedForms(): () => void {
  const change = (event: Event) => {
    const field = event.target as HTMLInputElement, { form } = field;
    if (!form) return;
    // A save pressed before this change did not ask for it. A browser can also send "change" for the text that was there when
    // Save was pressed, once its field loses focus, so only "input" counts here.
    if (event.type === "input") savedEarly.delete(form);
    if (!guarded.has(form)) { changedEarly.add(field); return; }
    // The form's own code hears this one, so nothing is left to report for the field, or for another choice of its question.
    changedEarly.delete(field);
    if (field.type === "radio") for (const other of form.elements) if ((other as HTMLInputElement).name === field.name) changedEarly.delete(other);
  };
  // Sent now, a save would carry what the page came with instead of what it shows, so it waits for the form's code.
  const save = (event: SubmitEvent) => {
    const form = event.target as HTMLFormElement;
    if (guarded.has(form) || !form.querySelector(".form-guard-status")) return;
    event.preventDefault(); event.stopImmediatePropagation();
    savedEarly.set(form, event.submitter);
  };
  document.addEventListener("input", change, true); document.addEventListener("change", change, true); document.addEventListener("submit", save, true);
  return () => { document.removeEventListener("input", change, true); document.removeEventListener("change", change, true); document.removeEventListener("submit", save, true); };
}

/** Start guarding a form: true when the person already changed it. Its own code then hears of each change, and of a save. */
export function startGuarding(form: HTMLFormElement): boolean {
  guarded.add(form);
  const early = [...form.elements].filter(field => changedEarly.has(field)).map(field => ({ field, report: reportChange(field) }));
  // After React's current work, so that each handler sees what the one before it saved. A field changed again by then has
  // left the list: its new value was heard.
  if (early.length || savedEarly.has(form)) setTimeout(() => {
    const button = savedEarly.get(form);
    for (const { field, report } of early) if (changedEarly.delete(field) && field.isConnected) report();
    if (button === undefined) return;
    savedEarly.set(form, button);
    // Not from a button that can't be pressed now: then the page says "Unsaved changes" and the person decides.
    setTimeout(() => { if (savedEarly.delete(form) && form.isConnected && !button?.matches(":disabled")) form.requestSubmit(button?.isConnected ? button : null); });
  });
  return early.length > 0;
}

/** The names of the fields changed before the guard ran, for a form that compares with its own starting point as it loads. */
export const fieldsChangedEarly = (form: HTMLFormElement) => [...form.elements].filter(field => changedEarly.has(field)).map(field => (field as HTMLInputElement).name);

/**
 * Reports the change already made to a field. React takes a field as it finds it when its code arrives and tells nobody, so
 * a field that React holds in state would go back to its old value. React calls a value new when it differs from the last
 * one set through the field's own property: that one gets another value here, and the person's goes in beneath it.
 */
function reportChange(field: Element): () => void {
  if (field instanceof HTMLSelectElement) {
    const { value } = field;
    return () => { field.value = value; field.dispatchEvent(new Event("change", { bubbles: true })); };
  }
  const tick = field instanceof HTMLInputElement && (field.type === "checkbox" || field.type === "radio");
  const typed = field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement && field.type !== "file";
  if (!tick && !typed) return () => field.dispatchEvent(new Event("change", { bubbles: true }));
  const input = field as HTMLInputElement, key = tick ? "checked" : "value", value = input[key];
  // Choosing another radio unticks this one, so only the chosen one has a change to report.
  if (input.type === "radio" && !value) return () => {};
  return () => {
    const { selectionStart, selectionEnd } = input;
    Object.assign(input, { [key]: tick ? !value : `${value} ` });
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), key)!.set!.call(input, value);
    if (selectionStart !== null && input === document.activeElement) input.setSelectionRange(selectionStart, selectionEnd);
    input.dispatchEvent(new Event(tick ? "click" : "input", { bubbles: true }));
  };
}

export function stopGuarding(form: HTMLFormElement) { guarded.delete(form); }

/** Give mounted draft guards a chance to cancel programmatic navigation. */
export function allowFormNavigation(href: string) {
  return window.dispatchEvent(new CustomEvent(BEFORE_FORM_NAVIGATION, { cancelable: true, detail: { href } }));
}
