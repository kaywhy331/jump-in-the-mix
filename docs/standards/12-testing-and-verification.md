---
id: JITM-12
title: Testing and verification
status: active
version: 4.1.0
owner: Kevin
last_reviewed: 2026-12-17
applies_to: [tests, e2e, checks, ci, screenshots, reports]
supersedes: []
sources:
  - docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md
  - docs/design/UX_AUDIT_2026-11-08.md
  - CONTRIBUTING.md
  - docs/LOCAL_TESTING.md
  - docs/BROWSER_E2E.md
  - docs/MANUAL_DEVICE_QUALIFICATION.md
  - .github/workflows/ci.yml
  - playwright.config.ts
  - docs/AUDIT_RELEASE_A2_2026-09-25.md
  - docs/AUDIT_RELEASE_B_2026-09-25.md
  - docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md
  - docs/INVITE_PAGE_RELEASE_2026-09-27.md
  - docs/BETA_READINESS_AUDIT_2026-09-26.md
  - docs/FULL_AUDIT_2026-09-24.md
  - docs/standards-audit-2026-09-28/OWNER_DECISIONS.md
related_skills: [jitm-ui-change, jitm-copy, jitm-feature, jitm-review, jitm-release, jitm-audit]
related_workflows: [WF-02, WF-04, WF-05, WF-06, WF-07]
---

# JITM-12 — Testing and verification

> How work is proven: the evidence labels every report uses, what to run for each kind of change, how to compare with a baseline, how to check visuals, and which data and machines tests may use.

## 1. Purpose and scope

This standard applies to every claim that something works: in plans, pull requests, reviews, audits and release records. It defines the evidence labels that all JITM standards use, the local check tiers, the baseline method, the screenshot protocol, test data and resource limits.

Neighboring topics live elsewhere:
- the viewport list: JITM-07 §5;
- accessibility, performance budgets and physical-device qualification: JITM-10;
- production checks during a release: JITM-14;
- where records and evidence are filed: JITM-15;
- review scoring and severities: JITM-17.

## 2. Rules

### Evidence labels and completion claims

**2.1** Every check or claim in a plan, pull request, review, record or report MUST carry one of these labels:
- **VERIFIED** — observed. Say how: code (`path:line`), runtime (the command and its result, or a screenshot) or document (`path:line`). It may be written VERIFIED-CODE, VERIFIED-RUNTIME or VERIFIED-DOC.
- **INFERRED** — reasoned from evidence but not observed. Say from what.
- **NOT RUN** — not attempted. Say why.
- **BLOCKED** — attempted but prevented. Say by what, such as missing hardware, a permission or a tool.

PASS and FAIL describe a check's result; the label describes the evidence behind it. [OWNER 2026-09-28 O6] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:46-47] [SOURCE docs/MANUAL_DEVICE_QUALIFICATION.md:75-82]

**2.2** Older labels map onto §2.1 and MUST NOT be used in new reports: SUSPECTED becomes INFERRED, and "Not established" becomes NOT RUN. Statuses that describe an earlier finding's state (VERIFIED-FIXED, STILL OPEN, OPEN BY DECISION) are not evidence labels; a report that uses them still labels its evidence per §2.1. [SOURCE docs/FULL_AUDIT_2026-09-24.md:3] [SOURCE docs/UI_ICONS_PRODUCTION_RELEASE_2026-09-23.md:70] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:148-155] [PROPOSED]

**2.3** "Done", "passes" or "fixed" is VERIFIED only by a run in the current task, on the commit being claimed, with the command and its result recorded. Earlier runs, other commits and older reports do not count; rerun them when the change touches their scope. [SOURCE docs/FULL_AUDIT_2026-09-24.md:9] [SOURCE docs/PRODUCT_QUALITY_GATES.md:11]

**2.4** Skipped tests never count as passing. A failed first attempt is recorded, not replaced by a later passing retry. [SOURCE docs/PRODUCT_AUDIT_FOLLOWUP.md:41] [SOURCE docs/RELEASE_QUALIFICATION_2026-09-06.md:17] [SOURCE docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md:45-54]

