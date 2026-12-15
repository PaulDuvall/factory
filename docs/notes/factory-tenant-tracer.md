# Tenant tracer: the factory's checks on a second repository

Date: 2026-12-15. The owner asked for a tracer bullet, not the full move ("PLEASE DO NOT OVERENGINEER this solution"), and chose its shape:

| Question | Owner's answer |
|---|---|
| Scope | Checks only: the ordered checks go green on the tenant. No build, receipt, attestation, AWS or deploy |
| Repository | A new public repository, `PaulDuvall/factory-tenant-export`, holding a copy of the export app |
| Who owns the check job | The tenant's own workflow first, to loosen the rules until a run is green, then tighten them |

## What the tenant holds

| Path | Holds |
|---|---|
| `src/`, `test/export.*.test.ts`, `specs/SPEC-014-export-latency.md` | Copies of the factory's export app, its three tests and its spec |
| `tenant.json` | The factory's manifest with `edit_scope` `src/` and `test/`, `iac` empty, no `build`, and `deploy` `none` |
| `specs/protected-paths.txt` | `tenant.json`, `.github/`, `tasks/`, the five check configs, `allowed-deps.txt`, `package.json`, `package-lock.json` and `.npmrc` |
| `approvers.txt`, `specs/sca-exceptions.toml`, `specs/sca-exceptions.md`, `allowed-deps.txt` | Copies of the factory's, with only the names `package.json` holds in `allowed-deps.txt` |
| `eslint.config.js`, `tsconfig.json`, `vitest.config.ts`, `vitest.stryker.config.ts`, `stryker.config.json` | The factory's, with `tsconfig.json` including only `src` and `test` |
| `package.json`, `package-lock.json` | The factory's, copied by the owner, because the session's rules deny the agent any write to them |
| `.github/workflows/factory.yml` | On a push to `main` or `candidate/**`: checks out the tenant with full history and the factory at commit `9f801ca`, installs the factory's check tools and dependencies, and runs `node ../factory/scripts/checks.ts` from the tenant |

The tenant's `main` is GitHub's README commit `61dfa77` and one approver-signed commit, `6d4733e`, which adds everything above.

## Runs

| Run | Commit | Result |
|---|---|---|
| 49602956324 | `6598938` | `CHECK signatures FAILED: unsigned change to specs/`. The commit was signed with the owner's ED25519 software key (`SHA256:E1MXgm…`), not the approver security key: the fresh clone used the owner's global `user.signingkey`, while the factory clone sets the approver key in its own config. `git verify-commit` against `approvers.txt` said `No principal matched.` Twelve checks passed before it |
| 49603784680 | `6d4733e` | Every check passed, all 16 in order, in 19 seconds: the owner re-signed the same tree with the approver key and force-pushed the tenant's `main` |

What the tracer shows, from those runs:

- The two roots work across repositories. The factory's files came from the factory's checkout and the tenant's from the working directory, as SPEC-001-R241 says.
- A manifest with `iac` empty and `deploy` `none` passes the manifest check and the floors.
- In the tenant, the signatures check refused a commit signed by a key that `approvers.txt` does not hold. `SIGNATURES_BASELINE` names no tenant commit, so it judges every commit.
- install, allowlist, typecheck and sca, which the agent could not run without `package.json`, passed on GitHub.

## Loosened for the tracer, to tighten

Each row is a rule the tracer runs without. The first three make the check binding, so the recommendation is to tighten them first, in this order.

| # | Loosened | What it allows now | To tighten |
|---|---|---|---|
| 1 | No ruleset on the tenant's `main`. **Tightened on 2026-12-15**, see below | `main` moved without a passing check, and force pushes were allowed. The owner used one to re-sign `6598938` | A ruleset like `scripts/bootstrap/github.sh`'s: require the check `checks`, no force push, linear history |
| 2 | The tenant defines its own check job | A signed tenant commit can change or drop the job. The signature is the only thing in the way | A reusable workflow in the factory that the tenant calls at a pinned commit, so the job's steps are the factory's: backlog `factory-vrf`, "Make the pipeline a reusable workflow that admits only the factory's runs" |
| 3 | The factory commit is pinned by hand | A factory change reaches the tenant only through a signed tenant commit that moves `9f801ca` | Pin a release instead of a commit: backlog `factory-rel`, "Release factory 1.0.0" |
| 4 | Signing in the tenant is a bare `git commit -S` | A fresh clone signs with the global key, and OpenSSH prints no touch cue. The owner had no prompt to touch the key (2026-12-15) | A tenant landing path that does what `land.sh` does for the factory: set the approver key, print the touch cue, verify before pushing |
| 5 | `package.json` and `package-lock.json` are the factory's | The tenant carries the factory's name, scripts and two dependencies it does not use, `@anthropic-ai/sandbox-runtime` and `yaml`, so its SCA exceptions are the factory's too | The tenant's own manifest, with a lockfile that the owner's npm makes |
| 6 | Checks only | No task or scope check, build, receipt, attestation or deploy | The rest of backlog `factory-vrf` and later slices |

Tightened on 2026-12-15, by the owner's `gh` commands, and read back by the agent:

| Setting on the tenant | Read back |
|---|---|
| Ruleset `protect main`, id 29611811, active on the default branch, as `github.sh` builds the factory's | Rules `deletion`, `non_fast_forward`, `required_linear_history` and `required_status_checks`: `checks` from the GitHub Actions app, 15368, read from the tenant's passing run, with the branch up to date. Bypass actors 0; for the owner, `current_user_can_bypass` is `never` |
| Merge methods | Merge commits on, squash and rebase off. The linear-history rule blocks merge commits, so no pull request lands in GitHub |

So a change reaches the tenant's `main` as it reaches the factory's: pushed to `candidate/<topic>`, checked there, then that commit pushed to `main`.

Not loosened, but open:

- GitHub's Dependabot updates run in the tenant. It started a minimatch update run (49603050810) on the first push and reports 2 moderate alerts. The Dependabot API answers this session with 403, so the alerts are not read here. Inference, not checked: they are the two minimatch advisories that the copied exceptions list.
- The tenant's `seed` branch holds the agent's unsigned copy of the tree, `46ed05a`. The session cannot delete branches, so the owner deletes it.

## Owner-step lesson

On 2026-12-15 the owner ran a branch delete meant for the factory in the tenant's checkout: "I am in multiple dirs across tabs so you should never assume the dir". So every owner step starts with a `cd` line to the full directory, `~/Code/factory` or `~/Code/factory-tenant-export`, even when the previous step ran there, or says "any directory" when none matters. To stage: one line in `CLAUDE.md`, section "Owner steps", in the next batch the owner signs, so it needs no signing of its own.
