# factory-identity: where this repository names who-gets-the-keys

Backlog item `factory-idn`, item B of decision 0011.

## What

`git grep -n -i who-gets-the-keys` on `main` at `86d6ebe` finds 191 lines in live files and 277 in records of what happened. Each live line is marked below:

| Class | Meaning |
|---|---|
| factory | Names this repository. "When" says which item changes it: B is this batch, `owner` is prose the owner writes, a later letter is that backlog item |
| tenant | Names who-gets-the-keys as the first tenant or its AWS stack: resource, profile, state and OIDC names. They stay. D splits the stack; E moves the trust |
| keep | A backlog ID, the talk's name, the approver key's name, a fixture, or history inside a live file |

A script made the table with path and text rules, first match wins, and every line got a class. A line that holds only backlog IDs is `keep`. The predicate type, Pages URLs, OIDC refs and AWS names are rows below. The cloud-session setup line is the `README.md` line 292, `scripts/bootstrap/cloud-session-setup.sh` line 4 and `test/cloud-session-setup.test.ts` line 24 rows.

## The batch

`proposals/factory-identity/` changes every `factory`, `B` row, and keeps this repository from deploying:

| File | Change |
|---|---|
| `CLAUDE.md` | Title `# factory`; the purpose line says this is the factory, still holding the first tenant's app until `factory-mov`. The interim controls-off state stays in decision 0011, not here, because CLAUDE.md's conventions describe the controls on |
| `README.md` | The nine badges and the clone commands name `PaulDuvall/factory`; the cloud-session setup line names `factory/` |
| `scripts/bootstrap/cloud-session-setup.sh`, `test/cloud-session-setup.test.ts` | The setup line names `factory/` (SPEC-001-R211) |
| `scripts/bootstrap/github.sh`, `scripts/bootstrap/producer.sh` | `REPO` defaults to `PaulDuvall/factory` |
| `test/progress.test.ts` | The requirements badge reads this repository's `docs/progress.json` (SPEC-001-R228) |
| `docs/factory-map.html` | Its footer names this repository |
| `.github/workflows/pipeline.yml` | The deploy job also needs `github.repository == 'PaulDuvall/who-gets-the-keys'`. Every AWS role trusts who-gets-the-keys only until item E, so a deploy from here could only fail or wait for a reviewer to reject it. The roles are unchanged |
| `test/checks-before-main.test.ts` | The deploy job's expected condition (SPEC-001-R40, R232) |
| `scenarios/B10-unattested-artifact.patch` | Rebuilt on the new `pipeline.yml`: the same removed and added lines; only that context line, the hunk header and the index line differ |

No spec row states the repository condition. It narrows SPEC-001-R40 and R232, both of which still hold, and lasts only until item E, which rewrites the deploy's admission. The independent review noted this; it is not fixed, to keep the batch small.

The Pages jobs are not guarded. A Pages deploy from here publishes the factory's own site, which point 3 of decision 0011 wants, and fails harmlessly until both kits have a build. The receipt's predicate type stays until E: changing it now would break the receipt check against every attestation already signed.

Not changed, and why: the npm package names (`package.json`, the lockfiles), because the agent may not edit them and they matter to no check; `video/build.ts`'s repository label, which follows J.

## Preflight, 2026-12-13

In a scratch worktree of `main` at `86d6ebe`, with each `move:` line applied as `cat <staged> > <path>`, which keeps file modes:

| Step | Result |
|---|---|
| `tsc --noEmit` | Pass |
| ESLint on the three changed tests | Pass |
| secrets, workflows, trace, slides, test checks | Pass |
| `git apply --check` on each scenario patch that touches a moved file | B8a, B8b, B18 apply on the old patch; B10 only after its rebuild |
| Scenarios, with the moves committed | B8a `deploy-cache`, B8b `unpinned-uses`, B10 `CHECK attestation FAILED: dist/function.zip`: each as `scenarios.yaml` expects |
| Scenario B18 | Fails, on `main` as on the batch: see below |

## The signature scenarios fail on `main`

Since `b12514b` (`docs/notes/sca-2026-12-13.md`, "How it landed"), the signatures check meets that commit before a scenario's own change. On `main` at `86d6ebe`, B17, B18 and B81 fail with `CHECK signatures FAILED: unsigned change to specs/`, and B4 passes only because it expects that same line. They pass again when the signatures check starts at the baseline commit, which turning the controls back on needs anyway.

## Owner step

Terminal: your Mac, in your factory clone. Success: the last command prints a line ending `main -> main`. On anything else, paste the output to the agent.

```bash
git pull --ff-only
```

```bash
bash -c 'b=proposals/factory-identity; grep "^move: " $b/LAND.txt | while read -r _ s d; do cat "$b/$s" > "$d"; done'
```

