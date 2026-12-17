---
id: JITM-10
title: Accessibility and quality bar
status: active
version: 3.0.1
owner: Kevin
last_reviewed: 2026-12-13
applies_to: [ui, accessibility, performance, app, public-pages, staff, release-qualification]
supersedes: [docs/design/DESIGN_GUIDELINES.md]
sources:
  - docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md
  - docs/design/NATIVE-NAVIGATION.md
  - docs/design/UX_AUDIT_2026-11-08.md
  - docs/CANONICAL_PRODUCT_DECISIONS.md
  - docs/design/DESIGN_GUIDELINES.md
  - docs/design/DESIGN_STRESS_REVIEW_2026-09-20.md
  - docs/UI_UX_DEEP_GAP_AUDIT_2026-09-23.md
  - docs/UI_UX_WORKFLOW_AND_ICON_AUDIT_2026-09-22.md
  - docs/JOURNEY_CONNECTION_HANDLES_2026-09-21.md
  - docs/audit-2026-09-24/design-a11y-responsive.md
  - docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md
  - docs/BETA_READINESS_AUDIT_2026-09-26.md
  - docs/MANUAL_DEVICE_QUALIFICATION.md
  - src/styles/base.css
  - src/styles/phone-icons.css
  - e2e/visual-fitment.spec.ts
  - e2e/a2-css-checks.spec.ts
  - e2e/accessibility.spec.ts
  - .lighthouserc.cjs
related_skills: [jitm-ui-change, jitm-review, jitm-audit, jitm-release]
related_workflows: [WF-02, WF-05, WF-06, WF-07]
---

# JITM-10 — Accessibility and quality bar

> The floor every screen meets: touch targets, text size, contrast, keyboard and focus, zoom and reflow, accessible names, the Journey graph's equivalents, performance budgets and device qualification.

## 1. Purpose and scope

This standard sets the accessibility and quality floor for every screen: the signed-in app, public pages, sign-in and onboarding, and staff screens. The floor applies in both themes and at every width. JITM-00 §2 makes it a principle; this standard makes it measurable.

Neighboring topics have their own homes:
- Tokens, type roles and components: JITM-06.
- Layout, breakpoints and density: JITM-07.
- Dialog, sheet and form behavior: JITM-08.
- How to run the checks and label evidence: JITM-12 §2.

## 2. Rules

### Targets and text

**2.1** Touch targets MUST be at least 44×44 CSS px. At 900px and below, every control on every owner screen, Calendar and Journey included, meets this, with at least 8px between neighbors. Default buttons are 44px tall at every width. Compact 32–36px controls are allowed only on desktop, for secondary actions in dense lists and on staff screens. Staff screens follow JITM-07 §2.14: compact on desktop, 44px rows at 760px and below. [SOURCE docs/CANONICAL_PRODUCT_DECISIONS.md:117] [SHIPPED 9439fd6 src/styles/phone-icons.css:55-75] [SHIPPED 9439fd6 src/styles/design-system.css:12] [OWNER 2026-09-28 D9] "Desktop" means a fine pointer (`(pointer: fine)`) wider than 900px, not a width alone: under a coarse pointer (`(pointer: coarse)`), every control on every owner screen is 44px at every width, so a touch screen wider than 900px keeps phone-sized controls. [PROPOSED] [SOURCE docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md:17]

**2.2** Meaningful text MUST be at least 13px on every owner and staff screen, Calendar and Journey included, also inside canvases and maps. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:59] [SOURCE docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md:29] Only four kinds of text may be smaller:
- phone bottom-navigation tab labels, at least 11px (shipped at 12px);
- labels inside compact buttons and compact-rail labels, at least 12px;
- labels under icons in a phone action bar, such as the Contacts bulk bar's "Mix", "Export" and "Archive", at least 12px, like the bottom navigation's (D92);
- decorative or duplicated text hidden from assistive technology, such as a count badge whose number is in its link's name.

[SOURCE docs/CANONICAL_PRODUCT_DECISIONS.md:116] [SHIPPED 9439fd6 e2e/visual-fitment.spec.ts:67-68] [SHIPPED 9439fd6 e2e/a2-css-checks.spec.ts:78-86] [SHIPPED 9439fd6 src/styles/design-workspaces.css:134,417] [SHIPPED 9439fd6 src/components/Nav.tsx:41] [OWNER 2026-10-12 D92] [SHIPPED 4e78545 src/styles/contacts-bulk.css:74-76]

