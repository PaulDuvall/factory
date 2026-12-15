# factory-vrf-1: two roots

Landed as `fb43078`, signed by the approver: candidate run 49433690864, main run 49434188479, deploy skipped.

Batch `proposals/factory-vrf-1/`, slice vrf-1 of backlog `factory-vrf` (checkpoint `docs/notes/factory-vrf.md`). It needs an approver's signature: it changes `specs/` and `scripts/checks.ts`. No workflow and no AWS change, so there is no deploy to approve beyond the usual `sandbox` one, and nothing for the owner to apply.

## What lands

| File | Change |
|---|---|
| `scripts/checks.ts` | `FACTORY_ROOT`, the checkout that holds the script. The checks read the factory's own files from there and the tenant's from the working directory (SPEC-001-R241) |
| `scripts/checks.ts` | The universal checks stop reading tenant scanner configuration (SPEC-001-R2, R4, R9, R10) |
| `scripts/checks.ts` | The sca check reads the exceptions file from the manifest's `sca_exceptions`, the receipt check judges IDs with `specs.id`, and the irreversible check reads the manifest's `approvers` (SPEC-001-R241) |
| `scripts/checks.ts` | The script runs when started through a path with a space, a link or a non-ASCII character. It used to exit 0 and run nothing (review finding 1) |
| `specs/SPEC-001-delivery-pipeline.md` | R2, R4, R8, R9, R10, R240 and R241 amended; the "Tenant manifest" intro says where each file sits |
| `test/two-roots.test.ts` | New: runs the real `scripts/checks.ts` in a synthetic tenant, with `#!/bin/sh` stand-ins for the six scanners that record their arguments |
| `test/checks.test.ts`, `test/manifest.test.ts` | The receipt test's directory gets a `tenant.json`; the floors cases call `manifestCheck(tenant, factory)` |
| `traceability.md` | Rows R1, R2, R4, R8, R9, R10, R13 and R241 name `test/two-roots.test.ts` |

In this repository the two roots are the same tree, so every check reads what it read before.

### The factory's files

`floors.json`, `.gitleaks.toml`, `.semgrepignore`, `.tflint.hcl`, `practices.yaml`, the slide snapshot, `scenarios/scenarios.yaml`, the files `practices.yaml` lists, and the three workflows the factory-own workflow rules judge (`pipeline.yml` for `deploy-cache` and `npm-run`, `issue-triage.yml` and `scenarios.yml` for `replay-parity`). zizmor itself still audits the tenant's `.github/workflows/`.

### Tenant configuration the checks now refuse or ignore

| Tool | What a tenant could do before | Now |
|---|---|---|
| gitleaks 8.30.1 | A root `.gitleaksignore` hides a finding by fingerprint; a `gitleaks:allow` comment hides its line | The secrets check fails as `.gitleaksignore`, a dangling link included, before gitleaks runs; `--ignore-gitleaks-allow` |
| zizmor 1.31.1 | A `zizmor.yml` disables or ignores an audit; a `# zizmor: ignore[...]` comment hides a finding | `--no-config` and `--no-ignores` |
| semgrep 1.189.0 | A root or nested `.semgrepignore` hides files from the scan | `--x-ignore-semgrepignore-files`, and each factory pattern as `--exclude` |
| osv-scanner 2.7.0 | An `osv-scanner.toml` beside a lockfile ignores an advisory with no expiry and no evidence | Always one `--config`: the exceptions file, or an empty file |

None of these files or comments exists in this repository today, so nothing it holds changes. A `nosemgrep` comment still hides its line: `infra/factory/iam.tf` holds two reviewed ones, so `--disable-nosem` would fail this repository.

## Where the build differs from the checkpoint

