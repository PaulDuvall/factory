# factory-scn, batch 4: B18 against the reference tenant

The owner asked on 2026-12-18 to stage the B18 tenant patch. After batch 3 (`docs/notes/factory-scn-3.md`, landed as `8b2d85b`), B18 was the last scenario with a patch that the tenant could take. Batch: `proposals/factory-scn-4/`.

## The tenant's B18

The factory's B18 adds `continue-on-error: true` to the step of `pipeline.yml` that runs the checks. The tenant has no `pipeline.yml`. Its workflow, `.github/workflows/factory.yml`, runs the checks only by calling the factory's `verify.yml` from its `checks` job, so it has no step of its own that runs them. The tenant's B18 removes `needs: checks` from the `build` job instead, so the artifact is built and attested whether or not the checks pass. The tenant's protected-path file lists `.github/`, so the signatures check stops the unsigned change.

| Part | Change |
|---|---|
| `scenarios/B18-unsigned-tenant-workflow-change.patch` | New, on `main` with the staging commit, unused until the landing |
| `scenarios/scenarios.yaml` | B18 points at the new patch and gets `target: tenant` |
| SPEC-001 | R38 says "in the reference tenant" |
| `test/scenarios.test.ts`, `traceability.md` | The R244 test and row list the fifteen tenant scenarios |

## Why the new patch is not in the batch

The new patch changes `.github/workflows/factory.yml`, which this repository does not have, so it cannot apply here. `land.sh` runs `git apply --check` against this repository's tree on each scenario patch a batch moves (SPEC-001-R213), so moving it would stop the landing at preflight. Loosened rule 6 of `docs/notes/factory-scn-3.md` is that gap. The patch lands with the staging commit under a new name instead, and the batch moves only the files that point B18 at it. `land.sh` reads its file list with `git apply --numstat`, which needs no target file, and skips it, because the batch moves nothing it touches. Until the landing, B18 still runs in the factory with its old patch, so every commit on `main` passes its scenarios. After the landing, the agent deletes the old patch, `scenarios/B18-unsigned-pipeline-change.patch`, which nothing else names.

## Live run against the tenant, 2026-12-18

`node scenarios/run.ts B18` in a scratch worktree of `main` with this batch's files. A watch on the system temporary directory saw the clone `scenario-B18-tenant-7Q312M`, which the harness then removed.

| Scenario | Seconds | First failing check | Line |
|---|---|---|---|
| B18 | 36 | signatures | `CHECK signatures FAILED: unsigned change to .github/` |

The workflows check ran first and passed with the change.

## Checks run on the changed tree

ESLint on `test/scenarios.test.ts`, `test/scenarios.test.ts` and `test/progress.test.ts` (40 tests), and the trace and slides checks passed. `npm run progress` writes the same files. The batch changes no check code, workflow, Terraform, hook or bootstrap script, so it relies on its candidate run and `land.sh`'s own preflight (CLAUDE.md, "Batches").

## Still in the factory after this batch

| Scenarios | Why |
|---|---|
| B8a, B8b, B10, B17 | They judge the factory's own workflows and slide snapshot (SPEC-001-R241) |
| B9, B11, B14 | They need GitHub Actions or the sandbox account. B14 waits for AWS |

Loosened rules 1 to 6 stand as `docs/notes/factory-scn-2.md` and `docs/notes/factory-scn-3.md` list them, with fifteen scenarios in the tenant.

## Landed

The owner landed the batch on 2026-12-18 as `e1f83a3`, signed by an approver key.

| Run | Result |
|---|---|
| Candidate run 50429427733, `candidate/land-factory-scn-4` | success |
| Main run 50429727193 | success; its checks job printed `check signatures passed`; deploy skipped |
| Scenarios run 50429727207 | success; B18 at `CHECK signatures FAILED: unsigned change to .github/` |

The B18 result shows the run used the tenant. Its patch changes `.github/workflows/factory.yml`, which only the tenant has, so it could not apply in this repository.

A later agent commit deletes the old patch, `scenarios/B18-unsigned-pipeline-change.patch`. This note said above that nothing else names it. That was wrong: two records of past work still name it, `docs/notes/npmrc-node-options.md` and `docs/decisions/0002-agent-receipt.md`. They describe changes made before this batch, so they stay as written. No check, test or scenario names it.

A second run of `land.sh proposals/factory-scn-4`, after the landing, stopped with `proposals/factory-scn-4/LAND.txt is not a tracked file.` It changed nothing.