**2.3** Screens MUST work at 200% text size, which is distinct from browser zoom. Nothing clips, overlaps or loses its action. Text containers use minimum heights, not fixed heights. [SOURCE docs/design/DESIGN_GUIDELINES.md:64] [SOURCE docs/design/DESIGN_STRESS_REVIEW_2026-09-20.md:15] [SOURCE docs/audit-2026-09-24/design-a11y-responsive.md:194] [SHIPPED 9439fd6 e2e/sheet-interactions.spec.ts:292-302]

**2.4** Pages MUST NOT scroll sideways at 320px in either theme. Only designated regions scroll sideways, such as the Journey map, date strips and staff tables, and each is keyboard reachable as a named, focusable region. [SHIPPED 9439fd6 e2e/relationship-vocabulary.spec.ts:91-97] [SHIPPED 9439fd6 src/components/WorkflowJourney.tsx:229] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:92]

**2.21** An automated check MUST measure the floors of §2.1 and §2.2 on every owner route at 390px in both themes and fail on a new violation; inline links inside sentences are exempt from the 44px rule. [OWNER 2026-10-08 D82]

### Color and contrast

**2.5** Contrast is measured on the actual surface, in both themes:
- text at least 4.5:1, or 3:1 for large text;
- 3:1 for control outlines, focus rings, meaningful icons and graph lines that act as controls.

Hairlines (`--line`, `--track`, `--border`) are exempt only when they do not identify a control. Input outlines use `--field-border` (3.34:1 or more). [SOURCE docs/UI_UX_DEEP_GAP_AUDIT_2026-09-23.md:147-150] [SHIPPED 9439fd6 src/styles/design-tokens.css:11,83] [SOURCE docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md:242]

**2.6** White text sits only on `--violet` (or, on public pages, its alias `--brand`; in the signed-in app `--brand` is ink and pairs with `--on-brand`, JITM-06 §2.10), which gives 5.55:1 in both themes. Badges and chips MUST NOT put white text on `--violet-mark` or `--late`, whose dark values fall below 4.5:1. The numbered Mix badges are the reference. [SHIPPED 9439fd6 src/components/WorkflowJourney.module.css:229-230] [SHIPPED 9439fd6 src/styles/mega-mixes.css:3,46] [SOURCE docs/audit-2026-09-24/design-a11y-responsive.md:116]

**2.7** Color is never the only signal. Selection, state, direction and status also show text, shape, weight or an icon:
- the active phone tab has a tinted pill and a heavier label;
- selected choices carry a "Selected" label or pressed state;
- Journey directions have a written legend and written lists;
- overdue items say how late they are.

[SHIPPED 9439fd6 src/styles/design-workspaces.css:137-140] [SOURCE docs/design/DESIGN_PANE_POLISH_2026-09-20.md:18] [SHIPPED 9439fd6 src/components/WorkflowJourney.tsx:227] [SOURCE docs/ONBOARDING_JOURNEY_PREFERENCES_2026-09-22.md:11] [SHIPPED 9439fd6 src/app/(app)/jumps/page.tsx:328]

**2.8** Links inside sentences MUST look like links: a color different from the text around them and an underline. Standalone/list links MUST carry a second cue such as a chevron or stronger weight; text that is not a link MUST NOT borrow those link cues. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:16] [SHIPPED 3d79992 src/styles/design-system.css] [SOURCE docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md:99,121]

### Keyboard and focus

**2.9** Everything works from a keyboard, in a logical order. Every layout, including the app shell, MUST offer a keyboard-reachable skip link to focusable main content. Verify the rendered link, not just its source markup. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:23] Only modal dialogs trap focus, and they release it on close. [SHIPPED 9439fd6 src/components/AppShell.tsx:44,94] [SHIPPED 9439fd6 src/components/PublicLanding.tsx:17] [SHIPPED 9439fd6 src/components/ReviewDialog.tsx:31-45]