```bash
git rm -r -q proposals/factory-identity && git add -u && \
  git commit -q -m 'identity: this repository is the factory' -m 'Spec: SPEC-001-R40'
```

```bash
git push origin main
```

## How it landed

The owner ran the owner step on 2026-12-13, and `main` moved from `8fab35c` to `1f833bc`. Each moved file equals its staged copy, and the three scripts kept mode 100755. On `1f833bc`, the secrets, workflows, lint, typecheck, trace, slides and test checks pass. Backlog `factory-idn` is closed.

## Table: live files

| File | Line | Class | When | Why |
|---|---|---|---|---|
| `.github/workflows/factory-video.yml` | 8 | factory | J | Pages URL; the site moves here in J |
| `.github/workflows/issue-triage.yml` | 8 | keep |  | backlog ID, a name not a place |
| `.github/workflows/pages.yml` | 1 | factory | J | Pages URL; the site moves here in J |
| `.github/workflows/pipeline.yml` | 113 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `.github/workflows/pipeline.yml` | 244 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `.github/workflows/practices-carousel.yml` | 7 | factory | J | Pages URL; the site moves here in J |
| `CLAUDE.md` | 1 | factory | B, staged | the agent's instructions name the repository |
| `CLAUDE.md` | 93 | keep |  | backlog ID, a name not a place |
| `README.md` | 1 | factory | owner | title, prose the owner writes |
| `README.md` | 3 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 4 | factory | B | badge, link or clone command for this repository |
| `README.md` | 5 | factory | B | badge, link or clone command for this repository |
| `README.md` | 6 | factory | B | badge, link or clone command for this repository |
| `README.md` | 7 | factory | B | badge, link or clone command for this repository |
| `README.md` | 8 | factory | B | badge, link or clone command for this repository |
| `README.md` | 9 | factory | B | badge, link or clone command for this repository |
| `README.md` | 10 | factory | B | badge, link or clone command for this repository |
| `README.md` | 11 | factory | B | badge, link or clone command for this repository |
| `README.md` | 12 | factory | B | badge, link or clone command for this repository |
| `README.md` | 16 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 18 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 20 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 23 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 24 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 56 | factory | B | badge, link or clone command for this repository |
| `README.md` | 57 | factory | B | badge, link or clone command for this repository |
| `README.md` | 165 | keep |  | backlog ID, a name not a place |
| `README.md` | 171 | keep |  | backlog ID, a name not a place |
| `README.md` | 258 | tenant | D | AWS resource or profile name |
| `README.md` | 265 | tenant | D | AWS resource or profile name |
| `README.md` | 266 | tenant | D | AWS resource or profile name |
| `README.md` | 271 | tenant | D | AWS resource or profile name |
| `README.md` | 284 | factory | owner | names the cloud environment; prose the owner writes |
| `README.md` | 292 | factory | B | cloud-session setup line (SPEC-001-R211) |
| `README.md` | 299 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 305 | factory | J | Pages URL; the site moves here in J |
| `README.md` | 306 | factory | J | video artifacts and runs live in who-gets-the-keys until J |
| `README.md` | 311 | factory | J | video artifacts and runs live in who-gets-the-keys until J |
| `docs/deviations.md` | 15 | tenant | E | OIDC trust; roles trust who-gets-the-keys only until E |
| `docs/factory-map.html` | 691 | factory | B | footer naming the repository |
| `docs/factory-map.md` | 54 | keep |  | backlog ID, a name not a place |
| `factory-video/README.md` | 5 | factory | J | Pages URL; the site moves here in J |
| `factory-video/README.md` | 35 | factory | J | Pages URL; the site moves here in J |
| `factory-video/README.md` | 41 | factory | J | Pages URL; the site moves here in J |
| `factory-video/README.md` | 42 | factory | J | video artifacts and runs live in who-gets-the-keys until J |
| `factory-video/README.md` | 47 | factory | J | video artifacts and runs live in who-gets-the-keys until J |
| `factory-video/README.md` | 51 | factory | J | video artifacts and runs live in who-gets-the-keys until J |
| `factory-video/README.md` | 194 | keep |  | history of the video kit |
| `factory-video/README.md` | 276 | keep |  | history of the video kit |
| `factory-video/README.md` | 305 | keep |  | history of the video kit |
| `factory-video/README.md` | 337 | keep |  | history of the video kit |
| `factory-video/claims.json` | 73 | keep |  | backlog ID, a name not a place |
| `factory-video/claims.json` | 81 | keep |  | backlog ID, a name not a place |
| `factory-video/claims.json` | 136 | keep |  | backlog ID, a name not a place |
| `factory-video/scene.js` | 19 | keep |  | history of the video kit |
| `infra/org/main.tf` | 13 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 31 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 32 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 33 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 45 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 51 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 68 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 70 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 78 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 87 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 88 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 89 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 90 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 91 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/org/main.tf` | 92 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 52 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 213 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 243 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 273 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 311 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 331 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/iam.tf` | 433 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 5 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 6 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 9 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 13 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 38 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 70 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 129 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 160 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/main.tf` | 170 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/variables.tf` | 10 | tenant | E | OIDC trust; roles trust who-gets-the-keys only until E |
| `infra/sandbox/variables.tf` | 16 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/versions.tf` | 12 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `infra/sandbox/versions.tf` | 26 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `package-lock.json` | 2 | factory | J | npm package name; the agent may not edit package files |
| `package-lock.json` | 8 | factory | J | npm package name; the agent may not edit package files |
| `package.json` | 2 | factory | J | npm package name; the agent may not edit package files |
| `practices-carousel/README.md` | 39 | keep |  | the talk's name on its carousel file |
| `practices-carousel/README.md` | 46 | factory | J | Pages URL; the site moves here in J |
| `practices-carousel/lib.mjs` | 15 | keep |  | the talk's name on its carousel file |
| `practices-carousel/receipt-proof.mjs` | 42 | factory | E | receipt evidence repository |
| `practices-carousel/receipt-proof.mjs` | 56 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `practices-carousel/receipt-proof.mjs` | 64 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `practices-carousel/render.mjs` | 9 | keep |  | the talk's name on its carousel file |
| `scenarios/B10-unattested-artifact.patch` | 32 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `scenarios/on-demand.sh` | 17 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scenarios/on-demand.sh` | 28 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 12 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 13 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 14 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 373 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 374 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 409 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 508 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 558 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 658 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws-setup.sh` | 659 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 13 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 50 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 51 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 137 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 145 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 148 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 149 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/aws.sh` | 150 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/cloud-session-setup.sh` | 4 | factory | B | cloud-session setup line (SPEC-001-R211) |
| `scripts/bootstrap/doctor.sh` | 214 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `scripts/bootstrap/github.sh` | 4 | factory | B | default repository for an owner script |
| `scripts/bootstrap/producer.sh` | 25 | factory | B | default repository for an owner script |
| `scripts/bootstrap/rotate-approver-key.sh` | 109 | keep |  | the approver key's FIDO2 application name; changing it means a new key |
| `scripts/bootstrap/rotate-approver-key.sh` | 114 | keep |  | the approver key's FIDO2 application name; changing it means a new key |
| `scripts/bootstrap/rotate-approver-key.sh` | 131 | keep |  | the approver key's FIDO2 application name; changing it means a new key |
| `scripts/bootstrap/rotate-approver-key.sh` | 199 | keep |  | the approver key's FIDO2 application name; changing it means a new key |
| `scripts/checks.ts` | 437 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `scripts/checks.ts` | 1015 | factory | E | local fallback for the receipt and attestation repository |
| `scripts/checks.ts` | 1021 | factory | E | local fallback for the receipt and attestation repository |
| `specs/SPEC-001-delivery-pipeline.md` | 30 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 36 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 94 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 119 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 127 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `specs/SPEC-001-delivery-pipeline.md` | 129 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 140 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 141 | tenant | E | OIDC trust; roles trust who-gets-the-keys only until E |
| `specs/SPEC-001-delivery-pipeline.md` | 171 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `specs/SPEC-001-delivery-pipeline.md` | 175 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 190 | keep |  | backlog ID, a name not a place |
| `specs/SPEC-001-delivery-pipeline.md` | 198 | factory | J | Pages URL; the site moves here in J |
| `specs/SPEC-001-delivery-pipeline.md` | 199 | factory | J | Pages URL; the site moves here in J |
| `specs/sca-exceptions.md` | 32 | keep |  | backlog ID, a name not a place |
| `test/aws-setup.test.ts` | 16 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 17 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 18 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 23 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 24 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 25 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 26 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 130 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 131 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 132 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 134 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 242 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 281 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 282 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 283 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 284 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 469 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 478 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 683 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 751 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/aws-setup.test.ts` | 822 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/break-glass.test.ts` | 32 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/break-glass.test.ts` | 121 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/cloud-session-setup.test.ts` | 24 | factory | B | cloud-session setup line (SPEC-001-R211) |
| `test/doctor.test.ts` | 91 | keep |  | backlog ID, a name not a place |
| `test/doctor.test.ts` | 113 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/factory-pages.test.ts` | 197 | factory | J | Pages URL; the site moves here in J |
| `test/issue-triage.test.ts` | 8 | keep |  | backlog ID, a name not a place |
| `test/pipe-early-exit.test.ts` | 8 | keep |  | backlog ID, a name not a place |
| `test/producer-script.test.ts` | 47 | factory | J | repository label on the walkthrough page, or npm package name in a fixture |
| `test/producer.test.ts` | 186 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/producer.test.ts` | 206 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/producer.test.ts` | 677 | tenant | D | AWS resource, profile or state name in the sandbox account |
| `test/progress.test.ts` | 126 | factory | B | badge URL (SPEC-001-R228) |
| `test/receipt.test.ts` | 39 | factory | E | receipt predicate type; the receipt schema is factory policy |
| `test/site-pages.test.ts` | 49 | keep |  | the talk's name on its carousel file |
| `test/site-pages.test.ts` | 310 | factory | J | Pages URL; the site moves here in J |
| `test/site-pages.test.ts` | 311 | factory | J | Pages URL; the site moves here in J |
| `test/test-check.test.ts` | 10 | keep |  | backlog ID, a name not a place |
| `test/video.test.ts` | 22 | factory | J | repository label on the walkthrough page, or npm package name in a fixture |
| `video/build.ts` | 97 | factory | J | repository label on the walkthrough page, or npm package name in a fixture |
| `video/build.ts` | 111 | factory | J | repository label on the walkthrough page, or npm package name in a fixture |
| `video/record/package-lock.json` | 2 | factory | J | npm package name; the agent may not edit package files |
| `video/record/package-lock.json` | 7 | factory | J | npm package name; the agent may not edit package files |
| `video/record/package.json` | 2 | factory | J | npm package name; the agent may not edit package files |

