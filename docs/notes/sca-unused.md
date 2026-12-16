# sca-unused: warn about each sca exception OSV-Scanner did not use

Owner request of 2026-12-16. On 2026-12-13, `421f418` moved opentelemetry-api to 1.45.3, past the fixes for GHSA-xcq7-p3pf-p88h and GHSA-mf5v-w3w3-f6cg. Their exceptions stayed in `specs/sca-exceptions.toml` for three days: OSV-Scanner reported them as unused on standard error on every run, and the sca check discarded that output.

## Change

- SPEC-001-R233 gains one sentence: print `CHECK sca WARNING: <advisory ID> unused` for each entry OSV-Scanner reports it did not use, the same way as the expiry warnings, and never fail for it.
- `scripts/checks.ts`: `unusedExceptions` reads OSV-Scanner's notice; the expiry and unused warnings share one helper that writes standard error and the run summary.
- `test/sca-exceptions.test.ts`: the parser against OSV-Scanner 2.7.0's real output of 2026-12-16, and the check with a stand-in on pass, on failure, with no exceptions file and with an unwritable summary.

## The tool behavior it relies on

OSV-Scanner prints `<config path> has unused ignores:` and then one ` - <ID>` line per unused entry, on standard error. Sources, read 2026-12-16:

- google/osv-scanner issue #2455, https://github.com/google/osv-scanner/issues/2455, shows the format in 2.3.1; its fix, #2456, made the tracking correct.
- Our own run of OSV-Scanner 2.7.0, the pinned version, over this repository on 2026-12-16 printed it last, after every echoed reason. The test replays that output.
- https://google.github.io/osv-scanner/configuration/ does not describe the notice.

If a later OSV-Scanner changes the format, the warning goes quiet; it cannot fail a run or change standard output.

## Preflight

In a scratch worktree at `f110eb9` with this batch's and `sca-drop-otel`'s moves applied: `tsc`, ESLint on the two changed `.ts` files, all 503 Vitest tests in 32 files, and the trace, slides and secrets checks passed. `npm run progress` output does not change. The real sca check on `main`'s exceptions printed both opentelemetry warnings, then failed on GHSA-p4f5-76q4-ffq7, the vite advisory that `main` still carries.

## Review

An independent validator review, given the spec row, the diff and OSV-Scanner's recorded output, found no high or medium defect.

| Finding | Severity | Done |
|---|---|---|
| Tests did not cover the warning when OSV-Scanner fails, with no exceptions file, or with an unwritable summary | Gap | Fixed: three cases added |
| A reason line that imitates the notice, followed by ` - <own ID>`, can make a false warning when OSV-Scanner prints no real notice later | Low | Not fixed. It needs an approver-signed edit to the exceptions file, and its only effect is a warning line. The parser takes the last notice, which OSV-Scanner prints after every reason |
| The parser assumes one notice, printed after the reasons; that order is from one observed run, not documentation | Low | Not fixed; recorded above |