**2.10** Focus is always visible: a 3px `--focus` outline offset by 3px, 4px `currentColor` under high contrast, and `Highlight` under forced colors. Inside clipped containers the ring is inset. Code MUST NOT remove an outline without a visible replacement. [SHIPPED 9439fd6 src/styles/base.css:67,76,82] [SHIPPED 9439fd6 src/styles/disclosures.css:40]

**2.11** Focus is never hidden behind the bottom navigation, a sticky header or a save bar. Pages keep scroll padding for the bottom navigation at 900px and below, and sheets keep their own. [SHIPPED 9439fd6 src/styles/design-details.css:10,288] [SOURCE docs/design/DESIGN_GUIDELINES.md:58] [SOURCE docs/design/DESIGN_STRESS_REVIEW_2026-09-20.md:16]

**2.12** Focus goes where the work is: a dialog focuses its heading or its safest action (JITM-08 §2.7, JITM-08 §2.12), closing returns focus to the trigger, and a failed save moves focus to its error. Programmatic focus targets use `tabIndex={-1}`. [SHIPPED 9439fd6 src/components/Sheet.tsx:44-47] [SHIPPED 9439fd6 src/components/ActionForm.tsx:22,26]

**2.13** Operating-system preferences are honored: reduced motion turns off transitions, animations and smooth scrolling; high contrast strengthens lines; forced colors keep outlines. [SHIPPED 9439fd6 src/styles/base.css:69-83] [SHIPPED 9439fd6 src/styles/design-system.css:93,112] [SHIPPED 9439fd6 src/styles/disclosures.css:32-34]

### Names and semantics

**2.14** Every control has an accessible name that contains its visible label. Icon-only controls have `aria-label`. Repeated controls name their item, such as "Delete the {tag name} tag". Toggles say what they control, and fields have visible labels, not placeholders only. [SOURCE docs/UI_UX_DEEP_GAP_AUDIT_2026-09-23.md:151-153] [SOURCE docs/UI_UX_WORKFLOW_AND_ICON_AUDIT_2026-09-22.md:155] [SHIPPED 9439fd6 src/components/ContactsBulkWorkspace.tsx:183]

**2.15** Native semantics come first:
- navigation landmarks with names, and `aria-current` on the current destination, including nested pages;
- dialogs labelled by their heading;
- `role="status"` for confirmations and `role="alert"` for errors;
- `aria-pressed` on toggle buttons and segments, `role="switch"` on switches;
- `role="img"` with a label on visual indicators such as Beat dots.

[SHIPPED 9439fd6 src/components/Nav.tsx:26-41] [SHIPPED 9439fd6 src/components/Notice.tsx:1-3] [SHIPPED 9439fd6 src/components/Appearance.tsx:81] [SOURCE docs/design/jump-in-the-mix-designs/screens/Main.html:21 (tab bar and Beat dots)]

### Graph and gestures

**2.16** The Journey map has complete equivalents: a structured list view, a named and focusable map region, a written legend, and written lists of each Mix's connections. Drawing a connection never needs a drag (gestures: JITM-09 §2.56). [OWNER 2026-09-28 D4] [SHIPPED 9439fd6 src/components/WorkflowJourney.tsx:215,227,229] [SHIPPED 9439fd6 src/components/WorkflowConnections.tsx:97] [SOURCE docs/JOURNEY_CONNECTION_HANDLES_2026-09-21.md:8]

**2.17** No task needs a drag, a hover or a multi-point gesture. Every drag has a single-tap or keyboard alternative. Information shown in a hover tooltip or `title` MUST also be reachable by tapping or keyboard-activating its element, preferably in an existing details pane, as for Journey people rows. Custom hover or focus content can be dismissed without moving the pointer or focus, stays while the pointer is over it, and stays until dismissed or no longer relevant. Verify it by touch and keyboard, not only by reading code. [OWNER 2026-09-28 D26] [SOURCE docs/beta-audit-2026-09-26/lanes/08-design-a11y-copy.md:53]

**2.26** Every touch gesture (JITM-08 §2.46) is a shortcut for a visible control that does the same thing, so no task needs a gesture (WCAG 2.5.1, 2.5.7):
- section swipe: the bottom navigation or rail;
- pane paging: the pane tabs, which are ARIA tabs with arrow keys;
- back: `BackLink` and the browser's Back;
- sheet dismiss: Close;
- next follow-up: the Next and Previous buttons;
- the row long-press: the row's actions control.

