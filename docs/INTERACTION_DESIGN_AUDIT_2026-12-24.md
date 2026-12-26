# Interaction and language audit

**Changes recommended** · Local production build `0bcc0322` · December 24, 2026 UTC · WF-07 read-only review

[Page index](interaction-design-audit-2026-12-24/README.md) · [29 checks per view](interaction-design-audit-2026-12-24/matrix.csv) · [Evidence and corrections](interaction-design-audit-2026-12-24/findings.csv) · [Interaction examples](interaction-design-audit-2026-12-24/interactions.csv)

## Decision

**Fix the import preview and the controls that are hard to reach first.** A customer date can look valid in preview even when the source is malformed. On a phone, a fixed Save bar still covers most of the first Beat options control. Both can change what someone does next.

Keep the existing navigation and visual identity. Give the selected task one clear action. Use the saved outcome in the demo as the model for endings. It names the person, shows the next reminder, offers Undo and moves to the next follow-up.

### First changes to make

| Priority | Evidence | Recommended change | Check after the change |
|---|---|---|---|
| High · D01 | 018 · Import Contacts silently accepts two malformed dates | Preview each uncertain date next to the original. Ask once per column about ambiguous order. | Malformed suffixes require review. Valid timestamps still work. No silent changes. |
| High · M1–M4, A02 | 026 · Beat options have 8 of 44 pixels reachable before scrolling. Staff screens carry a shared text enlargement issue. | Reserve space for fixed bars. Increase the hit area of small buttons and let staff header controls wrap. | Tap either edge of Beat options. Use keyboard focus and 200% text at narrow widths. |
| High · F1, A04, A11 | 012, 180 and seven other views exceed five visible fields. New event has additional button-based inputs. | Group fields by task. Keep answers when switching groups and open the group containing an error. | Five or fewer decisions at once. Consent, timing and final consequences stay visible when needed. |
| Medium · H1, H5, A03, D06 | Contacts can show two purple actions. A support ticket shows up to four. Mix search repeats its empty status and exit. | Give the selected record or recovery action priority. Put unrelated administrative actions in their own sections. | One filled action in the active screen. One state announcement and one clear way forward. |
| Medium · C02–C04, C11–C19 | Setup, verification, import and event creation hide the next step behind generic labels or technical language. | Use destination-specific buttons, explain difficult choices right beside them and state how to recover. | The visible button and accessible name describe the same result. Users can predict what will change. |

## What was reviewed

**VERIFIED-RUNTIME** · 98 route templates, 186 page and state examples and 22 additional interaction examples. The owner area has 40 templates and 88 examples, staff 30 and 63, and public, demo and entry 28 and 35. The [base inventory](design-cohesion-audit-2026-12-23/pages.csv) maps the IDs to source. The [earlier audit](DESIGN_COHESION_AUDIT_2026-12-23.md) documents the same build and its enlarged-text checks. M, H, F and T findings carry forward from that review.

This review measured each page example at four sizes and visually screened the tablet captures in contact sheets. The offline gallery pairs 372 new light tablet screenshots with 744 same-build phone and desktop screenshots in two themes and 44 interaction screenshots. All records are fictitious. Direct entry and resizing a selected record can show different parts of the same task.

| Initial viewport | More than five fields | Multiple violet actions | Violet targets under 44px | Reach candidates | Long or wide prose |
|---|---:|---:|---:|---:|---:|
| Phone · 390 × 844 | 0 | 2 | 0 | 56 | 55 |
| Tablet portrait · 834 × 1147 | 9 | 9 | 20 | 82 | 59 |
| Tablet landscape · 1194 × 834 | 6 | 9 | 20 | 77 | 67 |
| Desktop · 1440 × 900 | 7 | 11 | 20 | — | 66 |

Counts represent examples. One shared issue can appear in many examples and multiple columns. The zero on phones covers visible enabled violet controls only. Smaller secondary actions and fixed-bar obstruction remain separate findings. [Screen measurements](interaction-design-audit-2026-12-24/measurements.csv) include target positions and dimensions.

The 5,394 page and principle combinations contain 320 flagged cells, 255 review candidates, 2,922 limited screens without a specific issue, 873 unverified behaviors and 1,024 checks outside the observed state. These are evidence categories. Unverified behavior still needs testing. [Coverage by principle](interaction-design-audit-2026-12-24/README.md) uses the supplied order. The separate interaction table marks unexamined dimensions N.

## Findings by dimension

### Navigation, hierarchy and reach · P01–P04, P08, P11–P13, P16–P17

**VERIFIED · JITM-06 §2.10, §2.16 and §2.37, JITM-07 §2.4–8 and §2.13–15, JITM-10 §2.1–3.** Today is first on mobile. Contacts follows it. The center Quick Add shortcut is familiar and easy to find. More puts Journey and Calendar first. Desktop has the application rail and 1194 uses a compact rail. No missing phone tab bar was found in the owner shell.

