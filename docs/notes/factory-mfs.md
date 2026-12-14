# factory-mfs: tenant facts in a manifest, limits in floors

Backlog `factory-mfs`, item C of decision 0011, points 8, 9, 11 and 12. This is the checkpoint: the inventory and the two schemas, for the owner's approval before any code changes. Nothing here changes behavior. The export app in this repository stays the only tenant.

Read on 2026-12-14 at `main` = `d385d48`.

The owner approved this checkpoint on 2026-12-14, with the answers and changes in section 7. Sections 1 to 6 stay as approved; where section 7 differs, section 7 holds.

## 1. Every check, classed

Universal checks run with the factory's own tools and configs (point 11). Tenant checks run the manifest's commands (point 12). Factory-own checks run only in this repository and are not part of the tenant contract.

| Check | Class | What the manifest gives it | Today's source |
|---|---|---|---|
| secrets | Universal | Nothing | `scripts/checks.ts:165`, `.gitleaks.toml` |
| allowlist | Universal, with tenant data. Point 11 does not name it; proposed here | `allowlist` file | `scripts/checks.ts:813-814` |
| workflows | Universal | Nothing. The `replay-parity` rule is factory-own | `scripts/checks.ts:166`, `:821-836` |
| install | Tenant | `checks.install` | `scripts/checks.ts:167` |
| lint | Tenant | `checks.lint` | `scripts/checks.ts:844` |
| typecheck | Tenant | `checks.typecheck` | `scripts/checks.ts:852` |
| iac | Tenant | `iac` directories; none when there is no deploy | `scripts/checks.ts:857` |
| sast | Universal | Nothing | `scripts/checks.ts:168` |
| sca | Universal, with tenant data | `sca_exceptions` file | `scripts/checks.ts:876`, `:885` |
| trace | Universal, through an adapter (point 13) | `specs`, `trace` | `scripts/checks.ts:907-921` |
| ratchet | Universal | `thresholds` (factory-trc moves it there; until then `stryker.config.json`) | `scripts/checks.ts:970-973` |
| signatures | Universal | `specs.dir`, `protected_paths`, `approvers` | `scripts/checks.ts:934` |
| slides | Factory-own | Not read | `scripts/checks.ts:948-966` |
| test | Tenant | `checks.test` | `scripts/checks.ts:982` |
| mutation | Tenant | `checks.mutation`, `thresholds.mutation_break` | `scripts/checks.ts:1004` |
| task | Universal | `specs`, `edit_scope`, `protected_paths` | `scripts/checks.ts:527-537`, `:682` |
| scope | Universal | `edit_scope`, `protected_paths` | `scripts/checks.ts:534-537` |
| build | Tenant | `build` | `.github/workflows/pipeline.yml:73-79` |
| deploy-tip, attestation, receipt, irreversible | Universal | `build.artifact` | `scripts/checks.ts:1018-1059` |
| practices-md | Factory-own, a generator | Not read | `scripts/checks.ts:1061` |

## 2. Inventory of hard-coded tenant facts

"Moves to" names the field. "Moves in" is the backlog item that changes the code: mfs is this item; the others only need the field to exist.