- The checkpoint put the manifest's `build` and `deploy` fields in vrf-1. They move to the slice that rewrites `pipeline.yml`, so the workflow changes once and each field ships in the landing that uses it. The B10 harness build is unchanged.
- `npm run practices` writes `docs/practices.md` in the working directory, as before. It is the factory's own generator, run at its own root, not a check; reading the factory root made `test/progress.test.ts` write into the checkout.
- The `REQUIRED_SIGNATURE_FLAGS` fallback stays as it is. With no constant it gives touch only, the same as the constant today. Revisit at `factory-rel`.

## Scanner facts, read 2026-12-14

| Fact | Source |
|---|---|
| gitleaks: "You can ignore specific findings by creating a `.gitleaksignore` file at the root of your repo." `--ignore-gitleaks-allow`: "ignore gitleaks:allow comments" | https://github.com/gitleaks/gitleaks (README) |
| gitleaks 8.30.1 read `.gitleaksignore` at the root of the scanned directory whatever `--gitleaks-ignore-path` named, and ignored a nested one | Observed in this session's container |
| zizmor: findings can be ignored "via either special ignore comments _or_ a `zizmor.yml` configuration file"; "you can pass `--no-ignores` during audits" (v1.25.0 and later) | https://docs.zizmor.sh/usage/ |
| zizmor 1.31.1 `--help`: `--no-config` "Disable all configuration loading". This repository's workflows pass with both flags | Observed |
| semgrep: "Create a `.semgrepignore` file in your repository's root directory or your project's working directory"; a `nosemgrep` comment ignores a finding | https://semgrep.dev/docs/ignoring-files-folders-code |
| semgrep 1.181.0 and 1.189.0 `--help`: `--x-ignore-semgrepignore-files` "[INTERNAL] Ignore all '.semgrepignore' files found in the project tree ... THIS OPTION IS NOT PART OF THE SEMGREP API AND MAY CHANGE OR DISAPPEAR WITHOUT NOTICE." With it and the factory's patterns as `--exclude`, this repository's target list was the same 218 files as before | Observed |
| osv-scanner: "place an osv-scanner.toml file in the scanned file's directory"; "pass the `--config=/path/to/config.toml` flag ... and ignore `osv-scanner.toml` in all directories" | https://google.github.io/osv-scanner/configuration/ |
| osv-scanner 2.7.0, lodash 4.17.20 fixture with an `osv-scanner.toml` beside its lockfile: 0 results; with `--config` naming an empty file: 4 | Observed |

### Real scanners against tenant suppressions

The stand-in tests show the flags are passed, not that the scanners obey them (review finding 4). So a one-time probe on 2026-12-14 made four tenants, each with a planted finding and the suppressions a tenant controls, and ran the batch's `scripts/checks.ts` from the factory checkout with the tenant as working directory. The planted findings came from the B5 and B12 patches, an unpinned `actions/checkout@v4`, and a `lodash` 4.17.20 lockfile.

| Tenant holds | With this batch | Before |
|---|---|---|
| `// gitleaks:allow` on the secret's line, a nested `.gitleaksignore` | `CHECK secrets FAILED: telegram-bot-api-token` | gitleaks with main's flags: exit 0 |
| `# zizmor: ignore[unpinned-uses]`, `zizmor.yml` and `.github/zizmor.yml` disabling the audit | `CHECK workflows FAILED: unpinned-uses` | zizmor with main's flags: exit 0 |
| `.semgrepignore` holding `src/`, `src/.semgrepignore` holding `*` | `CHECK sast FAILED: javascript.lang.security.detect-child-process.detect-child-process` | main's `scripts/checks.ts`: exit 0 |
| `osv-scanner.toml` beside the lockfile ignoring `lodash`, no exceptions file | `CHECK sca FAILED: GHSA-r5fr-rjxr-66jc` | main's `scripts/checks.ts`: exit 0 |

main's script could not run the gitleaks and zizmor cases from a separate tenant at all, because it read `.gitleaks.toml` and the factory's workflows from the working directory, so those two rows ran each tool with main's flags instead.

