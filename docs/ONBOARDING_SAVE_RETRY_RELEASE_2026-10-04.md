# Onboarding save recovery — October 4, 2026 (Reconstructed December 2, 2026)

Historical release at https://jumpinthemix.com/: draft [PR #117](https://github.com/kaywhy331/jump-in-the-mix/pull/117), head `fd73bfba58087807442aa74bbaf4f64e177076a7`, recorded final verification at 2026-10-04T19:36:56.751654+00:00 UTC. It described a code-only release with no migration, dependency or service configuration change. Its historical rollback context was to redeploy the previous web commit, then worker, without a schema reversal; no rollback was reported performed. This record does not describe today's production state or authorize a deployment or rollback.

VERIFIED-DOC: reconstructed from that draft, the [implementation record](ONBOARDING_SAVE_RETRY_2026-10-04.md), the [release ledger](RELEASE_LEDGER_AUDIT_2026-10-15.md), and Git tags. The implementation record stops before merge/deployment; the ledger identifies #117 as a missing release record. At freshly fetched main `bc6c382ef161721d4b0dfb29c5d0702ad05b9b43`, no equivalent release record was found by release commit, tag, deploy identifiers or onboarding/recovery filenames. Historical runtime and review outcomes below are attributed to the draft, not newly executed checks. Its private receipts were unavailable for this reconstruction.

## Release identity

