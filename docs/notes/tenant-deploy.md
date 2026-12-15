# Tenant deploy tracer

Date: 2026-12-15. The owner chose "Tracer, then trim": the tenant `PaulDuvall/factory-tenant-export` deploys the export app to the sandbox first, with loosened rules, and the factory's process is trimmed afterwards. This replaces vrf-2 as the checkpoint in `docs/notes/factory-vrf.md` designed it.

## The four steps

| # | Where | What | Who |
|---|---|---|---|
| 1 | Tenant | One signed commit: a copy of `infra/sandbox` and its lockfile, `infra/` protected, `tenant.json` with `iac`, `build` and `deploy`, and `factory.yml` jobs `build`, `attest` and `deploy` after `checks / verify` | Agent drafts on `draft/deploy`; owner signs |
| 2 | Factory | Batch `tenant-deploy`: the deploy role trusts the tenant's `factory.yml` on `refs/heads/main` in environment `sandbox`, and no longer who-gets-the-keys's `pipeline.yml` | Owner lands with `land.sh`, then applies `infra/factory` as break-glass |
| 3 | Tenant settings | Environment `sandbox`, deployable from `main` only, with the owner as required reviewer; secret `DEPLOY_ROLE_ARN` | Owner, `gh` |
| 4 | Tenant | Push the signed commit to `main`, approve the deploy | Owner |

## The tenant's deploy job

On `main` only, in environment `sandbox`, before any AWS call: the factory's `deploy-tip` check, then `gh attestation verify` pinned to the tenant's `factory.yml` as signer, at this commit, on `refs/heads/main`, on a GitHub-hosted runner. Then Terraform plan, the factory's `irreversible` check on that plan, and apply of that plan. Both factory checks run from the factory at `e39e386` without its npm packages: checked in a copy of `scripts/checks.ts` alone, where `irreversible` failed a table replacement on an unsigned commit and passed an update.

## Loosened for the tracer, to tighten

| Loosened | What it allows | To tighten |
|---|---|---|
| The tenant's own workflow holds build, attest and deploy | A signed tenant commit can change them | Move them into `verify.yml` (rest of `factory-vrf`) |
| No receipt check and no predicate | The deploy checks provenance only, not the commit's trailers | The receipt in `verify.yml` |
| No `changes` job | Every push to `main` asks the reviewer, even when nothing deployable changed | The SPEC-001-R232 decision in `verify.yml` |
| who-gets-the-keys cannot deploy | Its `pipeline.yml` no longer matches the trust | `factory-mov` admits it again |

## Platform facts

| Fact | Status | Source |
|---|---|---|
| A repository created after 2026-07-15 has subject `repo:OWNER@OWNER_ID/REPO@REPO_ID:environment:NAME`. The tenant: created 2026-12-15T17:27:12Z, ID 1498128080 | Documented; the IDs read from the API | `docs/verification.md`, "OIDC immutable subject" |
| A direct job's token carries `job_workflow_ref` = `<repo>/.github/workflows/<file>@<ref>` | Observed: the same trust shape let who-gets-the-keys's direct deploy job assume the role | `docs/verification.md`; who-gets-the-keys's deploys |

A wrong subject or workflow ref fails closed, at `AssumeRoleWithWebIdentity`, before Terraform runs.

## Preflight

| Check | Result |
|---|---|
| Tenant draft: manifest, workflows, iac, secrets checks with the factory's `checks.ts` | Passed |
| Factory batch in a scratch worktree: iac (fmt, validate, tflint on `infra/factory`), secrets | Passed |
| `test/producer.test.ts`, `test/break-glass.test.ts`, `test/aws-setup.test.ts` | 86 passed |
