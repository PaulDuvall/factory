# signatures-baseline: the signatures check starts after 1f833bc

Owner decision, 2026-12-13: amend SPEC-001-R12 so the signatures check starts at a baseline commit, and stage the spec row, the code and its test as one batch.

## Why

Three commits on `main` changed protected paths while this repository's checks were off. No approver key signed them.

| Commit | What it changed | Signed by |
|---|---|---|
| `b12514b` | `specs/sca-exceptions.*`, `package-lock.json` | a plain `ssh-ed25519` key, not the approver key |
| `421f418` | `scripts/ci/requirements.*` (semgrep 1.189.0) | nothing: an agent commit |
| `1f833bc` | identity: `CLAUDE.md`, `.github/workflows/pipeline.yml`, `scripts/bootstrap/` | not the approver key |

Until this batch lands, `node scripts/checks.ts signatures` fails on `main` with `CHECK signatures FAILED: unsigned change to specs/`, at `b12514b`. So do the scenarios whose patches reach the signatures check: B17, B18 and B81 fail; B2 is inferred to fail, because the mutation check runs after signatures; B4 passes only because its expected line is the same.

## What changes

| File | Change |
|---|---|
| `specs/SPEC-001-delivery-pipeline.md` | R12: the check does not judge the commit that `SIGNATURES_BASELINE` names or any commit it reaches, when it is a commit in the repository. Names the owner decision |
| `scripts/checks.ts` | `SIGNATURES_BASELINE`, the full SHA of `1f833bc`; `belowBaseline()`; the check skips those commits |
| `test/checks.test.ts` | Three tests naming SPEC-001-R12: the skipped set in a temporary repository with a merge; an empty set for a value that is not a commit; this repository's baseline is a full SHA that HEAD reaches |

Every later commit is judged as before. The commit that sets or moves the constant cannot be reached from the commit it names, so the check always judges it: only an approver can move the baseline. A baseline that is not in the repository, as in a shallow clone, skips nothing, so the check can only get stricter.

No requirement ID is added, so `docs/progress.json` and `docs/progress.svg` do not change.

## Preflight, 2026-12-13

In a scratch worktree with the batch moved, at `main` = `338d6d8`:

| Step | Result |
|---|---|
| `tsc --noEmit` | pass |
| ESLint on `scripts/checks.ts`, `test/checks.test.ts` | pass |
| Vitest, every test | 28 files, 451 tests pass |
| trace, slides, secrets checks | pass |
| `git apply --check` on B18, the one patch touching a moved file | applies |
| signatures, batch as an unsigned commit | `CHECK signatures FAILED: unsigned change to specs/`, as expected: the landing commit is judged |
| signatures, baseline moved to that commit to stand in for the approver's signature | pass |
| B4, B17, B18, B81 patches committed on top, in that stand-in | each prints its expected line from `scenarios/scenarios.yaml` |

Not preflighted: the scenario harness itself and the mutation check. The harness builds from committed history, and the batch commit fails signatures until the approver signs it. Verify `npm run scenarios` on `main` after landing.

## Owner step

Land it with `scripts/bootstrap/land.sh proposals/signatures-baseline` once Actions is on. `docs/notes/autonomous-run-2026-12-13.md` gives the full order.
