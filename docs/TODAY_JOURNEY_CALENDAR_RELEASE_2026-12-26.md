# Today, Journey and Calendar — December 26, 2026

[Jump in the Mix](https://jumpinthemix.com/) went live at 17:47:05 UTC. Owners can review follow-ups in Today, trace a contact’s progress in Journey and see appointments alongside grouped reminders in Calendar. This code-only update uses the existing database. To roll back, deploy `27f9724` to web and then the worker.

| Release detail | Result in UTC |
| --- | --- |
| Previous version | `27f9724` at `prod-2026-12-23-27f9724` |
| Application | [PR 275](https://github.com/kaywhy331/jump-in-the-mix/pull/275) merged at `3fa02b1`, tagged `prod-2026-12-26-3fa02b1` |
| Migrations and dependencies | No changes. No migration job required. |
| Worker | `dep-dcnvn17b9u1s73dd9kv0` live at 17:39:35 |
| Web | `dep-dcnvpboae00c73fvd3gg` live at 17:47:05, build `ZZC_B5HMa7KE9__2EIHBD` |
| Final check | 17:54:04 |

## Changes

- **Today.** `e6a0f29`, `750fa70` and `d924fbf` add inline outcomes, a simpler daily progress summary and accessible mobile confirmations.
- **Planning.** `79db7cf` and `0bcc032` connect Today with Journey and Calendar. Month, Week and Agenda keep the selected date. Week shows the time reserved for each appointment or block. See the [planning views](PLANNING_VIEWS_2026-12-23.md).
- **Workspace and demo.** `61f375e` aligns the Today queue and review with Contacts and Mixes. Imports ask for date order where needed. Mixes group start and audience settings in collapsible sections. Demo participants can switch between contacts without losing the draft in the current tab. `f017510` restores contact methods, review behavior and first-tap saves.
- **Staff and accessibility.** `194ec61`, `973f827` and `8e7a834` cover the revised controls, improve dark-theme contrast, open sections with missing required fields and keep the expanded settings and admission save buttons visible on laptops.

## Decisions

1. Keep one layout for real accounts and the demo. Wide-screen previews use the [shared pane edges](TODAY_PANE_ALIGNMENT_2026-12-24.md). Demo outcomes remain local to the tab.
2. Give booked time priority. Roll up pending follow-ups by date and load a page of reminders when the owner opens a count.
3. Preserve the December 25 fixes in the same pull request. On December 26 Kevin approved “merge #275 and deploy in My Workspace.” The release uses the merge commit and keeps automatic deploys off.

## Verification

- **VERIFIED-CI.** [All 12 jobs](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/51976051948) passed on the pull request, including all ten Linux worker tests. The Git tree of the merge matches the tested head `8e7a834`. [CI on the merge](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/51982101601), Docker, Security and the post-merge audit also passed.
- **VERIFIED-RUNTIME.** Used separate local production builds and ports on Windows. The previous tag passed 42 selected browser cases. The merge passed 56, including new contact and demo cases. The merge also passed 213 layout, import and Journey checks with 3 skips, 21 staff and voice checks with 2 skips and 3 accessibility checks with 1 skip. Static checks, typecheck and build passed.
- **VERIFIED-RUNTIME.** The focused unit and integration batch passed 81 with 1 skip and 1 Windows worker timeout. Both builds passed 9 of 10 standalone worker checks. Both timed out again in isolation waiting for the shutdown signal at `tests/worker-runtime.integration.test.ts:152`. The worker code and test did not change. Classified as an existing Windows test limitation after comparing both builds with Linux CI.

## Production verification

**VERIFIED-RUNTIME.** All checks below ran against production. Times are UTC.

1. Verified both live builds at `27f9724` with auto-deploy off. All nine health checks passed. Verified the restricted database role, no recovery hold, 80 migration checksums and three constraints. Recorded 19 table counts and hashes of 198 changed files.
2. Render stored the encrypted backup at 17:36:57. The three objects had checksums and matched the production database. The first local timestamp comparison converted UTC twice. Comparing the decoded UTC value confirmed backup freshness without creating a second backup.
3. The first worker check saw the previous deployment still running and stopped before queuing anything. Verified its explicit stopped state after shutdown. A separate heartbeat from November had no commit and had been silent for more than 16 days. The release check distinguished that historical row from active workers and left it untouched. Only the new worker was active, no other leases remained and the scoped no-op probe completed. Removed the probe and verified unchanged counts.
4. All 198 changed files matched the production build, with no deletions. All 147 served assets matched their build hashes. The local verifier initially joined ten paths with a double slash. Correcting that join fixed the requests. The original public smoke passed 17 of 18 checks. Both versions use “Welcome back” as the login title, while the script expected “Sign in”. A local copy with the current title passed all 18 checks. Redirects and nine health checks passed. All 20 live demo cases passed in desktop and phone browsers, including Today alignment, contact search, exit and story playback.
5. The first signed-in check reached Mixes and waited for the hidden phone heading. The rerun used the visible heading and search field. All 30 checks passed, including session settings, client address, signed errors, reflow across five views at 390 px and automated accessibility checks on Today in both themes. Inspected both Today screenshots. Removed the synthetic owner and related rows after each attempt.
6. All 19 counts matched. No synthetic data, probe jobs, new failed jobs, rate-limit blocks or recovery hold remained. Nine health requests returned 200. Render confirmed both services live at `3fa02b1` with automatic deployment off. Verified the remote annotated tag resolves to the same merge.

## Rollback

Deploy `prod-2026-12-23-27f9724` to web first, then the worker. Repeat health, signed-in and count checks. No database reversal is needed. The older interface lacks the revised views and ignores the new browser view preferences.

## Owner steps and follow-ups

- Reload open tabs to pick up the new build. Ask testers to do the same.
- **NOT RUN.** Physical phones and tablets, microphones, actual external messaging and customer accounts. Browser smoke used synthetic data. The local comparison focused on affected suites.
- Update the shared login title expectation before the next release. Keep the existing restore rehearsal, independent uptime monitor and delivery checks on the operations list. Keep the build-only release workflow inactive pending its operator rehearsal.
- Track the Windows signal test separately and keep Linux coverage. Reconcile the historical heartbeat with the automated worker check before enabling that workflow.
- Recheck the earlier [heading and touch target findings](NINE_LAWS_RELEASE_2026-12-14.md#follow-ups) beyond the scope of this release. The live demo exit checks passed on desktop and mobile. The [demo search and exit fix](https://github.com/kaywhy331/jump-in-the-mix/pull/272) remains a separate review. This release did not merge it.