| File:line | Value | Moves to | Moves in |
|---|---|---|---|
| `scripts/checks.ts:95` | Spec rows `\| SPEC-\d{3}-R\d+ \|` | `specs.id` | mfs |
| `scripts/checks.ts:119` | `@requirement SPEC-\d{3}-R\d+` | `specs.id` | mfs |
| `scripts/checks.ts:147` | `specs/protected-paths.txt` | `protected_paths` | mfs |
| `scripts/checks.ts:157-158` | `specs/` in the signatures identifier | `specs.dir` | mfs |
| `scripts/checks.ts:447` | Receipt record `SPEC-\d{3}-R\d+` | `specs.id` | mfs |
| `scripts/checks.ts:450` | Predicate type `.../who-gets-the-keys/provenance/v2` | Floors: factory policy (receipt schema) | factory-vrf |
| `scripts/checks.ts:534` | Reserved `specs/`, `tasks/`, `approvers.txt` | `specs.dir`; floors for `tasks/`, `approvers` | mfs |
| `scripts/checks.ts:536-537` | Scope `src/`, `test/`, `docs/`, `traceability.md` | `edit_scope` | mfs |
| `scripts/checks.ts:682`, `:907` | Specs read from `specs/` | `specs.dir` | mfs |
| `scripts/checks.ts:813` | `allowed-deps.txt` | `allowlist` | mfs |
| `scripts/checks.ts:844`, `:852`, `:982`, `:1004` | ESLint, tsc, Vitest, Stryker argv | `checks.*.run` | mfs |
| `scripts/checks.ts:857` | `infra/sandbox`, `infra/org` | `iac` | mfs |
| `scripts/checks.ts:876`, `:885` | `specs/sca-exceptions.toml`, `.md` | `sca_exceptions` | mfs |
| `scripts/checks.ts:908` | Spec trailers needed on `src`, `test` | `trace.trailer_paths` | mfs |
| `scripts/checks.ts:913` | Test titles from `vitest list` | `trace.adapter` | mfs; runner reports in factory-trc |
| `scripts/checks.ts:918` | `@requirement` on exports in `src/**/*.ts` | `trace.tagged_exports` | mfs |
| `scripts/checks.ts:970-973` | `stryker.config.json` `thresholds.break` | `thresholds.mutation_break` | factory-trc |
| `scripts/checks.ts:1028`, `:1033` | `dist/function.zip` | `build.artifact` | mfs |
| `scripts/checks.ts:1029`, `:1035` | Fallback repository `PaulDuvall/who-gets-the-keys` | Stays: CI always sets `GITHUB_REPOSITORY`; drop the fallback | mfs |
| `scripts/ci/producer.ts:29` | `Edit(src/**)`, `Edit(test/**)`, `Edit(docs/**)`, `Edit(traceability.md)` | `edit_scope` | mfs |
| `scripts/ci/producer.ts:33` | `npm run check:lint`, `:typecheck`, `:trace`, `:test` | `checks` | factory-exe |
| `scripts/ci/producer.ts:93-95` | Prompt names the scope and those commands | `edit_scope`, `checks` | mfs |
| `scripts/ci/producer.ts:132` | `specs/` as protected | `specs.dir` | mfs |
| `scripts/ci/producer.ts:144` | Task requirements `^SPEC-[0-9]{3}-R[0-9]+$` | `specs.id` | mfs |
| `.github/workflows/pipeline.yml:73-79` | Build: tsc, copy, zip | `build.run` | factory-vrf |
| `.github/workflows/pipeline.yml:81-114`, `:143`, `:225`, `:229` | `dist/function.zip` | `build.artifact` | factory-vrf |
| `.github/workflows/pipeline.yml:184` | Deployable paths | `deploy.paths` | factory-vrf |
| `.github/workflows/pipeline.yml:197` | Deploy only in `PaulDuvall/who-gets-the-keys` | `deploy` | factory-vrf |
| `.github/workflows/pipeline.yml:240-248` | Terraform in `infra/sandbox`, state bucket name | `deploy.terraform` | factory-stk, factory-vrf |
| `.github/workflows/producer.yml:39`, `:94`, `:276` | Owner account ID | Stays: the factory's owner, not a tenant fact | — |
| `.github/workflows/producer.yml:73` | `npm ci` | `checks.install` | factory-exe |
| `.github/workflows/producer.yml:175` | `--max-turns 40 --max-budget-usd 5` | Floors: producer limits | factory-exe |

What stays factory policy, in code, and needs no field: `TASK_ID` (`:527`), `REQUIRED_SIGNATURE_FLAGS` (`:333`), `SECURITY_KEY_TYPES`, the `irreversible` resource types, `main` as the only branch that deploys (`:444`), and `SIGNATURES_BASELINE`, which only this repository's history needs.

