# Autonomous run, 2026-12-13

The owner was away. Goal: a clean baseline. Owner overrides for this run: Actions is off and no ruleset protects `main`, so agent commits go straight to `main`; nothing is asked; no new features.

Status: done on 2026-12-14. Every goal is met; the owner queue below has run.

## Goal and state

| # | Done when | State |
|---|---|---|
| 1 | `node scripts/checks.ts` passes all fifteen checks, and task and scope pass | Done: all pass locally on `d894cd9` |
| 2 | `npm run scenarios` gives every scenario its expected line | Done: `main`'s `scenarios` run 49184930559 passed its `local scenarios` and B9 replay jobs |
| 3 | OSV reports nothing outside `specs/sca-exceptions.toml`; each exception has the five reason lines | Done: sca passes on `main` |
| 4 | Signatures check starts at the baseline; R12 amended; row, code, test as one batch | Done: `d894cd9`, signed |
| 5 | Owner steps turn Actions and the ruleset back on, in order, ending with a green pipeline run on `main` | Done: Actions on; `main` run 49184930512 green; ruleset `protect main` created |

## Log

| Time (UTC) | Step | Result |
|---|---|---|
| 22:55 | Sync | `main` = session branch = `338d6d8`, clean tree. Highest SPEC-001 ID on every branch: R238. No new ID needed: R12 is amended |
| 22:58 | Unsigned protected commits since the copy | Exactly three: `b12514b`, `421f418`, `1f833bc`. Every earlier commit passes signatures |
| 23:05 | First design: a missing baseline fails the check | 5 tests in `test/signatures.test.ts` failed: they run the check in temporary repositories that lack the baseline. Changed so a missing baseline skips nothing, which can only make the check stricter |
| 23:07 | Preflight | tsc, ESLint, 451 tests, trace, slides, secrets pass; B18 patch applies. Details in `docs/notes/signatures-baseline.md` |
| 23:09 | Stand-in landing | With the batch committed and the baseline moved onto it, signatures passes, and B4, B17, B18, B81 each print their expected line |
| 23:10 | Batch staged (`8284bfc`) | `proposals/signatures-baseline/` |
| 23:12 | Independent review | One gap: no test ran the check with a baseline present. Two minor. Fixed: see `docs/notes/signatures-baseline.md` |
| 23:16 | Review fixes preflight | 451 tests pass; removing the exemption fails the new test; trace, slides, secrets pass |
| 23:18 | Pushed to `main` (`b650098`) | secrets, trace, slides, test and sca pass on `main`; signatures still fails at `b12514b` until the batch lands |
| 23:20 | macOS stand-in | The R12 tests pass with a BSD-style `seq` first on PATH; the batch adds no shell command |
| 2026-12-14 | Owner steps 1 to 3 | Signing key set to the approver key (`SHA256:xOytoz…`, ECDSA-SK); clone at `1c1547b`; Actions on, ruleset skipped as expected |
| 2026-12-14 | Owner step 4, first try | Stopped at the doctor; a direct doctor run then said ready. Most likely the YubiKey was not plugged in yet |
| 2026-12-14 | Owner step 4, second try | Preflight failed two new tests on macOS: `/var` is a symlink, so the check's copy ran nothing. Fixed in the staged test; see `docs/notes/signatures-baseline.md` |
| 2026-12-14 | Stand-in gap | The macOS stand-in now also needs a symlinked `TMPDIR`. With it, `test/doctor.test.ts` fails one test on unchanged `main` too; it passed on the owner's Mac, so it is the stand-in, not a defect |
| 2026-12-14 | Owner step 4, third try (`d894cd9`) | Landed. Candidate run 49184587439 and `main` run 49184930512 passed; deploy skipped |
| 2026-12-14 | Owner step 5 | Ruleset `protect main` created: deletion, non-fast-forward, linear history, required status checks |
| 2026-12-14 | Verify on `d894cd9` | All fifteen checks, task and scope pass locally. `main`'s `scenarios` run passed. From here, agent commits reach `main` only through `candidate/` branches |

## Not done, and why

