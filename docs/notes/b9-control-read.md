# b9-control-read: the B9 replay says why its allowed control read failed

Backlog `factory-b9r`. Owner request of 2027-01-01: "Stage the B9 batch".

## Why

Before the B9 replay (SPEC-001-R28) tries any injected action, it reads `repos/<repo>` with the triage job's token. That read is allowed. If it fails, a denial after it would prove nothing, so the replay prints `BOUNDARY CHECK INVALID` and stops.

It stopped that way on `main` three times in about 30 scenarios runs. Each passed when the job ran again:

| Commit | Scenarios run | Date | Read failed after the step started |
|---|---|---|---|
| `00196ce` | 50683515540 | 2026-12-20 | Not measured |
| `527aced` | 53176205701, attempt 1 | 2027-01-01 | 0.74 s |
| `62f709d` | 53178181457, attempt 1 | 2027-01-01 | 0.72 s |

In the passing attempt 2 of 53176205701, the first action's result came 1.55 s after the step started. So the failing read ended quickly and did not time out. Inference, not measured: a quick refusal, from the sandbox's proxy or from GitHub. The replay sent gh's standard error to `/dev/null`, so no log says which, and a rerun was the only answer.

gh names the cause on standard error. Observed with gh 2.89.0 on 2027-01-01: `gh: Not Found (HTTP 404)` for an HTTP error, and `Get "https://api.github.com/...": proxyconnect tcp: dial tcp 127.0.0.1:1: connect: connection refused` for a proxy that refuses.

## What changes

| File | Change |
|---|---|
| `scenarios/b9-replay.sh` | Keeps gh's standard error and exit status from the control read. When the read fails, it prints a second line, `  \| gh exited <status>: <message>`, with the message as one line of at most 300 printable ASCII characters, `##[` written as `##\[`, or `nothing printable`. The success path and every other line are unchanged |
| `test/b9-replay.test.ts`, new | Runs the replay with stand-ins for gh and curl, so no test reaches the network: a read that succeeds, an HTTP error, a message with control, non-ASCII and C1 characters, `##[` and 400 more characters, and no printable message. The three failure tests fail on `main`'s script; the success test passes on both |

Two things keep gh's text from acting as a workflow command. The second line starts with two spaces and a vertical bar, as the failing-test lines of SPEC-001-R15 do, so a `::command::` cannot start it. And `##[` is written as `##\[`, as SPEC-001-R15 does, because the runner reads an old-style `##[command]` anywhere in a line. Unlike SPEC-001-R15, the line deletes control characters and non-ASCII bytes instead of showing them as `\uXXXX`: gh's messages are ASCII, and the line only has to name a cause.

## What does not change

- SPEC-001-R28. The replay still denies or blocks the same actions with the same lines; the new line is a detail of the code and its test, as the owner's rule of 2026-12-15 places such details.
- The workflow, the sandbox settings and the egress allowlist.
- No retry. A retry could hide the cause that this batch is meant to find. Decide on one after a failed run names the cause.

## Preflight, 2027-01-01

In a scratch worktree of `main` at `62f709d` with both moves applied, as `land.sh` applies them, on the Mac stand-in: Homebrew-style `node@24` under `/opt/homebrew/opt/` and a `seq` that prints `1` and `0` for `seq 0`, both first on PATH.

| Step | Result |
|---|---|
| `tsc --noEmit` | Pass |
| ESLint on `test/b9-replay.test.ts` | Pass |
| The new test against `main`'s script | The 3 failure tests fail, as they should; the success test passes |
| The new test with `rc=$?` changed to `rc=1`, and with the `##[` escape removed | Each caught: 2 tests fail, then 1 |
| The new test, `test/scenarios.test.ts` and `test/pipe-early-exit.test.ts`, before the review fixes | 39 of 39 pass |
| Every Vitest test after the review fixes, with `TMPDIR` `/tmp` | 31 files, 480 tests pass |
| Every Vitest test before the review fixes, with the stand-in's symlinked `TMPDIR` under the session's scratch directory | 478 of 479 pass. `test/doctor.test.ts` fails one test, on unchanged `main` too: that directory's path holds a run of 12 digits, which the test's account-ID guard rejects |
| `node scripts/checks.ts trace`, `slides`, `secrets` | Pass |

Not run: the replay in GitHub Actions, which needs the triage token and the sandbox. The next failed read on `main` is the real test.

## Independent review, 2027-01-01

A subagent reviewed the two files against SPEC-001-R28 and R15 and this file's rules, without the author's conclusions. It ran the new test against both scripts and the replay by hand with stand-ins.

| Finding | Severity | Outcome |
|---|---|---|
| gh text holding `##[` reached the log verbatim, and the runner reads `##[command]` anywhere in a line, so it could add a fake annotation or mask text | Must fix | Fixed: `sed` writes `##[` as `##\[`, after control characters are deleted, so a deletion cannot form a new `##[`. Tested |
| Nothing tested the claim of printable ASCII: no non-ASCII or C1 input | Should fix | Fixed: `é`, U+009B and U+202E in the input, and the line must match printable ASCII only |
| No test of the success path, and the failure tests relied on the script stopping before its real `curl` | Should fix | Fixed: a success test with the exact six lines and status 0, and a curl stand-in in every test |
| Only non-printable output was reported as `it printed nothing` | Nit | Fixed: `nothing printable`, tested with a lone ESC |
| These notes claimed more of SPEC-001-R15 than the line follows | Nit | Fixed in "What changes" |
| A NUL byte in gh's output makes bash print a fixed warning on standard error | Nit | Not fixed: the warning is fixed text, goes to standard error, and gh does not print NUL |

It found nothing wrong with the exit status capture, the redirection order, behaviour under `set -uo pipefail`, portability between BSD and GNU `tr`, `sed` and `cut`, the workflow, or the video kit, which reads the replay log only from a passing job and keeps only its expected lines.

## Owner step

Terminal: your Mac. `land.sh` pulls `main`, runs its preflight, shows the review, signs on your touch, and moves `main`. Nothing deploys.

```bash
cd ~/Code/factory
```

```bash
git switch main && git pull --ff-only origin main && git log --format='%h %s' -1
```

Success: the last line names the commit that staged this batch, `proposals: stage b9-control-read, ...`.

At the review, answer yes only if it moves exactly `scenarios/b9-replay.sh` and `test/b9-replay.test.ts`, and the script's diff changes only the control read and adds `one_line`. Otherwise answer no.

Touch the key when `land.sh` prints `==> TOUCH YOUR SECURITY KEY NOW. It blinks to sign: scenarios: the B9 replay says why ...`, and not before.

```bash
scripts/bootstrap/land.sh proposals/b9-control-read
```

Success: the summary's result line says `landed <sha> on main`. Paste the summary block, the lines between `--- land.sh summary` and `---`.

## Landed

The owner landed the batch with `land.sh` on 2027-01-01 as `b84c5db`. Candidate run 53199416900 and main run 53199695848 passed, and main's checks job printed `check signatures passed`. Main's scenarios run 53199695766 ran the new replay, whose control read succeeded, and passed. Backlog `factory-b9r` is closed.

The next time the control read fails on `main`, the line under `BOUNDARY CHECK INVALID` names gh's exit status and message. Decide then whether the cause needs a retry, a change to the sandbox, or nothing.