Keyboard and screen-reader paths stay as they are. A gesture commits only on release and cancels if the finger returns (WCAG 2.5.2). After a section swipe, the route is announced and focus moves to the new H1 (§2.23). With reduced motion every gesture still works: the surface may follow the finger, as native scrolling does, and every settle, spring-back and page transition is instant (§2.13), including the View Transition pseudo-elements, which the `.01ms` rule's selector does not reach. [OWNER 2026-11-08 D130] [PROPOSED] [SHIPPED b9bfd1d6 src/styles/base.css:73-76]

### Performance and qualification

**2.18** Public pages meet the Lighthouse budgets in `.lighthouserc.cjs`: performance 0.90, accessibility 0.95 and best practices 0.90 at least, median largest contentful paint 2.5 s or less, and cumulative layout shift 0.1 or less. Loosening a budget needs Kevin's decision. Which URLs run, and how, is JITM-12 §2. [SHIPPED 9439fd6 .lighthouserc.cjs:29-36]

**2.19** Automated checks (axe, reflow, Lighthouse, emulated devices) are necessary but not sufficient. Physical iPhone Safari and Android Chrome, VoiceOver, TalkBack, real soft keyboards and operating-system text scaling are separate evidence, recorded in `docs/MANUAL_DEVICE_QUALIFICATION.md`. They are required before external launch and are labeled under JITM-12 §2. [SOURCE docs/CANONICAL_PRODUCT_DECISIONS.md:123] [SOURCE docs/MANUAL_DEVICE_QUALIFICATION.md:3,73]

**2.20** A UI change is not done until it has been checked in both themes, by keyboard, at 320px, at 200% text and through its real workflow (§5). [SOURCE docs/design/DESIGN_GUIDELINES.md:64] [SOURCE docs/design/DESIGN_CONSISTENCY_2026-09-23.md:87]

### Route orientation and phone entry

**2.22** Every route MUST set a document title in the form "<Page> | Jump in the Mix", with the page part matching its current H1, including loading, offline, not-found and error/recovery states. A bare product name or another route's title is insufficient. Distinct sibling pages need distinct page names; keep product naming under JITM-05. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:22]

**2.23** After a full page-route navigation, focus MUST move to the new H1, using a programmatic focus target without adding a tab stop. Preserve deliberate focus for an in-page pane/filter update or a dialog transaction; announcing a route alone is not a replacement for moving focus to the new page. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:73] A save that lands on another route, server-action redirects included, follows this rule. A save that returns to the same page with only a query or hash change, such as `/calendar?saved=1` or `/settings/notifications?testAccepted=1`, is not a new page: focus moves to the confirmation notice it shows, as a programmatic target (`tabIndex -1`), not to the H1. [PROPOSED] [SOURCE docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md:16,37]

**2.24** Editable inputs, selects and textareas on phones MUST render at least 16 CSS px at normal text size, including search and demo controls. Never suppress browser zoom to conceal smaller text. Other text still follows §2.2. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:91] [SHIPPED 9f37e00 src/styles/design-system.css]

**2.25** Signed-in app routes MUST meet the same 2.5s largest-contentful-paint ceiling as public routes (§2.18), measured with a cold cache and a throttled phone as well as a warm diagnostic run. Account checks SHOULD run server-side or alongside loading so they do not serially hold back authorized first content; they MUST NOT reveal private content before authorization. UXB-08 owns the account-reveal design decision. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:72] When a gate card, such as "Checking your account…", paints first, the route's largest contentful paint is the content reveal, the first frame in which its own content is visible, not the card; lab LCP alone reports the card and reads early. Blocking time counts from navigation start to that reveal, because Total Blocking Time starts at first contentful paint and misses the work before it. JITM-12 §2.27 says how both are measured. [PROPOSED] [SOURCE docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md:30,35] [SHIPPED da89b1e scripts/measure-app-reveal.mjs:97-100]

## 3. Canonical implementations