**2.5** Agents MUST NOT loosen a check to make it pass: no longer timeouts to hide a failing selector, no longer health thresholds to hide missed worker ticks, no disabled assertions. Fix the cause or report FAIL. [SOURCE docs/IMPLEMENTATION_REPORT_2026-09-05.md:55] [SOURCE docs/FREE_TESTING.md:11]

**2.6** Evidence classes stay separate in every report: local runs, hosted CI, a local production build, the deployed production smoke, emulation and physical devices. Emulation never qualifies a physical-device row, and no one marks a device row passed without performing it on that device (JITM-10 §2). [SOURCE docs/HOMEPAGE_RELEASE_AND_ROLLBACK_2026-09-10.md:31,39] [SOURCE docs/MANUAL_DEVICE_QUALIFICATION.md:3]

**2.7** Every report ends with a NOT RUN list, even when it holds only "None". [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:359-373] [SOURCE docs/INVITE_PAGE_RELEASE_2026-09-27.md:59-61]

### What to run

**2.8** New behavior MUST get tests at the lowest layer that proves it (unit or integration in `tests/` or next to the code), plus browser tests in `e2e/` for a changed workflow. A test that asserts removed copy or a retired screen is fixed in the test, not by changing the product back. [SOURCE docs/MARKETPLACE_PRODUCTION_RELEASE_2026-09-24.md:50] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:349-357]

**2.9** Every code change runs tier 1 before its pull request: `npm ci` (or `npm install`), then `npm run check`. That script runs `db:generate`, `validate:static`, `typecheck`, the unit and integration tests, and `build`. A change to the full local stack also runs the smoke test in `docs/LOCAL_TESTING.md`. [SOURCE CONTRIBUTING.md:13-26] [SHIPPED 9439fd6 package.json:55]

**2.10** Tier 2 adds the checks for each kind of change the diff touches:

| Change | Add |
|---|---|
| UI, layout, or copy shown in the UI | The affected browser specs on `desktop-chromium` and `mobile-chromium`; `npm run test:a11y`; screenshots (§2.18) |
| Public pages (`/`, `/for/*`) | `npm run test:lighthouse` on a production build; budgets are in JITM-10 §2 |
| Prisma schema or migrations | `npm run db:rehearse-migration`, then `npm run db:deploy` and `npm run db:verify-release` on a `jitm_design_*` database |
| Worker, jobs or imports | The worker and import suites, and `npm run worker:qualify` |
| Backup, restore or recovery | `npm run db:rehearse-restore` and the recovery suites |
| Dependencies | `npm run security:audit` |
| Staff, admin, email, operations or voice | The gated browser suites with their flags and server setup (`docs/BROWSER_E2E.md`) |

[SOURCE docs/LOCAL_TESTING.md:20-37] [SOURCE docs/MIGRATION_RUNBOOK.md:29] [SOURCE docs/OPERATIONS_READINESS.md:66] [SOURCE docs/BROWSER_E2E.md:37-41]

**2.11** Tier 3, for a release candidate, is the pre-release verification that replaced staging: a local production build of the candidate, tier 1 and every tier 2 row the release touches, and the desktop browser suite (phone too when layout changed), all compared with the baseline (§2.14). The post-deploy smoke follows in JITM-14 §2. [OWNER 2026-09-28 D5] [SOURCE docs/AUDIT_RELEASE_A2_2026-09-25.md:61-73]

**2.12** Hosted CI is the merge gate: a pull request merges with its GitHub Actions checks green, which are CI's `validate` job, the Security workflow and the Docker build. Local runs cover what CI doesn't, such as phone screenshots (§2.18) and a release's smoke, and stand in for CI when Actions is down. [OWNER 2026-10-14 D122] A release's tier 3 stays local (§2.11, D5). A local stand-in runs with the environment of the `validate` job in `.github/workflows/ci.yml`: Vitest, `validate:static`, the typecheck, the build, the dependency audit, gitleaks, and the Playwright desktop and phone groups on a freshly seeded database. A record MUST then name every CI job that was not run, with NOT RUN and the reason; the usual gaps are the migration and restore rehearsals, load qualification, the packaged-server suites, Lighthouse and the image builds. [OWNER 2026-09-28 D8] [SOURCE docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md:31-38] [SOURCE docs/INVITE_PAGE_RELEASE_2026-09-27.md:30-38]

