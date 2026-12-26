# Jump in the Mix design cohesion audit

**Changes requested** · Local production build of `0bcc0322` · Screens reviewed December 23, 2026 UTC · Report completed December 24 UTC

## Decision

**Keep the current identity. Standardize how each screen directs the next action.** Today gives the clearest example. When the first review is ready on desktop, one purple button opens the text. On a phone the bottom action starts with the next person. After a simulated outcome, the demo shows who changed, what comes next, Undo and the next person. Use this sequence as the reference for tasks.

The most urgent correction is the phone Mix editor. Its fixed Save bar covers most of the first Beat’s options control at a common screen size. Then fix the shared phone controls and make the selected record the focus in Contacts. Leave screens intended for navigation, such as Settings, free of an artificial primary button.

This was a read-only design audit under WF-07. The browser checks used disposable test fixtures. They were cleaned up after the audit. No application code, production settings, customer records or delivery behavior were changed. Findings describe the review branch, which includes the new Calendar.

## Coverage and evidence

**VERIFIED-RUNTIME** · Every one of the 98 page templates was rendered in the local application. The [page inventory](design-cohesion-audit-2026-12-23/pages.csv) includes 186 URL and state examples. Each row has a stable ID shared with the local screenshot gallery. The [interaction inventory](design-cohesion-audit-2026-12-23/interactions.csv) adds 22 examples, including dialogs, validation, keyboard navigation, a delayed response, offline recovery and demo completion.

| Area | Page templates | Examples | Coverage |
|---|---:|---:|---|
| Owner and onboarding | 40 | 88 | Main navigation, selected records, tools, filters, empty results, forms, settings, account and Help |
| Staff | 30 | 63 | Normal local sign-in and verification, lists, detail records, editor, dashboard, reporting tabs and permissions message |
| Public, demo and account entry | 28 | 35 | Landing, all five professions, templates, pricing, support, legal, lead and review forms, sign-in and link states |
| Total | 98 | 186 | Individual record IDs and arbitrary query combinations are represented by examples |

**VERIFIED-RUNTIME** · 744 baseline captures, one desktop and one phone in each theme per example. Another 44 light-theme interaction captures bring the searchable gallery to 788. Contact sheets were inspected visually, followed by selected full-size comparisons. [Viewport measurements](design-cohesion-audit-2026-12-23/sizes.csv) cover 57 configurations per theme per example, 21,204 combinations in all. They are layout measurements, not 21,204 manually inspected screenshots.

**VERIFIED-RUNTIME** · No document-wide horizontal overflow over 1px was measured at ordinary text size on the settled pages. At 200% text the owner and public pages also stayed within the page width. Staff pages need a shared fix. [Automated accessibility checks](design-cohesion-audit-2026-12-23/accessibility.csv) covered 29 selected views twice, with phone light and desktop dark. One automated serious issue was confirmed by manual geometry and hit testing. The product's sizing and hierarchy rules identify additional issues.

## Findings by dimension

The numbers refer to **examples**, so a shared control may appear in multiple rows. High means an observed owner-facing requirement or access problem. Medium indicates design or workflow friction. Low indicates polish. No immediate blocker was found in the tested paths.

### Phone access and layout

