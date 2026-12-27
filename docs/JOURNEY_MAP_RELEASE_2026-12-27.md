# Journey map — December 27, 2026

[Jump in the Mix](https://jumpinthemix.com/journey) went live at 22:58:51 UTC. The new Journey map keeps the selected Mix in view while people explore its Beats and possible paths. This was a code-only release. To roll back, redeploy `59dc65e` to the web service and then the worker.

| Release detail | Result in UTC |
| --- | --- |
| Previous version | `59dc65e` at `prod-2026-12-27-59dc65e` |
| Application | [PR #283](https://github.com/kaywhy331/jump-in-the-mix/pull/283) merged at `6d7be4d`, tagged `prod-2026-12-27-6d7be4d` |
| Migrations and dependencies | Unchanged. No migration job needed. |
| Worker | `dep-dcopd64s728c739soao0` live at 22:53:15 |
| Web | `dep-dcopeuflk1mc73flr9fg` live at 22:58:51, build `dMOsxhlmt03rQR2iXnpxX` |
| Final check | 23:01:11 |

## Changes

- `5baaee7` gives each Mix one card. Branches describe the condition that leads to another Mix. Links point back to shared destinations and loops.
- The same commit shows people by Beat and previews paths by outcome, completion or elapsed time. Map and List preserve the selected Beat. Keyboard focus moves to the new details.

## Decisions

1. Keep details beside the outline on larger screens. Expand the selected card in place on a phone.
2. Keep previewing a path separate from recording an outcome in Today. Starting someone and editing a connection remain explicit actions.
3. Keep the workflow engine and saved rules unchanged. This release covers the overview. The existing flow editor remains available.

## Verification

- **VERIFIED-CODE** — The merge parents were `59dc65e` and `5baaee7`. The merged tree matched the tested head. Seven files changed. All 80 migrations, the dependency lockfile and the service configuration matched the previous release.
- **HOSTED-CI** — All 17 checks passed on the approved branch, including [CI](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52180362111), [Security](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52180362068) and [Docker](https://github.com/kaywhy331/jump-in-the-mix/actions/runs/52180362084).
- **VERIFIED-RUNTIME** — The clean merge passed static validation, typecheck, a production build and 138 focused tests. Both the branch and merge had 3,178 passing unit and integration tests on Windows. The previous version had 3,172. Each run skipped 70 and failed the same 72 tests across 18 files, including 53 Windows symlink permission errors. The local check command stopped at those failures. The separate production build passed.
- **VERIFIED-RUNTIME** — The previous build passed 51 browser checks with two skips and one interrupted accessibility check on New Mix. That check passed on rerun. The merge passed 52 with two skips. Both standalone accessibility runs passed three checks and skipped one. The branch fit 106 emulated layouts across both themes. Sample data covered branches, waiting periods, shared destinations, keyboard navigation and a return trip from Calendar.

## Production verification

**VERIFIED-RUNTIME** — All times are UTC.

1. Both services ran `59dc65e` with automatic deployments off. Nine health requests passed. The release checks verified database readiness, the restricted runtime role, clear recovery state, migration history, three constraints and 19 baseline counts.
2. The fresh encrypted backup finished at 22:51:52. The source matched production and all three objects had checksums.
3. The previous worker stopped. The only active worker ran `6d7be4d`. The historical heartbeat remained untouched. The scoped queue probe finished and was removed at 22:55:43. Baseline counts held.
4. Render completed the web service's pre-deploy checks. After cutover, all seven files and 147 public assets matched. All 18 public checks passed using the release copy of the smoke test with the current Welcome back title.
5. All 40 signed-in checks passed in a temporary workspace. Both themes showed inline Mix details on phones and adjacent details on desktop. Map and List retained the selected Beat. The smoke test removed the synthetic account and its data. All 20 public demo browser checks passed.
6. All 19 counts matched the baseline. No temporary records, probe jobs, failed jobs since release or rate-limit blocks remained. The final nine health responses were 200. Both services ran `6d7be4d` with automatic deployments off. The annotated production tag was pushed and verified against the remote.

## Rollback

Deploy `prod-2026-12-27-59dc65e` to web first, then the worker. Recheck service health, record counts and signed-in flows. The previous map uses the same Mixes and Beats. No data reversal is needed.

## Owner steps

Reload any open Journey tab. Select a Mix with branches and open a destination under **What happens next**. The preview leaves the contact in place. Ask testers with open tabs to refresh.

**NOT RUN** — Physical devices, external messages and real customer accounts. Local browser checks covered affected flows. The broader browser matrix ran in hosted CI.

## Follow-ups

- Keep the earlier [draft #280](https://github.com/kaywhy331/jump-in-the-mix/pull/280) separate pending migration review. Journey remains shipped in the feature map.
- Update the scheduled sign-in title check. Continue the restore rehearsal, independent uptime monitoring and alert delivery checks.
- Keep Linux shutdown coverage and track the Windows test differences separately. Account for the historical heartbeat before automating releases.
- Carry forward the [heading and touch target findings](NINE_LAWS_RELEASE_2026-12-14.md#follow-ups) and the separate [demo proposal](https://github.com/kaywhy331/jump-in-the-mix/pull/272).