## 3. Manifest schema, `tenant.yaml`

A protected path in each tenant, in YAML, parsed with the `yaml` devDependency already installed. For the export app:

```yaml
version: 1
specs:
  dir: specs/
  id: 'SPEC-\d{3}-R\d+'
trace:
  adapter: trailers-and-tags
  trailer_paths: [src/, test/]
  tagged_exports: [src/]
edit_scope: [src/, test/, docs/, traceability.md]
protected_paths: specs/protected-paths.txt
approvers: approvers.txt
allowlist: allowed-deps.txt
sca_exceptions: specs/sca-exceptions.toml
checks:
  install: { run: [npm, ci, --ignore-scripts, --no-audit, --no-fund] }
  lint: { run: [node_modules/.bin/eslint, ., --format, json], format: eslint-json }
  typecheck: { run: [node_modules/.bin/tsc, --noEmit, -p, .], format: tsc }
  test: { run: [node_modules/.bin/vitest, run, --reporter=json, '--outputFile={report}'], format: vitest-json }
  mutation: { run: [node_modules/.bin/stryker, run], format: stryker }
thresholds:
  mutation_break: 95
iac: [infra/sandbox, infra/org]
build:
  artifact: dist/function.zip
deploy:
  terraform: infra/sandbox
  paths: [src, infra/sandbox, tsconfig.json, package.json, package-lock.json]
```

The same schema for a tenant with no deploy, another ID scheme and the test-title adapter:

```yaml
version: 1
specs:
  dir: requirements/
  id: 'REQ-\d+'
trace:
  adapter: test-titles
edit_scope: [lib/, tests/, README.md]
protected_paths: requirements/protected-paths.txt
approvers: approvers.txt
allowlist: allowed-deps.txt
sca_exceptions: requirements/sca-exceptions.toml
checks:
  install: { run: [npm, ci, --ignore-scripts] }
  lint: { run: [node_modules/.bin/eslint, ., --format, json], format: eslint-json }
  typecheck: { run: [node_modules/.bin/tsc, --noEmit], format: tsc }
  test: { run: [node_modules/.bin/vitest, run, --reporter=json, '--outputFile={report}'], format: vitest-json }
  mutation: { run: [node_modules/.bin/stryker, run], format: stryker }
thresholds:
  mutation_break: 97
iac: []
deploy: none
```

Field rules:

| Field | Rule |
|---|---|
| `version` | `1` |
| `specs.dir` | A relative directory ending in `/` |
| `specs.id` | A regular expression for one requirement ID, without `^` or `$`; the factory anchors it. It must compile and must not match the empty string |
| `trace.adapter` | `trailers-and-tags`: today's three rules. `test-titles`: only "every requirement is named in a test title" |
| `trace.trailer_paths`, `trace.tagged_exports` | Required with `trailers-and-tags`, absent otherwise |
| `edit_scope` | Relative paths; a trailing `/` covers a directory. None may lie under `specs.dir`, `tasks/` or a protected path |
| `protected_paths`, `approvers`, `allowlist`, `sca_exceptions` | Relative file paths |
| `checks.<name>.run` | A non-empty argv list; no shell. `{report}` is the report file the factory reads |
| `checks.<name>.format` | One of `eslint-json`, `tsc`, `vitest-json`, `stryker`: how the factory reads the failure identifier. `install` has none |
| `thresholds.mutation_break` | An integer 0 to 100 |
| `iac` | Directories; may be empty |
| `build.artifact` | A relative file path. Absent with `deploy: none` |
| `deploy` | `none`, or `terraform` and `paths` |

## 4. Floors schema, `floors.yaml`

Factory policy, in this repository, a protected path. No manifest can lower it.

```yaml
version: 1
tenant_checks: [install, lint, typecheck, test, mutation]
thresholds:
  mutation_break: 95
protected_paths: [tenant.yaml, approvers.txt, tasks/, .github/]
protect_specs_dir: true
```

