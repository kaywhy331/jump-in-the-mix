# Plan limits and account-deletion billing fix — October 1, 2026 (Reconstructed December 2, 2026)

> Deployment, verification and rollback details are historical to October 1, 2026, and superseded by [the November 5 release](PHONE_NAVIGATION_DAILY_REVIEW_RELEASE_2026-11-05.md), tag `prod-2026-11-05-dcdd969`. Kept as history; do not use this record as a current deployment or rollback instruction.

Released at **https://jumpinthemix.com/** on 2026-10-01 at 17:28:53 UTC. The owner asked for this release ("release", 2026-10-01). It carried:

- PR #108, the BIL-01 fix: account deletion closes Stripe billing for every workspace the person owns and never for one they only belong to. A last-active-owner refusal now comes before any billing is closed.
- PR #109, the plan limits. They were **inactive at rollout because billing was off**.

The release included one additive migration, which added the `PlanPerson` table. No billing or Stripe variable was set in production at rollout. Nothing could be bought and no limit applied.

Historical rollback plan for October 1: redeploy `prod-2026-09-30-6999166`, web first and then the worker (JITM-14 §2.23). The new table would stay; `6999166` never read it.

| Release | Value |
| --- | --- |
| Previous production commit | `69991660a13c2ad2c8713991e2142ff823050989` (tag `prod-2026-09-30-6999166`) |
| Application commit | `6cf9ad6356226a99667d7aac980f969408660283`: the merge of PR #109 into `main`, after PR #108 (`f1ac84d`). Annotated tag `prod-2026-10-01-6cf9ad6`; tag object `e83e7761a3d3ddc5e25d1b9eb586eeb361a73770`. |
| Migration and job | `20261001120000_plan_people` (the `PlanPerson` table, two cascading foreign keys, one index), applied by one-off job `job-dav9dc49v7es73fm29d0` with the owner role. The history then held 73 migrations. The backup role could read the new table and could not write it. |
| Dependencies and configuration | None changed. The preflight refused any change to `package.json`, `package-lock.json`, `next.config.ts` or `render.yaml`. |
| Billing configuration at rollout | None. No `BILLING_*` or `STRIPE_*` variable was set in the environment group or on either service. The preflight and the migration job both checked this. |
| Fresh encrypted backup | Stored at 2026-10-01 17:21:14 UTC: 3 objects, taken after the preflight and before the migration |
| Worker deploy | `dep-dav9e13bc2fs738i2j10`, live at 2026-10-01 17:24:38 UTC. The queue probe passed and was removed. |
| Web deploy | `dep-dav9epmk1f9s73dbfphg`, live at 2026-10-01 17:28:53 UTC, build `89PHI3JZh5-iqtFmeXia2` |
| Final check | 2026-10-01 17:31:58 UTC |

## Source and evidence scope