**2.13** A run limited to the affected suites is acceptable when the record says what was left out and why, for example "phone project not rerun: no layout change". [SOURCE docs/AUDIT_RELEASE_B11_2026-09-25.md:61] [SOURCE docs/INVITE_PAGE_RELEASE_2026-09-27.md:38]

**2.27** A change to how signed-in app routes load (the account gate, the app layout, stylesheets, fonts or scripts) is measured as JITM-10 §2.25 defines app speed, not by lab LCP alone. `npm run test:app-reveal` runs the five app routes on `.lighthouserc.cjs`'s cold-cache phone profile against a production build and a seeded `jitm_design_*` database (§2.21). For each route it reports the median content reveal (the first frame in which the route's own content is visible, which is its LCP when a gate card paints first) and the median blocking time from navigation start to that reveal (the sum of each long task's time past 50 ms). It runs report-only, and `-- --enforce` fails a route whose reveal is over the LCP budget in `.lighthouserc.cjs` (JITM-10 §2.18); it is not part of CI. A record gives the reveal and blocking time beside any Lighthouse numbers and labels them per §2.1. [PROPOSED] [SOURCE docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md:30,35] [SHIPPED da89b1e scripts/measure-app-reveal.mjs:15-22,97-100,120-123]

### Baseline comparison

**2.14** Before calling a failure a regression, compare the candidate with a baseline:
1. Build the baseline and the candidate as production builds. The baseline is `origin/main` for a pull request, and the previous production commit for a release.
2. Serve them on separate ports with the CI environment.
3. Run the specs against the candidate in small batches of five or six files.
4. Rerun each failure alone, on both builds.
5. Classify each failure: new (fails only on the candidate), pre-existing (fails the same way on the baseline), order-dependent (passes alone, and for a failure seen only in batch, not worse in its batch on the candidate: below) or environmental (host tooling).

Nothing may fail only on the candidate. [OWNER 2026-09-28 D5] [SOURCE docs/AUDIT_RELEASE_A2_2026-09-25.md:74-77] [SOURCE docs/AUDIT_RELEASE_B_2026-09-25.md:70-77]

A fifth class, intermittent: a failure that both fails and passes when rerun alone on the same build, where an order-dependent one passes every time alone. To tell them apart, step 4 reruns each failure alone twice on each build. An intermittent failure is then run alone five times on the candidate and five times on the baseline; when it fails more often on the candidate it counts as new, and nothing new may fail. [OWNER 2026-10-13 D101]

A failure seen only in batch, one that passes every time alone, is not yet order-dependent. Its batch, the same spec files in the same order, is run several more times on the candidate and on the baseline; when it fails more often on the candidate it counts as new, and nothing new may fail. [OWNER 2026-10-14 D123] The comparison is between those reruns: the run that found the failure isn't counted. [OWNER 2026-10-14 D124] Several means five runs on each build, as for the intermittent class's runs alone. [PROPOSED]

**2.15** Pre-existing failures are compared, not blamed. The record lists each by spec with its cause, marks it as not blocking, and schedules a test-only follow-up. [SOURCE docs/AUDIT_RELEASE_A2_2026-09-25.md:79-103]

**2.16** Suites that need an empty catalog, such as the staff-access bootstrap tests, run through `npm run test:isolated`. A failure on a shared seeded database is not a regression. [SOURCE docs/LOCAL_TESTING.md:45-51] [SHIPPED 9439fd6 scripts/test-isolated-database.mjs:5-14]

**2.17** A backup or restore suite that fails because PostgreSQL client tools (`pg_dump`, `pg_restore`, `psql`) are missing is BLOCKED by the environment, not a product FAIL. Install the client, or report it. [SOURCE docs/OPERATIONS_READINESS.md:41] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:336]

### Visual verification