Universal checks are not in the manifest, so a tenant cannot drop one. `tenant_checks` lists the tenant checks a manifest must define. `protected_paths` are the paths every tenant's protected list must hold; with `protect_specs_dir`, so must `specs.dir`. The pin file joins the list in factory-rel.

## 5. How it fails

A new `manifest` check runs first, before secrets. It reads `tenant.yaml` and `floors.yaml`, and fails with one line:

| Case | Failure line |
|---|---|
| File missing or not YAML | `CHECK manifest FAILED: tenant.yaml unreadable` |
| Field missing or malformed | `CHECK manifest FAILED: tenant.yaml <field>`, for example `tenant.yaml specs.id` |
| Required check dropped | `CHECK manifest FAILED: floor tenant_checks <name>` |
| Threshold below its floor | `CHECK manifest FAILED: floor thresholds.mutation_break 95` |
| Protected path missing | `CHECK manifest FAILED: floor protected_paths <path>` |

The other checks then read the parsed manifest, and print the same failure lines as today.

## 6. What the batch would hold

| File | Change |
|---|---|
| `tenant.yaml`, `floors.yaml` | New, as above; both added to `specs/protected-paths.txt` |
| `scripts/checks.ts` | The `manifest` check; the facts in section 2 marked "mfs" read from the manifest |
| `scripts/ci/producer.ts` | Edit rules, protected `specs/` and the ID pattern from the manifest |
| `specs/SPEC-001-delivery-pipeline.md` | R1: sixteen checks, `manifest` first. New rows for the manifest and the floors, at the next free IDs. One row saying that where SPEC-001 names `specs/`, the `SPEC-` ID pattern or the edit scope, it means the manifest's fields |
| Tests | Each failure line in section 5; scope, trace and task against the second manifest above |

Done when, from the backlog: `npm run scenarios` gives every scenario the same check and line before and after.

## 7. Approved, built and reviewed (2026-12-14)

### Owner answers

| Question | Answer |
|---|---|
| Approve the inventory and schemas | As drafted |
| The protected-path list | Keep `specs/protected-paths.txt`; the manifest names it |
| The mutation floor | 95, today's value |
| The allowlist check | Universal, reading the tenant's list |
| The file format, asked after the schemas | JSON, checked first |

### Where the build differs from sections 3 to 6

| Section 3 to 6 said | Built | Why |
|---|---|---|
| `tenant.yaml` and `floors.yaml`, read with the `yaml` devDependency | `tenant.json` and `floors.json`, read with Node.js's JSON parser | CI has no `node_modules` before the install check, and the allowlist check runs before it. The producer's install and publish jobs never install. The owner chose JSON |
| Floors `protected_paths` of `tenant.yaml`, `approvers.txt`, `tasks/` and `.github/`, plus `protect_specs_dir` | `tenant.json`, `tasks/` and `.github/` | The signatures check always guards the specs directory and the approvers file, whatever the list says. Today's list does not hold `approvers.txt`, so requiring it would fail this repository for no gain |
| A `check:manifest` npm script | None; `node scripts/checks.ts manifest` | The agent may not edit `package.json`. A signed change can add the script |
| The mutation floor binds the threshold | It binds the manifest's `thresholds.mutation_break` only | The mutation check still reads Stryker's own `thresholds.break` until factory-trc passes thresholds on the command line |
| The signatures check reads the manifest | It reads the manifest as of each commit's parent, and always guards `tenant.json` and the protected-path file | The review's critical finding, below |
| `specs.id` is a regular expression | `specs.id` is a form: literals, `\d`, `\d{n}` and `\d+` between top-level `\|`, with no digit after `\d+`. The checks match it by hand | Semgrep's `p/default` flags every regular expression built from a variable (`detect-non-literal-regexp`), so the sast check failed on the batch, as the scenario run showed. Matching by hand also means no manifest can make a check backtrack. Both of today's forms, `SPEC-\d{3}-R\d+` and `REQ-\d+`, still hold |
| `edit_scope` stays clear of the specs directory, `tasks/`, the approvers file and protected paths | Also of `tenant.json`, `floors.json`, the protected-path, allowlist and SCA exception files and their evidence file, compared without a trailing `/` | The review's medium findings, below |