- **A07–A09 · Review.** At 834 the bottom tabs remain, and selecting a task can replace the list. Test a persistent list beside the selected item when both fit. Keep full-screen details and restore the selected row on return in portrait. Consider pinning Calendar only if appointment-heavy users consistently need it more than a current destination.
- **A01, A10, A12, A13 · Review.** At 834 the center of New event is 154px from the top. Save event is at 1,048px. Keep the editor’s save placement. Test whether a reachable creation shortcut helps. At 1440 the signature preview puts 415px between the last field and Save. A side preview would bring them together. For long forms, check the last field with the keyboard open before adding a fixed footer.
- **H1, H5, T2 · Medium to low.** In 020 and 114 use Review follow-up for the active contact. In 113 and 175 lead with Clear filters. Use Add contact when the directory is genuinely empty. In 065 and 066 emphasize the current edit. In 085–089 lower the prominence of the example’s message control until a visitor interacts with it.
- **H2, H3, A05 · Medium to low.** Keep the selected person or Mix visible in Journey tools. Put extra statistics under Insights. Cap simple fields near 40rem. In 124 password fields span 1,014px. Preserve room for calendars, tables, maps and message previews.
- **M3, M5, T1 · High to low.** Use 16px phone controls, 13px meaningful captions and a shared page heading. Calendar uses 24px next to 28px peers. The project calls for a 48px phone primary. Calendar’s 44px New event meets the supplied size floor and still falls short of that project target.
- **P11 · Sampled.** Among 359 measurable label pairs, none put the label more than one pixel closer to the previous field than to its own. Nested labels, custom controls and hints still need visual judgment. Keep the field’s own hint inside its group.

### Input, progress, recovery and results · P05–P07, P09–P10, P14–P15

**VERIFIED · JITM-08 §2.12–13, §2.30, §2.32 and §2.51–54.** The visible field counts below come from 834px portrait, where the most examples crossed the limit. Each checkbox and radio is counted as a control. Choosing several tags can be one conceptual decision.

| View | Fields | How to simplify |
|---|---:|---|
| 012 · Edit contact | 9 | Keep core details visible. Offer labels and the primary choice when a second phone or email is added. |
| 050 · Admission | 7 | Separate limits, pauses and verification. |
| 055 · Email blocks | 6 | Separate evidence from final verification. Preserve consent checks. |
| 065 · Library options | 18 | Open one group at a time with a search and current selections. |
| 066 · Support ticket | 6 | Start with Reply. Open status, assignment and routing as needed. |
| 070 and 071 · Library editor | 6 and 8 | Group title and category, then wording and Beats, then review. |
| 091 · Public lead form | 6 | Collapse the optional company field. Keep permission to contact beside Send request. |
| 180 · Custom Mix | 8 | Use Name and start, Audience, Beats, Review. Show progress from the first step. |

**117 · New event.** The automated count sees four native fields. Date, start time and duration are button-based choices. Include those choices when planning the screen. Lead with title, type, date, time and duration. Reveal contact and location under Details. Keep the selected date and computed end time. Preserve the Calendar’s priority for appointment time and grouped follow-ups.

**D01–D02 · Input evidence.** The local import row builder reproduced the date behavior without uploading anything. See `src/lib/contact-import-mapping.ts` lines 182–219 and 267–277.

| Input | Preview result | Recommended behavior |
|---|---|---|
| `2026-12-233` and `2026-12-23abc` | December 23 with no date warning | Flag the full cell. Offer to correct or skip that date. |
| `23/12/2026` | Date omitted with a warning | Recognize unambiguous day-first dates. Show the interpreted date. |
| `03/04/26` | March 4, 2026 | Ask whether the column uses day first or month first if uncertain. |
| `2026-12-23T18:00:00Z` | December 23 | Keep support for complete, recognized timestamps. |

US phone matching handled spaces, dashes, parentheses and common extensions. An unexplained alphabetic prefix fell back to digits. Review that case before matching. See `src/lib/contact-input.ts` line 44 and `src/lib/phone-number.ts` line 97. No message delivery or wrong-recipient event was observed.

**P05 · Local sample.** [28 observations](interaction-design-audit-2026-12-24/timings.csv) across Quick Add, Today filters, contact tools, Journey tools, Add a Mix, demo Contacts and FAQ showed a state change 6–42ms after click dispatch. The test sampled the first animation frame with changes in visible text length, disclosure state or open surfaces. It excludes input delay, a physical display’s paint time and network completion. The earlier forced delay showed a skeleton. The offline sample recovered. No universal 400ms guarantee follows.

**P07, P09, P15 · Results.** Import and template setup each started at 17%, email verification at 33% and first follow-up setup at 72%. Preserve those indicators. The invitation and waitlist pages show numbered instructions. Mark the current stage, including the point where the person is waiting for access. A new Add contact tab did not restore an unsaved first name in four trials. For longer work, offer recovery only when a draft is safely stored. Keep the existing offline warning. The demo finish is verified. The returning setup page in 094 could show the next real task. A fresh signup finish remains unverified.

**H4 · Quick Add.** Review showed New person with an empty lookup even though the example named a saved contact. Suggest a match and ask for confirmation before saving. The preview was inspected without saving a record. A duplicate is a possible consequence.

