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
| `package.json`, `package-lock.json` | The factory's, copied by the owner, because the session's rules deny the agent any write to them. From `e82535d`, without the two dev dependencies the tenant does not use, and from `4dd06c1` named `factory-tenant-export`, with no scripts (`docs/notes/tenant-deps.md`) |
| `.github/workflows/factory.yml` | On a push to `main` or `candidate/**`, job `checks` calls the factory's reusable workflow, `PaulDuvall/factory/.github/workflows/verify.yml@51ae9db` from `341d372` on 2026-12-17, with the comment `# v0.1.0` from `40fbd97`, and `@e39e386` before (`docs/notes/tenant-repin.md`), with only `contents: read` (SPEC-001-R243). Until `1655401` it ran the same steps itself, with the factory at commit `9f801ca`: checked out the tenant with full history and the factory, installed the factory's check tools and dependencies, and ran `node ../factory/scripts/checks.ts` from the tenant |

The tenant's `main` is GitHub's README commit `61dfa77` and two approver-signed commits: `6d4733e`, which adds everything above, and `1655401`, which switches `factory.yml` to `verify.yml`.

## Runs

| Run | Commit | Result |
|---|---|---|
| 49602956324 | `6598938` | `CHECK signatures FAILED: unsigned change to specs/`. The commit was signed with the owner's ED25519 software key (`SHA256:E1MXgm…`), not the approver security key: the fresh clone used the owner's global `user.signingkey`, while the factory clone sets the approver key in its own config. `git verify-commit` against `approvers.txt` said `No principal matched.` Twelve checks passed before it |
| 49603784680 | `6d4733e` | Every check passed, all 16 in order, in 19 seconds: the owner re-signed the same tree with the approver key and force-pushed the tenant's `main` |
| 49626826450 | `1655401` on `candidate/use-verify` | Every check passed, all 16, through `verify.yml` with the factory at `e39e386`. The check run is `checks / verify` |
| 49627414401 | `1655401` on `main` | Every check passed, all 16, as `checks / verify`, after the ruleset required that name |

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
| 2 | The tenant defines its own check job. **Tightened on 2026-12-15**, see below | A signed tenant commit could change or drop the job. The signature was the only thing in the way | A reusable workflow in the factory that the tenant calls at a pinned commit, so the job's steps are the factory's: backlog `factory-vrf`, "Make the pipeline a reusable workflow that admits only the factory's runs" |
| 3 | The factory commit is pinned by hand. **Tightened, as a tracer, on 2026-12-17**: release `v0.1.0` tags `51ae9db`, and `40fbd97` names it in a comment on the pin. `docs/notes/factory-rel.md` lists the five rules that tracer loosens | A factory change reaches the tenant only through a signed tenant commit that moves the commit in the `uses:` line, as `341d372` moved `e39e386` to `51ae9db` on 2026-12-17. The pin is still a SHA, and nothing checks that a release names it | Pin a release instead of a commit: backlog `factory-rel`, "Release factory 1.0.0" |
| 4 | Signing in the tenant is a bare `git commit -S`. **Touch cue added on 2026-12-15**: the owner's alias `git signed-commit` prints it (`docs/notes/tenant-deploy.md`) | A fresh clone signs with the global key, and OpenSSH prints no touch cue. The owner had no prompt to touch the key (2026-12-15). On the owner's Mac, `git log --show-signature` printed `No principal matched.` for `1655401`, signed by the approver key: git's local allowed-signers file does not map the tenant's committer to it. The signatures check reads the tenant's `approvers.txt` instead | A tenant landing path that does what `land.sh` does for the factory: set the approver key, print the touch cue, verify before pushing |
| 5 | `package.json` and `package-lock.json` are the factory's. **Tightened on 2026-12-17**: `e82535d` drops the two dependencies and nine of the 11 SCA exceptions, leaving the minimatch pair, and `4dd06c1` names the package `factory-tenant-export` and drops the factory's 23 scripts (`docs/notes/tenant-deps.md`) | Until `4dd06c1` the tenant carried the factory's name, `who-gets-the-keys`, and its scripts, which name files it does not hold. Until `e82535d` it also carried two dependencies it does not use, `@anthropic-ai/sandbox-runtime` and `yaml`, so its SCA exceptions were the factory's too | The tenant's own manifest, with a lockfile that the owner's npm makes |
| 6 | Checks only | No task or scope check, build, receipt, attestation or deploy | The rest of backlog `factory-vrf` and later slices |

Tightened on 2026-12-15, by the owner's `gh` commands, and read back by the agent:

| Setting on the tenant | Read back |
|---|---|
| Ruleset `protect main`, id 29611811, active on the default branch, as `github.sh` builds the factory's | Rules `deletion`, `non_fast_forward`, `required_linear_history` and `required_status_checks`: `checks` from the GitHub Actions app, 15368, read from the tenant's passing run, with the branch up to date. Bypass actors 0; for the owner, `current_user_can_bypass` is `never` |
| The check job, rule 2 | `1655401` makes `factory.yml` call `verify.yml` at `e39e386`. The ruleset then required `checks / verify`, the name the call reports, in place of `checks`, by a `PUT` that changed nothing else. A job the tenant defines itself reports another name, so it no longer satisfies the ruleset. As with `checks` in the factory, a tenant job named `checks / verify` would; the signed `.github/` stands in the way. Steps and runs: `docs/notes/tenant-verify.md` |
| Merge methods | Merge commits on, squash and rebase off. The linear-history rule blocks merge commits, so no pull request lands in GitHub |

So a change reaches the tenant's `main` as it reaches the factory's: pushed to `candidate/<topic>`, checked there, then that commit pushed to `main`.

Not loosened, but open:

- GitHub's Dependabot updates run in the tenant. It started a minimatch update run (49603050810) on the first push and reports 2 moderate alerts. The Dependabot API answers this session with 403, so the alerts are not read here. Inference, not checked: they are the two minimatch advisories that the copied exceptions list.
- The owner deleted the tenant's `seed` branch, the agent's unsigned copy of the tree. `draft/use-verify` and `candidate/use-verify` remain; the session cannot delete branches, so the owner deletes them.

## Owner-step lesson

On 2026-12-15 the owner ran a branch delete meant for the factory in the tenant's checkout: "I am in multiple dirs across tabs so you should never assume the dir". So every owner step starts with a `cd` line to the full directory, `~/Code/factory` or `~/Code/factory-tenant-export`, even when the previous step ran there, or says "any directory" when none matters. `CLAUDE.md`, section "Owner steps", gained that rule in `e39e386`, the `tenant-verify` batch.