| Item | Historical value and evidence |
|---|---|
| Previous production commit / tag | `edaf12f9afbbef027e16f10f8b47d68768c9c864` / `prod-2026-10-04-edaf12f`; draft #117 and local tag resolution |
| Application merge / PR | `9ee96606b9ac2a0e9894f2982a21a33e4393d71b` / [#116](https://github.com/kaywhy331/jump-in-the-mix/pull/116); Git merge and tag |
| Production tag | `prod-2026-10-04-9ee9660`; remote annotated tag `e0d7909bf03dc1abb8a92a2a178499827c43724b` peels to the application merge |
| Reviewed CI head / tree | `99e8e0b229216aa9239f1303447fd70586346d37` / `2c8d01772ff6a903b1f3ccab6a839a0fd5ac4496`; draft #117 |
| Migration / job / new dependency | None reported in draft #117 |
| Worker deploy / live UTC | `dep-db1af4egekts73cuh7eg` / 2026-10-04T19:24:13.374689Z; draft and tag annotation |
| Web deploy / live UTC / build | `dep-db1aioid0e5s73esesh0` / 2026-10-04T19:34:25.585239Z / existing Render build with cache retained; draft and tag annotation |
| Final check UTC | 2026-10-04T19:36:56.751654+00:00; draft #117 |

## What changed

VERIFIED-DOC: candidate `a1dd086f49f5f13bd5b7aed9bddb1ae369e3a003` retained one request identifier per mounted first-person onboarding form. The authenticated workspace/member receipt, person, date, assignment and profile changes were saved in one transaction under the existing workspace row lock. Retry recovered the saved result and resumed idempotent preparation after interruption. Archived/removed people, inactive assignments, archived Mixes and completed/skipped occurrences retained their state. **Run setup again** started a fresh request.

VERIFIED-DOC: follow-up `99e8e0b229216aa9239f1303447fd70586346d37` corrected the integration fixture's catalog identifier and its evidence; the draft reported unchanged runtime and browser-test source hashes. No feature-map status changed.

## Decisions recorded at the time

1. Draft #117 reported Kevin's authorization for publication, review, deployment and verification, and his instruction that GitHub version control was sufficient without separate database rollbacks. The resulting backup waiver applied to this October 4 release only; it is not a standing exception to current release requirements.
2. The existing receipt table and seven-day cleanup contract were retained. Receipts held contact and Mix identifiers, not form text. Older code ignored these receipts.
3. Replay protection covered the mounted request, not fresh mounts or requests after cleanup. A fresh request assigning the same existing person to the same starter retained the baseline unique-assignment conflict.
4. The draft attributed implementation/checks to Codex and bounded independent reviews to installed Claude Code. Reviewers did not execute CI or live acceptance. Failed attempts and the unresolved Today retry remained in the evidence.

## Historical verification

All outcomes in this section are VERIFIED-DOC from draft #117; runtime, hosted CI and reviews were not rerun for this reconstruction.

- The unchanged baseline reproduced two saved results for a repeated request. The candidate's local checks reported 34 focused cases, `npm run check` with 2,225 tests and 68 gated skips, 12 repeated desktop/mobile response-loss cases without retries, and 29 broader onboarding/feedback/accessibility cases with one intentional skip. All 824 runtime build-input hashes reportedly matched the final implementation.
- Scoped checks covered interrupted requests, preserved entries and focus, keyboard retry, post-commit recovery, workspace/member isolation, concurrent saves, settled history, both themes, 200% text and touch targets. These were not comprehensive accessibility or physical-device qualification; slow-database latency was unmeasured.
- [First CI run 37220011666](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/37220011666) reportedly passed aggregate checks/build, then failed the browser seed with P2025 because a fixture used a random identifier for the unique system follow-up date type. A fresh local database reproduced it. The canonical `system_follow_up` identifier correction passed 34 focused tests and the actual seed in 24.014 seconds; no product source or assertion changed.
- [Corrected CI run 37222091452](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/37222091452) reportedly passed all six existing checks on `99e8e0b2`: 2,282 unit/integration tests passed and 11 skipped; the main browser group had 620 passed, 211 skipped and one flaky case. Restored-database, hosted-fixture, preflight, invited-registration, staff and waitlist groups also reported passes with their configured skips retained. Security and image jobs reportedly passed; this was not a flake-free run.
- The flaky mobile `e2e/today-navigation.spec.ts:200` case failed waiting for Undo after Skip Beat, then passed on retry. Three subsequent desktop and three mobile executions passed without retries, but the cause remained unclassified. Unchanged source and fixtures did not prove it harmless or pre-existing. All new onboarding cases reportedly passed without retry.
- The draft reported completed read-only reviews with installed Claude Code 2.1.289 using `claude-sonnet-5-5` and `claude-opus-5-5`, approving the scoped release. Completed reviews exited zero; their combined reported list-price estimate was $0.824662, with actual billing unknown. An interrupted initial review was not an approval; an earlier expired OAuth-session failure was retained, with the restoration cause unknown.
- Historical production preflight/postflight reportedly confirmed both service commits, the restricted runtime boundary, no recovery hold, all 73 migration checksums and unchanged counts. Source/served-asset comparisons covered six changed-file hashes per service, 17 public asset hashes and four onboarding client chunks. All 18 public smoke checks and three health rounds reportedly passed; the bounded error-log observation found no application errors in its release window. None establishes current health or external delivery.

## Historical rollout and results

VERIFIED-DOC: draft #117 reported normal merge of #116 after the fixture correction and exact-head CI. An isolated merged-release worktree supplied the manifest. After preflight, the existing worker deployed first and web followed at the same commit, retaining build cache; postflight, hashes and smoke checks followed. Auto-deploy was reported off at that time.

The first worker observation at 2026-10-04T19:24:52.508619+00:00 UTC still reached the previous commit with two fresh heartbeats and failed its check, despite the deploy being marked live. Web was held through the documented 300-second shutdown window. A bounded recheck at 2026-10-04T19:30:06.953173+00:00 UTC reached the release commit with one fresh heartbeat and passed. No process kill or service-setting change was reported. Both attempts remain part of the historical outcome.

VERIFIED-RUNTIME for this documentation task: `git ls-remote origin 'refs/tags/prod-2026-10-04-9ee9660*'` confirmed the annotated tag and peeled commit above. The local tag annotation names PR #116, both deploy identifiers and the previous commit. This verifies the recorded Git identity, not a fresh production deployment.

## Historical rollback context

VERIFIED-DOC: the draft described reverting web and then worker to `prod-2026-10-04-edaf12f`. With unchanged schema, older code would ignore onboarding receipts; no data transform was described as necessary for code compatibility. Reverting would also restore the unsafe retry behavior. No rollback was reported performed. This is the October 4 compatibility assessment, not a current rollback procedure or permission to bypass present safeguards.

## Owner acceptance and carried-forward follow-ups

VERIFIED-DOC: the draft left actual tester login/device/inbox acceptance and named support coverage open. It did not clear all 10–20-person admission gates or demonstrate customer outcomes. The following items were open then; their present status was not checked:

- Monitor health returned 503 with no primary OperationsMonitor record established; external outage alerts and the actual Render failure-notification inbox receipt were unverified. Scheduled GitHub smoke coverage did not establish independent monitoring.
- Physical-device/inbox acceptance, support/operator ownership, offline/partial-network uncertainty, demo-handler delivery limits and slow-database latency remained unresolved.
- Receipt replay after cleanup and intentional re-enrollment remained outside the repair. The unclassified Today Undo retry needed a future trace and event/request timing before a repair could be proposed.

## NOT RUN

- Historical acceptance omitted live authenticated/synthetic-owner writes, full signup/reset/controlled-inbox acceptance, physical iPhone/Android/native handlers, real delivery, invitations, admission, subscriptions and billing. The draft did not report a fresh backup under that release's owner waiver.
- This reconstruction did not rerun application tests/builds, historical CI, independent reviews, production probes, authenticated acceptance, deployment or rollback: only one historical Markdown record changed. Private runtime receipts were unavailable; the original draft remains the source for its runtime claims.
