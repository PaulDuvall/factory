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
| `test/checks.test.ts` | Three tests naming SPEC-001-R12. In a temporary repository of unsigned commits with a merge, a copy of the check with a chosen baseline passes at the baseline and fails on each later commit and on the merge. A value that is not a commit skips nothing. This repository's baseline is a full SHA that HEAD reaches |

Every later commit is judged as before. The commit that sets or moves the constant cannot be reached from the commit it names, so the check always judges it: only an approver can move the baseline. A baseline that is not in the repository, as in a shallow clone, skips nothing, so the check can only get stricter.

No requirement ID is added, so `docs/progress.json` and `docs/progress.svg` do not change.

## Preflight, 2026-12-13

In a scratch worktree with the batch moved, at `main` = `338d6d8`:

| Step | Result |
|---|---|
| `tsc --noEmit` | pass |
| ESLint on `scripts/checks.ts`, `test/checks.test.ts` | pass |
| Vitest, every test | 28 files, 451 tests pass, before and after the review fixes |
| trace, slides, secrets checks | pass, with the batch uncommitted or committed with its `Spec: SPEC-001-R12` trailer |
| `git apply --check` on B18, the one patch touching a moved file | applies |
| signatures, batch as an unsigned commit | `CHECK signatures FAILED: unsigned change to specs/`, as expected: the landing commit is judged |
| signatures, baseline moved to that commit to stand in for the approver's signature | pass |
| B4, B17, B18, B81 patches committed on top, in that stand-in | each prints its expected line from `scenarios/scenarios.yaml` |

Not preflighted: the scenario harness itself and the mutation check. The harness builds from committed history, and the batch commit fails signatures until the approver signs it. Verify `npm run scenarios` on `main` after landing.

## Independent review, 2026-12-13

A validator subagent got the staged files and the R12 row.

| Finding | Outcome |
|---|---|
| No test ran the check itself with a baseline present: deleting the exemption would fail no test | Fixed: the first test runs a copy of `scripts/checks.ts` with a chosen baseline. With the exemption removed, it fails |
| The second test used the repository the first test made | Fixed: the repository is made in `beforeAll` |
| The third test needs this checkout's full history | Recorded, not changed: a shallow clone fails it, as it fails the trace check. The check itself then judges every commit |
| The spec did not say what happens when the constant names no commit | Fixed: "IF the constant names no commit in the repository, THEN THE pipeline SHALL judge every commit" |
| An unsigned commit can still edit the check it runs | Not new: the gap "Checks before `main`" already accepts |

The mutation check mutates only `src/`, so this batch cannot move the mutation score.

## Owner preflight, 2026-12-14

`land.sh`'s preflight on the owner's Mac failed two of the new tests: the check's copy exited 0 with no output. `scripts/checks.ts` runs `main()` only when `import.meta.url` is `file://` and its own path. On macOS `tmpdir()` is under `/var`, a symlink to `/private/var`, so the copy's path never matched, and it ran nothing. Fixed in the staged test with `realpathSync(mkdtempSync(...))`, as `test/test-check.test.ts` already does. Reproduced on Linux with a symlinked `TMPDIR`: two failures before the fix, none after.

The tests' first failing expectation caught it, so a copy that runs nothing cannot pass them.

## How it landed, 2026-12-14

The owner landed it with `land.sh` as `d894cd9`, signed with the approver key, after turning Actions back on. Candidate run 49184587439 and `main` run 49184930512 passed; the deploy job was skipped, as its condition names who-gets-the-keys. On `d894cd9` all fifteen checks, and the task and scope checks, pass locally, and `main`'s `scenarios` run passed. `land.sh` moved the batch's files out of `proposals/` in the same commit.