| ID | Rule | Observation and evidence | Label | Severity | Recommended correction |
|---|---|---|---|---|---|
| M1 | JITM-08 §2.26, JITM-10 §2.1 and §2.11 | In 026, at 390 × 844, Beat 1 options measured 370 × 44 at y=739. Only 8 vertical pixels responded at its horizontal center before scrolling. The automated scan independently flagged partial obstruction. All 44 were available after scrolling. See `src/components/MixEditor.tsx` line 332. | VERIFIED | High | Reserve the save bar and navigation height in the scrolling pane. Reveal the full focused control. Retest keyboard focus and a tap at both ends of the row. |
| M2 | JITM-10 §2.1 | Add another phone and Add another email are 324 × 24 in 019. Create a form and Find your source are 24px tall in 036. Add a person and Import people are 24px tall in 130. See `src/components/ContactForm.tsx` lines 218 and 223. | VERIFIED | High | Expand the actual standalone hit area to at least 44 × 44 and keep the visible text quiet. Exclude the separately verified row links whose surrounding hit area is larger than the text. |
| M3 | JITM-10 §2.2 and §2.24 | Thirteen Calendar and Journey examples have sub-16px phone inputs. Calendar’s selector and Journey’s search are 14px, advanced Journey filters 13px. The ticket reference in 009 and Calendar weekday labels in 011 are 12px. See `src/styles/planning.css` lines 32 and 47, `src/components/JourneyProgress.tsx` line 247 and `src/components/WorkflowPeople.tsx` line 28. | VERIFIED | High | Apply the shared 16px phone input rule to search, selects and inline filters. Increase meaningful captions to 13px, preserving the permitted navigation exceptions. |
| M4 | JITM-07 §2.14, JITM-10 §2.1–§2.3 | At 390 × 844 with 200% text all 63 staff examples measured 5px of overflow in both themes. At 320 × 640 the worst case, 073, measured 67px. Examples 048 and 053 measured 45px and 060 measured 12px. Staff header account links measured 79 × 19, and instructions in 065 were 11.67px. | VERIFIED | High | Reflow the staff account area first, then long record identifiers and action groups. Retain desktop density. Verify the shared fix at 320, 390 and 430 with doubled text. |
| M5 | JITM-08 §2.54, JITM-10 §2.1 | 31 owner examples contained a control styled as primary below the 48px phone action standard. Examples include Journey’s Start someone at 358 × 44, Calendar’s New event at 86 × 44 and Contacts’ Add at 79 × 44. Today’s 358 × 52 and the event editor’s 358 × 48 show the intended scale. | VERIFIED | High | Use the shared action row for the main task. Keep frequent secondary creation commands in a neutral toolbar with sufficient touch area. Decide which command leads before moving it. |
| M6 | JITM-07 §2.27, JITM-10 §2.22 | Eight owner examples have conflicting headings and browser titles. Marketplace, Ready-made Mixes and Mega-Mixes share the heading Mixes. Calendar settings uses the tab Calendar. IDs 025, 027, 028, 045, 118, 131, 139 and 179. The phone start flow in 130 has no visible H1. | VERIFIED | High | Derive the page heading and tab from the same active section. Keep a clear parent link. Preserve the selected person or Mix when returning. |

### Task flow, hierarchy and identity

| ID | Rule | Observation and evidence | Label | Severity | Recommended correction |
|---|---|---|---|---|---|
| F1 | JITM-08 §2.53 | The desktop contact editor in 012 exposes nine controls for a person with one email and one phone, including labels and primary selectors. In 180, eight controls start above the desktop footer before the first Beat is complete. | VERIFIED | High | Keep core contact details first. Reveal channel labels and primary choice when a second value is added. For a custom Mix, group name and start, audience, then Beat and review. Preserve values and reveal errors across groups. |
| H1 | JITM-06 §2.37 and owner preference for one action per screen | In 020 and 114, Add contact and Review both use the same violet fill. In filtered examples 113 and 175, Clear filters competes with Add. In 026 and 029, Add a Mix renders neutral next to Save or Start, despite sharing a primary class. | VERIFIED | Medium | Adopt the Mixes pattern. Emphasize Review with a selected contact and Clear filters for a failed search. Use Add as the lead action when the address book is genuinely empty. |
| H2 | JITM-07 §2.19, JITM-09 §2.52 | Journey’s simple overview in 023 gives way to a People directory, a seven-number summary and extra tabs in 121, 122, 130 and 177. The change makes it harder to keep track of the active record. | VERIFIED layout, INFERRED impact | Medium | Keep the Journey heading, selected record and path back in place. Show configuration and report controls in the relevant task area. Keep optional totals behind Insights. |
| H3 | JITM-07 §2.29, JITM-06 §2.34 | At 1440px, the quiet-day interval and public review link stretch to 1,040px and password fields to 1,014px. A 578-character paragraph in Contact stages spans a 1,120px box. See 006, 012, 032, 034, 037, 040, 042 and 124. | VERIFIED | Medium | Cap short fields near 40rem and target 65ch for explanations. Let complex schedules, tables and maps use the available space. |
| H4 | JITM-08 §2.13 and §2.51 | Quick Add review for a sentence naming the existing Sarah Chen showed New person, a blank lookup and Save all 3. No update was submitted. A duplicate is a possible risk. | VERIFIED preview, INFERRED risk | Medium | Present a possible saved match for explicit confirmation. Distinguish choosing an existing person from adding one. Keep the original wording available. |
| H5 | JITM-06 §2.37 | Staff examples 065, 066 and 069 give independent work areas equal visual emphasis. The ticket page shows Save customer reply, Save triage and Resolve ticket in the first desktop view. | VERIFIED | Medium | Keep one active task prominent. Group administrative edits under a quieter disclosure and label each save by its result. |
| H6 | JITM-10 §2.22, JITM-09 §2.67 | The demo’s route title identifies Alex’s demo account while internal headings change among Today, Contacts and Mixes. The sample banner and restricted navigation are useful. See 079 and the demo interaction captures. | VERIFIED | Medium | Include the active section in the tab name, retaining the demo qualifier. Keep account controls unavailable. |
| T1 | JITM-06 §2.16 | Calendar uses a 24px phone heading. Today, Contacts, Journey, Mixes and Settings use 28px at the same width. | VERIFIED | Low | Use the shared heading style where space permits. Check the date navigation at 320px before changing the toolbar. |
| T2 | JITM-03 §2.11, JITM-06 §2.37 | Profession examples 085–089 carry an active violet demo invitation beside violet controls inside the example. Both were measured with the same fill in 085 and 088. | VERIFIED samples, INFERRED priority | Low | Keep the trial invitation first. Consider quieter example controls until the visitor starts interacting. Preserve their functionality. |

