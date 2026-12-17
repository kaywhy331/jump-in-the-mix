/**
 * Back (C in docs/design/NATIVE-NAVIGATION.md §3, JITM-08 §2.46): every drill-in is a history entry, and going back
 * slides the parent in with its scroll restored. The browser's and the system's own back gestures are never
 * intercepted, and one back is never animated twice. These are the rules and the state that `BackNavigation`,
 * `BackLink` and `FormGuard` share.
 */
import type { MouseEvent } from "react";
import { SECTION_RING } from "@/lib/app-navigation";
import { inAppShell } from "@/lib/app-shell-routes";

/** The section ring (JITM-07 §2.33), in the bottom navigation's order, read from the navigation itself. */
export { SECTION_RING };

/** The side a page slides in from: the left going back, the right going forward. */
export type Slide = "back" | "forward";

/** How long a slide holds the old page while the new one commits, so a slow page never freezes the screen. */
const ARRIVAL_WAIT_MS = 500;
/** How long the app's own back stays marked for the guards, in case the browser had nowhere to go. */
const OWN_BACK_MS = 1000;
/** How long a restored scroll keeps following a page that is still growing, unless the owner scrolls first. */
const RESTORE_WAIT_MS = 2000;

/** The ring stop whose own screen `url` is, or -1. The Mix editor (`view=edit`) is a drill-in, not the Mixes screen. */
export function ringStop(url: URL): number {
  return url.searchParams.get("view") === "edit" ? -1 : SECTION_RING.indexOf(url.pathname);
}

/**
 * The ring stop a section swipe from `url` heads for, or null at a ring end or off the ring (JITM-07 §2.33). The finger
 * moving left (`direction` -1) goes to the next section, moving right to the previous one. The ends don't wrap.
 */
export function ringNeighbour(url: URL, direction: -1 | 1): string | null {
  const stop = ringStop(url);
  return stop < 0 ? null : SECTION_RING[stop - direction] ?? null;
}

/**
 * The marker every visible Back control carries (`BackLink`, `ContactsBackLink`, a page's own link back to its parent):
 * the edge swipe's visible equivalent (NATIVE-NAVIGATION.md §3 C, §8).
 */
export const BACK_CONTROL = "[data-back-link]";

type Shown = { getClientRects(): { length: number }; checkVisibility?(options?: { visibilityProperty?: boolean }): boolean };

/** The first of `controls` the page shows now, or null. One it does not render (a phone-only `BackLink` on a wide screen) is not shown. */
export function shownBackControl<T extends Shown>(controls: Iterable<T>): T | null {
  for (const control of controls) if (control.getClientRects().length > 0 && control.checkVisibility?.({ visibilityProperty: true }) !== false) return control;
  return null;
}

/**
 * Whether the installed iOS app's edge swipe may act on `url`: never on a ring stop's own screen, and only while the page
 * shows its Back control (`shownBackControl`), whose return the swipe then makes. History alone never enables it.
 */
export function edgeBackActive(url: URL, control: object | null): boolean {
  return ringStop(url) < 0 && control !== null;
}

/** A move between two ring stops slides in ring order; any other history move slides the way it went. */
export function slideFor(from: URL, to: URL, back: boolean): Slide {
  const a = ringStop(from), b = ringStop(to);
  if (a >= 0 && b >= 0 && a !== b) return b < a ? "back" : "forward";
  return back ? "back" : "forward";
}

/**
 * Whether the browser may already have animated this history move, so the slide is skipped. The Navigation API
 * reports it (`hasUAVisualTransition`: Chrome 118, Firefox 147, Safari and iOS 26.2; source
 * https://github.com/mdn/browser-compat-data/blob/main/api/NavigateEvent.json, checked 2026-11-20). A browser that
 * cannot report it is assumed to have animated. A back the app started itself (a back control, the edge swipe) had
 * no browser animation.
 */
export function browserMayHaveAnimated(reported: boolean | undefined, ownBack: boolean): boolean {
  return !ownBack && reported !== false;
}

type Entry = { key: string; url: string | null; index: number; sameDocument?: boolean; getState(): unknown };
export type NavigationApi = EventTarget & {
  currentEntry: Entry | null;
  entries(): Entry[];
  canGoBack: boolean;
  activation?: { navigationType: string } | null;
  updateCurrentEntry(options: { state: unknown }): void;
};

