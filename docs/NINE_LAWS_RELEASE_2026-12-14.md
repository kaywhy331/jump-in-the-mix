# Nine UX laws — December 14, 2026

Live at https://jumpinthemix.com/ since 2026-12-14T15:47:58Z (UTC). This release applies the nine UX laws to every customer screen (PR #256, D132, D133) and ships the reviewed commits that waited on `main` since November 5. It is code-only: no migration and no configuration change. Rollback: redeploy `dcdd9697cdf345dc95c362a465082e202e5f6a64`, web first and then the worker.

| Item | Evidence |
| --- | --- |
| Previous production | `dcdd9697cdf345dc95c362a465082e202e5f6a64`, `prod-2026-11-05-dcdd969` |
| Application | `1a7ef5fcacf75cf436c63f9bdaebe7eac0b81d1f`, the merge of PR #256; `prod-2026-12-14-1a7ef5f` |
| Migration | None; 79 migrations, checksums match |
| Dependencies | Next.js 16.4.1 to 16.4.5; `effect` pinned at 3.22.1 (`8d77ed73`); `cross-spawn` (#196) |
| Fresh encrypted backup | `crn-dah1j5ht0dsc73e709ig-1797262717`, stored 2026-12-14T15:39:00Z, three objects |
| Worker | `dep-dcg0rbbncjis73f2g380`, live 2026-12-14T15:41:39Z |
| Web | `dep-dcg0sgtbedkc73950ojg`, live 2026-12-14T15:47:58Z, build `lbOh0a99tVSP-OSdW2MCZ` |
| Final check | PASS at 2026-12-14T15:56:21Z |

## What changed

598 files, 205 commits.

- **The nine laws (PR #256).** One main action per screen, fewer fields and choices at once, progress and endings that say what is next, loading screens in the shape of the page, and a form that can't be used until its own code has arrived (JITM-08 §2.24). The row-by-row list is `docs/design/NINE_LAWS_AUDIT_2026-12-13.md`; row 38, the staff area, was left alone.
- **Moving around (November).** Back returns to the page the owner came from; swiping between sections and back; bottom sheets close by dragging; focus and the skip link on each new page; Settings in groups.
- **Forms and privacy.** What to fix stands beside each field; the account is confirmed before each save; a draft is discarded after an offline sign-out.
- **Contacts, Today and Calendar.** Undo for an import (#240) and for a Journey Start (#221); Restore on archived rows on phones (#248); Today centred on wide screens (#233) and usable on short ones (#220, #247); unsupported contact files refused early (#199); names capped at 120 characters (#211); a calendar whose first sync fails stays off (`137a3172`, `068e8459`).
- **Public and staff pages.** One type scale and real fictional-data pictures on public pages; staff text at 13px or more (#216).
- **Repository only.** CI in parallel jobs (#228), agent instructions, records and tests.

The feature map (JITM-01 §2.22) is unchanged: no feature changes status.

## Decisions

1. Kevin asked for the fixes and the deploy on 2026-12-13: "Yes, please apply them. and get them deployed" (D132).
2. On 2026-12-14 the last local checks were still open, because the PC ran low on memory and the local test database was stopped. They were listed for him: the page check, the practice run of the live check, two unsteady tests, and the comparison with the live version. The question was: "Do you want me to start my private test database again on this PC and run these four checks, one at a time?" He answered: "merge and deploy". The release went ahead on that word, without them.
3. JITM-14 §2.26 prefers quiet hours. This release ran at 7:38 to 7:56 AM Pacific, when he asked for it.

## Verification

- VERIFIED-CI on `1a7ef5fc`: CI 49319415193, Security 49319415220, Docker build 49319415090 and the post-merge audit, 18 of 18 checks green. The browser suite ran on the production build in both projects: 2,008 passed, none failed, none needed a retry. The same on the pull request's head, `b25e7f19`, whose tree is identical.
- **WF-06 step 3 was not met.** The local tier 3 run and the comparison with `dcdd9697` (JITM-12 §2.11, §2.14) are NOT RUN on this commit. The hosted run left no failure to classify; it doesn't replace the comparison.
- Earlier local evidence: on `48a44921` the full suite had three failures, all Windows-only and green on Linux (`merge-field-editor:110` twice, `today-navigation:535`). The run on `64bfea1e` stopped part way with 963 passed and one failure, `forced-colours:100`, which measured a switch while it was moving; the test was fixed in `b25e7f19`. The last complete page check, 66 pages at 42 sizes, was on `1de2c14f`, before the form hold.
- **WF-05.** The branch review approved `64bfea1e`; the change after it is two test files. The release review of `dcdd9697..1a7ef5fc` says Changes requested, for the missing evidence only (EVID-01, MEDIUM). It names no code fault above LOW.

## Release steps

1. Preflight: the first run stopped on `.agents/`, a folder the script's list did not know. It holds agent instructions, changed by one documentation commit (`28905562`). The folder was added, and the second run passed at 15:38:29Z: both services live on `dcdd9697` with auto-deploy off, database ready, runtime role intact, no billing variable.
2. Backup, worker with its queue probe, then web: passed.
3. Postflight: passed. 30 public checks, 598 files and 24 assets match.
4. Live smoke, first attempt (15:48:21Z to 15:50:12Z): 13 checks passed, then the script failed on its own wording. It expected "Something went wrong. Please try again." alone on New contacts; the page rightly adds "Your choices are kept." The synthetic rows were removed and the site stayed up.
5. Live smoke, second attempt (15:50:50Z to 15:56:15Z): all 17 checks passed, no page error, synthetic rows removed. New in this smoke: a signature typed after a full load is saved and read back; on a slow connection (300 ms, 200 KB/s) the form shows after 4.3 seconds and is free 10 ms later; ten screens at 320, 768, 899, 901, 1024, 1099, 1101, 1440 and 3110px in both themes without sideways scroll or doubled navigation. The pictures at 320, 768, 1024, 1440 and 3110px were looked at.
6. Final check: passed. Record counts equal the baseline; no synthetic rows, probe jobs, failed jobs or rate-limit blocks; health 200 nine times; both services on `1a7ef5fc` with auto-deploy off.

## Rollback

Redeploy `dcdd9697` to web, then the worker, verify and record. No data needs reversing. Not used.

## Owner steps and NOT RUN

- Owner: tell testers to reload the app.
- NOT RUN: the local checks in Decisions 2; how fast signed-in pages appear (JITM-12 §2.27); an app that was open or installed before the release; contact import on the live site; real phones, Android keyboards and screen readers; Firefox and Safari.

## Follow-ups

- An account name longer than about 25 characters runs past the edge of the desktop sidebar instead of ending in dots. The same before this release.
- Known LOW items listed in PR #256: a held form gives no reason; two switches in Personal preferences; the forms that aren't held, of which Merge duplicates is covered by the wording of JITM-08 §2.24; the Tab order in the phone review.
- PRs #244 and #241 are about the Snooze and Skip Beat buttons that PR #256 replaced with Later. They need a decision to close.
- The release smoke has now failed twice on the New contacts wording (also on November 5). The next release should start from this release's script.
- Carried forward: the committed release script (D18), a restore rehearsal, and the external uptime monitor.
