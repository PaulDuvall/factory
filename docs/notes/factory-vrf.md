# factory-vrf: the pipeline as a reusable workflow, and admission

Backlog `factory-vrf`, item E of decision 0011, points 6, 7 and 15. This is the checkpoint: what assumes one repository today, the design, and the slices, for the owner's approval before any code changes. Nothing here changes behavior.

Read on 2026-12-14 at `main` = `f11d96a`.

The owner answered the checkpoint's questions on 2026-12-14 (section 7). The temporary tenant is dropped: the first cross-repository run moves to `factory-mov`. Where section 7 differs from sections 1 to 6, section 7 holds.

## 1. Done when, and what shows it

| Done when (backlog) | Shown by | Slice |
|---|---|---|
| A temporary tenant's caller runs checks through deploy | Amended by the owner on 2026-12-14: this repository's caller runs checks through deploy, through `verify.yml`. The first cross-repository run is who-gets-the-keys's, at `factory-mov` | vrf-2 |
| The receipt records the factory release and verifies with `--signer-workflow` naming this repository's workflow | The receipt job's printed lines gain `FACTORY`, the factory's repository and commit, and its `gh` call carries `--signer-workflow PaulDuvall/factory/.github/workflows/verify.yml` and `--signer-digest` | vrf-2 |
| The deploy role trusts the tenant's environment plus that workflow's `job_workflow_ref` | `infra/factory/iam.tf`: `sub` names this repository's `sandbox` environment, `job_workflow_ref` names `verify.yml@refs/heads/main`. The first approved deploy from this repository assumes the role | vrf-2 |
| The deploy role's state grant covers only `sandbox/tenant/*` | `infra/factory/iam.tf` statement `State`; the break-glass plan shows the one policy change | vrf-2 |

## 2. Platform facts

| Fact | Status | Source, read 2026-12-14 |
|---|---|---|
| In a called workflow, `sub`, `workflow` and `ref` describe the caller; `job_workflow_ref` names the called workflow | Documented | https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-with-reusable-workflows |
| The `sub` of a called job with an environment names the caller's repository and that environment | Inference from the page's example, `repo:octo-org/octo-repo:environment:prod` | Same page |
| A called workflow's `github` context is the caller's | Documented | https://docs.github.com/en/actions/reference/workflows-and-actions/reusable-workflows |
| `job.workflow_repository` and `job.workflow_sha` give the called workflow's repository and commit; the page's example checks out the called workflow's repository at that SHA | Documented | https://docs.github.com/en/actions/reference/workflows-and-actions/contexts |
| `environment` is set on the called workflow's job; the calling job cannot set it; the caller passes each secret by name or with `secrets: inherit` | Documented | https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows |
| A caller may pin a reusable workflow by SHA, tag or branch; "Using the commit SHA is the safest option" | Documented | Same page |
| For a SHA pin, `job_workflow_ref` ends in `@<SHA>` | Inference: the OIDC page shows a filter `...deployment.yml@10040c56...` but does not state the claim's value | OIDC page above |
| For a local call, `uses: ./.github/workflows/verify.yml`, `job_workflow_ref` ends in the caller's ref, `@refs/heads/main` on `main` | Inference, not documented. Shown by the first deploy from this repository; a wrong value fails closed at AssumeRole | None |
| A called job's check run is named `<caller job> / <called job>` | Inference, not documented on either reusable-workflow page. Shown by the first candidate run of vrf-2, before the ruleset changes | None |
| `gh attestation verify`: a reusable workflow that made the attestation is its signer, so the check must use `--signer-workflow` or `--signer-repo`; `--signer-digest`, `--source-ref` and `--source-digest` pin the rest | Documented | `gh attestation verify --help`, gh 2.89.0; https://cli.github.com/manual/gh_attestation_verify |
| Artifact attestations in a private repository need GitHub Enterprise Cloud. The owner's account is GitHub Pro | Documented | Search excerpt of https://docs.github.com/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds ("To use artifact attestations in private or internal repositories, you must be on a GitHub Enterprise Cloud plan"); `docs/verification.md`, row of 2026-10-20 |
| This repository: ID 1495470514, public, created 2026-12-13. Repositories created after 2026-07-15 use the subject `repo:OWNER@OWNER_ID/REPO@REPO_ID`, so the expected prefix is `repo:PaulDuvall@1619259/factory@1495470514` | Inference: the customization API refused this session (HTTP 403). The owner reads it in vrf-2's first step | `docs/verification.md`, OIDC immutable subject row |
| gitleaks 8.30.1 has `--gitleaks-ignore-path` and `--ignore-gitleaks-allow`; zizmor 1.31.1 has `--no-config` and `--no-ignores`; semgrep 1.181.0 has `--disable-nosem` and no flag found that names the ignore file; osv-scanner 2.7.0 has `--config` | Observed | Each tool's `--help`, in this container |

## 3. What assumes one repository today