/** The Navigation API, where the browser has it (Chrome 102, Firefox 147, Safari 26.2). */
export const navigationApi = () => (window as Window & { navigation?: NavigationApi }).navigation;

/** Slides run on touch screens only, so desktop is unchanged, and never under reduced motion: the swap is instant. */
export const slides = () => typeof document.startViewTransition === "function" && matchMedia("(pointer: coarse)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The installed iOS app, detected as `PwaInstallPrompt` does. Only iOS sets `navigator.standalone`; Android keeps its system back. */
export const installedIosApp = () => matchMedia("(display-mode: standalone)").matches && (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** The shell around the page, never the account check's stand-in, which has the same shape while it shows. */
export const appShell = () => document.getElementById("workspace-main")?.closest<HTMLElement>(".app-shell") ?? null;

/** The entry Back returns to, where the browser can say. */
export function previousEntry(): Entry | null {
  const navigation = navigationApi(), index = navigation?.currentEntry?.index ?? 0;
  return index > 0 ? navigation!.entries().find(entry => entry.index === index - 1) ?? null : null;
}

/** Whether Back returns to `href`'s page, so a back control can go back through history instead of adding an entry. */
export function backReturnsTo(href: string): boolean {
  const url = previousEntry()?.url;
  if (!url) return false;
  const back = new URL(url), target = new URL(href, location.href);
  return back.origin === target.origin && back.pathname === target.pathname;
}

/**
 * The return a Back control makes. `parent`, the default: its own page. `origin`, for a page reached from several
 * places: the page the owner came from, when `returnsToOrigin` allows it, and otherwise its own page as the fallback.
 * `address`, for a control whose page is one exact address, such as Calendar's validated return address: that address,
 * back through history only when `returnsToAddress` allows it.
 */
export type BackReturn = "parent" | "origin" | "address";

/**
 * Whether an origin Back goes back to `previous`, the entry before `here` (JITM-BACK-01). It does only when that entry is
 * a page of the app shell (`inAppShell`) that this document showed, on this origin, and another page than `here`.
 * The same origin is not enough: onboarding and sign-in are outside the shell, an entry an earlier document showed may
 * have been a redirect or a native form's post, and the same page again is a form that was submitted. In every other
 * case the control opens its fallback.
 */
export function returnsToOrigin(previous: { url: string | null; sameDocument?: boolean } | null, here: URL): boolean {
  if (!previous?.url || previous.sameDocument !== true) return false;
  const back = new URL(previous.url);
  return back.origin === here.origin && back.pathname !== here.pathname && inAppShell(back.pathname);
}

/**
 * Whether an address Back goes back to `previous` (JITM-BACK-02): only when that entry is exactly `href`, the control's
 * address, with the same path and query on this origin. The same page at another address is not enough: Journey at
 * another Mix is not the work Calendar returns to. In every other case, and with no entry, the control opens `href`.
 */
export function returnsToAddress(previous: { url: string | null } | null, href: string): boolean {
  if (!previous?.url) return false;
  const back = new URL(previous.url), target = new URL(href, location.href);
  return back.origin === target.origin && back.pathname === target.pathname && back.search === target.search;
}

/**
 * Whether the Back control `control`, whose page is `href`, goes back through history. Its click and the edge swipe
 * both ask, so they make the same return. A control marked `data-back-return="origin"` (`BackLink`'s `returns`) asks
 * `returnsToOrigin`, one marked `"address"` asks `returnsToAddress`; every other control goes back only to its own
 * page (`backReturnsTo`).
 */
export function goesBack(control: { dataset: DOMStringMap }, href: string): boolean {
  const mode = control.dataset.backReturn;
  if (mode === ("origin" satisfies BackReturn)) return returnsToOrigin(previousEntry(), new URL(location.href));
  if (mode === ("address" satisfies BackReturn)) return returnsToAddress(previousEntry(), href);
  return backReturnsTo(href);
}

type Relay = Window & { __jitmBeforePopState?: ((event: PopStateEvent) => void) | null; __jitmPopStateRelay?: true };

/**
 * The first popstate listener, set in the document's head before the router adds its own: window listeners run in the
 * order they were added, and the router commits a popstate at once. It hands each popstate to `beforePopState`.
 */
export const popStateRelayScript = "(function(){var w=window;w.__jitmPopStateRelay=true;w.addEventListener('popstate',function(e){var h=w.__jitmBeforePopState;if(h)h(e);});})();";

/** Where the relay sends each popstate, before the router sees it. */
export const beforePopState = {
  ready: () => (window as Relay).__jitmPopStateRelay === true,
  set: (handler: ((event: PopStateEvent) => void) | null) => { (window as Relay).__jitmBeforePopState = handler; }
};

let ownBack: { key: string | null; at: number } | null = null;

/** The app goes back itself, once the unsaved guards have answered, so they don't ask again for the same back. */
export function goBack() {
  ownBack = { key: previousEntry()?.key ?? null, at: performance.now() };
  history.back();
}

/** Whether a history move to the entry `key` is the app's own back. */
export function isOwnBack(key?: string | null): boolean {
  return ownBack !== null && performance.now() - ownBack.at < OWN_BACK_MS && (ownBack.key === null || ownBack.key === key);
}

/** On popstate: whether this move was the app's own back. The mark is used once. */
export function takeOwnBack(): boolean {
  const own = isOwnBack(navigationApi()?.currentEntry?.key);
  ownBack = null;
  return own;
}

let arrival: { promise: Promise<boolean>; resolve: (arrived: boolean) => void } | null = null;

/** Resolves once the next page change commits (`arrived`). */
export function nextArrival(): Promise<boolean> {
  if (!arrival) {
    let resolve = (_arrived: boolean) => {};
    const promise = new Promise<boolean>(done => { resolve = done; });
    arrival = { promise, resolve };
  }
  return arrival.promise;
}

/** A page change committed. */
export function arrived() {
  arrival?.resolve(true);
  arrival = null;
}

export const wait = (ms: number) => new Promise<void>(done => window.setTimeout(done, ms));

let slideRunning: ViewTransition | null = null;
let updatingSlide = false;

/**
 * Runs `update`, the page change, in a View Transition that slides the new page in from `side`, with the motion tokens
 * (`src/styles/popups.css`). The navigation and the header stay put. Without slides the change is just made. `offset`
 * is how far a section swipe already carried the slide (NATIVE-NAVIGATION.md §3 A): the slide continues from there.
 */
export function slide(side: Slide, update: () => void, offset = 0) {
  // A control activated by the edge swipe may request its own slide; its update belongs to the outer slide.
  if (updatingSlide || !slides()) return update();
  const root = document.documentElement;
  root.dataset.slide = side;
  root.style.setProperty("--slide-offset", `${offset}px`);
  const done = () => { delete root.dataset.slide; root.style.removeProperty("--slide-offset"); };
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(async () => {
      const page = nextArrival();
      updatingSlide = true;
      try { update(); } finally { updatingSlide = false; }
      await Promise.race([page, wait(ARRIVAL_WAIT_MS)]);
    });
  } catch {
    // The page change never waits on the slide.
    done();
    return update();
  }
  slideRunning = transition;
  void transition.finished.finally(() => { if (slideRunning === transition) { slideRunning = null; done(); } });
}

/**
 * A back control's click: back through history when the control goes back (`goesBack`), which restores the page's
 * scroll. Otherwise `push` goes to the control's page with the slide-back, or, without one, the link navigates as links
 * do. FormGuard has already answered the click.
 */
export function followBack(event: MouseEvent<HTMLAnchorElement>, href: string, push?: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (goesBack(event.currentTarget, href)) { event.preventDefault(); goBack(); }
  else if (push) { event.preventDefault(); slide("back", push); }
}

/** Puts the page at `top`, and keeps it there as the page grows, until it is reached, the owner scrolls, or time is up. */
export function restoreScroll(top: number, page: HTMLElement) {
  const place = () => window.scrollTo({ top, behavior: "instant" });
  const reached = () => Math.abs(window.scrollY - top) < 1;
  place();
  if (reached()) return;
  const stops = ["wheel", "touchstart", "keydown"];
  const stop = () => { observer.disconnect(); window.clearTimeout(timer); for (const type of stops) window.removeEventListener(type, stop, true); };
  const observer = new ResizeObserver(() => { place(); if (reached()) stop(); });
  const timer = window.setTimeout(stop, RESTORE_WAIT_MS);
  observer.observe(page);
  for (const type of stops) window.addEventListener(type, stop, { capture: true, passive: true });
}
