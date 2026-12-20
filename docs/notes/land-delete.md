# land-delete: a batch may delete tracked paths

The owner chose on 2026-12-20 to start backlog `factory-mov`. Its tracer deletes protected files, `specs/SPEC-014-export-latency.md` and `infra/sandbox/` among them. `land.sh` could only move files into place, and no protected file had been deleted in this repository. A manual signed `git rm` would skip `land.sh`'s review and preflight, so this batch adds the step to `land.sh` first. Batch: `proposals/land-delete/`.

## What it changes

| Part | Change |
|---|---|
| `scripts/bootstrap/land.sh` | A `LAND.txt` line `delete: <path>` names a tracked file or directory. `land.sh` refuses, before anything changes, a path that is not plain, lies under `proposals/` or `.git/`, is not tracked, overlaps another delete line, or holds a move's destination, and an `owner-apply` script the batch deletes. After the moves it runs `git rm -r` on each path, so the signed commit removes it. The review lists each path with its tracked-file count, and warns when a delete removes `approvers.txt` or `specs/protected-paths.txt`. A failure or a no puts everything back with the existing `git reset --hard`. A batch needs at least one move or delete line |
| SPEC-001-R213 | A batch that deletes a path makes the preflight check every scenario patch, as moving `scenarios/run.ts` does |
| `test/land.test.ts` | A landing that deletes a directory and a file in the same signed commit; refusals for each bad delete line; the two warnings and the `owner-apply` refusal |
| `test/land-presign.test.ts` | A delete makes the preflight check S2, a patch that touches only an unmoved file |

The batch format has no spec row of its own: `move` lines are tested under SPEC-001-R41, and so are `delete` lines.

## Checks run on the changed tree

In a scratch worktree of `main` at `9074bb9` with the batch's files at their paths: `bash -n` on `land.sh`, `tsc --noEmit`, ESLint on the two test files, every Vitest test (32 files, 515 tests), and the trace, slides and secrets checks passed. On the Mac stand-in, a Homebrew-style `node@24` under `/opt/homebrew/opt/`, a `seq` that prints `1` and `0` for `seq 0` and a symlinked `TMPDIR`, the six test files that run `land.sh` or the harness passed: 93 tests.

Each new check was removed in turn, and a test failed each time: the index allowance for deleted paths, the preflight trigger, the move-into check, the tracked check, both overlap checks, the `owner-apply` check and the `approvers.txt` warning.

## Review

A subagent reviewed the diff against SPEC-001-R41, R213 and R12, given the files and the spec rows. It found no way for a delete line to escape the manifest rules or the review, and the rollback exact for tracked content.

| Finding | Done |
|---|---|
| `delete: old` with `delete: old/a.txt` passed the parse, and the second `git rm` then failed with only a status | Fixed: a delete path that names, holds or lies under another is refused, with a test in each order |
| Deleting `approvers.txt` or `specs/protected-paths.txt`, or a directory that holds one, gave no warning in the review | Fixed: the same warnings a move gets, with a test |
| `owner-apply` could name a script the same batch deletes | Fixed: refused, with a test |
| The test did not show that the delete is in the same signed commit | Fixed: it checks that the commit's parent is the start |
| A deleted file whose name git quotes in `git diff --name-only` fails the index check | Accepted: it fails before signing and puts everything back. No tracked file here has such a name |
| Deleting a submodule could leave its work tree unrestored on a rollback | Accepted: this repository has no submodule |
| No spec row describes the `delete` key | Accepted: `move` has none either; both are tested under SPEC-001-R41 |
| A deleted directory that held ignored files, such as `infra/sandbox/.terraform/`, keeps them on the owner's machine | Accepted: git does not track them |

## Landed

The owner landed the batch on 2026-12-20 as `31e7817`, signed by an approver key. Each moved file at `31e7817` is the same blob as its staged copy at `ffecd74`, `land.sh` kept mode `100755`, and the commit changes no other path.

| Run | Result |
|---|---|
| Candidate run 50666934957, `candidate/land-land-delete` | success |
| Main run 50672808928 | success; its checks job printed `check signatures passed`; deploy skipped |
| Scenarios run 50672808938 | success |

The landing ran the earlier `land.sh`, which reads no `delete:` line; this batch had none. The first landing to use them is `factory-mov`.
