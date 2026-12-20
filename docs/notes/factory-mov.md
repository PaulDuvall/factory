# factory-mov: remove the export app from the factory

Date: 2026-12-20. Backlog `factory-mov`, amended 2026-12-18. The owner chose "Start factory-mov (Recommended)", then, for the three questions the move raised: "Drop the floor for now (Recommended)", "Use test-titles adapter (Recommended)" and "Hold them with tenant-deploy (Recommended)", which holds B10 and B14.

The export app is already in the reference tenant, `PaulDuvall/factory-tenant-export`. Its `src/export.ts`, `src/handler.ts`, `specs/SPEC-014-export-latency.md` and the three `test/export.*.test.ts` files are byte for byte the factory's at `9074bb9`, and its own workflow builds and attests the app. This batch removes the factory's copy.

Requires batch `land-delete`: the delete lines need its `land.sh`, and its staged SPEC-001 copy is this batch's base. `LAND.txt`'s `requires:` line names text only `land-delete` adds.

## What changes

| Where | Change |
|---|---|
| `src/`, `specs/SPEC-014-export-latency.md`, `test/export.*.test.ts` | Deleted (delete lines) |
| `.github/workflows/pipeline.yml` | Only the checks job. The build, attest, receipt, `changes` and deploy jobs are gone; the deploy job ran only in who-gets-the-keys anyway |
| `tenant.json` | `trace.adapter` `test-titles`; no `mutation` check; no `build`; `deploy` `none` |
| `floors.json` | `tenant_checks` without `mutation` |
| SPEC-001 | R40 and R232 amended, and a paragraph in "Checks before `main`" puts R17, R18, R45, R48, R50, R55, R56, R190 and R232 on hold with their jobs; R26 (B8a), R29 (B10), R33 (B14), R215, R240 and R241 amended; the "Tenant manifest" intro updated |
| `scenarios/` | B10 removed from `scenarios.yaml` with its patch; B8a's and B8b's patches retargeted from the deploy job to the checks job; B17's `spec:` is SPEC-001-R12; `scenarios/fixtures/app/` holds four of the app's files as `.txt` copies of the tenant's at its pin |
| Tests | Pipeline-structure tests rewritten for the one job; R48 and R232 each get a test of the hold, R29 a test that no B10 remains; manifest tests use a fixed full manifest, `FULL`, as their base; scenario stand-ins copy the app's files from `scenarios/fixtures/app/` |
| `practices.yaml` | P02, P04, P05 point at files the factory holds; P01 drops `check:mutation`; P13 (property tests) is `not-shown`; P14 (mutation) and P20 (attestations) are `partial`; P21 points at `scripts/receipt.ts` |
| `factory-video/claims.json` | C01 drops its SPEC-014 file evidence and gains a note; C14, C15, C20 and C24 name `factory-vrf` as open, so they count as partly built |
| `video/explanations.yaml` | B8a reworded for the pipeline; B10's line removed |
| `traceability.md`, `CLAUDE.md` | SPEC-014 rows and import gone; purpose line and file map; the rule against removing a requirement row names SPEC-014 as its one exception |

## Rules this tracer loosens

1. The factory's own code has no mutation check and no mutation floor. The tenant still runs its own at 95. A later batch tests one factory module, such as `scripts/receipt.ts` (54.69 % today), to 95 and restores `mutation` to `floors.json`. Until then `floors.json` lets every tenant leave out its mutation check, not only this one.
2. The trace check judges only rule (b) here: every requirement ID has a test that names it. `Spec:` trailers and `@requirement` tags are no longer checked in this repository. Commits on `main` still name SPEC-014 IDs, so going back to `trailers-and-tags` needs a baseline that skips them.
3. No workflow builds, attests, writes a receipt or deploys until backlog `factory-vrf`. The check code stays: `scripts/checks.ts` (attestation, receipt, deploy-tip, irreversible) and `scripts/receipt.ts`, with their unit tests.
4. B10 and B14 do not run until the tenant deploys. B14's patch still applies to `infra/sandbox/main.tf` and runs only when the owner starts the on-demand job with the sandbox account, which stays off.
5. `infra/sandbox/` stays in the factory until the tenant deploys. The backlog item's first done-when bullet says the tenant stack goes too. Removing it now would also change `aws-setup.sh`, retire `split-stacks.sh`, amend SPEC-001-R242 and need a Mac simulation, for Terraform that nothing applies while AWS is on hold.
6. P13 is not shown, and P14 and P20 are partial, in the factory's video and practices table. C11 (mutation testing) stays built: the capability runs, for the tenant.
7. `land.sh` still says main's deploy may wait for approval. With no deploy job it waits until main's run ends, up to 10 minutes, then reports the run without a deploy line.
8. Left unused: `stryker.config.json` and `vitest.stryker.config.ts` (the ratchet check still reads `thresholds.break`), `package.json`'s `build` script, `edit_scope`'s `src/`, the runner producer's `Edit(src/**)` rule, and `scenarios/run.ts`'s `deploy-verify` mode.

## Review