VERIFIED-DOC: reconstructed from `gh pr diff 110`, [the original October 1 release-record PR](https://github.com/kaywhy331/jump-in-the-mix/pull/110) at head `446d8410546b39394365f30a2b41e04f8cbc1dd7`. Deployment identifiers, test results, decisions and follow-ups below preserve that dated account; private release receipts were not reread and release scripts were not rerun in this documentation task. No fresh production verification is claimed.

VERIFIED-RUNTIME (Git metadata, December 2, 2026): after `git fetch origin --tags`, `git cat-file -p prod-2026-10-01-6cf9ad6` confirmed the annotation, deployment identifiers and billing-off note. `git ls-remote --tags origin prod-2026-10-01-6cf9ad6 'prod-2026-10-01-6cf9ad6^{}'` confirmed tag object `e83e7761a3d3ddc5e25d1b9eb586eeb361a73770` and peeled application commit `6cf9ad6356226a99667d7aac980f969408660283`. The later annotated tag `prod-2026-11-05-dcdd969` resolves to `dcdd9697cdf345dc95c362a465082e202e5f6a64`; its deployment and checks are documented in the linked November record.

## What changed on October 1

- **BIL-01 (PR #108):**
  - `closeBillingForDeletion` takes the user and closes the Stripe customer of each workspace that user owns.
  - The deletion action no longer uses the session's workspace.
  - JITM-11 §2.57 says so.
  - It had no effect in production at rollout, because no billing row existed.
- **Plan limits (PR #109; wording approved by Kevin, O15):**
  - **People.** The worker counts the people with follow-ups on in `PlanPerson` before each follow-up pass. When billing is on:
    - someone added automatically beyond the limit is skipped in that Mix (`MixStop` reason `plan.limit`) and counted in a Today notice;
    - direct starts reserve a place or are refused.
  - **Active Mixes.** Every path that turns a Mix on checks the active-Mix limit. A Mega-Mix counts as one, and the first follow-up Mix doesn't count.
  - **While billing is off,** everyone is counted and no one is skipped. At the October 1 final check, production held 3 counted people and 0 plan-limit stops.
  - **Records.** JITM-09 §2.75, JITM-11 §2.58, JITM-14 §2.31 and O14 cover it, and the [implementation record](PLAN_LIMITS_IMPLEMENTATION_2026-10-01.md) describes it.

At release time, the JITM-01 §2.22 feature map listed the limits as "built but off", consistent with the billing-off rollout.

## Decisions taken on October 1

1. **Merges and release.** Kevin authorized each merge ("merge 108", "merge 109") and then the release ("release"). He merged #109 without changing its wording, which approves the four plan-limit strings (O15).
2. **Review.** The independent WF-05 review of `5c02e8d..6cf9ad6` returned **Approve**, with five LOW notes (below). The review recorded that none could skip or stop follow-ups while billing was off. L4 and L5 were gates for enabling billing.
3. **Release scripts.** The `bil-*` scripts were adapted as `lim-*` in `.artifacts/market-live-20260924/`:
   - the added-package guard became a no-dependency-change guard;
   - the migration job checks that the release lockfile equals the live one;
   - the live smoke settles the people count for its synthetic account and checks that no one was skipped, that no plan-limit stop exists and that Today shows no limit notice;
   - the final check also asserts that there are zero `plan.limit` stops.

## Historical verification — October 1, 2026

VERIFIED-DOC: all results in this section are reported by PR #110 for the October 1 candidate and rollout, not runs performed on the replacement documentation PR.

**Before the release (tier 3, JITM-12 §2.11).** The candidate `6cf9ad6` was compared with a build of `6999166`.

- **Build and database.** The production build passed. `db:deploy` and `db:verify-release` returned 73/73 on `jitm_design_rel1001`, seeded with the demo and the end-to-end admin.
- **Desktop browser suite (80 specs)** against the candidate passed except for:
  - `design-correction.spec.ts`. It is flaky on both builds. The candidate failed once, then passed 14/14 twice. The baseline passed 14/14 once and failed once with the same missing-element error.
  - `registration.spec.ts` ×3. These are environmental: no email sender is set up, the same as in the previous release.
- **No failure was unique to the candidate.**
- **On the pull-request branches:**
  - typecheck, `validate:static` and `standards:check` passed;
  - `db:rehearse-migration` passed;
  - Vitest passed 2,154 on #108 and 2,159 on #109. #108 had one 5-second timeout that passes alone. #109 had one real bug, a foreign-key error when a reservation named another account's contact; it was fixed before merging and the affected suites were re-run.

**Production.**

- **Preflight:** read-only, passed:
  - services, health and the runtime-role boundary;
  - no recovery hold;
  - migration checksums;
  - exactly the reviewed migration;
  - no billing variables.
- **Postflight:** passed:
  - 22 public, security and redirect checks;
  - the 33 changed files and 21 served assets hash identically on the live instance;
  - the database is ready.
- **Live smoke:** 25/25 with one synthetic owner, including the new plan-limits check. Every synthetic row was removed.
- **Final check (2026-10-01 17:31:58 UTC):** record counts were unchanged from the preflight. There were no synthetic rows, probe jobs, failed jobs, rate-limit blocks or plan-limit stops. Health returned 200 three times. Both services ran `6cf9ad6` with auto-deploy off.

## Review notes recorded October 1 (WF-05, all LOW)

These are the findings and proposed follow-ups from the historical review; their present resolution was not assessed in this documentation task.

- **L1.** If the people-count transaction fails, that follow-up generation pass is skipped. The worker retries on its next pass. Hardening: when billing is off, log and continue.
- **L2.** Each generation pass read the whole workspace's enrollments once. The review considered that acceptable at October 1 sizes and recommended watching worker duration.
- **L3.** `scheduleVisit` can lock the contact before the plan lock, contrary to the comment in `plan-limits.ts`. The review considered it safe at rollout because the worker only took key-share locks. Fix the comment or the order.
- **L4 (gate for billing).** Someone admitted beyond the limit only through a workflow start gets no stop.
- **L5 (gate for billing).** If two last owners delete their accounts at the same time, one can have Stripe closed and then be refused. Downgrade the billing row when Stripe is closed.

## Historical rollback context — October 1, 2026

The recorded fallback was `69991660a13c2ad2c8713991e2142ff823050989` (tag `prod-2026-09-30-6999166`), web first and then worker. The additive `PlanPerson` table would remain; that application commit did not read it, so this code rollback required no data reversal. PR #110 reports a successful rollout and does not record a rollback execution. This is no longer the current rollback target; the November 5 record above supplies the later release context, and current operations follow [JITM-14](standards/14-release-and-environments.md) and [WF-06](standards/workflows/WF-06-production-release.md).

## NOT RUN for the October 1 release

- The phone browser project. There was no layout change: the Today notice and the contact label only appear while billing is on.
- The CI staff groups. The diff touches no staff or admin surface.
- Physical devices, Lighthouse, the restore rehearsal, load qualification and image builds.
- Any run with billing on, and a Stripe test-mode purchase. Both need Kevin's test keys.

## Owner follow-ups recorded October 1

- Before billing is switched on:
  - fix L4 and L5;
  - decide the open items in `docs/BILLING.md` ("Turning billing on").
- When billing is switched on, set the billing variables on **the worker as well as the web service** (JITM-14 §2.31).

## NOT RUN for the December 2 documentation restoration

- Application tests, production build, browser/device checks, deployment, migration, live smoke and rollback: only the historical documents changed.
- Current production configuration, billing activation and resolution of L1–L5: outside this documentation task; the billing-off statement above describes the October 1 rollout.