### Language, trust and decisions · P18–P29

**VERIFIED wording, INFERRED impact · JITM-04 §2.6–8, §2.11 and §2.13–14, JITM-05 §2.1–5 and §2.10, JITM-08 §2.7 and §2.45.** The [findings table](interaction-design-audit-2026-12-24/findings.csv) gives changes by page. Suggestions below are proposed wording.

| Where | Current wording or pattern | Suggested change |
|---|---|---|
| 043 · Mix setup | Continue twice | Choose people, then Review Mix |
| 109 · Onboarding | Continue twice | Set up business details, then Review first follow-up |
| Quick Add and 019 | Continue and Save | Review updates and Save contact |
| 105 · Verification | Typed the wrong email? | Change email address |
| 018 · Import errors | Invalid email address | Check the email format. Try name@example.com. Include the row and column. |
| 117 · Visit | More than one saved person matches the phone or email you entered. | Several contacts share these details. Choose the person for this visit. |
| 123 · Mix search | Two no-result messages and two Clear filters actions | No Mixes match these filters. Offer one Clear filters action. |
| 039 · New contact defaults | Save without a default Mix | Let other rules decide. Your contact stage and Everyone rules still apply. |
| 040 · Notifications | Turn on | Turn on device reminders. If blocked, give the browser recovery step first. |
| 066 · Support | Save triage | Save category and priority. Explain when Resolve and Close differ before either action. |
| 125 · Privacy | A pseudonymous operational record | We keep a record of when deletion ran and whether it worked. Preserve the specific data exclusions and actual backup terms. |

- **C01 · Reading.** The [reading list](interaction-design-audit-2026-12-24/reading.csv) locates 673 candidate blocks across widths in 81 examples. Repeated blocks are counted at each size. Begin with Contact stages, Calendar settings, registration and the blocked reset email. Keep legal text complete with headings, narrower copy and linked sections.
- **C14, C16, C27–C28 · Consequences.** Account deletion describes data loss. Password change explains session effects. Custom-field deletion names affected values. Keep these disclosures. In the field dialog use Delete field and values when applicable. For note removal, identify the note before the irreversible action. No actual deletion or payment was attempted.
- **C20–C22, C31 · Vocabulary.** Keep Journey status, Mega-Mixes, Time zone and Text signature consistent. Put technical identifiers under Details when they remain useful to staff.
- **P26 · Neutral exits.** No guilt-based opt-out surfaced in the observed choices. Keep Cancel, Later, Skip for now and the waitlist exit. Keep the advance notice in New event that saving sends no invitation.

Source examples include `TemplateUseForm.tsx` lines 83 and 116, `OnboardingForm.tsx` lines 41 and 207, `QuickAdd.tsx` line 181, `verify-email/pending/page.tsx` line 63, `contact-import-mapping.ts` lines 285–289, `appointment-bindings.ts` line 36, `ContactTimeline.tsx` line 123 and the staff support ticket page lines 176–190.

## Standards, limits and remaining decisions

**Documents that disagree.** JITM-06 §2.37 permits one primary per independent region. The supplied direction uses one per screen, which governs the violet comparison. JITM-07 allows bottom navigation at 834. The tablet preference for a rail or split is a review candidate there. The 44px user minimum and JITM-08 §2.54’s 48px phone primary are reported separately.

**Documents and implementation.** The same-build [12 measurement groups](design-cohesion-audit-2026-12-23/DRIFT.md) and the new measurements show gaps in control size, reflow, field count, titles and wording. The larger staff count includes a shared header problem repeated across 63 examples. Correct shared components first. A finding in a repeated state does not imply another independent repair.

**Method and gaps.** Measured the active main region or open dialog. Visible fields and enabled violet buttons use a center-point hit test. File labels, button-based inputs, deeply nested copy and custom targets can escape automated counts. Reach is a screening estimate using the lower third of a phone or overlap with either outer third in the lower third of a tablet. Real reach depends on grip. The reading screen checks eligible text blocks of 32 or more characters for over three lines, or over approximately 65 zero-glyph widths on larger screens. This is an estimate of reading width. Review flags need context. The visible wording was assessed qualitatively.

**JITM-17 §2.12 scores, 0–3.** Layout, interaction and accessibility each score 0 due to specific mandatory failures. Design system, navigation, language and visual evidence each score 1 for consistency or proof gaps. Brand identity scores 2. A score of 3 requires complete supporting evidence. There is no aggregate score or release certification.

**NOT READ / NOT RUN.** Production data and configuration, physical devices, other browser engines, screen readers, native keyboard behavior, live providers, external sends, checkout, destructive submissions, new-account completion, every edit or error branch, and every click’s latency. No full reading-grade calculation or review of every possible record combination. The verification used synthetic records, safe link states and a disposable local test service. No application code was changed or deployed.

**Decisions for Kevin.** Recommend one violet action for the active task, with a neutral toolbar action where necessary. Test a compact tablet split before committing to a permanent rail in portrait. For interrupted private work, choose between a leave warning and explicit draft recovery based on task length. Start with the warning for short contact entry and offer recovery for longer Mix edits.
