# Today review: Snooze and Skip Beat placement

Date: 2026-12-04 UTC. Build item 1021, design item 1016, Orchestrator #318.
Base: `3aaf9439f4c5ec793c6bc803c0fd202e88a44ee8`.
Branch: `fix/today-review-placement-20261204`.
Pull request: [#244](https://github.com/kaywhy331/jump-in-the-mix/pull/244).

## Behavior

VERIFIED-CODE: The review retains one Snooze and one Skip Beat after Mark sent
in reading order. Below 1200px and in modal reviews, they remain inside the
action bar. In a docked review at 1200px or wider, their intrinsic sizes reserve
space in the header. The pair moves together below the heading when the name
would receive less than 9rem. The context column remains outside this space.

VERIFIED-CODE: Both outcome confirmations, errors and notices render in ordered
slots in the action bar. Docked reviews focus the confirmation group and reveal
its top. Modal reviews retain the existing tapped-button focus and shared
scroll handler, as required by the unchanged phone regression tests; this
limits the optional focus enhancement in spec 1016 C6. Cancel returns focus
to its opener. Saving preserves the outcome button's dimensions. Outcome
requests and the Snooze popup keep their existing
behavior. The phone outcome gap is 8px.

The six public product captures are regenerated from the isolated fictional
demo workspace using `scripts/capture-product-shots.mjs`, as JITM-03 §6
requires when Today or its review changes. Public page composition and words
are unchanged.

This supports the existing Today review and owner-recorded outcome workflow
(JITM-01 §2.10–§2.11, JITM-09 §2). It adds no sending capability, stored field,
dependency or customer wording.

## Design and implementation

VERIFIED-DOC: References are the Today screens in
`docs/design/jump-in-the-mix-designs/screens/`: DesktopToday, DarkDesktopToday,
TabletToday, DarkTabletToday, TabletTodayWide, DarkTabletTodayWide, Main,
DarkMain, TodaySent and DarkTodaySent. Spec 1016 governs the requested change
to the existing daily-work archetype (JITM-07 §2.32).

The implementation is in `ReviewOutcomeActions.tsx`, `JumpWorkflow.tsx`,
`EditableFollowUpAction.tsx`, `TodayMomentum.tsx`, the Today route and
`design-details.css`. The existing dock media condition is reused. The existing
480/481px height boundary,
queue-card actions, account gate and outcome API are outside the change.

Decisions within spec 1016:

1. Measure the existing controls and reserve header space rather than encode
   offsets for one text size. The approved 9rem floor decides the second row.
2. Keep confirmation slots in outcome order below the action rows. The shared
   phone scroller finds the opener by its generated ID, including when a touch
   does not focus the button.
3. Limit optional C6 group focus to docked reviews. Preserve the phone's
   established opener focus, tested by `e2e/today-momentum.spec.ts`.

## Verification record

The pull request's Verification section identifies the exact tested head,
commands, baseline comparison, K1–K11 results, UXA-01 observations, screenshot
inventory and independent review status. Raw captures stay private under
`.artifacts/today-review-placement-20261204/`; only inspected, sanitized
captures may be shared.

The dedicated `e2e/today-review-placement.spec.ts` uses a loopback
`jitm_design_*` database, synthetic accounts and 555 numbers. It exercises both
themes, true 200% default browser text, responsive identity, confirmation
states, touch targeting, a real Skip Beat write, and the fractional boundary
through browser zoom. Existing regression files remain unchanged.

VERIFIED-RUNTIME: the main production baseline passed 263 checks, with 37
project-specific skips, across the five requested regression files and
accessibility. Its touch/outcome probes passed eight checks in both projects;
at 390×844 in both themes, all 16 post-outcome reviews reached the intended
controls. These observations alone do not establish a fix for UXA-01.

Setup deviation: two initial seed attempts ran before the local environment
file was explicitly loaded and used the development database fallback. Both
failed at the first catalog lookup, before a catalog or demo write. Subsequent
seeding and all browser fixture writes used the isolated loopback
`jitm_design_*` databases. This worker setup error is retained in the evidence;
the fallback was not changed by this UI patch.

Follow-ups: independent UI and pull-request review, the hosted merge gate,
and the coordinator's UXA-01 release decision. PR #241 remains parked. The
phone long-name header and the existing 480/481px boundary remain outside
spec 1016's scope.

NOT RUN: Production deployment and physical-device qualification are outside
this build task. The pull request records the remaining verification limits.