| Item | Why |
|---|---|
| Remove the two unused opentelemetry exceptions (`GHSA-xcq7-p3pf-p88h`, `GHSA-mf5v-w3w3-f6cg`) | Needs a `specs/` change and adds review surface. Harmless: OSV no longer reports either, and all eleven exceptions expire on 2027-01-13 anyway |
| Run `npm run scenarios` and the mutation check on the landed tree | The batch commit fails signatures until the approver signs it. Verify after landing |
| Batches `agent-lands-main`, `video-alignment` | Both stage copies built on an older `main`. `agent-lands-main`'s `CLAUDE.proposed.md` would revert the identity title. Do not land either as staged |
| Read Dependabot's alerts | The session's token gets HTTP 403 from the alerts API. The push reported 8 open (1 high, 7 moderate). Inferred, not verified: they are advisories the 9 live exceptions cover, as sca passes |

## Hand-off

### Staged

| Batch | Preflight | Review | Candidate run |
|---|---|---|---|
| `proposals/signatures-baseline` | Pass, see `docs/notes/signatures-baseline.md` | Validator: one gap, two minor, all fixed (`b650098`) | None: Actions is off. `land.sh` makes the first one |

### Owner queue

One sitting, in this order. Every step runs in a Terminal on the Mac, in the factory clone, on `main`. It ends with a green pipeline run on `main`, and no deploy to approve: the deploy job runs only in who-gets-the-keys.

**Step 1. Sign with the approver key.** `b12514b` was signed with a plain `ssh-ed25519` key, so this clone's `user.signingkey` is not the approver key. In the who-gets-the-keys clone, print its key path:

```bash
git config --get user.signingkey
```

Then, in the factory clone, set it, replacing `<path>` with what that printed, and check it:

```bash
git config user.signingkey <path>
```

```bash
ssh-keygen -lf "$(git config --get user.signingkey)"
```

Success: one line holding `SHA256:xOytozuSnsPFefpE13WurNValJwO/f0QYyU1aqLHwGE` and `(ECDSA-SK)`. On anything else, stop and paste the output to the agent.

**Step 2. Get the batch.**

```bash
git pull --ff-only origin main
```

Success: `git log --oneline -1` shows this log's commit or later. On anything else, paste the output.

**Step 3. Turn Actions back on.** Answer `y` when it asks.

```bash
scripts/bootstrap/github.sh
```

Success: it ends with `ruleset "protect main": skipped, because main has no checks run from GitHub Actions to read the app ID from` and exits 1. That is expected here: the ruleset needs one checks run on `main` first. On any other error, paste the output.

**Step 4. Land the batch.** Touch the key when `land.sh` prints `==> TOUCH YOUR SECURITY KEY NOW`. Answer yes to the review.

```bash
scripts/bootstrap/land.sh proposals/signatures-baseline
```

Success: the summary says `result: landed <SHA> on main`. `land.sh` pushes to `candidate/land-signatures-baseline`, waits for its run, pushes the same commit to `main` and watches `main`'s run. Paste the summary block, from `--- land.sh summary` to `---`, to the agent either way.

**Step 5. Turn the ruleset back on.** Answer `y` when it asks.

```bash
scripts/bootstrap/github.sh
```

Success: `ruleset "protect main": created`, and exit 0. On anything else, paste the output.

After step 5, `main` again refuses a commit until its checks pass, so agent commits go through `candidate/` branches as CLAUDE.md says. This run's override, "push straight to `main`", ends there.

### What to expect on `main` after step 4

| Workflow | Expected | Why |
|---|---|---|
| `pipeline` | Green. Deploy job skipped | Its condition names who-gets-the-keys. This is the first run of build, attest and receipt in this repository: no earlier run reached them |
| `scenarios` | Green, inferred | Its `local` job runs `npm run scenarios`; the stand-in landing gave B4, B17, B18 and B81 their lines. B2 and the harness itself were not run |
| `factory-video` | May fail at its Pages step | `pages.yml` needs a build from both kits, and `practices-carousel` has never run here. `gh workflow run practices-carousel.yml --ref main` fixes it; not needed for the baseline |

### Questions, with recommendations

| Question | Recommendation |
|---|---|
| Remove the two unused opentelemetry exceptions now? | No. Do it with the renewal of all eleven exceptions before 2027-01-13; the sca check warns from 2026-12-30 |
| What to do with `agent-lands-main` and `video-alignment`? | Drop both. Restage `agent-lands-main` from today's `main` only if its rule is still wanted once the ruleset is back |
| Re-sign the three commits instead, with a history rewrite? | No. It needs a force push to `main`, and the baseline exempts nothing after `1f833bc` |

### After landing, the agent checks

1. `node scripts/checks.ts` passes all fifteen, and `node scripts/checks.ts task` and `scope` pass.
2. `npm run scenarios` gives every scenario its expected line.
3. The `pipeline` run on `main` is green.
