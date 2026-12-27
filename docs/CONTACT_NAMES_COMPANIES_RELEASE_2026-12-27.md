# Contact names and companies — December 27, 2026

[Jump in the Mix](https://jumpinthemix.com/) went live at 20:32:55 UTC. Contacts show the person first and their company second, including when sorted by company. This code-only release uses the existing company field. To roll back, deploy `3fa02b1` to web and then the worker.

| Release detail | Result in UTC |
| --- | --- |
| Previous version | `3fa02b1` at `prod-2026-12-26-3fa02b1` |
| Application | [PR 281](https://github.com/kaywhy331/jump-in-the-mix/pull/281) merged at `59dc65e`, tagged `prod-2026-12-27-59dc65e` |
| Migrations and dependencies | Unchanged. No migration job required. |
| Worker | `dep-dcon8b7b9u1s73ffd7cg` live at 20:26:38 |
| Web | `dep-dcona5cipgvc7382ta3g` live at 20:32:55, build `BHkvWFLqnS6ms5Y3BVZrm` |
| Final check | 20:37:05 |

## Changes

- `54b53a6` shows companies alongside personal names in Contacts, Today, Journey, Calendar, Mixes, Quick Add and the demo. Company search helps distinguish people with the same name.
- `2167fdd` keeps the Back button and heading in view when switching onboarding modes.
- `04bf29d` checks recipient searches for name, company, email and phone. Short input still skips the normalized phone search.
- `f6aa16d` pairs the name fields on phones. Company, phone and email keep their own rows, with space for Save.

## Decisions

1. Kevin approved the contact-only release. The separate Journey, phone and calendar work in draft #280 stays out of this deployment. Its two migrations require separate review.
2. Keep the person first regardless of sort order. Omit a blank company or one that repeats the display name. Preserve company-only names.
3. Use company labels for finding people. Keep the sender's business separate in personalized messages.

## Verification

- **VERIFIED-CODE** — Both merge parents matched the previous live commit and the approved head `f6aa16d`. The merged tree matched the tested branch exactly. Checks covered 68 changed files and 80 unchanged migrations.
- **HOSTED-CI** — All 17 checks passed on the approved head, including [CI](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52161848190), [Security](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52161848307) and [Docker](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52161848205).
- **VERIFIED-RUNTIME** — Local production builds ran on separate loopback ports with disposable databases. The previous release passed 30 common browser checks plus four isolated checks. The approved branch passed 134 focused tests and 240 Chromium checks, with 12 skipped. The clean merge passed static validation, typecheck, build, 134 focused tests and 93 browser checks, with 3 skipped.
- **VERIFIED-RUNTIME** — Candidate-only onboarding scrolling and a partly covered Add another email control were fixed and retested on desktop and phone. An outdated three-field search assertion was replaced with checks for all four fields. Missing demo data and a conflicting synthetic date type were local fixture issues. Seeding a fresh database before testing resolved the comparison. No remaining candidate-only failures.

## Production verification

**VERIFIED-RUNTIME** — All times are UTC.

1. The direct workstation login lacked Render access. The existing SSH relay verified the live revision and ran the release checks. No credentials were copied. Both services were live at `3fa02b1` with automatic deployments off. Nine health checks passed. The restricted database role, clear recovery state, 80 migration checksums, three constraints and 19 table counts were verified.
2. The encrypted backup completed at 20:24:42. Its three objects had checksums and the source matched production.
3. Waited for the previous worker to report stopped. The old November heartbeat identified in the previous release stayed untouched. The new worker was the only active worker. The scoped queue probe completed and was removed at 20:28:54. All 19 counts matched.
4. Render completed its web pre-deploy checks and switched traffic to `59dc65e`. The first server check reached the outgoing `3fa02b1` instance and stopped at the identity check. After the shell reported the new revision, the full postflight passed. All 68 files and 147 public assets matched. All 18 public checks passed using the release copy of the smoke script with the current Welcome back login title.
5. On the public demo, Jordan Lee appeared above Cedar Lane Properties at 320, 390, 768 and 1366 pixels. The name used 16px semibold and the company used 14px regular. The profile matched the selected person, and the pages fit the screen. All 20 desktop and mobile demo checks passed.
6. All 30 signed-in checks passed in the synthetic workspace, including light and dark layouts. The temporary owner and its data were removed.
7. All 19 table counts matched. No temporary records, probe jobs, new failed jobs, rate-limit blocks or recovery hold remained. Nine final health requests returned 200. Both services ran `59dc65e` with automatic deployments off.

## Rollback

Deploy `prod-2026-12-26-3fa02b1` to web first, then the worker. Recheck health, counts and signed-in workflows. Existing company data stays in the database. The previous screens lack the expanded company labels and search.

## Owner steps

Reload open tabs and ask testers to refresh. In [the demo](https://jumpinthemix.com/demo), open Contacts and select Jordan Lee.

**NOT RUN** — Physical devices, actual external messages, microphone capture and real customer accounts. Local runs focused on affected workflows. The full CI suite ran on the identical PR tree.

## Follow-ups

- Keep draft [#280](https://github.com/kaywhy331/jump-in-the-mix/pull/280) separate until the migration review is complete. Contact search was already shipped in the feature map. This release expands the searchable fields without changing that status.
- Align the scheduled login title check with the current page. Keep the restore rehearsal, independent uptime monitoring and delivery checks on the operations list.
- Retain Linux shutdown coverage, track the Windows signal test separately and account for the historical worker heartbeat before enabling automated releases.
- Recheck the earlier [heading and touch target findings](NINE_LAWS_RELEASE_2026-12-14.md#follow-ups) beyond this release. The [earlier demo proposal](https://github.com/kaywhy331/jump-in-the-mix/pull/272) remains separate.