- Accessibility media queries and the focus ring: `src/styles/base.css` (lines 67–83), `src/styles/design-system.css:112`.
- Tokens: `--focus` (the focus ring), `--field-border` (input outlines) in `src/styles/design-tokens.css`.
- The phone 44px target block: `src/styles/phone-icons.css:55-75`. Inset summary focus: `src/styles/disclosures.css:40`.
- Skip-link markup: `src/components/AppShell.tsx`, `src/components/PublicLanding.tsx`; rendered coverage and new-H1 focus remain verification tasks, not implied by these paths.
- Live regions: `src/components/Notice.tsx`, the completion confirmation in `src/components/JumpWorkflow.tsx`.
- Journey equivalents: the list view, legend and focusable map in `src/components/WorkflowJourney.tsx`; click-to-connect in `src/components/WorkflowConnections.tsx`.
- Test helpers: `e2e/axe-in-page.ts`, `e2e/theme-fixture.ts`.
- Budgets: `.lighthouserc.cjs`. Device matrix: `docs/MANUAL_DEVICE_QUALIFICATION.md`.

## 4. Do / Don't

- **Do** give each "Delete…" in the tag list its own name, "Delete the {tag name} tag".
- **Do** use `--violet` behind white badge text.
- **Do** make a sideways-scrolling strip a focusable region with a name.
- **Don't** put stage and due time only in a `title` tooltip.
- **Don't** size a label at 11px because it is inside a chip.
- **Don't** set `outline: none` on a focused control without a replacement ring.
- **Don't** call a physical-device row passed because an emulated run passed.

## 5. Verification

- Run the JITM-12 §2.26 touch/orientation checks on app and public routes: title/H1, rendered skip link, new-H1 route focus, phone input size and map text. Measure signed-in LCP separately from public LCP (§2.25); no account-gate shortcut may reveal private content.

- `npm run test:a11y`: axe with the WCAG 2.2 A and AA tags on `/jumps`, `/contacts`, `/contacts/new` and `/mixes/new`. Run axe on the changed routes too, in both themes, with `e2e/theme-fixture.ts`.
- `e2e/visual-fitment.spec.ts`: the text floors on phone routes, the five-control phone bar and no sideways scroll. `e2e/a2-css-checks.spec.ts`: 44px targets, compact-rail labels, waitlist band contrast.
- `e2e/sheet-interactions.spec.ts`: 200% text, focus after failed saves, nested dialogs.
- By hand: Tab through the change in both themes; set text to 200%; check 320px; zoom the browser to 200% and 400%; compute contrast for any new color pair from the token values.
- Lighthouse through `npm run test:lighthouse` against a production build, run as JITM-12 §2 describes.
- Device rows in `docs/MANUAL_DEVICE_QUALIFICATION.md`, by a tester on the named device.

## 6. Open decisions and known deviations

### Design audit 2026-11-08

P-03's phone-input floor is implemented by 9f37e00; E-01's link scope by 3d79992. E-08 remains a runtime discrepancy because AppShell already has skip-link markup; UXB-03 must establish rendered reachability. Keep the stricter reduced-motion behavior (§2.13), including the current 0.01ms treatment; the motion tokens are JITM-06 §2.39 and gestures under reduced motion follow §2.26 (D130). A-19's account-reveal design stays with UXB-08; the performance rule never permits revealing unauthenticated content.

Open or partially resolved finding IDs and owners (details and landed evidence: [DRIFT_BASELINE](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-audit-2026-11-08)):

- E-07, A-06 — UXA-10 (job_41d265c99e41).
- E-08, A-20 — UXB-03 (job_a2a12aba8e5a).
- A-19 — UXB-08 (job_e0ae7b318010).
- A-26 — UXB-04 (job_a5a8516f1138).