### Risk: semgrep's internal option

semgrep may drop `--x-ignore-semgrepignore-files`. The pin in `scripts/ci/requirements.txt` holds it at 1.189.0, and an unknown option makes semgrep exit nonzero, so the sast check fails closed as `semgrep error`; it never scans less. Before a semgrep bump, run `semgrep scan --help` and look for it. The fallback is to refuse any tenant `.semgrepignore` outside the factory's, as the secrets check refuses `.gitleaksignore`, which works once the factory and the tenant are two trees (`factory-mov`).

## Preflight

Scratch worktree at `24eff04` with the batch applied, on the Mac stand-in (Homebrew-style `node@24`, BSD-style `seq`):

| Step | Result |
|---|---|
| `tsc --noEmit -p .` | pass |
| ESLint on `scripts/checks.ts` and the three test files | pass |
| Checks manifest, secrets, workflows, iac, sast, sca, trace, slides | pass |
| Vitest, every file | 497 tests pass, after the review's fixes |
| `git apply --check` on scenario patches touching a moved file | none touches one |
| Scenarios B5, B6, B8a, B8b, B12, B13 from a local, unpushed commit of the batch | each fails at its check with its expected line, before and after the review's fixes |
| `npm run progress` | no change |

## Review

An independent validator read the diff, main's script and the spec rows on 2026-12-14. Its findings, and what happened to each:

| # | Finding | Outcome |
|---|---|---|
| 1 | The main guard compared `import.meta.url` with `file://` and `process.argv[1]`. Through a path with a space, a link or a non-ASCII character the script ran nothing and exited 0, so every check passed. It was there before, and two roots makes it reachable | Fixed: real paths are compared. A test starts the script through a link named `my factory` |
| 2 | The signatures check reads `REQUIRED_SIGNATURE_FLAGS` from `scripts/checks.ts` in the tenant's history, so a tenant without that file requires a touch only | Not fixed. It lowers nothing today: the constant is a touch, and the fallback ORs a touch in. R241 now says so, until `factory-rel`, which decides how a tenant's commits meet the factory's signing rules. `SIGNATURES_BASELINE` names a commit in this repository and judges nothing in another |
| 3 | No test pinned the receipt's `specs.id`, the irreversible check's `approvers` or the slides check's factory files; `receiptRecord` fell back to this repository's ID form | Fixed: three tests, and `receiptRecord` takes its matcher with no default. Each test fails when its fix is reverted |
| 4 | The stand-ins prove the flags are passed, not obeyed | Answered with the real-scanner probe above. Not a test: the owner's preflight runs on a Mac without the scanners, and semgrep and osv-scanner need the network |
| 5 | `deploy-cache`, `npm-run` and `replay-parity` no longer judge the tenant's workflows | By design: they judge the factory's pipeline. In vrf-2 the tenant's `pipeline.yml` is a caller of `verify.yml`, and admission decides what a caller may hold |
| 6 | Tenant suppressions that remain | `nosemgrep` and `# tflint-ignore` comments still hide their lines. The factory's `.semgrepignore` patterns, `test/`, `build/`, `dist/` and the rest, apply to tenant paths; semgrep's default template skips the same kinds of path. `:include .gitignore` is dropped because semgrep skips git-ignored files itself |
| - | R9 did not say blank lines, comments and directives are left out; R241's "the slide snapshot stays this repository's own" read oddly beside two roots | Reworded |
| - | A missing factory file makes slides or workflows throw with no failure line | Not fixed: it was so before, it fails closed with a nonzero exit, and it means the factory's own checkout is broken |

The same main guard is in `scripts/receipt.ts`, `scenarios/run.ts`, `scripts/bootstrap/rewrite-history.ts` and `video/build.ts`. `scripts/receipt.ts` runs from the factory's checkout once vrf-2 lands, so vrf-2 fixes it; the other three run only from this repository's root.
