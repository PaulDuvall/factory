# Factory log

The evidence for loosening or tightening an approval (decision 0010, section 4). It holds one row for each human approval, each rejection of a change whose checks passed, and each escaped defect.

The agent keeps it by hand, from the `land.sh` summaries the owner pastes. It does so until decision 0004's rejection job writes the rows itself.

- **Loosen:** a class of change drops one tier after 60 approvals in a row with no rejection.
- **Tighten:** an escaped defect moves its class up one tier. The agent stages that change under `proposals/`, and the owner signs it. Where the class already needs this repository's top tier, one signature, a new check answers the escape instead.

The count starts on 2026-11-16, the day decision 0010 started this log. Rows dated earlier are summaries from the specs, the backlog and git history, and do not count toward the 60.

## Approvals

| Date | Commit | Approval | What it covered | Outcome | Caught what the checks missed |
|---|---|---|---|---|---|
| 2026-11-11 to 2026-11-13 | 11 pushes to `main` | `sandbox` reviewer | Deploys whose Terraform plans changed nothing | 11 approved | Nothing. SPEC-001-R232 then stopped asking for this approval. Source: SPEC-001-R232 counts 11; backlog `who-gets-the-keys-g4e`, filed earlier, counts 10 approved and an 11th waiting |
| 2026-11-13 to 2026-11-15 | `894c313`, `4e7c522`, `fc97f75`, `1d623a3`, `f3cf854`, `639e83a`, `a997f83` | Approver signature | Seven signed batches: specs, the pipeline and the practices carousel | Approved | Not recorded. The `sandbox` approval of `894c313`'s deploy, deployment 7774819187, is cited in backlog `who-gets-the-keys-b7e` |
| 2026-11-16 | `46d402d` | Approver signature | Batch `t5f`: SPEC-001-R15, `scripts/checks.ts`, five shell scripts, three tests and `traceability.md` | Approved, with no change asked | Nothing recorded |
| 2026-11-16 | `1b89747` | Approver signature | Batch `approval-policy`: `CLAUDE.md`'s section "Questions and approvals" | Approved, with no change asked | Nothing recorded |
| 2026-11-17 | `24f44d0` | Approver signature | Batch `q7m`: SPEC-001-R237 and R238, the triage workflow, its test file, traceability, the slide reconciliation row and the progress files | Approved, with no change asked | Nothing recorded. Its first candidate run failed on a new advisory, GHSA-fc5q-39xc-vjpf, which the batch did not touch |
| 2026-11-17 | `348e91c` | Approver signature, on a commit made by hand | The SCA exception for GHSA-fc5q-39xc-vjpf, on top of `24f44d0` | Approved | Nothing recorded. No cue to touch the key was printed: backlog `who-gets-the-keys-j5j` |
| 2026-11-20 | `e27db6d` | Approver signature, on a commit made by hand | The SCA exception for GHSA-qx49-fqc8-xw99, and removal of the withdrawn GHSA-fc5q-39xc-vjpf's exception | Approved | Nothing recorded. The command printed the touch cue before git signed, as `docs/notes/sca-fc5q.md` asked; the owner asked the same day to stop running the rest on the laptop: backlog `who-gets-the-keys-r8s` |