**2.18** UI changes MUST be verified with screenshots:
- both themes, plus System mode when the change touches theming, across the full applicable JITM-07 §5 matrix: narrow through ultrawide, both sides of every layout boundary, a fractional width, sideways phones and short heights; do not substitute only the export sizes;
- compared with the matching export screen (JITM-06 §2), or with the page archetype when no screen exists;
- inspected by the agent, with differences written down, because passing scripts do not prove visual fidelity;
- taken from a production build with synthetic data, recording exact CSS dimensions, input capability, route, state and assertion;
- accompanied by the states/touch/orientation pass in §2.26; list any matrix row not run and why. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:106]

[SOURCE AGENTS.md:21] [SOURCE docs/JOURNEY_PRODUCTION_RELEASE_2026-09-21.md:32]

**2.19** Screenshots and other captures hold synthetic data only. Raw captures stay private under `.artifacts/` and enter the repository only through a sanitized evidence folder (JITM-15 §2.16), after each selected file is checked for sensitive URLs, tokens, account details and other incidental information. Suites that show secrets, setup codes or recovery codes run with `PLAYWRIGHT_CAPTURE=off`. [OWNER 2026-09-28 D25] [SOURCE docs/BROWSER_E2E.md:41,47] [SHIPPED 9439fd6 playwright.config.ts:4,23-25]

### Test data and environments

**2.20** Tests use fictional data only: synthetic accounts, reserved example domains (such as `example.com`, `.test` and `.local`) and 555 phone numbers. Real customer data, tokens, passwords, databases and backups MUST NOT appear in fixtures, logs or reports. [SOURCE docs/LOCAL_TESTING.md:65] [SOURCE docs/PUBLIC_REPOSITORY_HYGIENE.md:15-17]

**2.21** Suites that write data run only against a loopback database named `jitm_design_*`. Deterministic test credentials and demo data MUST NOT be created in production, and no test uses a real customer's account; production checks use the temporary synthetic owner in JITM-14 §2.17. [SOURCE docs/BROWSER_E2E.md:31,39] [SOURCE docs/LOCAL_TESTING.md:16] [SHIPPED 9439fd6 scripts/test-isolated-database.mjs:11]

**2.29** Before any `db:` or seed command during development or verification, agents MUST set `DATABASE_URL` to their own disposable loopback `jitm_design_*` database in the same shell. Never rely on the application's development fallback or use a shared local database for these writes. Database write entry points MUST load the worktree's `.env` without overriding the process environment and refuse a missing or blank `DATABASE_URL` and `NETLIFY_DB_URL` before any query or connection, including import-time effects; diagnostics name `DATABASE_URL` without printing its value. Prisma database commands MUST have no fixed fallback address, while client generation remains possible without an address. Unset-address and deliberately broken-guard probes MUST run with connection interception or isolation that prevents access to shared or real databases; tests prove the detector catches an unguarded entry point. [PROPOSED]

**2.22** Tests MUST NOT depend on the wall clock or the time of day: pin the clock or build times from a fixed instant. [SOURCE docs/HOMEPAGE_RELEASE_AND_ROLLBACK_2026-09-10.md:61] [SOURCE docs/BETA_BLOCKERS_RELEASE_2026-09-26.md:29]

**2.23** Direct API calls in tests send the same-origin headers production requires, so they exercise the real origin check. [SOURCE docs/MARKETPLACE_PRODUCTION_RELEASE_2026-09-24.md:52]

### Resource discipline

**2.24** On a host with limited memory, run one heavy job at a time: a build, a typecheck, a Playwright run or a Lighthouse run. Stop servers that are no longer needed before starting the next one. [SOURCE docs/FULL_AUDIT_2026-09-24.md:98] [SOURCE docs/BETA_READINESS_AUDIT_2026-09-26.md:469]