- **Gesture equivalents (D130) are decided, not built:** §2.26 applies as JITM-NAV-01 to JITM-NAV-06 land each gesture. Finger tracking under reduced motion is a proposal; real-device checks (§2.19) can make it stricter.
- **Physical devices and assistive technology:** every row in the device matrix is NOT RUN, including VoiceOver, TalkBack, operating-system text at 200% and Firefox zoom (`docs/MANUAL_DEVICE_QUALIFICATION.md:73`; `docs/BETA_READINESS_AUDIT_2026-09-26.md:372`).
- **Journey people rows:** since 2026-09-28, stage, status, reason and due time sit in a `title` tooltip (`src/components/WorkflowPeople.tsx:32`). Touch and keyboard users reach them only by selecting the person. Kevin decided the hover is not enough (§2.17, D26); making the details reachable by tap and keyboard is backlog B-05.
- **Text floor coverage:** the floor test runs only on phone widths and on 13 routes (`e2e/visual-fitment.spec.ts:176-199`). Journey, Calendar and Marketplace are not covered, against §2.21 (D82). Journey still sets 11–12px labels (`src/components/WorkflowJourney.module.css:53-55,227-230`), and the "Recommended" tag inside a button is 11px (`src/styles/phone-icons.css:83`).
- **Contrast:** the active Beat number's 3.80:1 in dark is fixed: since 2026-12-13 it pairs `--on-brand` with `--brand` (`src/components/WorkflowJourney.module.css:249`). Disabled Journey connections draw at 65% opacity (`:4`), measured at 2.63:1 in light on 2026-09-24 (`docs/audit-2026-09-24/design-a11y-responsive.md:264`).
- **Floors at f23db11 (UX audit 2026-10-08):** the Calendar agenda's times, Mix names and weekday labels were 12px (125 elements under 13px on the phone page; VIS-02) and are 13px since PR #256; the rail's "Signed in as" and invitation hint, profile labels and Mix outline details are under 13px (ACC-01); phone controls such as "View upcoming follow-ups" (16px tall), "View journey" (24px) and appointment titles (20px) are under 44px (ACC-02); the staff phone shell has 72×17 header links and 9–12px text (`src/styles/admin-density.css:164,167,267`; ACC-07). All are against §2.1 and §2.2.
- **Inline links:** E-01 scope resolved in code on main by 3d79992 (implementation d2f567e); the old universal no-underline baseline is historical. Recheck new routes and false-link lines under §2.8; A-26 remains open.
- **Plain links in sentences:** some links inside sentences still have no class, so they carry neither the link color nor an underline (§2.8). Examples at cd168aaf: "Return to setup" on Today, "Sending to customers" in Notifications, "Go to Mixes" on a contact and "Open setup" on Import. New and changed links use `.text-link` or `.inline-action`.
- **Focus not obscured:** from 768 to 900px the sticky app header has no matching top scroll padding (`src/styles/auth.css:68`), and the contact import action bar sits above the phone scroll padding (`src/styles/contact-import.css:17`).
- **Lighthouse** covers 6 of the 15 indexed public pages and no signed-in page; production's largest contentful paint measured 2.43–2.64 s against the 2.5 s budget on 2026-09-26 (`docs/BETA_READINESS_AUDIT_2026-09-26.md:320-323`).

### Design checks UXD-01 to UXD-04 (2026-11-09)

The checks of the staff pages (UXD-01, job_6e19f0701510), server replies and write flows (UXD-02, job_5d4647713488), modes and states (UXD-03, job_66e7dd7bdd54) and throttled cold-cache speed (UXD-04, job_d3ed25c1a517) are done. PLAN-JITM-UXD (job_c37e6ef21167) gave every finding an owner. §2.1, §2.2, §2.23 and §2.25 now say what its slices build, from agent defaults Kevin has not yet confirmed ([decision record](../UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md)). Resolved in code at a7b8316: S-01, S-03 and S-04 (UXS-03), F-01 and F-14 (UXS-01), F-02 (UXS-02), F-07 (UXS-09) and the report-only reveal measurement S5 (UXS-12). Open findings and owners (statuses and commits: [DRIFT_BASELINE](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-checks-uxd-01-to-uxd-04-2026-11-09)):