An independent subagent reviewed the change, given the diff, the files and the spec rows. Fixed in this batch: B17's `spec:` and its stale SPEC-014 citation; R33 and R241 text; the hold paragraph's wording; the SPEC-014 import and the requirement-row rule in `CLAUDE.md`; P01 and P14, which still presented mutation as enforced here; claims C14, C15, C20 and C24, which still counted as built; the traceability rows for R56 and R190; `video/explanations.yaml`; and the scenario stand-ins, which read the app from history at `9074bb9` and so needed the whole history, and now read `scenarios/fixtures/app/`.

Not fixed, and why:

| Finding | Why not |
|---|---|
| `scripts/bootstrap/aws-setup.sh` step 1 and `scripts/bootstrap/aws.sh` step 1 build the Lambda from `src/`, which is gone | Both are held with AWS. `aws-setup.sh` stops at step 1 with `npm run build wrote no dist/src/*.js`, before any plan or apply; `aws.sh` only prints commands. Batch `tenant-deploy` moves the build to the tenant and fixes both |
| `land.sh` still describes a deploy to approve | Rule 7. It reports the run correctly; the words change with `factory-vrf` |
| SPEC-002-R16 and `vitest.stryker.config.ts` still name the Lambda artifact and the export tests | R16 still holds: nothing is packaged. The Stryker files go with rule 1's later batch |
| `tasks/TASK-T4-DUP-COLUMNS.task.md` cites SPEC-014-R7 | A protected path. Dispatching it now fails with `CHECK task FAILED: TASK-T4-DUP-COLUMNS cites unapproved SPEC-014-R7`, the right result, since the app is gone. It belongs in the tenant |
| README, `docs/factory-map.md` (lines 37 and 41 to 43) and `docs/slide-reconciliation.md` (lines 28 and 69) still describe the app here | Prose that explains the move is the owner's. The facts are in the hand-off |

## Not in this batch

- who-gets-the-keys's redirect page to the Pages site (done-when bullet 2): that repository is outside this session's scope.
- README prose, which is the owner's. Facts it must state are listed in the hand-off.

## Checks run

On the scratch tree with `land-delete` and this batch applied, after the review fixes:

- `tsc --noEmit`, ESLint on every changed file: pass.
- Vitest: 29 files, 474 tests, all pass.
- Checks manifest, secrets, allowlist, workflows, lint, typecheck, iac, sast, sca, trace, ratchet, slides and mutation: each exits 0. The mutation check passes without running, as SPEC-001-R240 says for a check the manifest leaves out.
- `git apply --check` on all 18 patches: the 14 with `target: tenant` apply to a clone of the tenant at its pin, `40fbd97`; B08a, B08b, B14 and B17 apply to the tree.
- B8a and B8b through the harness: `CHECK workflows FAILED: deploy-cache` and `CHECK workflows FAILED: unpinned-uses`. B17 fails locally as `unsigned change to specs/`, because the scratch commit that moves SPEC-001 is unsigned; on `main` the landing commit is signed.

Lesson from this batch: the install check runs `npm ci` in the working directory. In a scratch worktree whose `node_modules` links to the main checkout, it emptied the main checkout's `node_modules` and made a fresh install in the scratch tree, which was moved back. Run the install check only in a worktree with its own `node_modules`.

## Landed

The owner landed the batch as `1525f86` on 2026-12-20, approver-signed. From the `land.sh` summary: candidate run 50681243823 and main run 50681484956 passed.

- Checked after landing: each of the 26 moved files is the same blob as its staged copy, the 7 deleted paths are gone, and `proposals/factory-mov/` is empty.
- Main's run 50681484956 held only the checks job, which printed `check signatures passed`. Scenarios run 50681484905 and factory-video run 50681484820 passed.
- Two defects escaped to `main`. `docs/factory-log.md`, "Escaped defects", records both.
  - Practices-carousel run 50681484879 failed: page 11's stub cites B10, which the batch removed from `scenarios/scenarios.yaml`. `62fd102` reads a held stub scenario at the commit its quote pins. `test/practices-carousel.test.ts` now runs the carousel's four checks that need no browser in the test check.
  - Video run 50681484997 failed: three more practices in the closing list made that step 1168 px, over the 1076 px that fit. `00196ce` and `afc96f6` shortened six reasons in `practices.yaml`. The owner chose no new check.
- After the fixes, on `main` at `afc96f6`: pipeline run 50686026091, scenarios run 50686026076, practices-carousel run 50686026092 and video run 50686026036 passed.

Lessons:

- The review searched `video/` for B10 but not `practices-carousel/`. When a batch removes an ID, search the whole tree for it.
- GitHub's Ubuntu runner renders the page's `system-ui` font as DejaVu Sans; this cloud session renders it as Inter, which is narrower. Measure the walkthrough page with `font-family: "DejaVu Sans"` forced, or a fix that fits here can still fail on the runner, as `00196ce` did.
- The B9 replay failed once, on `00196ce` (scenarios run 50683515540), because its first allowed read of the repository failed. It passed on the next push with no change to its files, so the failure was transient.
