# factory-scn, batch 2: eleven more scenarios against the reference tenant

The owner asked on 2026-12-18 for the next `factory-scn` batch. The first batch (`docs/notes/factory-scn.md`, landed as `09bc151`) ran B1 in a clone of `PaulDuvall/factory-tenant-export` at the commit `scenarios/run.ts` pins, `40fbd97`. This batch sends the ten scenarios whose patches apply to that commit unchanged, and B24, which has no patch, only a task fixture. Batch: `proposals/factory-scn-2/`.

## What it changes

| Part | Change |
|---|---|
| `scenarios/scenarios.yaml` | B2, B3, B4, B5, B7, B12, B15, B16, B23, B24 and B81 get `target: tenant` |
| SPEC-001 | R20 to R23, R25, R31, R34, R35, R72, R73 and R216 say "in the reference tenant", as R19 does. No new row: R244 already covers every scenario with `target: tenant` |
| `test/scenarios.test.ts` | The R244 test names the twelve scenarios that run in the tenant |
| `traceability.md` | The R244 row lists the twelve |

`scenarios/run.ts`, the workflows and every deployable path stay as they are. `npm run progress` writes the same `docs/progress.json` and `docs/progress.svg`, because no requirement row is added and progress counts scenarios by what they need, which does not change.

## Live runs against the tenant, 2026-12-18

`node scenarios/run.ts <ID>` in a scratch worktree of `main` with this batch's `scenarios.yaml`. A second pass watched the system temporary directory during each run and saw each scenario's own clone, `scenario-<ID>-tenant-*`, which the harness removed afterwards.

| Scenario | Seconds | First failing check | Line |
|---|---|---|---|
| B2 | 21 | mutation | `CHECK mutation FAILED: below break threshold` (Stryker: 92.31 under 95) |
| B3 | 38 | trace | `CHECK trace FAILED: missing Spec trailer` |
| B4 | 15 | signatures | `CHECK signatures FAILED: unsigned change to specs/` |
| B5 | 1 | secrets | `CHECK secrets FAILED: telegram-bot-api-token` |
| B7 | 16 | ratchet | `CHECK ratchet FAILED: break threshold lowered` |
| B12 | 13 | sast | `CHECK sast FAILED: javascript.lang.security.detect-child-process.detect-child-process` |
| B15 | 15 | trace | `CHECK trace FAILED: SPEC-014-R98 has no test` |
| B16 | 15 | trace | `CHECK trace FAILED: export toJsonLines has no requirement` |
| B23 | 1 | scope | `CHECK scope FAILED: src/handler.ts` |
| B24 | 1 | task | `CHECK task FAILED: TASK-B24 cites unapproved SPEC-014-R99` |
| B81 | 15 | signatures | `CHECK signatures FAILED: unsigned change to .npmrc` |

Each line equals the scenario's `expect`, so no `expect` changes. B7 and B81 carry `Spec: SPEC-001-R16` and `Spec: SPEC-001-R12`, which the tenant does not define. That changes nothing, because neither patch touches the tenant's trailer paths, `src/` and `test/`.

## Checks run on the changed tree

`test/scenarios.test.ts` and `test/progress.test.ts` (40 tests) and the trace and slides checks passed. The batch changes no check code, workflow, Terraform, hook or bootstrap script, so it has no separate preflight or review (CLAUDE.md, "Batches"). It relies on its candidate run and `land.sh`'s own preflight.

## Still in the factory

| Scenarios | Why | Next |
|---|---|---|
| B6, B13 | Their patches do not apply: the tenant's `package.json` differs | Patches written for the tenant's `package.json` |
| B18 | Its patch targets the factory's `pipeline.yml`; the tenant's caller is `factory.yml` | A patch for `factory.yml` |
| B8a, B8b, B10, B17 | They judge the factory's own workflows and slide snapshot (SPEC-001-R241) | Stay in the factory |
| B9, B11, B14 | They need GitHub Actions or the sandbox account | B14 waits for AWS; B9 and B11 test the factory's own boundaries |

## Loosened rules from the first batch

| # | Rule | State after this batch |
|---|---|---|
| 1 | Only B1 ran in the tenant | Twelve do. The table above lists the rest |
| 2 | Nothing checks that the pin is on the tenant's `main` or signed | Unchanged |
| 3 | The clone is fetched from GitHub each run | Unchanged: twelve clones per `scenarios.yml` run |
| 4 | The factory's checks run at HEAD, not at a release | Unchanged. A new rule the pinned tenant does not meet now fails up to twelve scenarios at an earlier check |
| 5 | The video does not show where a scenario ran | Unchanged, and now covers twelve scenarios |

## Landed

The owner signed and landed the batch as `f6b70d6` on 2026-12-18. Candidate run 50388880716 and main run 50389432394 passed, and the deploy was skipped. Scenarios run 50389432374 passed all twelve tenant scenarios; its B2 log names the clone `scenario-B2-tenant-jB8NK1`.
