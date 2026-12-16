# Tenant deploy tracer

Date: 2026-12-15. The owner chose "Tracer, then trim": the tenant `PaulDuvall/factory-tenant-export` deploys the export app to the sandbox first, with loosened rules, and the factory's process is trimmed afterwards. This replaces vrf-2 as the checkpoint in `docs/notes/factory-vrf.md` designed it.

**On hold since 2026-12-15, by the owner's choice "Hold off AWS".** The tenant stopped after step 1, at checks, build and attest. Its deploy job was removed again, `tenant.json` says `deploy` `none`, and the deploy role's trust is unchanged. The factory batch `proposals/tenant-deploy/` stays staged, not landed, for when AWS is back in scope. The tenant keeps its `sandbox` environment, with the owner as reviewer and `main` only, and holds no AWS secret.

## Spec line

No SPEC-001 row says which workflow the deploy role trusts. `LAND.txt` names SPEC-001-R28, the B9 row that requires the deploy role to refuse a token from any other workflow: the nearest row, added on 2026-12-16 after `land.sh` refused the process-trim batch for lacking a spec line. When the hold ends, a behavior row for the trust is the cleaner fix.

## What happened

| Commit or run | What |
|---|---|
| Tenant `8c4db5d` | Step 1, signed: `infra/sandbox` copy, `infra/` protected, build, attest and deploy jobs |
| Run 49658328278 | Failed `CHECK sca FAILED: GHSA-rfgr-cjwv-66j6`: `semver` 7.8.5, ReDoS in range parsing, published 2026-12-15 at 21:16 UTC, fixed in 7.8.6. Twelve checks passed before it. The factory's lockfile held the same version |
| Tenant `0cdbd38` | `npm update semver --package-lock-only`: three lines of `package-lock.json`. Signed with the new `git signed-commit` alias, which printed the touch cue |
| Run 49658992406 | Passed: checks, build, attest; deploy skipped off `main` |
| Factory `6780397` | `land.sh --lockfile semver`, the same fix; candidate run 49660152394 and main run 49660868253 passed |
| Tenant `19a3c40` | The hold: the deploy job removed, `deploy` `none`. Candidate run 49694341071 passed |
| Tenant `main` at `19a3c40` | Run 49695567096 passed: `checks / verify`, build, attest |

## Lessons

- **Touch cue.** A bare `git commit -S` prints nothing while the key waits for a touch; the owner asked that the command itself say so. The owner's global git alias `signed-commit` prints `==> TOUCH YOUR SECURITY KEY NOW. It blinks to sign.` and rings the bell, then runs `git commit -S` with the given arguments. Every signing step for the tenant uses it; `land.sh` already prints its own cue for the factory.
- **A pipe does not stop when its first command fails.** `aws iam get-role ... | tr -d '\n' | gh secret set ...` ran with an expired SSO session: `aws` failed, and `gh` set the secret to an empty string. Nothing could deploy then, and the owner deleted the secret. An owner step that moves a value from one command to another first saves it, checks it is not empty, and only then hands it on.
- **An advisory can land between two runs.** The tenant's first candidate run failed on an advisory published that afternoon, as lesson L32 says for the factory. The fix is one lockfile line per repository, and both repositories hold the same lockfile until the tenant has its own (tracer rule 5).

## The four steps

| # | Where | What | Who |
|---|---|---|---|
| 1 | Tenant | One signed commit: a copy of `infra/sandbox` and its lockfile, `infra/` protected, `tenant.json` with `iac`, `build` and `deploy`, and `factory.yml` jobs `build`, `attest` and `deploy` after `checks / verify`. Pushed to a candidate branch, it runs checks, build and attest; the deploy runs only on `main` | Agent drafts on `draft/deploy`; owner signs |
| 2 | Tenant settings | Environment `sandbox`, deployable from `main` only, with the owner as required reviewer; secret `DEPLOY_ROLE_ARN` | Owner, `gh` |
| 3 | Factory | Batch `tenant-deploy`: the deploy role trusts the tenant's `factory.yml` on `refs/heads/main` in environment `sandbox`, and no longer who-gets-the-keys's `pipeline.yml` | Owner lands with `land.sh`, then applies `infra/factory` as break-glass |
| 4 | Tenant | Push the signed commit to `main`, approve the deploy | Owner |

Step 2 comes before step 3: GitHub creates an environment that a job names on first use, with no reviewer and no branch policy, so once the trust is applied a push to `main` would deploy without approval (review finding 1).

## The tenant's deploy job

On `main` only, in environment `sandbox`, before any AWS call: the factory's `deploy-tip` check, then `gh attestation verify` pinned as the factory's own check pins it: the exact signer identity, the tenant's `factory.yml` at `refs/heads/main`, the signer and source digests at this commit, and a GitHub-hosted runner. Then Terraform plan, the factory's `irreversible` check on that plan, and apply of that plan. Both factory checks run from the factory at `e39e386` without its npm packages: checked in a copy of `scripts/checks.ts` alone, where `irreversible` failed a table replacement on an unsigned commit and passed an update.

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

## Review

An independent review read the two factory files, their staged copies, the tenant's workflow, manifest, protected paths and Terraform. It found nothing that widens access: the trust admits only a job of the tenant's `factory.yml` on `refs/heads/main` in environment `sandbox`, and refuses forks, other workflows, candidate branches and pull requests.

| # | Finding | Severity | Done |
|---|---|---|---|
| 1 | If the trust is applied before the tenant's `sandbox` environment exists, GitHub creates it on first use with no reviewer | Medium | Fixed: the environment is step 2, before the trust in step 3 |
| 2 | `--signer-workflow` takes no ref; the factory's check pins an exact `--cert-identity` | Low | Fixed in the draft, `e7fe395`: `--cert-identity` with `@refs/heads/main` |
| 3 | The tenant's subject format and ID are not in `docs/verification.md` | Low | Not fixed: the ID is the API's, and the format follows the documented rule for repositories created after 2026-07-15. The OIDC customization API answers this session with 403. A wrong value fails closed at the first deploy |
| 4 | who-gets-the-keys loses its deploy; the triage, probe and producer roles still trust who-gets-the-keys | Low | Stated in `LAND.txt`; the other roles are out of scope |