Stays as it is until a later item:

| Value | Where | Until |
|---|---|---|
| The receipt's requirement ID pattern and predicate type, `dist/function.zip`, the irreversible check's `approvers.txt`, the build and deploy jobs | `scripts/checks.ts`, `pipeline.yml` | factory-vrf |
| The producer prompt's "every export from src/" line and its `npm run check:*` rules | `scripts/ci/producer.ts` | factory-exe |
| Stryker's `thresholds.break` as the mutation check's threshold, read by the ratchet | `stryker.config.json` | factory-trc |

`tasks/<ID>.task.md`, the slide snapshot and `REQUIRED_SIGNATURE_FLAGS` in `scripts/checks.ts` are the factory's own, not tenant facts.

### Failure lines

| Case | Line |
|---|---|
| Manifest missing or not a JSON object | `CHECK manifest FAILED: tenant.json unreadable` |
| A field missing, malformed or not in the table | `CHECK manifest FAILED: tenant.json <dotted path>` |
| `edit_scope` reaches a reserved, policy or protected path | `CHECK manifest FAILED: tenant.json edit_scope` |
| Floors missing, not an object, or a field malformed | `CHECK manifest FAILED: floors.json unreadable`, or `floors.json <path>` |
| A required tenant check left out | `CHECK manifest FAILED: floor tenant_checks <name>` |
| Mutation break below the floor | `CHECK manifest FAILED: floor thresholds.mutation_break 95` |
| A floor path the protected-path file does not cover | `CHECK manifest FAILED: floor protected_paths <path>` |

Every other check that reads the manifest prints the same line when the manifest is broken. No existing check's line changes for this repository's manifest.

### What the batch moves