| File:line | Today | Becomes | Slice |
|---|---|---|---|
| `scripts/checks.ts:233` | gitleaks reads `.gitleaks.toml` and any `.gitleaksignore` from the working directory | The factory's `.gitleaks.toml`, and `--gitleaks-ignore-path` at an empty factory path, so a tenant's `.gitleaksignore` cannot drop a finding | vrf-1 |
| `scripts/checks.ts:234` | zizmor loads a `zizmor.yml` the tenant holds | `--no-config` | vrf-1 |
| `scripts/checks.ts:1147-1151` | `deploy-cache`, `npm-run` and `replay-parity` read `pipeline.yml`, `issue-triage.yml`, `scenarios.yml` in the working directory | Factory-own rules, read from the factory's checkout: `deploy-cache` and `npm-run` judge `verify.yml` from vrf-2 | vrf-1, vrf-2 |
| `scripts/checks.ts:235`, `.semgrepignore` | semgrep reads the tenant's `.semgrepignore` | The factory's ignore rules. No flag was found for this; the batch tests whether replacing the file in the throwaway checkout is the simplest way | vrf-1 |
| `scripts/checks.ts:1202` | osv-scanner gets `--config` only when the exceptions file exists, and otherwise finds any `osv-scanner.toml` the tenant holds | `--config` always: the tenant's exceptions file, or an empty factory one | vrf-1 |
| `scripts/checks.ts:1186` | `.tflint.hcl` from `process.cwd()` | The factory's | vrf-1 |
| `scripts/checks.ts:715` | `floors.json` beside `tenant.json` | The factory's checkout. A tenant cannot hold its own floors | vrf-1 |
| `scripts/checks.ts:1256` | `REQUIRED_SIGNATURE_FLAGS` read from the tenant's own `scripts/checks.ts` as of each parent | Unchanged where the tenant holds that file, as this repository does; the factory's constant otherwise | vrf-1 |
| `scripts/checks.ts:1269-1284`, `:1386` | `practices.yaml`, the slide snapshot, `scenarios/scenarios.yaml` | Read from the factory's checkout. The slides check is factory-own | vrf-1 |
| `.github/workflows/pipeline.yml:72-79` | The build: `tsc`, copy, zip | The manifest's new `build.run`, a list of strings run with no shell, writing `build.artifact` | vrf-1 |
| `pipeline.yml:184`, `:240-248` | Deployable paths and `infra/sandbox` | `deploy.paths` and `deploy.terraform` from the manifest, which already holds them | vrf-1 |
| `pipeline.yml`, whole file | Six jobs in the tenant's own workflow | `.github/workflows/verify.yml`, `on: workflow_call`; `pipeline.yml` becomes a caller of one job | vrf-2 |
| `pipeline.yml:197` | Deploy only in `PaulDuvall/who-gets-the-keys` | Removed: the deploy role's trust decides | vrf-2 |
| `scripts/checks.ts:517`, `pipeline.yml:113` | Predicate type `https://github.com/PaulDuvall/who-gets-the-keys/provenance/v2` | `https://github.com/PaulDuvall/factory/provenance/v3`, whose record adds `factory`: the called workflow's repository and SHA | vrf-2 |
| `scripts/checks.ts:530-534` | `--cert-identity .../pipeline.yml@<ref>`, signer digest = the tenant's commit | `--signer-workflow <factory>/.github/workflows/verify.yml`, `--signer-digest` = `job.workflow_sha`, `--repo`, `--source-ref` and `--source-digest` the tenant's. The check also matches the certificate's signer URI exactly | vrf-2 |
| `scripts/checks.ts:1352`, `:1358` | Fallback repository `PaulDuvall/who-gets-the-keys` | No fallback: unset fails | vrf-2 |
| `infra/factory/iam.tf:10-24`, `variables.tf:7-16` | Every role trusts who-gets-the-keys; deploy trusts `pipeline.yml@refs/heads/main` | This repository's subject prefix; deploy trusts `verify.yml@refs/heads/main`. All four roles move (section 7) | vrf-2 |
| `infra/factory/iam.tf:82` | State grant `sandbox/*` | `sandbox/tenant/*` for objects; the lock file `sandbox/tenant/terraform.tfstate.tflock` is inside it | vrf-2 |
| `scripts/bootstrap/github.sh:174` | Required check `checks` | `verify / checks`, if the first candidate run shows that name | vrf-2 |

## 4. Design

**Two roots.** `checks.ts` takes factory files from its own checkout, the directory above `scripts/`, and tenant files from the working directory. In this repository the two are the same tree, so nothing changes here. Universal checks pass every tool the factory's configuration and refuse the tenant's.

**`verify.yml`.** Each job that runs check code checks out the tenant at `github.sha` into `tenant/` and the factory at `job.workflow_repository@job.workflow_sha` into `factory/`. It installs the factory's dependencies in `factory/` and runs `node ../factory/scripts/checks.ts` from `tenant/`. Node.js resolves `checks.ts`'s imports from `factory/node_modules`, so the tenant's packages never load the check code. The jobs, their order and their permissions stay as today. It sets `cache-mode: none` itself, because the docs do not say whether a caller's setting reaches a called workflow.

