# factory-vrf-1: two roots

Batch `proposals/factory-vrf-1/`, slice vrf-1 of backlog `factory-vrf` (checkpoint `docs/notes/factory-vrf.md`). It needs an approver's signature: it changes `specs/` and `scripts/checks.ts`. No workflow and no AWS change, so there is no deploy to approve beyond the usual `sandbox` one, and nothing for the owner to apply.

## What lands

| File | Change |
|---|---|
| `scripts/checks.ts` | `FACTORY_ROOT`, the checkout that holds the script. The checks read the factory's own files from there and the tenant's from the working directory (SPEC-001-R241) |
| `scripts/checks.ts` | The universal checks stop reading tenant scanner configuration (SPEC-001-R2, R4, R9, R10) |
| `scripts/checks.ts` | The sca check reads the exceptions file from the manifest's `sca_exceptions`, the receipt check judges IDs with `specs.id`, and the irreversible check reads the manifest's `approvers` (SPEC-001-R241) |
| `specs/SPEC-001-delivery-pipeline.md` | R2, R4, R8, R9, R10, R240 and R241 amended; the "Tenant manifest" intro says where each file sits |
| `test/two-roots.test.ts` | New: runs the real `scripts/checks.ts` in a synthetic tenant, with `#!/bin/sh` stand-ins for the six scanners that record their arguments |
| `test/checks.test.ts`, `test/manifest.test.ts` | The receipt test's directory gets a `tenant.json`; the floors cases call `manifestCheck(tenant, factory)` |
| `traceability.md` | The six amended rows name `test/two-roots.test.ts` |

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

### Risk: semgrep's internal option

semgrep may drop `--x-ignore-semgrepignore-files`. The pin in `scripts/ci/requirements.txt` holds it at 1.189.0, and an unknown option makes semgrep exit nonzero, so the sast check fails closed as `semgrep error`; it never scans less. Before a semgrep bump, run `semgrep scan --help` and look for it. The fallback is to refuse any tenant `.semgrepignore` outside the factory's, as the secrets check refuses `.gitleaksignore`, which works once the factory and the tenant are two trees (`factory-mov`).

## Preflight

Scratch worktree at `24eff04` with the batch applied, on the Mac stand-in (Homebrew-style `node@24`, BSD-style `seq`):

| Step | Result |
|---|---|
| `tsc --noEmit -p .` | pass |
| ESLint on `scripts/checks.ts` and the three test files | pass |
| Checks manifest, secrets, workflows, iac, sast, sca, trace, slides | pass |
| Vitest, every file | 494 tests pass |
| `git apply --check` on scenario patches touching a moved file | none touches one |
| Scenarios B5, B6, B8a, B8b, B12, B13 from a local, unpushed commit of the batch | each fails at its check with its expected line |
| `npm run progress` | no change |

## Review

Pending.
