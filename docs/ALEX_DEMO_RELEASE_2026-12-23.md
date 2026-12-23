# Alex’s story and demo account — December 23, 2026

[Jump in the Mix](https://jumpinthemix.com/) went live at 16:52:19 UTC. The homepage now tells Alex’s story and links to a [demo account](https://jumpinthemix.com/demo) that shares the app’s dashboard. One migration expands the allowed demo situations. If rollback becomes necessary, restore the previous web build first and then the worker, keeping the expanded rules in place.

| Release detail | Result in UTC |
| --- | --- |
| Previous production | `1cd857d` at `prod-2026-12-14-1cd857d` |
| Application | [PR 271](https://github.com/kaywhy331/jump-in-the-mix/pull/271) merged at `27f9724`, tagged `prod-2026-12-23-27f9724` |
| Migration | `20261214180000_allow_demo_situations`, job `job-dclvjk4s728c738d9eog` |
| Dependencies | Existing versions updated in PR 266. No new direct packages. |
| Worker | `dep-dclvlkhksfps7398o1u0` live at 16:47:38 |
| Web | `dep-dclvmkom7kps73eq0spg` live at 16:52:19, build `tbs6AqB2Q5AklM3995JK0` |
| Final check | 17:12:09 |

## Changes

- **Homepage and demo.** `27f9724` follows Alex through missed quotes and follow-ups, then shows how to review a draft. Visitors can try Today, Contacts and Mixes, personalize a draft and practice recording an outcome. See the [demo account implementation](DEMO_ACCOUNT_2026-12-22.md).
- **Public site and data.** `2370cb9` adds more situations, `617214a` checks that exact migration before and after it runs, and `9d6a308` opens and focuses linked FAQ answers.
- **App.** `c4e8c0d` revises call notes, `a430346` links duplicate replies to the existing contact, `a9ae948` keeps staff navigation and focus visible, `9f0a1ff` updates account flows and access checks, and `e92e0be` improves phone Contacts and History.
- **Operations.** `8632aa6` updates dependencies. `77f79e4` requires explicit database addresses for writes, `d19c328` scopes recovery cleanup to the fixture, and `910d8aa`, `7cc29e3` and `1bf9c81` update test and build tooling.

## Decisions

1. Share the app shell, queue, review sheets, contact profiles and Mix previews so future interface changes reach the demo. Leave account settings, external messaging and shared data writes out of the demo.
2. Use one quote follow-up Mix with personal details filled from fictional contacts. Keep edits and outcomes in memory for each tab. Reset or reload restores the initial state.
3. Keep all five previous choices valid and verify the 21 allowed choices on all three affected tables. Install the release’s pinned dependencies in the isolated migration job because the live lockfile was different.

## Verification

- **VERIFIED-RUNTIME.** Built both the production tag and the release on Windows. The previous version passed 38 browser cases and the release passed 50. Both skipped 13 and reproduced the same three failures involving clipboard behavior on two profiles and desktop zoom. All 12 new demo cases passed locally.
- **VERIFIED-CI.** The [merged workflow](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/51364846432) passed all 12 jobs, including six browser groups. Security, image build and post-merge audit passed.
- **VERIFIED-RUNTIME.** Compared the public source archive with all 2,537 Git paths. The Windows script exports matched the line endings specified by Git. Rehearsed migration 80 against a disposable PostgreSQL 16 database. The first fixture inherited privileges, so the application rejected its role. A fresh fixture with the required restricted role passed all three rule checks, backup access and count checks.
- **VERIFIED-RUNTIME.** Twelve of 14 live public browser cases passed. The story, drafts, outcomes, reset, separation between tabs and absence of account controls passed. Both profiles reproduced a late contact search overriding Exit demo. The selected Mix and the personalized preview were correct. Waiting for search to settle before exiting worked on both profiles. [PR 272](https://github.com/kaywhy331/jump-in-the-mix/pull/272) contains the regression test and forward fix. It is outside this tag.
- **VERIFIED-RUNTIME.** The repeat signed-in check passed 21 assertions and 90 screen-size cases. The wider review covered 47 routes with both mouse and touch profiles. All 94 visits returned 200. The extra checks reproduced missing main headings on three views and 36-pixel touch targets at wider tablet sizes, both documented in the previous release.

## Release sequence

1. The first workstation could not authenticate for the private checks. The workstation used for the preceding release completed them. A timed-out read-only check was repeated with streamed input. Both services ran the previous commit with auto-deploy off. All nine health requests returned 200. The database was ready with restricted roles, no recovery hold, 79 matching migration checksums and all three original rules validated.
2. Located the earlier private job scripts in a preserved project copy. Adapted the earlier isolated job to install the pinned dependencies and verify the three rules. After the rehearsal and refreshed checks, the encrypted backup reported all three objects stored at 16:41:13 UTC.
3. The isolated job applied migration 80, checked the runtime and backup roles, removed temporary files and confirmed unchanged counts. A separate read-only check matched all 80 migration checksums and 19 table counts.
4. The worker deployed first. The previous instance stopped, the scoped queue check produced no follow-ups, and the synthetic job was removed. The web build kept its cache. After cutover, 30 public checks passed, 195 changed files and 24 served assets matched, and one deleted file was absent.
5. The first signed-in check reported a contrast failure on Journey during the dark theme pass. It removed all synthetic records. After waiting for fonts and theme transitions to settle, the same threshold passed with the intended secondary text color. The test removed the synthetic owner and all related records after each run. At 17:12:09 UTC all 19 counts matched, no failed jobs, probe jobs or rate-limit blocks remained, all nine health requests returned 200, and both services ran the approved commit with auto-deploy off.
6. The first tag push used an invalid refspec and made no remote change. Pushing the annotated tag by its literal name succeeded. The remote tag resolves to `27f9724`.

## Rollback

Prefer a forward fix with this migration. If rollback is needed, check for records using the new situations before resuming an older worker. Redeploy `1cd857d` to web, then worker, repeat the live checks and record the rollback. Leave the widened constraints installed. No existing data was rewritten.

## Owner steps and checks not run

- Ask testers to reload open tabs. Review the demo contact search follow-up separately.
- Confirm the independent uptime monitor, test alert delivery and check provider failure emails. The scheduled public check alone cannot confirm delivery.
- **NOT RUN.** Physical devices, real communication handoffs, production restore and external alert delivery. The local release comparison focused on affected suites. Hosted automation ran the full browser groups.

## Follow-ups

- Keep the demo search change separate from the signed-in Contacts URL search. Track [PR 272](https://github.com/kaywhy331/jump-in-the-mix/pull/272).
- Carry forward the earlier [heading and touch target findings](NINE_LAWS_RELEASE_2026-12-14.md#follow-ups) and the restore rehearsal. Do not activate the build-only release workflow until its environment and operator rehearsal are complete.