## What to keep

- **VERIFIED** · Today and demo review put the draft, channel choice and next step together. On the default desktop route the first action appeared by the 237ms sample after fonts were ready. This timing is a single local observation.
- **VERIFIED** · The simulated demo outcome named John, showed the next reminder, said nothing was sent, offered Undo and advanced progress to one of three. This is the clearest example of how the other flows should end.
- **VERIFIED** · Quick Add showed two stages. Escape restored focus. Contacts navigation focused its heading, an empty form identified the first invalid field, delayed navigation displayed a skeleton, and a simulated connection loss recovered to Today.
- **VERIFIED** · Settings and More mostly group destinations by intent. The owner navigation, neutral surfaces and violet action color carry across both themes. Preserve the separate staff workspace and the more expressive public introduction.

## Design decisions and evidence limits

**Documents that disagree.** JITM-06 §2.37 allows a primary per independent task region. Kevin’s stated preference is one primary per screen. H1 and H5 reflect that stricter preference. The accessibility floor is 44px in JITM-10 §2.1. JITM-08 §2.54 sets 48px for the phone’s main action. These two sizes serve different roles. Earlier export screens show a violet Quick Add and an earlier Calendar arrangement. The recent dashboard and Journey/Calendar references and current owner direction take priority for those choices.

**Documents and implementation.** The measured phone fields, controls, browser titles, staff reflow and form density differ from the named requirements above. The older Mix detail heading issue must be checked per state. The editor in 026 has a visually hidden heading, while 130 has no visible heading. The prior staff 200% text issue remains reproducible. [Refreshed drift baseline](design-cohesion-audit-2026-12-23/DRIFT.md).

**Gaps.** The standards do not settle which pane owns the accent when both a selected record and a directory are actionable. They also leave open how Quick Add should present a possible name match and how far a demo title should mirror the live section. No automated count by itself settles these decisions.

**Rubric** · JITM-17 §2.12, 0–3. Layout, interaction and accessibility score 0 because specific mandatory rules failed. Design system and information architecture score 1 because the hierarchy and orientation gaps need correction. Brand, voice and vocabulary score 2 for the sampled copy and visual identity. The visual evidence dimension scores 1 because hardware and several states remain open. A zero records a requirement failure in that dimension.

**NOT RUN / NOT READ** · Physical iOS and Android devices, native keyboards, screen readers, alternate browser engines, production accounts, real deliveries, uploads, deletion, billing, provider integrations and every possible customer record or link-token state. The account-entry examples use safe incomplete, expired or synthetic links. No delivery, pricing, security, release-readiness or legal audit was performed. The inspection covered first viewports and selected full-page paths. The full size grid was measured, with screenshots at the core sizes and selected boundaries. Individual states received targeted manual review. CSS zoom at 110% gave 900.91 effective pixels at a 991px viewport, with the 901px media query still matching. Native fractional browser zoom, hover gating for every selector and a timed response for every tap remain unverified.

**Sources** · Named build, route tree, project standards JITM-03 through JITM-10, 12 and 15–17, WF-05 and WF-07, the previous standards audit and source register, the design export’s desktop Today, Contacts, Mixes, Calendar and Quick Add screens, and the supplied dashboard and Journey/Calendar mockups. The gallery contains synthetic local screenshots only.

## Decisions for Kevin

1. When a contact is selected, should **A** Review be the only purple action, or **B** should Add and Review both remain purple? Recommend **A**.
2. For new Mixes, should **A** name, audience and Beat be short steps, or **B** should a single editor open one section at a time? Recommend **A** for creation and **B** for later edits.
3. If Quick Add finds a possible existing person, should **A** it offer a match for confirmation or **B** leave the lookup empty? Recommend **A**, with no automatic merge.
