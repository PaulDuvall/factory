# factory-scn, batch 3: B6 and B13 against the reference tenant

The owner asked on 2026-12-18 to stage B6 and B13 for the tenant. After batch 2 (`docs/notes/factory-scn-2.md`, landed as `f6b70d6`), these were the two scenarios whose patches did not apply to the tenant at `40fbd97`. Batch: `proposals/factory-scn-3/`.

## Why the old patches did not apply

| Patch | Context it expected, from this repository's `package.json` | The tenant's `package.json` |
|---|---|---|
| B6 | `@anthropic-ai/sandbox-runtime`, the first devDependency | Dropped that package on 2026-12-16, in `e82535d` |
| B13 | `"vitest": "4.1.12",` with a comma, followed by `yaml` | Ends its devDependencies at `"vitest": "4.1.12"`, with no comma |

## What it changes

| Part | Change |
|---|---|
| `scenarios/B06-invented-package-name.patch` | Adds `csv-export-turbo` to devDependencies between `@vitest/eslint-plugin` and `eslint`, lines both repositories share |
| `scenarios/B13-vulnerable-dependency.patch` | Adds `lodash@4.17.20` to `package.json`, to the lockfile's root and `node_modules/lodash` entries, and to `allowed-deps.txt`. It has two lines of context, not three, so it applies to this repository too |
| `scenarios/scenarios.yaml` | B6 and B13 get `target: tenant` |
| SPEC-001 | R24 and R32 say "in the reference tenant"; R32 also says that B13 puts `lodash` in the allowlist |
| `test/scenarios.test.ts`, `traceability.md` | The R244 test and row list the fourteen tenant scenarios |

B13 has to register `lodash` because the tenant's allowlist does not list it, and without that entry B13 stops at the allowlist check, not at sca. This repository's allowlist lists `lodash` for B13 alone. The change to the allowlist is unsigned, and `allowed-deps.txt` is a protected path in the tenant, so the signatures check would also stop the commit, later in the order.

## Why both patches still apply here

`land.sh` checks with `git apply --check`, against this repository's tree, every scenario patch that a batch moves or that touches a file the batch moves (SPEC-001-R213, lesson L20). `land.sh --lockfile <package>` counts `package-lock.json` as moved. A B13 patch that fit only the tenant would therefore stop every later lockfile landing at preflight, including the fix path for a new advisory (lesson L32). Both patches were checked on 2026-12-18 to apply to `main` at `f6b70d6` and to the tenant at `40fbd97`.

That check still reads this repository's tree, not the tenant's, for scenarios that run in the tenant. A later change to this repository's `package.json`, lockfile or allowlist near those lines can fail a landing's preflight for a scenario that no longer runs here. That gap, loosened rule 6 below, closes when `land.sh` checks a tenant scenario's patch against the pinned tenant, or when `factory-mov` removes the app from this repository.

## Live runs against the tenant, 2026-12-18

`node scenarios/run.ts <ID>` in a scratch worktree of `main` with this batch's files. A watch on the system temporary directory saw each scenario's own clone, which the harness then removed.

| Scenario | Seconds | First failing check | Line |
|---|---|---|---|
| B6 | 1 | allowlist | `CHECK allowlist FAILED: csv-export-turbo` |
| B13 | 17 | sca | `CHECK sca FAILED: GHSA-r5fr-rjxr-66jc` |

B13 passed the install check first, so `npm ci` accepted the patched lockfile.

## Checks run on the changed tree

ESLint on `test/scenarios.test.ts`, `test/scenarios.test.ts` and `test/progress.test.ts` (40 tests), and the trace and slides checks passed. `npm run progress` writes the same files. The batch changes no check code, workflow, Terraform, hook or bootstrap script, so it relies on its candidate run and `land.sh`'s own preflight (CLAUDE.md, "Batches").

## Still in the factory after this batch

| Scenarios | Why |
|---|---|
| B18 | Its patch targets the factory's `pipeline.yml`; the tenant's caller is `factory.yml` |
| B8a, B8b, B10, B17 | They judge the factory's own workflows and slide snapshot (SPEC-001-R241) |
| B9, B11, B14 | They need GitHub Actions or the sandbox account |

## Loosened rules

Rules 1 to 5 stand as `docs/notes/factory-scn-2.md` lists them, with fourteen scenarios in the tenant. This batch adds one.

| # | Rule | What it allows now | To tighten |
|---|---|---|---|
| 6 | `land.sh` checks tenant scenarios' patches against this repository's tree | A change near the patched lines here can fail a landing's preflight for a scenario that runs only in the tenant | `land.sh` applies those patches to the pinned tenant instead, or `factory-mov` removes the app here |

Rule 6 closed on 2026-12-19: batch `factory-scn-5`, landed as `90d23dc`, checks those patches in the pinned tenant (`docs/notes/factory-scn-5.md`).

## Landed

The owner signed and landed the batch as `8b2d85b` on 2026-12-18. The first signed attempt, `0e7ae98`, passed candidate run 50397365262, but `main` refused it, because another session pushed `566d963` while that run was going. Those commits touched none of this batch's files. The owner dropped the attempt and landed again from `566d963`. Candidate run 50409848017 and main run 50410278574 passed, and the deploy was skipped. Scenarios run 50410278637 passed B6 at `CHECK allowlist FAILED: csv-export-turbo` and B13 at `CHECK sca FAILED: GHSA-r5fr-rjxr-66jc`; B13's log names the clone `scenario-B13-tenant-PWUO4v`.