**2.25** Give each server its own port and stop it afterwards. When projects share a machine, give Playwright its own browser cache with `PLAYWRIGHT_BROWSERS_PATH`: one fixed folder for each Playwright version, outside the system temporary folder and outside every worktree, that every task reuses. Agents MUST NOT download browsers into a folder made for one task. [SOURCE docs/AUDIT_RELEASE_A2_2026-09-25.md:74] [SOURCE docs/BROWSER_E2E.md:80] The browser-guide source is historical (9439fd6); its temporary-folder cache example is superseded by this rule. Current commands are in [Browser end-to-end coverage](../BROWSER_E2E.md#library-review-and-rollback). [PROPOSED]

**2.28** A task keeps its scratch files inside its own worktree. At the start of a task, agents MUST create the git-ignored `.artifacts/tmp/` in the task worktree and set the temporary-folder variable to its absolute path (`TMPDIR`; `TEMP` and `TMP` on Windows), exported to commands they run. Scratch files that the task makes and does not commit MUST stay under `.artifacts/`: the data folder and the log of a temporary PostgreSQL server, Playwright output and traces, browser profiles, logs, patches and raw captures (§2.19). Agents MUST NOT put them in the system temporary folder, where they stay after the worktree is removed. Exception: full Chromium makes a Unix socket under the temporary folder, and a socket path has a limit of about 107 bytes. For `npm run test:lighthouse`, `npm run test:app-reveal`, and a Playwright run of the native browser zoom specs in `e2e/today-navigation.spec.ts` and `e2e/short-screen.spec.ts`, set the temporary-folder variable to the system temporary folder. These programs remove the folders that they make. Keep reports, traces and the Playwright transform cache under `.artifacts/` even for these commands; see [Browser end-to-end coverage](../BROWSER_E2E.md#temporary-folders-for-full-chromium). Reusable browser downloads follow §2.25. A temporary PostgreSQL server MUST be stopped before the report (§2.25). Before a worktree is removed, evidence that a pull request or a record still needs MUST leave it: sanitized evidence as §2.19 allows, and private evidence to a private folder outside the system temporary folder. [PROPOSED]

**2.26** UI implementation, review and audit MUST record three passes in addition to the size matrix in JITM-07 §5:
- **States:** validation; empty; filtered-empty; loading; error and recovery; offline; not-found; signed-in versus signed-out. Exercise applicable states with synthetic fixtures, checking JITM-08 §2.24, §2.32, §2.37 and §2.39–§2.44; mark an inapplicable state with a reason instead of silently omitting it. Failed saves keep entries, a detail pane is intentional, and recovery offers a useful next step.
- **Touch:** verify hover capability gating and shortcut/instruction visibility (JITM-06 §2.36), the phone input floor (JITM-10 §2.24), and sheet initial focus/keyboard visibility (JITM-08 §2.12), including the documented Quick Add exception. Keep keyboard focus, real-device evidence and emulation separate.
- **Orientation:** match document title and H1, reach main through the skip link, and focus the new H1 after route navigation (JITM-10 §2.9, §2.22–§2.23).

Record route, interactions, assertions and screenshot evidence for each applicable pass, or a concrete NOT RUN/BLOCKED reason (§2.1). A successful happy path or no-overflow scan alone is insufficient. [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:33] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:32] [PROPOSED] [SOURCE docs/design/UX_AUDIT_2026-11-08.md:73]

## 3. Canonical implementations

- Commands (`package.json`): `check`, `validate:static`, `typecheck`, `test`, `test:isolated`, `build`, `test:e2e`, `test:a11y`, `test:lighthouse`, `db:rehearse-migration`, `db:verify-release`, `db:rehearse-restore`, `worker:qualify`, `security:audit`.
- `playwright.config.ts`: projects `desktop-chromium` and `mobile-chromium` (Pixel 7), one worker, `PLAYWRIGHT_CAPTURE`, `PLAYWRIGHT_WEB_SERVER_COMMAND`.
- `vitest.config.ts`: serial test files and `.env` loading.
- `.lighthouserc.cjs`: the public URLs, runs and throttling; the budgets belong to JITM-10.
- `.github/workflows/ci.yml`: the `validate` job's order and environment, which the local run copies.
- `scripts/test-isolated-database.mjs` and `scripts/production-smoke.mjs`.
- `docs/BROWSER_E2E.md` (gated suites and flags), `docs/LOCAL_TESTING.md`, `docs/MANUAL_DEVICE_QUALIFICATION.md`.
- Model records: the verification sections of `docs/AUDIT_RELEASE_A2_2026-09-25.md` and `docs/INVITE_PAGE_RELEASE_2026-09-27.md`.

## 4. Do / Don't

- **Do** write "VERIFIED-RUNTIME: `npm run typecheck` PASS on 1da264f", not "types are fine".
- **Do** rerun a failing spec alone on the baseline build before blaming the change.
- **Do** say "NOT RUN: Lighthouse; no public page changed" when a check is skipped on purpose.
- **Do** capture `/jumps` at the JITM-07 §5 widths in light and dark, next to the export's Today screen.
- **Don't** raise a Playwright timeout until a flaky selector passes.
- **Don't** count a spec that skipped on the phone project as covered.
- **Don't** reuse a screenshot from before the last commit as evidence.
- **Don't** run a build, a browser suite and Lighthouse at the same time on a small machine.

## 5. Verification

- Evidence includes JITM-07 §5 matrix rows and all applicable §2.26 states, touch and orientation assertions, with explicit omitted rows/states and real-device limits.

- The report or pull request labels every check with §2.1 and ends with a NOT RUN list.
- The commands run match the tiers in §2.9–§2.11 for the files the diff touches.
- Every failure named in the report is classified as in §2.14, with the baseline commit named.
- UI work includes the screenshots §2.18 requires, with the differences noted.
- `git diff` shows no real personal data in fixtures.

## 6. Open decisions and known deviations

### Design audit 2026-11-08

The size/state/touch evidence gap is not closed by this amendment. UXR-01 job_471c4c2d6330 owns the final recheck. The checks UXD-01 (staff), UXD-02 (server replies and writes), UXD-03 (modes, session and touch) and UXD-04 (throttled phone) ran in November 2026, as job_6e19f0701510, job_5d4647713488, job_66e7dd7bdd54 and job_d3ed25c1a517; each open finding and its owner is in JITM-10 §6 and the [drift baseline](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-checks-uxd-01-to-uxd-04-2026-11-09). Their NOT RUN items stay open: real devices and assistive technology (JITM-10 §2.19), production app traces, INP, and providers that need credentials. Automation candidates are proposals in the dated record; none is claimed built.

Open or partially resolved finding IDs and owners (details and landed evidence: [DRIFT_BASELINE](../standards-audit-2026-09-28/DRIFT_BASELINE.md#design-audit-2026-11-08)):

- V-01, V-02, V-04 — UXC-01 (job_1d216b599b31).
- V-03, V-09 — UXC-02 (job_1412bc339852).
- V-05 — built (PR #220).
- V-06 — UXC-04 (job_7d38cfe7c13b).
- V-07 — UXB-01 (job_fe7761baec35).
- V-08 — UXA-06 (job_e5a211855a70).
- E-18 — UXA-16 (job_30ad2b5af772).
- E-20 — UXB-02 (job_56ed53bc1495).
- E-17, A-20 — UXB-03 (job_a2a12aba8e5a).
- P-02 — UXA-03 (job_44db7c9b8cd7).

- **Hosted CI runs again** since the repository became public on 2026-10-13. Actions had been blocked by billing for most of the time since 2026-09-27; it ran from about 2026-10-01 to 2026-10-05 (D13, D122). The `validate` job's cap is now 100 minutes (`.github/workflows/ci.yml:18-20`); its first full run after the restoration, on #154, took 73 minutes.
- **Open for Kevin, D122's details:** may a pull request merge when its only red checks fail the same way on `main`, a failure of `main` itself? Should a docs-only pull request wait for CI's full run, about 73 minutes? Does tier 1 (§2.9) still run locally before every pull request, now that CI runs it too?
- **Screenshot policy.** Kevin confirmed §2.19 (D25). `docs/MANUAL_DEVICE_QUALIFICATION.md:5` still carries an older no-image instruction and needs a banner.
- **Release baseline.** D5 names an `origin/main` baseline. A release candidate is `origin/main` itself, so §2.14 compares a release with the previous production commit instead; pull requests still compare with `origin/main`.
- **Pre-release lists differ.** `npm run check`, `CONTRIBUTING.md:17-24`, `docs/LOCAL_TESTING.md:22-37` and `ci.yml` each list different checks. §2.9–§2.12 now govern.
- **No tracked authenticated production smoke.** `npm run smoke:staging` can target only the retired test site (`docs/FREE_TESTING.md:27`). The release smoke lives in untracked scripts (JITM-14 §6).
- **Known pre-existing failures, as last recorded:**
  - `journey-connections.spec.ts:310`, order-dependent (`docs/BETA_READINESS_AUDIT_2026-09-26.md:339`);
  - `admin-workflow-regressions.spec.ts:92`, timing-dependent (`:340`);
  - `staff-permissions.spec.ts:64` under CI's MFA-off group (`:341`);
  - the `staff-access` bootstrap tests on a shared database (§2.16);
  - `mega-mix-pipelines` phone screenshot timeout (`docs/APPEARANCE_INVITATIONS_RELEASE_2026-09-27.md:38`).
- The hosted load-fixture suite exits at start on the local build host, for environmental reasons (`docs/BETA_READINESS_AUDIT_2026-09-26.md:347`).

## 7. Changelog

- 1.0.0 — 2026-09-28 — Initial version.
- 1.0.1 — 2026-09-28 — Base 61d4df4. §2.19 confirmed, with the check before committing evidence (D25); §6 updated for D13.
- 2.0.0 — 2026-10-12 — Base 4e78545. §2.14 changes meaning: a fifth class, intermittent (both fails and passes when rerun alone on the same build), told apart from an order-dependent failure by two reruns alone on each build, then run alone five times on each build; one that fails more often on the candidate counts as new and blocks, since nothing new may fail. This addition is D101, tagged [PROPOSED] until Kevin confirms it; steps 1–5 and the D5 gate are unchanged.
- 2.0.1 — 2026-10-13 — Base 4d5c307. §2.14's intermittent class is Kevin's (D101). §6 asks how a failure seen only in batch counts (#151's docking race).
- 3.0.0 — 2026-10-14 — Base 6630e49. §2.12 changes meaning: hosted CI is the merge gate again, and local runs cover what CI doesn't or stand in when Actions is down (D122). §2.14 changes meaning: a failure seen only in batch is run in its batch several more times on each build, five as proposed, and counts as new when it fails more often on the candidate (D123). §2.12 keeps a release's tier 3 local (D5). §2.6 adds hosted CI as an evidence class, and §2.14's step 5 points to the batch rule; the batch comparison counts only the reruns (D124). §6: Actions runs again, the batch question is answered, and three details of D122 are questions for Kevin.

- 3.1.0 — 2026-11-09 — Base ef7a02c7b86d29d9c3ed5cab4928758166e24740. Add §2.26 states/touch/orientation evidence; §2.18 points to the full JITM-07 §5 matrix instead of an export-only shortcut.
- 3.2.0 — 2026-11-20 — Base a7b8316. New §2.27: app-route speed is measured as the content reveal and blocking time from navigation start, with `npm run test:app-reveal` (UXD-04's gaps). §6: the UXD checks are done and their open findings have owners. Recorded in `docs/UXD_FOLLOWUP_STANDARDS_DECISION_2026-11-20.md`.
- 4.0.0 — 2026-12-05 — Base 134edf7d0302c0194b915a3e12b556fbad22f055. Add §2.28 for task scratch under the worktree's `.artifacts/`, temporary-folder variables, server shutdown and evidence preservation; change §2.25 to require one reusable browser cache per Playwright version outside temporary folders and worktrees, replacing the historical temporary-folder example. This changes the existing rule's meaning and requires a major version under JITM-17 §2.3. §2.28 includes a named full-Chromium socket-path exception for Lighthouse, app-reveal and native browser zoom; reports and transform caches stay in the worktree.
- 4.1.0 — 2026-12-17 — Add proposed §2.29 beside §2.21: explicit disposable database addresses for verification, early write-command refusal, worktree-anchored dotenv precedence, and isolated negative probes after an unset-address seed wrote partial synthetic rows to a shared local database on 2026-12-03.