| 2026-12-13 | `b12514b`, `421f418`, `1f833bc` | None: Actions was off and no ruleset protected `main` | The sca fixes and exceptions, semgrep 1.189.0 in `scripts/ci/`, and the factory identity. No approver key signed them | Pushed to `main` by hand | Not an approval. Batch `signatures-baseline` exempts exactly these three; the signatures check judges every later commit |
| 2026-12-14 | `d894cd9` | Approver signature | Batch `signatures-baseline`: SPEC-001-R12, `scripts/checks.ts`, `test/checks.test.ts` | Approved, with no change asked | Nothing. `land.sh`'s preflight on the owner's Mac caught a test that failed only on macOS before signing; fixed in `d517d52` |
| 2026-12-14 | `334e45d` | Approver signature | Batch `factory-mfs`: `tenant.json`, `floors.json`, the manifest check, SPEC-001-R239 to R241 and R1, `scripts/checks.ts`, `scripts/ci/producer.ts`, `CLAUDE.md`. Candidate run 49205598317, main run 49206009311, deploy skipped | Approved, with no change asked | Nothing at signing. Before it, the independent review found the signatures check could be led to guard nothing, and the scenario run found the sast check failing on regular expressions built from the manifest; both were fixed in the batch |
| 2026-12-14 | `a713bbb` | Approver signature | Batch `factory-doc`: SPEC-001-R235 and R236, the README, the video and carousel READMEs, three workflow comments and two tests name this repository's own site, `https://paulduvall.github.io/factory/`, and its own factory-video runs. Candidate run 49351335304, main run 49352120266, deploy skipped | Approved, with no change asked | Nothing at signing. Before it, the independent review found one ambiguous word in R235, fixed |
| 2026-12-14 | `8259652` | Approver signature | Batch `factory-stk`: `infra/sandbox` split into a factory stack, `infra/factory`, and a tenant stack, SPEC-001-R242 and the amended R86 and R217, `scripts/bootstrap/split-stacks.sh`, `aws-setup.sh`, `aws.sh`, `github.sh`, `tenant.json`'s `iac`, `CLAUDE.md`. Candidate run 49368576179, main run 49369231010, deploy skipped | Approved, with no change asked | Nothing at signing. Before it, the independent review found that a plan that created or deleted, followed by one that failed, left the move in place, and that `aws-setup.sh` could plan deleting the seven before the split; both were fixed in the batch |
| 2026-12-14 | `fb43078` | Approver signature | Batch `factory-vrf-1`: two roots, so `scripts/checks.ts` reads the factory's own files from its checkout and the tenant's from the working directory, and the universal checks stop reading tenant scanner configuration; SPEC-001-R2, R4, R8, R9, R10, R240 and R241 amended, `test/two-roots.test.ts`. Candidate run 49433690864, main run 49434188479, deploy skipped | Approved, with no change asked | Nothing at signing. Before it, the independent review found that `scripts/checks.ts` ran nothing and exited 0 when started through a path with a space or a link, and that three tenant facts had no test; both were fixed in the batch |
| 2026-12-15 | Tenant `PaulDuvall/factory-tenant-export`, `6d4733e` | Approver signature | The tenant's seed: a copy of the export app, `tenant.json`, its protected paths, approvers and SCA exceptions, and the workflow that runs the factory's checks (`docs/notes/factory-tenant-tracer.md`) | Approved. A first copy, `6598938`, was signed with the owner's software key, and the tenant's signatures check refused it in run 49602956324 | Nothing recorded |
| 2026-12-15 | `e39e386` | Approver signature | Batch `tenant-verify`: `.github/workflows/verify.yml`, the factory's checks as a reusable workflow a tenant calls, SPEC-001-R243, its test, traceability, the progress record and two `CLAUDE.md` lines (`docs/notes/tenant-verify.md`) | Approved, with no change asked. Candidate run 49623951840 and main run 49624588753 passed, deploy skipped | Nothing recorded |
| 2026-12-15 | Tenant `PaulDuvall/factory-tenant-export`, `1655401` | Approver signature | The tenant's `factory.yml` calls the factory's `verify.yml` at `e39e386` (`docs/notes/tenant-verify.md`) | Approved, with no change asked. Candidate run 49626826450 and main run 49627414401 passed, as `checks / verify` | Nothing recorded |
| 2026-12-15 | Tenant `PaulDuvall/factory-tenant-export`, `8c4db5d`, `0cdbd38` | Approver signature | The tenant's deploy: a copy of `infra/sandbox`, `tenant.json` build and deploy fields, `infra/` protected, and build, attest and deploy jobs (`docs/notes/tenant-deploy.md`); then `semver` 7.8.6 for GHSA-rfgr-cjwv-66j6, published at 21:16 UTC that day, which failed the first candidate run 49658328278 | Approved, with no change asked. Candidate run 49658992406 passed checks, build and attest; the deploy runs only on `main` | Nothing recorded |
| 2026-12-15 | `6780397` | Approver signature | `land.sh --lockfile semver`: `semver` 7.8.5 to 7.8.6 for GHSA-rfgr-cjwv-66j6 | Approved, with no change asked. Candidate run 49660152394 and main run 49660868253 passed, deploy skipped | Nothing recorded |

## Rejections after the checks passed

None recorded.

## Escaped defects

| Found | Introduced by | Its approval | Defect | Fixed by | Tier change |
|---|---|---|---|---|---|
| 2026-11-15, pipeline run 274 | `1d6aed9`, 2026-11-12, batch `k7d` | Approver signature, as for every change to `scripts/bootstrap/` | `doctor.sh` piped `printf` into `grep -q` under `pipefail`. When `printf` died of SIGPIPE, the doctor reported no security-key type and stopped `land.sh`. It failed 4 of 29 loaded full test runs in a cloud session (`docs/notes/t5f.md`) | `46d402d`, batch `t5f`. The new check is `test/pipe-early-exit.test.ts` | None. The class already needs one signature, the top tier here, so a new check answered it |
