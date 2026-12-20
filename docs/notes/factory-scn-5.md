# factory-scn, batch 5: land.sh checks a tenant scenario's patch in the tenant

The owner asked on 2026-12-19 to fix loosened rule 6 of `docs/notes/factory-scn-3.md`: `land.sh` checked every scenario patch against this repository's tree, including the fourteen patches whose scenarios run only in the reference tenant. Batch: `proposals/factory-scn-5/`.

## What it changes

| Part | Change |
|---|---|
| `scenarios/run.ts` | New `applyCheck` and `node scenarios/run.ts --apply-check <patch>`: `git apply --check` in a clone of the tenant at the pin, as SPEC-001-R244 clones it, when a scenario with `target: tenant` names the patch, and in the current tree when no scenario names it or one without that target does. It prints one line for each place the patch does not apply and exits 1. The clone is removed in every case. The file now runs `main` only when the real path of the started file is its own, as `scripts/checks.ts` does, so a path with a space or a link cannot make it exit 0 without checking |
| `scripts/bootstrap/land.sh` | The preflight runs that command in place of `git apply --check` for each patch it selects. The step keeps its name, `git apply --check <patch>` |
| SPEC-001-R213 | Says where each patch is checked |
| `test/scenarios.test.ts` | Two tests with real git: each case of `applyCheck`, a failed clone included, and the command's exit status and output, started through a link in a directory whose name holds a space |
| `test/land-presign.test.ts` | The preflight calls the command for the patch it selects, and refuses when the command fails |
| `traceability.md` | R213 names `test/scenarios.test.ts` |

Which patches the preflight checks is unchanged: each patch the batch moves, that touches a file the batch moves, or that git cannot read. Only where it checks them changes. A tenant patch that touches a file of the same name here, such as B13 and `package-lock.json` in a `land.sh --lockfile` landing, is now checked in the tenant, where it runs.

## Evidence, 2026-12-19

In a scratch worktree of `main` at `3feaee8` with the batch's files at their paths.

| Command | Result |
|---|---|
| `git apply --check -- scenarios/B18-unsigned-tenant-workflow-change.patch`, the old check | exit 1: `.github/workflows/factory.yml: No such file or directory` |
| `node scenarios/run.ts --apply-check` on B18's patch | exit 0 in 1 s, in a clone of the tenant at `40fbd97` |
| The same on B13's patch | exit 0 in 1 s |
| The same on B10's patch, which runs here | exit 0, in this tree |

No clone was left in the temporary directory. Two mutations each failed a new test: dropping the check in this tree for a patch both kinds of scenario name, and putting back the old `file://` comparison of the started file.

The same command, from an empty environment as the preflight starts it, with only this container's proxy and CA bundle added, passed B18's patch and left nothing in its `TMPDIR`.

## Checks run on the changed tree

`bash -n` on `land.sh`, `tsc --noEmit`, ESLint on the three changed TypeScript files, every Vitest test (32 files, 508 tests), and the trace, slides and secrets checks passed. `npm run progress` writes the same files. On the Mac stand-in, a Homebrew-style `node@24` under `/opt/homebrew/opt/`, a `seq` that prints `1` and `0` for `seq 0` and a symlinked `TMPDIR`, the four test files that run `land.sh` or the harness passed: 67 tests.

## What the preflight needs now

A preflight that checks a tenant patch clones the public tenant over HTTPS, from the same empty environment as its other steps. Without a network it fails at that step, as `npm ci` would, and nothing is signed.

## Still open

A batch that moves `scenarios/run.ts`, the pin, or `scenarios/scenarios.yaml` checks no patch it neither moves nor touches. A new pin that a tenant patch no longer fits therefore lands, and the scenarios run on `main` fails after it. That was true before this batch, for every scenario, and it does not loosen anything this batch changes.

Closed on 2026-12-20: batch `factory-scn-6`, landed as `bc0b8ad`, checks every scenario patch when a batch moves either file (`docs/notes/factory-scn-6.md`).

## Review

A subagent reviewed the diff against SPEC-001-R213, R244 and R37, given the files and the spec rows. It found no defect.

| Finding | Done |
|---|---|
| `run.ts` ran `main` only when `import.meta.url` equalled `file://` and the started path. A path with a space, `#` or `%`, or a link, made it exit 0 without checking, and the preflight would read that as a patch that applies | Fixed: real paths compared, as `scripts/checks.ts` already does. The CLI test starts it through a link in a directory whose name holds a space, and fails with the old comparison |
| A failed clone's removal was not tested | Fixed: the test checks a clone of a missing URL and that nothing is left |
| A batch that moves the pin or `scenarios.yaml` checks no tenant patch | Not fixed here: "Still open" above |
| A tenant patch is checked whenever it touches a file of the same name that the batch moves here, which costs a clone the tenant does not need | Accepted: about 1 s for each. `factory-mov` removes the app's files here |
| A scenario with `requires:` is checked in this tree | No change: B14, the only one with a patch, applies it in a worktree of `main` |
| The empty environment drops proxy and CA settings, so an owner behind a proxy or a custom CA would fail the step | Accepted: it fails closed, and nothing is signed. The same environment already serves `npm ci` |
| `test/land-presign.test.ts` stubs `node`, so it proves that `land.sh` calls the command and honours its exit status, not that a patch applies | Accepted: `test/scenarios.test.ts` tests the command with real git |
| The command's tenant branch is tested through `applyCheck`, not through the command | Accepted: the command takes the pin from `REFERENCE_TENANT`, a network URL |
| SPEC-001-R213's list of variables the preflight passes on is shorter than the code's | Not fixed: it was so before this batch |

## Landed

The owner landed the batch on 2026-12-19 as `90d23dc`, signed by an approver key. Each moved file at `90d23dc` is the same blob as its staged copy at `2c0f6f1`, and `land.sh` kept mode `100755`.

| Run | Result |
|---|---|
| Candidate run 50513757508, `candidate/land-factory-scn-5` | success |
| Main run 50514043602 | success; its checks job printed `check signatures passed`; deploy skipped |
| Scenarios run 50514043452 | success |

The landing ran the earlier `land.sh`, and no scenario patch touches a file the batch moved, so its preflight checked no patch. The new check first runs at the next landing that moves a scenario patch or a file one touches. Loosened rule 6 of `docs/notes/factory-scn-3.md` is closed.
