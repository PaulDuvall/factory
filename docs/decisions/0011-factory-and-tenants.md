# 0011. The factory and its tenants

Status: Proposed

Date: 2026-12-13

## Context

On 2026-12-13 this repository, PaulDuvall/factory, was copied from PaulDuvall/who-gets-the-keys with its full history. Until now one repository held both the pipeline that holds the keys and the export app the agent changes. The owner settled the design below on 2026-12-13. It is recorded here as given, and is not reopened.

## Decision

### Repositories

1. This repository is the factory: check code, receipt, producer, workflows, scenarios, decisions, factory log, video kit, carousel kit and practices.yaml.
2. who-gets-the-keys keeps its name and becomes the first tenant and the reference tenant. It keeps the export app: src/, test/export.*, SPEC-014, tasks/TASK-T4-DUP-COLUMNS.task.md and the app's resources in infra/sandbox/. The scenarios will run against it at a pinned SHA.
3. The video and carousel Pages sites move here. who-gets-the-keys keeps a redirect page.

### Four planes

4. Policy, in this repository: check code and tool pins, floors, the receipt schema, producer settings and approval tiers.
5. Execution: the producer is a reusable workflow that a tenant calls from a thin dispatch workflow pinned by SHA. It runs the agent in the factory's sandbox against the tenant's checkout with model access only, takes its instruction only from a signed task file in the tenant, limits edits to the manifest's edit scope, and pushes candidate/<task> to the tenant with the calling run's own token.
6. Verification: the pipeline is a reusable workflow that the tenant calls, pinned by SHA, on every push to main and candidate/**. It runs the checks against the tenant's commit.
7. Admission: every deploy and model role trusts the tenant's repository and environment plus the factory workflow's job_workflow_ref, so only the factory's workflows get credentials, even when the tenant starts the run. The receipt records the factory release and is verified with gh attestation verify --signer-workflow before any deploy.

### Tenant contract

8. Each tenant holds its pin (the factory release it calls, by SHA) and its manifest: spec directory, requirement ID pattern, trace adapter, edit scope, protected paths, check commands, thresholds, build and deploy, where deploy may be none. Both are protected paths in the tenant.
9. The factory holds floors that no manifest can lower: the required checks, minimum thresholds, and the paths every tenant must protect, including the pin, the manifest and the caller workflows. A manifest may tighten a floor, never weaken one.
10. The factory follows semver. Its public contract is the manifest schema and the reusable workflows' inputs and outputs. A new feature is a minor release that a tenant opts into. A breaking change is a major release. Before a release ships, each tenant runs it against its own main, so a private tenant's results never appear in this public repository's logs.

### Check rules

11. Universal checks run with the factory's own tools and configs, whatever the tenant holds: secrets, workflows, sast, sca, signatures, task, scope and receipt.
12. Tenant checks run the manifest's commands: lint, typecheck, test, mutation and build. The factory passes each threshold from the manifest on the command line, never from a tenant config file.
13. Trace reads the test runner's report of tests that ran and passed, not source text, through an adapter the manifest names. There are two adapters: commit trailers with @requirement tags, as today, and requirement IDs in test titles.
14. Hooks give fast feedback; checks decide. A rule a tenant enforces only in a local hook either becomes a check or stays advisory.
15. Triggers fail closed. A tenant that removes its caller gets no checks result, so its main refuses the push. A tenant that replaces its caller cannot get a receipt signed by the factory's workflow, so nothing it builds deploys.

## What this amends

Each amendment takes effect when the backlog item that builds it lands. Until then the earlier text holds.

| Decision | Part | Amended by | Backlog item |
|---|---|---|---|
| 0002, the receipt | Decisions 9 and 14: the receipt check pins `pipeline.yml` at the run's own ref, in the same repository | Point 7: the receipt records the factory release, and is verified with `--signer-workflow` naming the factory's workflow | factory-vrf (E) |
| 0002, the receipt | Decision 8: receipt policy in `specs/` of the one repository | Point 4: the receipt schema is factory policy | factory-vrf (E) |
| 0004, the factory model | "Runner producer (Phase D)": the producer runs in the repository it changes, and its role trusts that repository's `producer.yml` | Point 5: a reusable workflow a tenant calls; point 7: the role trusts the factory workflow's `job_workflow_ref` | factory-exe (F) |
| 0004, the factory model | "Check job (Phase D)" and "Task file": the checks and the task rules are fixed in one repository | Points 6, 8 and 11 to 13: the tenant's manifest supplies its facts, and the factory runs the checks | factory-mfs (C), factory-vrf (E) |
| 0004, the factory model | "Factory versions and proven tightenings (Phase B)": a factory version is a fingerprint over files in this repository | Point 10: a factory version is a semver release; a tenant pins it by SHA | factory-rel (I) |
| 0005, signatures and triggers | "What changes": the signer lists and protected paths are one repository's | Point 9: the factory's floors list the paths every tenant must protect; a tenant's manifest may add more | factory-mfs (C) |
| 0005, signatures and triggers | Triggers that start runs | Point 15: a tenant's caller workflow is a protected path, and removing or replacing it fails closed | factory-vrf (E) |
| 0010, approval policy | Section 2, "This repository": one list of what needs a signature | Points 8 and 9: the factory's floors plus each tenant's manifest set what needs a signature in that tenant | factory-mfs (C) |

## Amendment of 2026-12-14: public tenants only

Every tenant is public for now. On GitHub Pro, the owner's plan, artifact attestations work only in public repositories: a private repository signs with GitHub's own Sigstore instance, which needs GitHub Enterprise Cloud. So a private tenant would get no receipt, and nothing it builds would deploy (point 7). The owner accepted that tradeoff on 2026-12-14. Point 10's rule for private tenants' results stays for when one is supported. That needs a receipt signer outside GitHub's private instance, such as an in-toto statement signed with an AWS KMS key whose signing role trusts only the factory workflow's `job_workflow_ref` (`docs/notes/factory-vrf.md`, section 6).

## Amendment of 2026-12-18: order and reference tenant

The owner chose on 2026-12-18:

| Question | Choice |
|---|---|
| Order | Items H and J move ahead of E, F and G. The backlog now runs H, J, E, F, G, I: `factory-scn`, `factory-mov`, `factory-vrf`, `factory-exe`, `factory-trc`, `factory-rel` |
| Reference tenant | `PaulDuvall/factory-tenant-export`, in place of who-gets-the-keys. It calls `verify.yml` at release v0.1.0 (`docs/notes/factory-rel.md`) |
| What item J requires | The export app and its tenant stack leave this repository, and the reference tenant passes checks, build and attest on a 0.x release. Its deploy stays on hold, as the owner chose on 2026-12-15 |

So point 2 reads: who-gets-the-keys keeps its name, its history and a redirect page. `factory-tenant-export` is the reference tenant, holds the export app, and the scenarios run against it at a pinned SHA. "Out of scope: any tenant other than who-gets-the-keys" reads "other than `factory-tenant-export`". The backlog table below keeps its letters; its sentence "each depending on the one before" now follows the new order.

## State on 2026-12-13

The owner turned the factory's controls off until it has a clean baseline: GitHub Actions is off, the `protect main` ruleset is not applied, and the owner and the agent push to `main` directly (`docs/notes/sca-2026-12-13.md`). Turning them back on is not a backlog item of this decision. It needs the signatures check to start at the baseline commit, because `b12514b` changes `specs/` with a key that is not an approver's.

## Backlog

`.tasks/backlog.jsonl` holds items B to J, each depending on the one before:

| Item | Backlog ID | Builds |
|---|---|---|
| B | factory-idn | The factory's own identity; no deploy from this repository until E |
| C | factory-mfs | The manifest and the floors, with the export app as the only tenant, changing no behavior |
| D | factory-stk | `infra/sandbox/` split into a factory stack and a tenant stack |
| E | factory-vrf | Verification and admission: points 6 and 7 |
| F | factory-exe | Execution: point 5 |
| G | factory-trc | Trace adapters and thresholds: points 12 and 13 |
| H | factory-scn | The scenarios against the reference tenant at a pinned SHA |
| I | factory-rel | Release 1.0.0: point 10 |
| J | factory-mov | The export app leaves this repository, and the Pages site moves here |

Out of scope: any tenant other than who-gets-the-keys, and a GitHub App.
