# Batch tenant-verify: the factory's checks as a reusable workflow

Landed as `e39e386` on 2026-12-15, signed by the owner with `land.sh`; candidate run 49623951840 and main run 49624588753 passed, deploy skipped. Staged on 2026-12-15, on top of `main` at `614230b`, after the owner chose "Factory workflow next". It tightens rule 2 of `docs/notes/factory-tenant-tracer.md`: the tenant `PaulDuvall/factory-tenant-export` defines its own check job, so a signed tenant commit decides which steps run. `.github/`, `specs/` and `CLAUDE.md` are protected, so the owner lands it with `land.sh` and signs it.

## What lands

| Path | Change |
|---|---|
| `.github/workflows/verify.yml` | New. Triggered only by `workflow_call`; one job, `verify`, with `contents: read`. It checks out the calling tenant with full history and the factory at `job.workflow_repository` and `job.workflow_sha`, installs the check tools and the factory's dependencies in the factory's checkout, and runs `node ../factory/scripts/checks.ts` in the tenant's. The steps are the tracer's, moved from the tenant |
| `specs/SPEC-001-delivery-pipeline.md` | SPEC-001-R243, in the "Tenant manifest" table |
| `test/verify-workflow.test.ts` | Four tests that hold `verify.yml` to SPEC-001-R243 |
| `traceability.md` | The SPEC-001-R243 row |
| `CLAUDE.md` | `verify.yml` in the file map, and the owner-step rule that every step starts with a `cd` line (owner, 2026-12-15) |
| `docs/progress.json`, `docs/progress.svg` | 120 approved requirements after landing, 119 before |

This repository's `pipeline.yml` does not change, and nothing in AWS changes.

## Platform facts it relies on

Read on 2026-12-15:

- https://docs.github.com/en/actions/reference/workflows-and-actions/contexts: `job.workflow_sha` is "The commit SHA of the workflow file that defines the current job", and `job.workflow_repository` is "The `owner/repo` of the repository containing the workflow file that defines the current job". The page's example reusable workflow checks out `repository: ${{ job.workflow_repository }}` at `ref: ${{ job.workflow_sha }}` "to check out its own source code, rather than the caller's repository".
- https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations: a `public` caller can use reusable workflows in `public` repositories only. "The Actions permissions on the callers repository's Actions settings page must be configured to allow the use of actions and reusable workflows." "The `GITHUB_TOKEN` permissions passed from the caller workflow can be only downgraded (not elevated) by the called workflow." The `github` context in a called workflow is the caller's.

Neither page says what GitHub names the check run of a called job. The tenant's ruleset requires `checks` today. So the switch below reads the name from the tenant's first run before the ruleset changes, rather than assuming one.

## Preflight

In a scratch worktree at `614230b` with the batch's moves applied, on the Mac stand-in (Homebrew-style `node@24` first on PATH, BSD-style `seq`), Node.js 24.22.2:

| Step | Result |
|---|---|
| `tsc --noEmit` | passed |
| ESLint on `test/verify-workflow.test.ts` | passed |
| `node scripts/checks.ts workflows`: zizmor over every workflow, `verify.yml` included | passed |
| secrets, trace, slides checks | passed |
| vitest, every test | passed: 32 files, 501 tests, after the review fixes |
| `git apply --check` on every scenario patch | all apply. None touches a changed file |

## Review

An independent validator read SPEC-001-R243, `verify.yml`, the test, `pipeline.yml`'s checks job, the tenant's workflow and the two documentation pages, without the author's conclusions. It found no clause of R243 that `verify.yml` misses. The findings and what became of them:

| Finding | Severity | Outcome |
|---|---|---|
| The test let `if:`, `continue-on-error`, `needs` or `env` through on the job or a step; a skipped job reports success | medium | Fixed: the job may hold only `permissions`, `runs-on`, `steps` and `timeout-minutes`, and a step only `name`, `uses`, `with`, `run` and `working-directory`. R243 now forbids them |
| The secret check missed `secrets: inherit`, `secrets['X']` and a declared `workflow_call: secrets:` block | low-medium | Fixed: no word `secrets` in the file, and `on` is exactly `workflow_call` with nothing under it |
| `cache: npm` on `setup-node` passed the test | low-medium | Fixed: each step's `with` is compared exactly |
| The install step was checked with `toContain`, and the step order was not fixed | low | Fixed: the six steps are compared in order, with the run text exact |
| Code the tenant holds (its manifest's commands, ESLint configuration, tests) runs as the same user before the later checks, and can rewrite `../factory` or the tools in `$RUNNER_TEMP/tools/bin` | medium-high | Not fixed: a read-only mode does not hold against the same user, and a separate user or sandbox is more than this slice. R243 now states it as the gap "Checks before `main`" accepts for this repository |
| "runs that commit's checks and no others" overstated it, and the sentence on the job name did not follow from SPEC-001-R41 | wording | Fixed: R243 says the check code is the called commit's and the tenant's signed `.github/` holds which commit, and that a tenant's ruleset must require the name its call reports |
| R243 did not say that the task and scope checks do not run | low | Fixed: it says so |
| The runner's own Actions token is visible to tenant code; a `pull_request` caller would check out an unsigned merge ref | low | Not changed: the token reaches only the tenant's own cache scope, and the tenant's workflow runs on `push` only |

The test was checked against ten breaks of `verify.yml`: `if: false` on the check step and on the job, `continue-on-error`, a secret in `env`, `cache: npm`, an extra install command, a declared secret, a step after the checks, an action pinned by tag, and `ref: main`. It failed on each, and passed on the staged file.

## After it lands: switching the tenant

Each tenant step changes `.github/`, a protected path in the tenant, so the owner signs it.

1. The agent pushes a draft of the tenant's `factory.yml` that calls `PaulDuvall/factory/.github/workflows/verify.yml@<the landed commit SHA>` from a job `checks` with `permissions: contents: read`.
2. The owner signs that file into one commit and pushes it to `candidate/use-verify` in the tenant.
3. The agent reads that run's result and the name of its check run.
4. The owner updates the tenant's ruleset to require that name, then pushes the same commit to the tenant's `main`.

Until step 4, the ruleset still requires `checks`. The switching commit cannot satisfy it, so step 4 must change the ruleset before the push.

Done on 2026-12-15, with the agent reading each result back:

| Step | Result |
|---|---|
| 1 | Draft `78b470d` on the tenant branch `draft/use-verify`, which no trigger matches: 0 runs. The factory's workflows check passed on it |
| 2 | The owner signed `1655401` with the approver key and pushed it to `candidate/use-verify` |
| 3 | Run 49626826450 passed all 16 checks with the factory at `e39e386`. Its check run is `checks / verify`, from app 15368: the calling job's name, a slash and the called job's name. Observed, not stated by GitHub's documentation |
| 4 | The owner's `PUT` of ruleset 29611811 changed only the required check, to `checks / verify`, read back. `main` then accepted `1655401`, and its run, 49627414401, passed all 16 checks |

## What stays open

- The tenant's workflow still chooses to call `verify.yml`, and at which factory commit. The ruleset's required check name and the tenant's signed `.github/` are what hold it. Pinning a release instead of a commit is backlog `factory-rel`.
- The checks still run code the tenant holds: `vitest list` imports its tests, ESLint loads its configuration, and `npm ci` installs its lockfile. That is the gap "Checks before `main`" accepts for this repository, until the signatures check runs first with `main`'s check code.