`tenant.json`, `floors.json`, `scripts/checks.ts`, `scripts/ci/producer.ts`, `specs/SPEC-001-delivery-pipeline.md` (R1 amended, "Tenant manifest" section, R239 to R241), `specs/protected-paths.txt`, `CLAUDE.md` (check order, file map, command), `README.md` (16 checks), `traceability.md`, `video/build.ts` and `video/explanations.yaml` (the manifest check in the video's order), the new `test/manifest.test.ts`, eight changed test files, and `docs/progress.json` and `docs/progress.svg` for the tree after landing.

### Preflight

In a scratch worktree at `9a2c173` with every move in `LAND.txt` applied, as `land.sh` applies them. The owner's Mac was simulated: a Homebrew-style `node@24` first on PATH under `/opt/homebrew/opt/`, a `seq` that prints `1` and `0` for `seq 0`, and a symlinked `TMPDIR`.

| Step | Result |
|---|---|
| `tsc --noEmit` | pass |
| ESLint on the moved code and every test file | pass |
| Vitest, every test | 29 files, 468 tests pass |
| manifest, secrets, allowlist, workflows, sast, trace and slides checks | pass |
| `docs/progress.json` and `docs/progress.svg` against `npm run progress` on that tree | equal |
| `git apply --check` on scenario patches that touch a moved file | none touches one |
| `npm run scenarios`, `main` at `a6c9b62` and the batch tree | the same check and line for all 19 local scenarios. On the batch tree, each scenario's worktree set `SIGNATURES_BASELINE` to the batch commit, uncommitted, to stand in for the approver's signature on the landing commit |
| signatures check | not run on the stand-in: its batch commit is unsigned, as the landing commit is until the approver signs it |

`test/doctor.test.ts` fails when `TMPDIR` or PATH holds this container's scratchpad path, whose name has 12 digits. It fails the same way on `main`, and passes with stand-in paths that hold none.

### Independent review

A validator subagent got the spec rows, the code, the tests and the diff, not this note. It could not run anything.

| Finding | Rank | Action |
|---|---|---|
| The signatures check read the manifest at HEAD and the files it names at each parent. One unsigned commit could point `protected_paths` at a new file its parent lacks, and then nothing was guarded; or point `approvers` at a new file and be judged by its own copy | Critical | Fixed. Each commit is judged by the manifest as of its parent, or by the pre-manifest names where the parent has none, and `tenant.json` and the protected-path file are always guarded. A test makes both attacks; it fails on the code before the fix |
| `edit_scope` could reach the protected-path, allowlist or SCA exception files, `tenant.json` or `floors.json` | Medium | Fixed in R239 and `readManifest`, with tests |
| An `edit_scope` entry with no trailing `/`, such as `specs`, did not overlap `specs/` | Medium | Fixed: overlaps ignore a trailing `/` |
| `specs.id` such as `a)\|(b` compiled inside the checks' group but broke out of it | Low | Fixed: `specs.id` is no longer a regular expression, and `(` is not in its form |
| With both `build` and `deploy` missing, `deploy` was named before `build.artifact`; with a bad `trace.adapter`, the adapter was named before a key the table does not name | Low | Fixed to follow the table's order, with tests |
| Floor lists may be empty, which R240 did not say | Low | R240 now says so |
| No test showed other checks printing the manifest's line, or the install, allowlist, iac and SCA paths coming from the manifest, or the signatures check with another tenant's names | Medium | Tests added for each |
| The floors require that a tenant check is defined, not what it runs: `["true"]` meets the test floor, and `install` may drop `--ignore-scripts` | High | Not fixed. Decision 0011 point 12 runs the tenant's commands, so a floor cannot judge them. The control is the approver's signature on `tenant.json`, which this batch makes a protected path. An unsigned candidate can still run a manifest command in CI before the signatures check fails, as it already can by editing `scripts/checks.ts`. That is the gap "Checks before `main`" accepts until the signatures check runs first with `main`'s code |
| The scope check's use of the manifest-named protected list at the base has no test of its own | Medium | Not fixed. R239 keeps `edit_scope` clear of every protected path, and `produces` must lie inside `edit_scope`, so no valid task reaches that branch. The task check's `invalid produces` covers it |
| The producer's commands read the manifest at HEAD, but only its pure functions are tested with another tenant | Low | Not fixed. The CLI tests commit this repository's manifest |
| The trace test uses `lib/` for both trailer paths and tagged exports | Low | Not fixed |
| The task and scope checks fail as `tenant.json unreadable` for a candidate carrying a `Task:` trailer whose merge base predates the manifest | Low | Not fixed; it fails closed, and producer deliveries branch from `main` |
| A backtracking ID pattern such as `(a+)+b` is accepted | Low | Fixed by the same change: the form has no groups, and matching never backtracks |

### Lesson

The preflight list in CLAUDE.md names tsc, ESLint, Vitest and the trace, slides and secrets checks, not sast. The batch passed all of those. Its first scenario run then failed 11 of the 19 local scenarios at the sast check, on `detect-non-literal-regexp`, so main's own checks would have failed after landing. A batch that changes `scripts/` should run the sast check in its preflight; a later CLAUDE.md change can add it.

### Landed

The owner landed the batch with `land.sh` on 2026-12-14 as `334e45d`, signed with the approver key. Candidate run 49205598317 on `candidate/land-factory-mfs` and `main` run 49206009311 passed; the deploy was skipped, as nothing deployable changed. Backlog `factory-mfs` is closed; `factory-stk` is next.

### Found outside this batch

`proposals/agent-lands-main/CLAUDE.proposed.md` was staged before the factory copy. Landed as it is, it would turn CLAUDE.md's title and purpose back to who-gets-the-keys. It needs rebuilding on the current CLAUDE.md, or dropping. `pipeline.yml` line 7 still says "fifteen ordered checks"; it is left for a later signed change.
