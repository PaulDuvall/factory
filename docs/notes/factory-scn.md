# factory-scn, tracer: B1 against the reference tenant

The owner moved `factory-scn` and `factory-mov` ahead on 2026-12-18 and chose `PaulDuvall/factory-tenant-export` as the reference tenant (decision 0011, amendment of 2026-12-18). This tracer runs one scenario there. Batch: `proposals/factory-scn/`.

## What it does

| Part | Change |
|---|---|
| `scenarios/run.ts` | `REFERENCE_TENANT` pins the tenant's URL and commit `40fbd97`, the tenant's `main` on 2026-12-18. A scenario with `target: tenant` runs in a fresh `git clone` checked out at that commit, with this repository's `scripts/checks.ts`, so the checks read the tenant's files from the clone and the factory's from this checkout (SPEC-001-R241). The clone is removed afterwards |
| `scenarios/scenarios.yaml` | B1 has `target: tenant` |
| SPEC-001 | New row R244 with its failure line, `SCENARIO <ID> FAILED: tenant <12 characters> not checked out`. R19, the term "scenario" and the section's opening sentence name the reference tenant |
| `test/scenarios.test.ts` | Three tests name R244: the pin and B1's target; a run through the harness's own routing in a local stand-in tenant, checked for the parent commit, the commit subject, a file after the pin, the patched file and the clone's removal; and each way the clone can fail, an annotated tag's SHA among them |
| `CLAUDE.md`, staged as `CLAUDE.proposed.md` | The `npm run scenarios` row names the tenant clone |
| `traceability.md`, `docs/progress.json`, `docs/progress.svg` | The R244 row, and progress for the tree after landing |

Nothing deployable changes, and no workflow changes: `scenarios.yml`'s local job already runs `npm run scenarios` on a GitHub-hosted runner, which can clone a public repository without a token.

## Which scenarios can follow

`git apply --check` of each patch on the tenant at `40fbd97`, 2026-12-18:

| Group | Scenarios |
|---|---|
| Patch applies as it is | B1, B2, B3, B4, B5, B7, B12, B14, B15, B16, B23, B81 |
| Patch does not apply: the tenant's `package.json` differs since `e82535d` and `4dd06c1` | B6, B13 |
| Patch targets the factory's `pipeline.yml`; the tenant's caller is `factory.yml` | B18, and B8a, B8b and B10, which judge the factory's own workflows (SPEC-001-R241) and stay here |
| Judges the factory's own slide snapshot | B17, stays here |
| No patch, or needs AWS | B9, B11, B24; B14's check reads a Terraform plan |

## Loosened for the tracer, to tighten

| # | Loosened | What it allows now | To tighten |
|---|---|---|---|
| 1 | Only B1 runs in the tenant | The other scenarios still prove the checks on the factory's own copy of the app | Move the rest by the table above, one batch per group; backlog `factory-scn` |
| 2 | Nothing checks that the pinned commit is on the tenant's `main` or signed | A signed factory commit could pin any commit in the tenant repository, including one on an agent's unsigned draft branch | Check that the pin is an ancestor of the tenant's `main` before running |
| 3 | The clone is fetched from GitHub each run | A scenario fails, closed, when GitHub or the network is down | None planned: a run without the tenant should fail |
| 4 | The tenant scenario runs the factory's checks at this repository's HEAD, not at a release | The scenarios prove the unreleased check code, as they always have. A new rule or floor that the pinned tenant does not meet makes B1 fail at an earlier check, seen only in `scenarios.yml` after landing; moving the pin is then a signed change | Decision 0011 point 10's compatibility run, in backlog `factory-rel` |
| 5 | The video still shows B1 as before | Its page shows the patch and output, which are the same in the tenant, but not where it ran | Name the tenant on the page once more scenarios move |

## Preflight, on the staged tree, after the review's fixes

`tsc --noEmit`, ESLint on `scenarios/run.ts` and `test/scenarios.test.ts`, every Vitest test (32 files, 506 tests), and the secrets, trace and slides checks passed. `node scenarios/run.ts B1` passed against the tenant on GitHub, in a clone under the system temporary directory that the harness then removed, and `node scenarios/run.ts B3` still passed on `main`.

## Independent review

A subagent reviewed the diff against the spec rows on 2026-12-18. It found no correctness bug and no injection path: the URL and the commit are constants in the protected `run.ts`, and `scenarios.yaml` can only turn `target: tenant` on or off. It ran mutations, and three survived the first tests. Fixed in this batch:

| Finding | Fix |
|---|---|
| Routing B1 to the worktree instead of the tenant passed every test | `runOne` holds the routing, and the test runs B1 through it. The mutation now fails a test |
| Dropping the HEAD check passed every test; it matters only for an annotated tag's SHA | The stand-in tenant has an annotated tag, and the test expects its SHA to fail with `HEAD is <commit>` |
| Dropping the clone's removal passed every test, and the failure test left four directories behind | The run test counts the clone directories before and after, and the failure test removes what it made |
| The clone could prompt for a password, send a stored credential, or hang | `GIT_TERMINAL_PROMPT=0`, `credential.helper` set empty, and a 300-second limit |
| `CLAUDE.md`'s `npm run scenarios` row and `run.ts`'s first line were stale | Both updated |

Not fixed, and why:

| Finding | Why not |
|---|---|
| A global git `insteadOf` rule can switch the clone to SSH | Isolating the clone from the global git config would also drop proxy settings that some machines need, such as this cloud session's. The 40-character pin and the HEAD check keep the content right whatever the transport |
| A local run with uncommitted edits checks B1 with the working tree's `checks.ts`, and the other scenarios with HEAD's | The video build refuses a dirty tree, and CI runs a clean checkout |
| `npm run progress` still counts B1 as local, though it now also needs github.com | Every local scenario already needs the npm registry for the install check |

## Landed

`09bc151`, approver-signed, on 2026-12-18. Candidate run 50369778091 and main run 50370317055 passed, and main's deploy job was skipped: nothing deployable changed. `land.sh` reported that it lost contact with main's run; the run had passed. Main's `scenarios` run 50370317037 passed B1: its log names the clone `scenario-B1-tenant-*` and ends at `CHECK lint FAILED: vitest/expect-expect`.
