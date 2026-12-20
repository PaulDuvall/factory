# factory-scn, batch 6: every scenario patch is checked when the pin or scenarios.yaml moves

The owner asked on 2026-12-20 to close the gap that `docs/notes/factory-scn-5.md` left open under "Still open". `land.sh`'s preflight checked only the scenario patches a batch moves, that touch a file it moves, or that git cannot read. `scenarios/run.ts` holds the reference tenant's pin and `scenarios/scenarios.yaml` each scenario's patch and target, so a batch that moved either could break a patch it did not touch. The scenarios run on `main` then found it, after landing. Batch: `proposals/factory-scn-6/`.

## What it changes

| Part | Change |
|---|---|
| `scripts/bootstrap/land.sh` | WHEN a batch moves `scenarios/run.ts` or `scenarios/scenarios.yaml`, compared without regard to letter case as its other destination checks are, the preflight runs `node scenarios/run.ts --apply-check` on every `scenarios/*.patch`. Otherwise it selects the same patches as before |
| SPEC-001-R213 | Says so |
| `test/land-presign.test.ts` | One test, four cases: moving `scenarios/run.ts`, `scenarios/scenarios.yaml` or `Scenarios/Run.ts` checks S2, a patch that touches only an unmoved file, as well as S1; moving `scenarios/other.ts` checks only S1 |

## Evidence, 2026-12-20

In a scratch worktree of `main` at `2e9fe8c` with the batch's files at their paths.

| Command | Result |
|---|---|
| `node scenarios/run.ts --apply-check` on each of the 19 patches in `scenarios/` | all exit 0, in 9 s in all: the cost a batch that moves either file now adds |
| The new test with `check="$every"` put back to `check=0` | the three trigger cases fail |
| The same with the match made case-sensitive | the `Scenarios/Run.ts` case fails |
| The same with the pattern widened to `scenarios/*` | the `scenarios/other.ts` case fails |

## Checks run on the changed tree

`bash -n` on `land.sh`, `tsc --noEmit`, ESLint on `test/land-presign.test.ts`, every Vitest test (32 files, 512 tests), and the trace, slides and secrets checks passed. On the Mac stand-in, a Homebrew-style `node@24` under `/opt/homebrew/opt/`, a `seq` that prints `1` and `0` for `seq 0` and a symlinked `TMPDIR`, the four test files that run `land.sh` or the harness passed: 71 tests.

## Review

A subagent reviewed the diff against SPEC-001-R213 and R244, given the files and the spec rows. It found no defect, and no way to change the pin or a scenario's patch or target without moving one of the two files: `REFERENCE_TENANT` is only in `run.ts`, which imports only Node.js's own modules, and each scenario's `patch` and `target` are only in `scenarios.yaml`.

| Finding | Done |
|---|---|
| The test did not pin the negative case: a pattern widened to `scenarios/*` would pass it | Fixed: a case that moves `scenarios/other.ts` and expects only S1 |
| The match was case-sensitive, so on a Mac's file system a move to `Scenarios/Run.ts` replaces `run.ts` without the trigger | Fixed: compared through `land.sh`'s `lowercase`, as its approvers.txt warning is, with a test case |
| A spelling such as `scenarios//run.ts` might slip past the exact match | No change: `plain_path` already refuses an empty, `.` or `..` segment |
| A scenario whose `patch` lies outside `scenarios/*.patch`, or names a missing file, is never checked, even with the trigger | Not fixed: so before this batch. Every patch in `scenarios.yaml` today is a `scenarios/*.patch` file |
| With the trigger, each tenant patch clones the tenant, so the preflight needs the network and takes longer | Accepted: 9 s for the 19 patches today |
| The edit to SPEC-001-R213 needs an approver's signature | As intended: the owner signs the landing |

## Landed

The owner landed the batch on 2026-12-20 as `bc0b8ad`, signed by an approver key. Each moved file at `bc0b8ad` is the same blob as its staged copy at `1586e03`, and `land.sh` kept mode `100755`.

| Run | Result |
|---|---|
| Candidate run 50637330052, `candidate/land-factory-scn-6` | success |
| Main run 50637653236 | success; its checks job printed `check signatures passed`; deploy skipped |
| Scenarios run 50637653216 | success |

The landing ran the earlier `land.sh`, and moved neither trigger file, so its preflight checked no patch. The next landing, `sca-minimatch` as `6e46989`, moved `package.json` and `package-lock.json`, which the B6 and B13 tenant patches touch. Inferred from `land.sh`'s code, since its preflight output was not pasted: that preflight checked both patches in a clone of the tenant at its pin, the first landing to use the check of `docs/notes/factory-scn-5.md`, and both applied, as the landing went ahead.
