# Design roadmap

Current roadmap index for [#5](https://github.com/kaywhy331/jump-in-the-mix/issues/5) and [#12](https://github.com/kaywhy331/jump-in-the-mix/issues/12), checked on 2026-12-02 (UTC) against main at [`ef8cd65a87cd0287cb3f168279681761d255237d`](https://github.com/kaywhy331/jump-in-the-mix/commit/ef8cd65a87cd0287cb3f168279681761d255237d). This replaces the proposed roadmap in [draft #15](https://github.com/kaywhy331/jump-in-the-mix/pull/15) as the implementation starting point; it does not close those tracking items.

The [standards index](standards/README.md) is the source of current rules. This document connects the original phases, confirmed work on main and remaining acceptance criteria. It does not introduce product behavior or declare the design complete.

## Design principles and authority

The organizing principle from #5 remains: calm by default, urgency when needed, one obvious next action, with details available when needed. Apply it through the current standards:

- **Next action and owner control:** [JITM-00 §2.2–§2.3](standards/00-constitution.md) and [JITM-08 §2.1–§2.4](standards/08-interaction-and-ux-patterns.md) govern the review, handoff, outcome and Undo loop. Opening another app is not delivery.
- **Current product language:** [JITM-05 §2](standards/05-vocabulary-and-glossary.md) governs Today, Contacts, Mix, Beat, Journey, Calendar, Quick Add, Mega-Mix and Marketplace. Today contains follow-ups; a Beat belongs to a Mix. Use saved date for a date that starts follow-up.
- **Consistent composition:** [JITM-06 §2.1–§2.7](standards/06-design-system.md) governs the design export, semantic tokens and accessible treatments; Journey uses the Mix and Beat graph. [JITM-07 §2](standards/07-layout-and-responsive-structure.md) governs page structure and responsive layouts.
- **Usable across modes:** [JITM-10 §2](standards/10-accessibility-and-quality-bar.md) governs both themes, keyboard access, touch, enlarged text, contrast and motion preferences. [JITM-12 §2](standards/12-testing-and-verification.md) governs the evidence needed to claim those requirements pass.
- **Truthful scope:** [JITM-00 §2.4 and §2.12–§2.15](standards/00-constitution.md) govern claims and precedence. Historical issue wording and merged code do not override current standards. [JITM-15 §2.10 and §2.15–§2.16](standards/15-documentation-and-decision-records.md) separates implementation evidence from measured outcomes and keeps private evidence out of published records.

## Phase index and confirmed main work

**VERIFIED-DOC / Git:** the five original implementation issues are closed, their corresponding PRs are merged, and each merge commit is an ancestor of the main revision above. The order below is the original implementation sequence, not a new queue of unbuilt features. Later work and standards govern follow-up changes.

| Original order | Tracking issue | Merged implementation | Current rule homes |
| --- | --- | --- | --- |
| 1. Navigation, Today and Quick Add | [#6](https://github.com/kaywhy331/jump-in-the-mix/issues/6) | [#16](https://github.com/kaywhy331/jump-in-the-mix/pull/16) | [JITM-09](standards/09-information-architecture-and-user-workflows.md), [JITM-07](standards/07-layout-and-responsive-structure.md), [JITM-08](standards/08-interaction-and-ux-patterns.md) |
| 2. Contacts and Mix hierarchy | [#7](https://github.com/kaywhy331/jump-in-the-mix/issues/7) | [#17](https://github.com/kaywhy331/jump-in-the-mix/pull/17) | [JITM-05](standards/05-vocabulary-and-glossary.md), [JITM-09](standards/09-information-architecture-and-user-workflows.md) |
| 3. Settings and My account | [#8](https://github.com/kaywhy331/jump-in-the-mix/issues/8) | [#18](https://github.com/kaywhy331/jump-in-the-mix/pull/18) | [JITM-09](standards/09-information-architecture-and-user-workflows.md), [JITM-08](standards/08-interaction-and-ux-patterns.md) |
| 4. Design system and accessibility | [#9](https://github.com/kaywhy331/jump-in-the-mix/issues/9) | [#19](https://github.com/kaywhy331/jump-in-the-mix/pull/19) | [JITM-06](standards/06-design-system.md), [JITM-10](standards/10-accessibility-and-quality-bar.md) |
| 5. Public product explanation and proof | [#10](https://github.com/kaywhy331/jump-in-the-mix/issues/10) | [#20](https://github.com/kaywhy331/jump-in-the-mix/pull/20) | [JITM-02](standards/02-icp-and-positioning.md), [JITM-03](standards/03-brand-identity.md), [JITM-04](standards/04-voice-tone-and-copy.md) |

**VERIFIED-DOC / Git:** [#94](https://github.com/kaywhy331/jump-in-the-mix/pull/94) subsequently introduced the standards, workflows and skills and is also on main. Read their current versions, including amendments, before implementing from an older phase description.

## Current assessment

**VERIFIED-DOC:** the [owner's roadmap triage](https://github.com/kaywhy331/jump-in-the-mix/issues/5#issuecomment-7361120597) confirms the historical phase merges and leaves the remaining UX criteria open. #12 asks for this index, its design principles, assessment, order and acceptance criteria. Merged work does not by itself establish that every criterion passes today.

**VERIFIED-CODE:** these examples are present at the main revision above; this is source inspection, not fresh runtime qualification:

| Area | Present on main | Public source |
| --- | --- | --- |
| App navigation and capture | The app shell includes desktop and phone navigation, Quick Add for the owner, a skip link and route-heading focus handling. | [AppShell](../src/components/AppShell.tsx), [Nav](../src/components/Nav.tsx), [RouteHeadingFocus](../src/components/RouteHeadingFocus.tsx) |
| Keyboard and touch coverage | Browser specs cover the first Tab stop, route focus, Quick Add's waiting explanation, hover gating and preservation of deliberate arrival focus. Their presence is not a test result. | [App-shell access specs](../e2e/app-shell-access.spec.ts) |
| Shared visual foundation | Semantic tokens, shared styles, icons and a confirmation dialog have implementation homes. | [Tokens](../src/styles/design-tokens.css), [shared styles](../src/styles/design-system.css), [AppIcon](../src/components/AppIcon.tsx), [ConfirmDialog](../src/components/ConfirmDialog.tsx) |
| Public product proof | The landing page includes an interactive demo and product screenshots; the screenshot component identifies its people as fictional and supplies both themes. This does not establish that all requested imagery is current or complete. | [PublicLanding](../src/components/PublicLanding.tsx), [ProductShots](../src/components/ProductShots.tsx) |

**NOT RUN:** a new product-wide UX assessment, timed usability study, runtime accessibility pass and physical-device qualification. No present-day score, participant outcome or production qualification is inferred from the historical phase PRs. Open decisions and known deviations remain in §6 of each relevant standard; check their cited implementation against current main before treating an older finding as unresolved.

## Remaining work and order

1. **Review this index under #12.** Check its phase mapping and current rule links; keep #5 as the parent for unresolved acceptance work.
2. **Recheck the daily loop first.** Evaluate Today, phone navigation, Quick Add and follow-up review against the criteria below, using JITM-09 §2.3–§2.4 for current destinations and JITM-08 §2.1–§2.4 for review controls.
3. **Continue through Contacts and Mixes, then Settings and My account.** Use the historical phase links to locate intent and the current standards to define each small follow-up change.
4. **Apply shared design and accessibility rules in every slice.** Reuse the existing foundation; a gap in a shared component is a dependency to address before repeating it across screens, not a reason to defer accessibility until phase 4.
5. **Recheck public proof against the resulting product.** Keep imagery, language and availability claims aligned with current behavior and approved positioning. Historical pricing or access proposals are not new requirements.

Keep each follow-up in a separate reviewable PR where practical. Follow [WF-01](standards/workflows/WF-01-task-intake.md) to select the applicable UI, copy or feature workflow, and [JITM-13 §2.12–§2.14](standards/13-git-pr-and-review.md) for PR evidence. A new product or policy choice follows [JITM-16 §2.7 and §2.16](standards/16-agent-operating-standard.md); this index makes none.

## Cross-phase acceptance criteria still to verify

These carry forward #5's open criteria using the current glossary and standards. All remain open for fresh evidence; an unchecked item can already have implementation. The card criterion concerns the compact list card: it does not remove the channels, Copy or outcome controls required in the review by JITM-08 §2.3.

- [ ] **Today:** the owner can identify the next action within five seconds. Record a measured result only after an approved usability check; code inspection cannot prove it.
- [ ] **Navigation:** primary phone navigation neither wraps nor hides its intended destinations; Journey and Calendar remain reachable through More, as JITM-09 §2.3 specifies.
- [ ] **Capture:** an owner can reach Quick Add from every primary screen and review the proposed change before applying it.
- [ ] **Follow-up cards:** each compact card has one dominant action and no more than two visible secondary actions, while its review preserves the required controls.
- [ ] **Timing:** overdue and current-day work are distinct, with readable status beyond color alone.
- [ ] **Contacts:** the list communicates relationship state, the last interaction and what happens next without relying only on stored contact fields.
- [ ] **Mixes:** cards communicate purpose, timing and audience without expanding details.
- [ ] **Settings and My account:** task-focused destinations avoid excessive mixed-purpose scrolling and preserve access to security and data controls.
- [ ] **Destructive actions:** workflows use accessible confirmation dialogs with keyboard operation and correct focus handling.
- [ ] **Preferences:** reduced motion, increased contrast and forced colors remain usable, with visible focus and meaningful announcements.
- [ ] **Product proof:** current screenshots or recordings of the working product, using synthetic data, substantiate public claims. Check the requested Today, contact timeline, Mix editor, phone review and Quick Add coverage; a demo alone does not establish this criterion.
- [ ] **Coverage:** revised primary flows have desktop, tablet and phone visual and interaction checks across the applicable [JITM-07 §5 matrix](standards/07-layout-and-responsive-structure.md), both themes and the states required by [JITM-12 §2.18 and §2.26](standards/12-testing-and-verification.md).

For each follow-up, cite the tested revision and label code, runtime and document evidence separately under JITM-12 §2.1–§2.7. Publish only sanitized summaries and synthetic examples under JITM-15 §2.10 and §2.16. Keep this index current with the work it describes (JITM-15 §2.3).

## Scope and verification limits

This roadmap is a documentation index, not a rebrand, release approval or change to application behavior. It supplies no new pricing, access or sending commitments. Issue and PR states are the checked snapshot above, not promises about later reviews.

**NOT RUN for this roadmap update:** application build, unit/integration/browser suites, visual captures, performance measurements, usability sessions, physical-device tests and production smoke checks; this change only adds the index. Documentation checks and hosted CI results belong to the accompanying PR, with their commands and final commit.