## Table: records

These name who-gets-the-keys as history and stay as written.

| File | Mentions |
|---|---|
| `.tasks/backlog.jsonl` | 71 |
| `docs/decisions/0002-agent-receipt.md` | 4 |
| `docs/decisions/0003-approver-key.md` | 3 |
| `docs/decisions/0004-factory-model.md` | 4 |
| `docs/decisions/0006-video-alignment.md` | 13 |
| `docs/decisions/0007-break-glass-mfa.md` | 11 |
| `docs/decisions/0008-factory-video-kit.md` | 8 |
| `docs/decisions/0010-approval-policy.md` | 4 |
| `docs/decisions/0011-factory-and-tenants.md` | 4 |
| `docs/factory-log.md` | 4 |
| `docs/notes/alarm-key.md` | 8 |
| `docs/notes/autonomous-run-2026-11-08.md` | 12 |
| `docs/notes/break-glass-mfa.md` | 9 |
| `docs/notes/carry-over-2026-11-07.md` | 2 |
| `docs/notes/cloud-session-setup.md` | 1 |
| `docs/notes/deploy-paths.md` | 2 |
| `docs/notes/factory-pages.md` | 4 |
| `docs/notes/factory-video-gaps.md` | 2 |
| `docs/notes/k9s-kokoro-separate-program.md` | 1 |
| `docs/notes/land-presign.md` | 2 |
| `docs/notes/npmrc-node-options.md` | 1 |
| `docs/notes/owner-queue-handoff-2026-11-11.md` | 7 |
| `docs/notes/owner-queue-handoff-2026-11-13.md` | 5 |
| `docs/notes/owner-queue-lessons-2026-11-10.md` | 13 |
| `docs/notes/owner-rules.md` | 1 |
| `docs/notes/owner-tooling.md` | 1 |
| `docs/notes/pages-site.md` | 2 |
| `docs/notes/practices-carousel.md` | 3 |
| `docs/notes/progress.md` | 1 |
| `docs/notes/q7m.md` | 1 |
| `docs/notes/role-arn-secrets.md` | 1 |
| `docs/notes/rollback-2026-11-15.md` | 2 |
| `docs/notes/sandbox-gate.md` | 4 |
| `docs/notes/sca-2026-12-13.md` | 2 |
| `docs/notes/sca-expiry-warning.md` | 1 |
| `docs/notes/sca-fc5q.md` | 1 |
| `docs/notes/sca-renewal-2027-01.md` | 3 |
| `docs/notes/spec-to-production-factory.md` | 1 |
| `docs/notes/t5f.md` | 1 |
| `docs/notes/tracer-2-lessons.md` | 14 |
| `docs/notes/tracer-2-t2-producer.md` | 5 |
| `docs/notes/tracer-2-t3-landing.md` | 1 |
| `docs/notes/tracer-2-t3a.md` | 2 |
| `docs/notes/tracer-2-t4.md` | 2 |
| `docs/notes/tracer-2.md` | 8 |
| `docs/verification.md` | 3 |
| `factory-video/spec-sync-prompt.md` | 3 |
| `practices-carousel/evidence/provenance-v2.statement.json` | 1 |
| `practices-carousel/evidence/slsa-provenance-v1.statement.json` | 1 |
| `practices-carousel/prompt.md` | 4 |
| `proposals/agent-lands-main/CLAUDE.proposed.md` | 3 |
| `proposals/agent-lands-main/docs/factory-map.md` | 1 |
| `proposals/video-alignment/SPEC-001-delivery-pipeline.md` | 9 |
