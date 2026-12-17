# Public readiness implementation · 14 December 2026

[Draft pull request 259](https://github.com/kaywhy331/jump-in-the-mix/pull/259) · `fix/public-readiness-20261214` · Original comparison `1cd857db`

**Hold wider access.** A confirmed waitlist address still needs an invitation. The changes keep the free beta, manual sending, existing owner edits and billing settings intact. This is an implementation record under JITM-15 §2.8. The [last reviewed production record](NINE_LAWS_RELEASE_2026-12-14.md) covers a different build.

## What changed and how to verify it

| Customer action | Change and evidence |
|---|---|
| Try an example | The opening copy explains Mix, Beat and Today. The demo leads with a fictional person and an actual situation. Copy retains the demo label even when browser clipboard access fails. Recording one practice outcome offers the waitlist, another step or Undo. See `e2e/product-demo.spec.ts` and `e2e/hero-layout.spec.ts`. |
| Join from a situation | A browser test reproduced a database rejection while creating a workspace preference. The same five-value limit applied at waitlist and invitation time. The [migration](../prisma/migrations/20261214180000_allow_demo_situations/migration.sql) expands all three checks to the five original choices and 16 allowed pairs. `tests/waitlist.integration.test.ts` follows each pair through confirmation, invitation and account creation, including retries before and after confirmation. |
| Review a real draft | The first messages ask about the relevant estimate, property, proposal, event or role. They no longer assume a season, number of options, previous promise or attachment. The demo is practice. A new situation starter schedules one follow-up. When an existing Mix is reused, setup shows its actual count, channel and dates. Saved Mixes are left alone. See `tests/ui-ux-readiness.test.ts` and `src/components/StarterPreview.tsx`. |
| Finish setup | An owner can add a missing destination for a new contact on the final step or leave it for Today. For an existing contact the form indicates what to add in Today. Back preserves entries, including input before scripts load. The setup test checks the wording in the saved follow-up and a single contact and follow-up. |
| Return and plan | With no further Mix work or one-time follow-up pending, the next-step sheet offers a one-time date first. Nothing is scheduled by opening the sheet. The owner can dismiss it or undo the completion. Calendar shortcuts use the event timezone. The phone Mix workspace keeps an accessible heading while its directory is hidden. |
| Use a keyboard | Account cards offer a first-Tab shortcut to main. Login and registration titles reflect the displayed state. Registration metadata and the card use one request-scoped lookup. |
| Measure interest | The [event contract](HOMEPAGE_CONVERSION_EVENTS.md) separates native link requests, QR display requests, waitlist clicks and account submissions. A click proves intent only. The adapter emits local events with allowlisted fields and honors browser privacy preferences. No collector was added. |

**Copy review.** The promise is a draft the owner can edit and send personally. The supporting evidence is the visible, editable example, the scheduled first message and the explicit outcome step. The invitation and timing language makes access conditional. No growth, reply, time saving or delivery result is claimed. Independent copy review and Kevin’s approval remain open under JITM-04 §2.31.

## Data compatibility and recovery

VERIFIED-CODE · The change is an append-only SQL migration under JITM-11 §2.26–2.32. It replaces the three checks in one transaction with a five-second lock timeout and validates the stored rows afterward. It keeps version 1, the previous identifiers and the existing optional fields. There are no row rewrites or new customer data fields. Keep the [hand-written object register](DATABASE_HAND_WRITTEN_OBJECTS.md) and mapping tests synchronized when choices change.

The earlier code already understands the expanded identifiers. Prefer a forward correction. If reverting the app, leave the wider checks in place and follow JITM-14 §2.24. Validate the older manifest and inspect affected records before its worker resumes. Reinstating the original constraints would reject valid new choices. A data recovery must restore into a separate empty database.

## Verification on synthetic data

- VERIFIED-RUNTIME · Typecheck, static validation and local production build passed. PostgreSQL matched 80 migrations with zero missing or mismatched. Migration and encrypted backup/restore rehearsals passed. These results do not measure production recovery time.
- VERIFIED-RUNTIME · All 140 tests in nine focused suites passed. The first full Windows run had 2,974 passes, 76 skips and 37 failures. Updated nine expectations for the shared skip link and new wording. All nine passed on rerun. The remaining 28 failures in 17 suites reproduced by test name on a clean copy of main with its own database. They include file paths, line endings, symlinks and worker process behavior. A green full local run is still outstanding.
- VERIFIED-RUNTIME · The local pilot readiness endpoint handled 250 requests at concurrency five with zero errors and a 53 ms p95. The hosted configuration correctly reported unavailable when run locally without its production settings. This probe says nothing about capacity for concurrent onboarding, imports or real customers.
- VERIFIED-RUNTIME · The intermediate build passed 20 focused browser cases with two deliberate project skips. Another 16 passed for setup, interruption recovery, import Undo and recording outcomes. The layout suite caught movement when changing channels at large text sizes. Copy now shares the existing Reset row with space reserved when unavailable. The 15 desktop layout and workspace cases passed after the fix. See the pull request for the final repeat runs.
- MEASURED · On the final local build, 216 public views across six routes, both themes, normal and double text size had one main heading and no sideways document overflow. Touch sizes were 320 × 640, 393 × 727, 768 × 1024 and 844 × 390. Desktop sizes were 1199 × 800, 1200 × 800, 1440 × 960, 2560 × 1440 and 3840 × 1600. In the inspected phone views, the account card keeps the logo and state heading together. The home demo action ends at 411 px and the example person is visible on the first screen at 393 × 727. The draft starts at 979 px and the Try link focuses it. Screenshot inspection was sampled. Raw images stay private.

## Signed-in speed remains a launch blocker

MEASURED · Local packaged production build, synthetic account, cold phone profile, three runs per route. Values in milliseconds are medians from `npm run test:app-reveal -- --enforce` under JITM-10 §2.25 and JITM-12 §2.27. The first column measures this branch before changing font format. Each final route made one account check.

| Page | Earlier reveal | Final first paint | Final reveal | Blocking through reveal |
|---|---:|---:|---:|---:|
| Today | 5,457 | 4,740 | 5,338 | 118 |
| Contacts | 5,453 | 4,696 | 5,279 | 79 |
| Mixes | 5,258 | 4,784 | 5,380 | 221 |
| Journey | 5,392 | 4,580 | 5,166 | 120 |
| Calendar | 5,381 | 4,716 | 5,309 | 142 |

The five same-origin fonts now use WOFF2. All glyph outlines, mappings and horizontal metrics matched the bundled sources. The files total 123,988 bytes, down from 166,670 bytes for the gzip-compressed originals. Four reveal medians fell slightly and Mixes rose. These small samples do not establish a consistent speed gain. **All five exceed 2,500 ms.** A separate Today trace before the font change measured the account request starting around 4.9 s cold and 1.3 s warm. In the final Today diagnostic a repeat visit reached visible content within 2.05 s. The cold visit transferred approximately 219 KiB of scripts, 83 KiB of styles and 122 KiB of fonts, compared with 167 KiB of fonts earlier. Earlier account confirmation alone cannot recover the full shortfall.

## Wider-access decision

JITM-00 §2.3–2.6, JITM-01 §2.9, JITM-10 §2.19 and §2.25, JITM-12 §2.11–2.14 and JITM-14 §2.30 apply. Suggested product thresholds below are proposed checks for a pilot. There are no observed customer outcomes in this record.

| Owner | Evidence still required | Hold the next invitation wave if |
|---|---|---|
| Engineering | Check final hosted CI, the full visual comparison and the signed-in 2.5 s target. First paint alone already exceeds this target. Measure transfer and scheduling on the five routes, follow up on shared scripts and styles, and keep account confirmation in place. The server-confirmed first paint decision [remains with Kevin](UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md). | Any route exceeds budget, loses work, shows another account or restores a finished follow-up. |
| Quality | Use the [device matrix](MANUAL_DEVICE_QUALIFICATION.md) on an iPhone and an Android phone, browsers and installed upgrade. Include VoiceOver, TalkBack, return from native text, email and phone apps, cancellation, no service and recovery. Record versions and actual outcomes privately. | The selected person, time, message, pending outcome or Undo is lost or ambiguous. |
| Operations and support | Confirm transactional delivery, monitored support, worker health, production-like customer concurrency with imports, restore time and rollback. Verify both incident and recovery reach the operator through the [independent monitor](INDEPENDENT_MONITOR_DEPLOYMENT.md). Account configuration and recipient selection stay with Kevin. | Support coverage, access capacity, recovery or alert receipt is unverified. |
| Product | Ask five trades owners and five agents to try their own profession page using sample details. For each group aim for four who can explain the product and who sends within two minutes, and four who reach a useful draft unaided within three minutes after verification. | Owners confuse practice with a real send, need coaching or fail to find a suitable next date. |
| Kevin | After the earlier checks, consider two waves of up to ten within [admission capacity](ADMISSION_CONTROLS.md). Track uncoached accounts separately. Target 12 of 20 with setup and an owner-recorded completion by day seven. Look for half of activated accounts to complete another on a later day by day 14. Report actual denominators, eligible work and the separate [day 7 and 30 measures](ADMIN_REPORTS.md). | The observation window is incomplete, quality has slipped or the evidence is insufficient. Review public access and the charging date separately. |

NOT RUN · No release, real invitation, live email, billing, independent alert delivery, physical devices, installed upgrade, interviews or production load exercise. Browser emulation and a synthetic restore cannot establish these results. Exact fractional CSS widths, the full design reference comparison and all assistive technology combinations remain open.