- S-02, S-11 — UXS-04 (job_78676c8fd98d).
- S-05, S-12 — UXS-05 (job_ee7eb81cb76d).
- S-06, S-09, S-10, S-13 — UXS-06 (job_009e3d04c0f5). S-14 is built (PR #216).
- S-08, S-15 — UXS-07 (job_b0f758ee7c62). S-07 is built for the library editor (PR #215).
- UXD-01's populated and role-variant re-check — UXR-01 (job_471c4c2d6330), on UXS-08's staff fixture.
- F-03 — UXS-19 (job_6f68e442c4b2). D-06's "Choose a person" is built (PR #214).
- F-04, F-09 — UXS-17 (job_41374ba72308).
- F-05 — UXS-18 (job_314157a7fa44). F-08 is built (PR #211); the cap is JITM-08 §2.50.
- F-06, F-12 — UXS-10 (job_304c2f7d28fb). F-11 is built (PR #207; proof in #231).
- F-10 — UXB-03 (job_a2a12aba8e5a) for route saves (§2.23); the Start case is UXS-19.
- F-13 — built (PRs #221 and #240); the rule is JITM-08 §2.5.
- D-01, D-02, D-04, D-08a and UXD-04's second account check on every load — UXS-16 (job_655fc9ad7a97).
- D-10 — UXS-11 (job_5405d704c9a1). D-03 and D-07 are built (PR #206).
- D-05, D-06, D-11 — UXS-20 (job_8fae8e321ef3); D-06 is against §2.1 since 3.0.0.
- D-09 — UXB-03 (job_a2a12aba8e5a).
- D-08b, a draft kept across a sign-in — no slice: it is Kevin's question (Q7), and JITM-08 §2.30 stands until he answers.
- UXD-04 cause 1, the account gate — UXB-08 (job_e0ae7b318010), waiting for Kevin. UXD-04 measured the content reveal of all five app routes at 4.77–5.55 s, over §2.25's ceiling, at 2890556.
- UXD-04 cause 2, render-blocking styles and fonts — UXS-13 (job_c7e4f0079f3d) and UXS-14 (job_8b9b1229c817).
- UXD-04 cause 3, script weight — UXS-15 (job_887ec252042c), for the Mixes list.

- **Staff targets under a coarse pointer:** D9 says staff screens use 44px rows "on touch", and JITM-07 §2.14 measures touch as 760px and below. §2.1's fine-pointer reading covers owner screens; whether a staff screen under a coarse pointer wider than 760px uses 44px rows is open.
- **Skill wording:** `jitm-review` and `jitm-ui-change` still describe the 13px floor as owner-only. §2.2 wins; updating the skills is a follow-up that needs Kevin's word (agent instructions).

## 7. Changelog

- 1.0.0 — 2026-09-28 — Initial version.
- 1.1.0 — 2026-09-28 — Base 61d4df4. §2.17 requires tap and keyboard access to hover content, with dismissal and persistence (D26).
- 2.0.0 — 2026-10-08 — Base f23db11. §2.1 and §2.2 are MUST rules on every owner screen, Calendar and Journey included; new §2.21 requires an automated check of both floors (D82, the UX audit's answers). §6 adds the floor deviations the audit measured.
- 2.1.0 — 2026-10-12 — Base 4e78545. §2.2: labels under icons in a phone action bar may be 12px, like the bottom navigation's (D92).

- 2.2.0 — 2026-11-09 — Base ef7a02c7b86d29d9c3ed5cab4928758166e24740. Add §2.22–§2.25 for titles, route focus, phone input floor and app LCP; clarify existing link/skip/canvas rules and record landed link/input evidence.
- 2.3.0 — 2026-11-11 — Base b9bfd1d64674f4a70a017b058fe7ceb1ba42ba39. New §2.26: every touch gesture has a visible equivalent, commits on release, keeps route focus and works under reduced motion, from Kevin's 2026-11-08 approval of the native navigation spec ("Approve the swipe spec, go with section swipe", D130). §6 points the motion-token note to JITM-06 §2.39.
- 3.0.0 — 2026-11-20 — Base a7b8316. §2.1 changes meaning: "desktop" is a fine pointer wider than 900px, so owner controls are 44px at every width under a coarse pointer (Q3). §2.2 changes meaning: the 13px floor covers staff screens (UXD-01 S-14). §2.23: a save that stays on its page focuses its confirmation notice (Q2). §2.25: app LCP is the content reveal when a gate card paints first, and blocking time counts from navigation start (UXD-04). §6 lists each open UXD finding with its owner. Agent defaults under JITM-15 §2.12, recorded in `docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md`.
- 3.0.1 — 2026-12-13 — Base cd168aaf. §2.6: `--brand` is the violet alias on public pages only, after JITM-06 §2.10 (D132). Clarification.