**The caller.** `pipeline.yml` keeps its triggers and holds one job, `verify`, that calls `./.github/workflows/verify.yml` and passes `DEPLOY_ROLE_ARN` by name. A tenant's caller is the same file with `uses: PaulDuvall/factory/.github/workflows/verify.yml@<SHA>`. The floors already list `.github/`, so the caller is a protected path in every tenant (point 15).

**Receipt.** The attest job signs as `verify.yml`. The receipt check pins the signer workflow and its SHA, `job.workflow_sha`, passed in by `verify.yml` itself, and prints a `FACTORY` line from the verified record.

**Admission.** In vrf-2 the only deploying tenant is this repository, calling `verify.yml` locally. The deploy role trusts `sub` = this repository's `sandbox` environment and `job_workflow_ref` = `PaulDuvall/factory/.github/workflows/verify.yml@refs/heads/main`, both exact. One break-glass apply changes the trust and narrows the state grant.

## 5. Slices

| Slice | Holds | Owner steps |
|---|---|---|
| vrf-1, two roots | `checks.ts` reads factory files from its own checkout; universal tools refuse tenant configuration. Spec rows R2, R4, R8, R9, R10, R240, R241 amended. No behavior change here. Landed as `fb43078` on 2026-12-14 (`docs/notes/factory-vrf-1.md`): the manifest's `build` and `deploy` fields moved to vrf-2, which rewrites `pipeline.yml` anyway | Sign with `land.sh` |
| vrf-2, caller and admission | `verify.yml`; `pipeline.yml` as its caller; the manifest gains `build.run`, and the build and deploy jobs read `build` and `deploy` from it; receipt v3; trust, state grant, ruleset context; the deploy runs from this repository again. Rows R17, R18, R40, R41, R45, R48, R50, R55, R56, R86, R190 and R232 amended, and one row added for the caller | Read the OIDC subject; sign with `land.sh`; run the break-glass apply that `owner-apply` names; switch the ruleset's required check; approve the first `sandbox` deploy |

Each slice is preflighted and reviewed as `CLAUDE.md` says, and lands on its own.

## 6. Risks and later decisions

- **The ruleset switch freezes `main`.** Once the required check is `verify / checks`, only a commit whose run produced that name can land. vrf-2's candidate run shows the name first; the owner switches the ruleset, then lands. If vrf-2 then fails to land, the old ruleset goes back with one command.
- **SHA-pinned tenants and the trust.** A tenant that pins `verify.yml@<SHA>` presents `job_workflow_ref` ending in that SHA (inference). Trusting `@*` would admit a commit that exists only in a fork of this repository, which GitHub resolves under this repository's name (inference). So the deploy role should list exact released SHAs, updated by break-glass at each release. Decide at `factory-rel`; no tenant deploys by SHA before then.
- **Private tenants get no receipt on GitHub Pro.** Decision 0011 point 10 expects private tenants. On the owner's plan a private repository cannot make artifact attestations, so its receipt check fails and nothing it builds deploys. The owner decided on 2026-12-14 that every tenant is public for now, and accepted that tradeoff. A private tenant later needs a receipt signer that does not use GitHub's private Sigstore instance, such as an in-toto statement signed with an AWS KMS key whose signing role trusts only the factory workflow's `job_workflow_ref`.
- **`nosemgrep` and `tflint-ignore` stay.** vrf-1 turns off `gitleaks:allow` and zizmor ignore comments. A tenant can still silence a Semgrep or tflint finding in its own code with a `nosemgrep` or `# tflint-ignore` comment, as this repository can today. `infra/factory/iam.tf` holds two reviewed `nosemgrep` lines, so turning them off is its own backlog item, not this one.
- **No cross-repository run before the move.** The owner dropped the temporary tenant, so `verify.yml` first runs for another repository at `factory-mov`. Until then the two roots are always the same tree, and vrf-1's tests are the only check that they can differ. vrf-1 therefore tests the checks against a fixture tenant directory with the factory elsewhere.

## 7. Questions for the owner

Asked one at a time with the question tool on 2026-12-14.

| Question | Answer |
|---|---|
| How to slice | Three slices, each landed on its own. With the temporary tenant dropped, two remain: vrf-1 and vrf-2 |
| What a temporary tenant proves | Build and receipt, with `deploy: none`. Moot once the temporary tenant was dropped |
| Which roles move to this repository | All four: deploy, triage, probe and producer. who-gets-the-keys has no AWS role from vrf-2 until `factory-mov` admits it |
| Who makes the temporary tenant | Skip it. The first cross-repository run is who-gets-the-keys's, at `factory-mov`; its done-when gains that line |
| Private tenants (asked in chat after the checkpoint) | Every tenant is public for now. The owner accepts that a private tenant cannot get a receipt on GitHub Pro |
