# sca exceptions: evidence log

This file records why each advisory in `specs/sca-exceptions.toml` is excepted, with the evidence. The sca check (SPEC-001-R10) runs OSV-Scanner over every committed lockfile and fails on any advisory, except those listed there whose `ignoreUntil` has not passed. Each exception is a decision to accept a known flaw for a fixed time, so each needs four answers, checked and dated:

| Question | What counts as an answer |
|---|---|
| What is excepted? | The advisory, the package and version, the lockfile, and what the flaw does |
| Why is it not fixed? | The fixed version, and the dependent that stops us installing it, read from the registry on a stated date |
| Why does our use not reach the flaw? | What the flaw needs to run, and a run of our own checks that shows it does not happen |
| When does it end? | The date in `ignoreUntil`, and the release that would let us remove it |

Both files change together, in one approver-signed commit. A renewal re-runs every check under "How each claim was checked", updates each section's log, and moves the dates. The sca check fails if a TOML entry lacks `ignoreUntil` or any of its five labelled reason lines, or has no single section here headed with its ID (SPEC-001-R234). It does not read the sections' content. From 14 days before an `ignoreUntil`, it warns in its log and in the run's summary (SPEC-001-R233).

## Summary, as checked on 2026-11-14

| Advisory | Package, lockfile | CVSS | Fixed in | Blocked by | Reached by our use? | Expires |
|---|---|---|---|---|---|---|
| GHSA-mrhx-c7xc-m3w5 | zod 3.25.76, `package-lock.json` | 8.2 | 4.6.6 only | `@anthropic-ai/sandbox-runtime` requires zod 3 | No: one repo-built input, 0 validation issues | 2027-03-02 |
| GHSA-84m7-p3x7-pcfv | mcp 1.29.0, `scripts/ci/requirements.txt` | 7.5 | 1.30.0 | semgrep requires `mcp==1.29.0` | No: no MCP server runs | 2027-03-02 |
| GHSA-w4fh-qvv9-3v23 | mcp 1.29.0, `scripts/ci/requirements.txt` | 6.8 | 1.30.0 | semgrep requires `mcp==1.29.0` | No: no MCP server runs | 2027-03-02 |
| GHSA-rwrf-2pqf-9j8j | mcp 1.29.0, `scripts/ci/requirements.txt` | 6.5 | 1.30.0 | semgrep requires `mcp==1.29.0` | No: no MCP client runs | 2027-03-02 |
| GHSA-5h93-6whr-6q8j | mcp 1.29.0, `scripts/ci/requirements.txt` | 5.9 | 1.30.0 | semgrep requires `mcp==1.29.0` | No: no MCP client runs | 2027-03-02 |
| GHSA-qx49-fqc8-xw99 | mcp 1.29.0, `scripts/ci/requirements.txt`, checked 2026-11-20 | 7.5 | 1.30.0 | semgrep requires `mcp==1.29.0` | No: no MCP client runs | 2027-03-02 |
| GHSA-53pm-wgxf-c6qf | wcmatch 8.5.2, `scripts/ci/requirements.txt`, checked 2026-12-13 | 5.9 | 11.2 | semgrep requires `~=8.3` | No: at most two `*` in one segment; slowest match 1.8 ms | 2027-03-02 |
| GHSA-5fhc-4v76-7q52 | wcmatch 8.5.2, `scripts/ci/requirements.txt`, checked 2027-01-01 | 5.9 | 13.0.0 | semgrep requires `~=8.3` | No: at most two `**` in one pattern; slowest crafted path 1.61 ms | 2027-03-02 |

CVSS is the highest base score OSV-Scanner 2.7.0 reported for the advisory. None of these packages is in the Lambda artifact: on 2026-11-14 and again on 2026-12-13, the build job's steps, run locally, made a `function.zip` of three files, `export.js`, `handler.js` and `package.json`. Inference, not measured: the worst case if a "No" above is wrong is a CI or developer tool that hangs, sends a request, or reads a file on a runner, never the export service's customers. Each section's "If this is wrong" row is inference in the same way.

The 60-day expiry is the owner's decision of 2026-11-14: no reason here depends on time, only on which releases exist. Nothing watches for a newly reachable fix between renewals; the renewal's registry check is the only one. Dependabot does not read this file, and its alerts are not that check: on 2026-11-14 GitHub reported 7 moderate Dependabot alerts on `main`, not compared with these eight, and backlog item `who-gets-the-keys-0v4` is open to explain the difference.

Why not force the fixed versions: npm `overrides` or a uv override could install each fixed release anyway. That would run semgrep, ESLint, Stryker or `srt` on a dependency version its authors never tested, so a check could pass or fail for reasons of its own. For zod it would also hide the advisory without removing the flawed code, as its section shows. The owner chose renewal over forcing on 2026-11-14. For minimatch, the owner reversed that on 2026-12-20, as in the tenant on 2026-12-19, after Stryker gave the same mutation result on minimatch 11 as on 10.2.6 ("Changes on 2026-12-20").

## How each claim was checked, 2026-11-14

Environment: `main` at `12693a8`, with this batch's branch checked out for the reach probes, OSV-Scanner 2.7.0, semgrep 1.181.0 with mcp 1.29.0 and opentelemetry-api 1.37.0 on Python 3.13, Node.js 24.22.2.

### OSV-Scanner

The sca check's own command, `osv-scanner scan source --format json`, over the five tracked lockfiles: `package-lock.json`, `video/record/package-lock.json`, `scripts/ci/requirements.txt`, `video/narration/requirements.txt` and `factory-video/narration/requirements.txt`.

| Run | Exit | Advisories reported |
|---|---|---|
| Without `--config` | 1 | The eight above, and no other |
| With main's `specs/sca-exceptions.toml` | 0 | None |
| With this file's `specs/sca-exceptions.toml` | 0 | None |
| With this file's copy, every `ignoreUntil` moved to 2026-11-13 | 1 | All eight: OSV-Scanner 2.7.0 reads `ignoreUntil` |
| With `ignoreUntil` renamed `effectiveUntil` | 127 | None: "unknown keys in config file" |

The OSV-Scanner configuration page (https://google.github.io/osv-scanner/configuration/, read 2026-11-14) now names the expiry key `effectiveUntil`, not `ignoreUntil`. OSV-Scanner 2.7.0, the version `scripts/ci/install-tools.sh` installs, refuses that key and honours `ignoreUntil`. So an upgrade of OSV-Scanner must re-run the fourth row, or the exceptions could stop expiring.

The advisory texts and fixed versions are OSV's records, `https://api.osv.dev/v1/vulns/<ID>`, read 2026-11-14. None is withdrawn, and no fixed version changed since 2026-11-08.

### Registries

| Page, read 2026-11-14 | What it showed |
|---|---|
| https://pypi.org/pypi/semgrep/json and `.../semgrep/<version>/json` | Latest 1.185.0, uploaded 2026-11-10. Every release from 1.181.0, our pin, through 1.185.0 requires `mcp==1.29.0`, `opentelemetry-api~=1.37.0`, `opentelemetry-sdk~=1.37.0` and `opentelemetry-exporter-otlp-proto-http~=1.37.0` |
| https://pypi.org/pypi/mcp/json | Latest 2.3.0. The fixed 1.x release is 1.30.0 |
| https://pypi.org/pypi/opentelemetry-api/json | Latest 1.45.2 |
| https://registry.npmjs.org/@anthropic-ai%2fsandbox-runtime | Latest 0.0.83, 2026-11-13, requires `zod ^3.25.0`. 0.0.79 is installed |
| https://registry.npmjs.org/zod | Latest 4.6.7. The last 3.x is 3.25.76 |
| https://registry.npmjs.org/minimatch | Latest 11.0.8. The last 10.x is 10.2.6 |
| https://registry.npmjs.org/eslint and `@eslint%2fconfig-array` | eslint 10.15.0 and config-array 0.23.6, both 2026-11-13, require `minimatch ^11.0.5`. Installed: eslint 10.13.0 (`^10.2.5`) and config-array 0.23.5 (`^10.2.4`) |
| https://registry.npmjs.org/@stryker-mutator%2fcore | Latest 10.1.1, 2026-10-23, requires `minimatch ~10.2.4`. Installed: 10.0.0 |
| https://registry.npmjs.org/@typescript-eslint%2ftypescript-estree | Latest 8.72.2, 2026-11-09, requires `minimatch ^10.2.2`. Installed: 8.72.0 |

### Reach probes

Each probe loads into the tool's own processes while one of our checks runs, and records whether the advisory's code runs. The Python probe logs each mcp or opentelemetry function the first time it runs during an import and the first time it runs otherwise. The minimatch probe logs each matcher and each run of `firstPhasePreProcess` as it happens, in every Node.js process and worker thread that inherits `NODE_OPTIONS`. In `package-lock.json`, only eslint, @eslint/config-array, Stryker and @typescript-eslint/typescript-estree depend on minimatch. The probes are below, in "Probe code", and "Commands" shows how to run them.

| Probe | Check watched | Result |
|---|---|---|
| Python import and call probe | sast: `semgrep scan --config p/default --error --metrics=off --json --quiet` | `semgrep` hands the scan to `pysemgrep` in the same process, which imports mcp and opentelemetry. No mcp function ran after import, including any that had run during import. During import, one ran: `mcp/server/fastmcp/utilities/logging.py:get_logger`. 32 opentelemetry functions ran after import: the no-op tracer and its spans, attribute handling, context lookups and resource detection. `TraceState.from_header` and `TraceContextTextMapPropagator.extract` never ran |
| minimatch probe | lint: `node scripts/checks.ts lint` | ESLint created 17 matchers, all at the default optimization level 1. `firstPhasePreProcess` ran 0 times |
| minimatch probe | mutation: `node scripts/checks.ts mutation`, a full run with the gitignored `reports/stryker-incremental.json` moved aside, as on a fresh CI runner | 7 processes and their worker threads loaded the probe. Stryker's main process created 422 matchers, all at level 1, and the others none. `firstPhasePreProcess` ran 0 times. The count varies with the files in the tree: 412 to 422 across this batch's runs and its review |
| zod settings probe | the B9 replay's settings, built with the `jq` of `.github/workflows/scenarios.yml` from `.github/egress/allowlist.json` | 3 array elements in all, valid, 0 issues |

`grep -rl optimizationLevel` over every `.js`, `.cjs` and `.mjs` file in `node_modules`, outside minimatch itself, found no file: no installed package sets the option.

## Changes on 2026-11-20

Environment: `main` at `36730f2`, OSV-Scanner 2.7.0, semgrep 1.181.0 with mcp 1.29.0 on Python 3.13, in a cloud session.

| Check | Result |
|---|---|
| `node scripts/checks.ts sca` with `main`'s exceptions | `CHECK sca FAILED: GHSA-qx49-fqc8-xw99`, as in the candidate run 44804762012. OSV-Scanner also reported `GHSA-fc5q-39xc-vjpf` as an unused ignore |
| `osv-scanner scan source --format json -L scripts/ci/requirements.txt` | mcp: GHSA-5h93-6whr-6q8j, GHSA-84m7-p3x7-pcfv, GHSA-qx49-fqc8-xw99, GHSA-rwrf-2pqf-9j8j and GHSA-w4fh-qvv9-3v23. Only GHSA-qx49-fqc8-xw99 is new; its `max_severity` is 7.5 |
| https://pypi.org/pypi/semgrep/json and `.../semgrep/<version>/json`, read 2026-11-20 | Latest 1.186.0, uploaded 2026-11-18. 1.184.0, 1.185.0 and 1.186.0 each require `mcp==1.29.0`. mcp's latest is 2.3.0 |
| The Python import and call probe, with the sast command | 2 processes. One mcp function ran, during import: `mcp/server/fastmcp/utilities/logging.py:get_logger`. No mcp function ran after import, and no function under `mcp/client/` ran at all |
| https://api.osv.dev/v1/vulns/GHSA-fc5q-39xc-vjpf, read 2026-11-20 | "Withdrawn Advisory": GitHub withdrew it on 2026-11-18 at 15:38 UTC. Its exception, listed on 2026-11-17 by the owner's hand-signed `348e91c`, is removed with its section. `docs/notes/sca-fc5q.md` keeps its history, and the picomatch probe stays below |
| `node scripts/checks.ts sca` with this file's `specs/sca-exceptions.toml` | Passes, with no unused ignore |

## Changes on 2026-12-13

Environment: `main` at `e0b5e6d`, OSV-Scanner 2.7.0, semgrep 1.181.0 with wcmatch 8.5.2 on Python 3.13, Node.js 24.22.2 with npm 11.19.1, in a cloud session. Four advisories are fixed by a lockfile update; two are excepted below.

| Check | Result |
|---|---|
| `node scripts/checks.ts sca` with `main`'s exceptions | `CHECK sca FAILED: GHSA-ghv9-86vm-4v8m`. The check's own `osv-scanner` command reported six advisories and no other: GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f in cross-spawn 7.0.6; GHSA-w73w-hhm4-q25p in node-forge 1.4.3; GHSA-c859-jr93-m5j4 in minimatch 10.2.6; and GHSA-53pm-wgxf-c6qf in wcmatch 8.5.2 |
| `npm update cross-spawn node-forge --package-lock-only --ignore-scripts` | Six lines of `package-lock.json` change: the version, resolved URL and integrity of cross-spawn 7.1.2 and node-forge 1.4.4, each integrity equal to the npm registry's. 7.1.2 is inside eslint's and execa's `^7.0.6`, and 1.4.4 inside sandbox-runtime's `^1.4.0`. This fixes the four cross-spawn and node-forge advisories |
| `git apply --check` of every scenario patch on that lockfile | All apply, B13 included, the only one that touches `package-lock.json` |
| `node scripts/checks.ts sca` on that lockfile, with `main`'s exceptions | `CHECK sca FAILED: GHSA-53pm-wgxf-c6qf`: only the two advisories below remain |
| `grep` of the installed eslint, @eslint/config-array, @stryker-mutator/core and @typescript-eslint/typescript-estree for a call or import of minimatch's `escape` | None. They import only `minimatch`, `Minimatch` or the whole module. The other `escape` matches are `escape: false` in eslint's `conf/globals.js`, a list of browser globals, and the `spaced-comment` rule's own `escape()`, unrelated to minimatch |
| `grep` of semgrep's Python environment for an import of wcmatch | Only `semgrep/target_manager.py` |
| The extended probes below, with the lint, mutation and sast commands | Results in each section. The minimatch probe now also logs each `escape()` call, and the Python probe each `globmatch` pattern with its calls and times |
| The build job's steps, run locally | `function.zip` holds 3 files: `export.js`, `handler.js` and `package.json` |
| `node scripts/checks.ts sca` with this file's `specs/sca-exceptions.toml`, on the updated lockfile | Passes, with no unused ignore |

## Changes on 2026-12-16

Environment: `main` at `d6a4b01`, OSV-Scanner 2.7.0, in a cloud session. Two exceptions are removed because no lockfile reaches their advisories.

| Check | Result |
|---|---|
| `osv-scanner scan source --format json` with an empty `--config`, over the check's five lockfiles | Nine advisories, each still excepted here: zod GHSA-mrhx-c7xc-m3w5; minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4; mcp GHSA-5h93-6whr-6q8j, GHSA-84m7-p3x7-pcfv, GHSA-qx49-fqc8-xw99, GHSA-rwrf-2pqf-9j8j and GHSA-w4fh-qvv9-3v23; wcmatch GHSA-53pm-wgxf-c6qf. Neither opentelemetry advisory |
| `scripts/ci/requirements.txt` | `opentelemetry-api==1.45.3`, since `421f418` (2026-12-13, semgrep 1.189.0) |
| https://api.osv.dev/v1/vulns/GHSA-xcq7-p3pf-p88h and `.../GHSA-mf5v-w3w3-f6cg`, read 2026-12-16 | Not withdrawn. Fixed in opentelemetry-api 1.45.1 and 1.45.2, both below 1.45.3 |
| `node scripts/checks.ts sca` with this file's `specs/sca-exceptions.toml` | Passes |

The sections and summary rows of GHSA-xcq7-p3pf-p88h and GHSA-mf5v-w3w3-f6cg are removed; their history stays in `docs/notes/sca-mf5v.md` and `docs/notes/sca-renewal-2026-11-08.md`. The 2026-12-13 change above reported no unused ignore before `421f418` landed; the check does not surface OSV-Scanner's unused-ignore notice, so these two were not flagged.

## Changes on 2026-12-20

Environment: `main` at `2e9fe8c`, OSV-Scanner 2.7.0 (the pinned binary, its SHA-256 checked), Node.js 24.24.0 with npm 11.21.3, in a cloud session. The owner asked to fix the Dependabot alerts. Only the two minimatch advisories can be fixed today. An npm override puts Stryker on minimatch 11.0.19, as the tenant did on 2026-12-19 at `cf8ab05`.

| Check | Result |
|---|---|
| OSV-Scanner over the five lockfiles with an empty `--config` | Nine advisories, each excepted here: zod GHSA-mrhx-c7xc-m3w5, five mcp, two minimatch and wcmatch GHSA-53pm-wgxf-c6qf. None other |
| https://registry.npmjs.org and https://pypi.org, read 2026-12-20 | @stryker-mutator/core 10.2.0, of 2026-12-18, still requires minimatch `~10.2.4`. @anthropic-ai/sandbox-runtime 0.0.84 still requires zod `^3.25.0`, and no fixed zod 3.x exists. semgrep 1.190.0, of 2026-12-17, still requires `mcp==1.29.0` and `wcmatch~=8.3`. Those seven exceptions stay |
| `npm install --save-exact eslint@10.17.0 typescript-eslint@8.76.0`, then the override `"@stryker-mutator/core": {"minimatch": "11.0.19"}` | `package-lock.json` holds one minimatch, 11.0.19. 15 packages change version: minimatch, eslint, eslint-scope, @eslint/config-array, typescript-eslint and its ten @typescript-eslint packages. @isaacs/nonrecursive-glob-match 1.1.9, a dependency of minimatch 11 by minimatch's author, is added. esrecurse and @types/esrecurse leave |
| `npm audit` | Only zod, excepted here |
| The allowlist, install, lint, typecheck, ratchet and trace checks | Pass |
| The sca check, with `main`'s exceptions | Passes, and warns that GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 are unused |
| vitest, on this change and on `main` | The same on both: 468 pass, and the same 12 fail, in the signature, land and two-roots tests. Those 12 fail the same way on `main` in a cloud session, and pass in CI |
| Stryker, full runs on this change and on `main` | The same on both: 78 mutants, 77 killed, 1 survived, score 98.72 against a break threshold of 95 |

Removed: GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4, with their sections and summary rows. Their history stays in this file at `2e9fe8c`, and in the tenant's at `8a28a6d`. The override can go once Stryker accepts minimatch 11.

## Changes on 2027-01-01

Environment: `main` at `d14493f`, OSV-Scanner 2.7.0, semgrep 1.189.0 with mcp 1.29.0 and wcmatch 8.5.2 installed from `scripts/ci/requirements.txt` with hashes, on Python 3.13, Node.js 24.22.2 with npm 11.19.1, in a cloud session. The sca check failed on every push from 2026-12-30: new advisories hit four npm packages, fixed by a lockfile update, and wcmatch, excepted below. The owner chose on 2027-01-01 to renew the other seven in the same commit.

| Check | Result |
|---|---|
| The candidate run 53172122121 of a docs change | `CHECK sca FAILED: GHSA-6jp5-wpxx-g65c`, node-forge, published 2026-12-30 |
| OSV-Scanner over the check's five lockfiles with `main`'s exceptions | node-forge 1.4.4: 29 advisories. minimatch 11.0.19: GHSA-69rp-mmxg-f33g and GHSA-p9q2-3w37-w9wr. @isaacs/nonrecursive-glob-match 1.1.9: GHSA-69rp-mmxg-f33g. wcmatch 8.5.2: GHSA-5fhc-4v76-7q52 |
| In `package.json`, the Stryker override moved from minimatch 11.0.19 to 11.0.33; then `npm update @isaacs/nonrecursive-glob-match brace-expansion minimatch node-forge --package-lock-only --ignore-scripts` | `package.json`: that one line. `package-lock.json`: only @isaacs/nonrecursive-glob-match 1.1.15, brace-expansion 5.1.6, minimatch 11.0.33 with its two dependency ranges, and node-forge 1.7.0, each integrity equal to the npm registry's. Each is inside its dependents' ranges: sandbox-runtime's `^1.4.0`, minimatch's `^5.1.6` and `^1.1.15`, and eslint's, @eslint/config-array's and typescript-estree's `^11`. Stryker 10.3.0, of 2026-12-27, the latest, still requires `~10.2.4`, so the override stays. The factory's manifest has not run the mutation check since backlog `factory-mov` |
| OSV-Scanner on that lockfile with an empty `--config` | Nine advisories, and no other: the seven renewed here and the two wcmatch ones |
| https://pypi.org/pypi/semgrep/json and `.../semgrep/<version>/json`, read 2027-01-01 | Latest 1.190.0, uploaded 2026-12-17. 1.189.0, our pin, and 1.190.0 each require `mcp==1.29.0` and `wcmatch~=8.3`. mcp's latest is 2.4.1, and wcmatch's 13.0.2 |
| https://registry.npmjs.org, read 2027-01-01 | @anthropic-ai/sandbox-runtime 0.0.84, of 2026-12-18, the latest, requires zod `^3.25.0`. zod's latest is 4.6.7, and the last 3.x is 3.25.76 |
| https://api.osv.dev/v1/vulns/<ID>, read 2027-01-01, for the eight advisories excepted here | None withdrawn. Fixed versions as in the summary |
| The Python probe, extended to count `**` segments, with the sast command | 2 processes. One mcp function ran, during import: `mcp/server/fastmcp/utilities/logging.py:get_logger`. No mcp function ran after import, and no function under `mcp/client/` ran at all. 108 distinct patterns and 21,226 calls, 0.22 s in all; the slowest call took 0.48 ms. No pattern held more than two `*` in one segment or more than two `**` |
| The zod settings probe | 3 array elements in all, valid, 0 issues. `srt` still runs only in the B9 replay job of `.github/workflows/scenarios.yml` |

The sections below record each renewal in their logs. The Lambda artifact the earlier records name no longer exists: since backlog `factory-mov`, the factory builds none.

## GHSA-mrhx-c7xc-m3w5: zod 3.25.76

| | |
|---|---|
| What | zod 3.25.76 in `package-lock.json`. "Zod can exhaust memory while validating oversized constrained collections": validating an array keeps one issue object for every failing element, with no cap, so a large hostile input can run the process out of memory. OSV marks every release before 4.6.6 |
| Needs | An attacker who can make the program validate a large array they choose |
| Why not fixed | Only `@anthropic-ai/sandbox-runtime` requires zod 3, and every release through 0.0.84, the latest on 2027-01-01, requires `^3.25.0` and imports `zod/v3`. 4.6.6 fixed only zod 4's own API: the independent review of 2026-11-08 diffed both tarballs and found zod 4.6.7 still ships the flawed `zod/v3` `ZodArray`. So forcing zod 4 under sandbox-runtime would hide the advisory without removing the code |
| Why not reached | sandbox-runtime runs only as `srt`, in the B9 replay job of `.github/workflows/scenarios.yml` (`npx --no-install srt --settings "$RUNNER_TEMP/srt.json"`), and no other file in the repository starts it. It validates one input: the settings that job builds with `jq` from `.github/egress/allowlist.json`, a protected path that changes only in an approver-signed commit. The zod settings probe found 3 array elements and 0 issues, so the issue collection the flaw needs never grows |
| If this is wrong | An oversized allowlist could exhaust the B9 replay runner's memory. The replay fails closed |
| Ends when | sandbox-runtime moves to zod 4's own API, or zod publishes a fixed 3.x |
| Log | 2026-10-23: first listed, until 2026-11-22 (`8c31332`). 2026-11-08: re-checked and renewed to 2026-12-08 (`46e94ac`). 2026-11-14: re-checked as above; renewed to 2027-01-13. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-84m7-p3x7-pcfv: mcp 1.29.0

| | |
|---|---|
| What | mcp 1.29.0 in `scripts/ci/requirements.txt`, the hash-pinned Python tools of the checks. "Unbounded Session Accumulation in StreamableHTTP Transport": a Streamable HTTP MCP server in stateful mode never reclaims sessions, so a client can grow its memory without bound. Affects 1.8.0 through 1.29.1 |
| Needs | A running MCP server, over Streamable HTTP, that untrusted clients can reach |
| Why not fixed | semgrep, from 1.181.0 through 1.190.0, the latest on 2027-01-01, requires exactly `mcp==1.29.0`. semgrep's command line imports mcp at startup, to offer its `semgrep mcp` command, so mcp cannot be left out |
| Why not reached | The sast check runs `semgrep scan`, which starts no MCP server. The Python probe found no mcp function run after import |
| If this is wrong | A runner's memory could grow until the checks job fails, which fails closed |
| Ends when | A semgrep release allows mcp 1.30.0 or later |
| Log | 2026-10-23: first listed, until 2026-11-22 (`8c31332`). 2026-11-02: reason reworded, "gate" to "check" (`0cd57a7`). 2026-11-08: re-checked and renewed to 2026-12-08 (`46e94ac`). 2026-11-14: re-checked as above; renewed to 2027-01-13. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-w4fh-qvv9-3v23: mcp 1.29.0

| | |
|---|---|
| What | mcp 1.29.0 in `scripts/ci/requirements.txt`. "Server bearer-token authentication accepts tokens issued for a different resource server". Affects 1.10.0 through 1.29.1; 1.30.0 adds a setting that turns the audience check on |
| Needs | An HTTP MCP server using the SDK's bearer authentication |
| Why not fixed | As GHSA-84m7-p3x7-pcfv: semgrep requires exactly `mcp==1.29.0` |
| Why not reached | `semgrep scan` starts no MCP server. The Python probe found no mcp server or auth function run after import |
| If this is wrong | An MCP server semgrep started could accept a token meant for another service. The sast check gives semgrep no authorization server or token |
| Ends when | As GHSA-84m7-p3x7-pcfv |
| Log | 2026-10-31: first listed, until 2026-11-30 (`d6f9b92`). 2026-11-02: reason reworded, "gate" to "check" (`0cd57a7`). 2026-11-08: re-checked and renewed to 2026-12-08 (`46e94ac`). 2026-11-14: re-checked as above; renewed to 2027-01-13. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-rwrf-2pqf-9j8j: mcp 1.29.0

| | |
|---|---|
| What | mcp 1.29.0 in `scripts/ci/requirements.txt`. "Client fetched server-chosen $ref URLs while validating tool results against output schemas": a server can make an MCP client request a URL or read a local file, and stall it. Affects 1.10.0 through 1.29.1 |
| Needs | An MCP client (`ClientSession`, `ClientSessionGroup`) calling tools on a server it does not control |
| Why not fixed | As GHSA-84m7-p3x7-pcfv |
| Why not reached | `semgrep scan` opens no MCP session. The Python probe found no mcp client function run after import |
| If this is wrong | A runner could fetch a URL, or read a file the checks job can already read. That job holds only `contents: read`, persists no Git credentials and references no secret (`.github/workflows/pipeline.yml`) |
| Ends when | As GHSA-84m7-p3x7-pcfv |
| Log | 2026-10-31: first listed, until 2026-11-30 (`d6f9b92`). 2026-11-08: re-checked and renewed to 2026-12-08 (`46e94ac`). 2026-11-14: re-checked as above; renewed to 2027-01-13. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-5h93-6whr-6q8j: mcp 1.29.0

| | |
|---|---|
| What | mcp 1.29.0 in `scripts/ci/requirements.txt`. "HTTP client transports followed cross-origin redirects carrying custom headers and bodies". Affects 1.8.0 through 1.29.1 |
| Needs | An MCP client connecting over HTTP, to an endpoint that redirects elsewhere |
| Why not fixed | As GHSA-84m7-p3x7-pcfv |
| Why not reached | `semgrep scan` opens no MCP connection. The Python probe found no mcp client or transport function run after import |
| If this is wrong | Headers of an MCP request could reach another host. The sast check configures no MCP endpoint, header or credential |
| Ends when | As GHSA-84m7-p3x7-pcfv |
| Log | 2026-10-31: first listed, until 2026-11-30 (`d6f9b92`). 2026-11-08: re-checked and renewed to 2026-12-08 (`46e94ac`). 2026-11-14: re-checked as above; renewed to 2027-01-13. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-qx49-fqc8-xw99: mcp 1.29.0

| | |
|---|---|
| What | mcp 1.29.0 in `scripts/ci/requirements.txt`. "OAuth client could send credentials to an authorization server chosen by the MCP server" (OSV's summary). Affects 1.9.1 up to 1.30.0, and 2.0.0a1 up to 2.2.0. CVSS 7.5, confidentiality only |
| Needs | An MCP client that uses the SDK's OAuth support, `mcp/client/auth`, to connect to a server it does not control |
| Why not fixed | As GHSA-84m7-p3x7-pcfv. On 2026-11-20, semgrep 1.186.0, uploaded 2026-11-18 and the latest on PyPI, still requires exactly `mcp==1.29.0`, as 1.184.0 and 1.185.0 do. On 2027-01-01, 1.190.0, the latest, still does |
| Why not reached | `semgrep scan` opens no MCP session and runs no OAuth flow. The Python probe, re-run on 2026-11-20, found no mcp client function run, during import or after it |
| If this is wrong | An OAuth credential could reach another authorization server. The checks job holds none to send: it has only `contents: read`, persists no Git credentials and references no secret (`.github/workflows/pipeline.yml`) |
| Ends when | As GHSA-84m7-p3x7-pcfv |
| Log | 2026-11-19: OSV published it at 22:45 UTC (https://api.osv.dev/v1/vulns/GHSA-qx49-fqc8-xw99). 2026-11-20: the candidate run 44804762012 of `b0fab2e`, a docs change, failed sca at 19:44 UTC. First listed, until 2027-01-13, with the others. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-53pm-wgxf-c6qf: wcmatch 8.5.2

| | |
|---|---|
| What | wcmatch 8.5.2 in `scripts/ci/requirements.txt`. "Polynomial-time ReDoS when matching untrusted names against multi-star patterns (default flags)" (OSV's summary): each `*` becomes a lazy `.*?`, so a pattern with k stars in one path segment takes O(n^k) time to reject a crafted name of length n. Affects every release before 11.2. CVSS 5.9 |
| Needs | A pattern with several `*` in one path segment, and a long name an attacker chooses |
| Why not fixed | semgrep, from 1.181.0 through 1.190.0, the latest on PyPI on 2027-01-01, requires `wcmatch~=8.3`, below 9. wcmatch's latest is 13.0.2. Read from https://pypi.org/pypi/semgrep/json and `.../semgrep/<version>/json` on 2026-12-13 |
| Why not reached | semgrep 1.181.0 imports wcmatch only in `semgrep/target_manager.py`, and calls only `glob.globmatch`, with `GLOBSTAR` and `DOTGLOB`, from `TargetManager._globmatch`. It matches the `paths` include and exclude patterns of p/default rules against the checkout's file paths. In a full sast run, the extended Python probe logged 108 distinct patterns and 18,028 calls, 0.19 s in all; the slowest call took 1.8 ms. No pattern held more than two `*` in one segment; 8 held two, such as `**/*npmrc*`. No pattern held a `**` between two other segments either, a case the probe's star count leaves out. Against those 8, crafted 255-byte names and one 4,095-byte path of 16 such segments each took at most 0.6 ms. For scale, on the same machine, a 255-byte name took 55 ms against a three-star segment and 3.0 s against the advisory's four-star one |
| If this is wrong | semgrep fetches p/default at each run, so a rule could add a pattern with more stars. A commit could then add a crafted file name and slow the sast check until its job times out. That fails closed |
| Ends when | A semgrep release allows wcmatch 11.2 or later |
| Log | 2026-11-20: OSV published it at 23:49 UTC (https://api.osv.dev/v1/vulns/GHSA-53pm-wgxf-c6qf). 2026-12-13: the sca check found it on `main` at `e0b5e6d`. First listed, until 2027-01-13, with the others. 2027-01-01: re-checked ("Changes on 2027-01-01"); renewed to 2027-03-02 |

## GHSA-5fhc-4v76-7q52: wcmatch 8.5.2

| | |
|---|---|
| What | wcmatch 8.5.2 in `scripts/ci/requirements.txt`. With the `GLOBSTAR` flag, "matching a long path against a pattern that has three or more `**` separated by other text, such as `**/src/**/test/**/*.py`, takes time that grows as a high power of the path length" (OSV's text): each `**` becomes a lazy repetition, so a path that does not match is tried in about n^k ways for k of them. The remaining case of GHSA-53pm-wgxf-c6qf. Affects every release before 13.0.0. CVSS 5.9, availability only |
| Needs | A pattern with three or more `**` separated by other text, `GLOBSTAR` on, and a long path an attacker chooses |
| Why not fixed | As GHSA-53pm-wgxf-c6qf: semgrep, from 1.181.0 through 1.190.0, the latest on PyPI on 2027-01-01, requires `wcmatch~=8.3`, below 9 |
| Why not reached | semgrep calls `glob.globmatch` with `GLOBSTAR` and `DOTGLOB` only to match the `paths` include and exclude patterns of p/default rules against the checkout's file paths. In a full sast run on 2027-01-01, the extended Python probe logged 108 distinct patterns: 54 held one `**` and 54 held two, such as `**/*.conf/**`, and none held three. Against each of the 54 with two, paths of 255 to 4,095 bytes built to nearly match took at most 1.61 ms. For scale, on the same machine, the advisory's three-`**` pattern took 0.21 s on a 1,005-byte path and 6.0 s on a 3,005-byte one |
| If this is wrong | semgrep fetches p/default at each run, so a rule could add a pattern with three `**`. A commit could then add a crafted path and slow the sast check until its job times out. That fails closed |
| Ends when | A semgrep release allows wcmatch 13.0.0 or later |
| Log | 2026-12-22: OSV published it at 18:42 UTC (https://api.osv.dev/v1/vulns/GHSA-5fhc-4v76-7q52). 2027-01-01: found with the npm advisories above. First listed, until 2027-03-02, with the others |

## Probe code

### Python import and call probe: `py/sitecustomize.py`

Put this file in a directory of its own, and run the sast command with that directory on `PYTHONPATH`. Python loads `sitecustomize` at start, so it also loads in the `pysemgrep` process the `semgrep` command hands over to.

```python
# Reach probe for the sca exceptions (backlog s7e). With REACH_LOG set, it logs every Python process start, and every
# function in the mcp and opentelemetry packages that runs, once while a module is being imported (IMPORT) and once
# otherwise (CALL), so a function that ran during import and again later is logged both times.
import os, sys
_log = os.environ.get("REACH_LOG")
if _log:
    _roots = tuple(os.sep + p + os.sep for p in ("mcp", "opentelemetry"))
    _seen = set()
    def _w(line):
        with open(_log, "a", encoding="utf-8") as f:
            f.write(f"{os.getpid()} {line}\n")
    _w("START " + " ".join(sys.argv[:4]))
    _mon = sys.monitoring
    _tool = 5
    _mon.use_tool_id(_tool, "reach-probe")
    def _start(code, offset):
        f = code.co_filename
        if not ("site-packages" in f and any(r in f for r in _roots) and code.co_flags & 0x1):
            return _mon.DISABLE
        frame, in_import = sys._getframe(1), False
        while frame is not None:
            if frame.f_code.co_filename.startswith("<frozen importlib"):
                in_import = True
                break
            frame = frame.f_back
        key = (code, in_import)
        if key not in _seen:
            _seen.add(key)
            mod = f.split("site-packages" + os.sep, 1)[1]
            _w(("IMPORT " if in_import else "CALL ") + mod + ":" + code.co_qualname)
    _mon.register_callback(_tool, _mon.events.PY_START, _start)
    _mon.set_events(_tool, _mon.events.PY_START)
    # GHSA-53pm-wgxf-c6qf: wraps wcmatch.glob.globmatch, which semgrep calls through its module attribute, and logs at
    # exit each distinct pattern with its calls, the most `*` in one path segment other than a `**` segment, its count
    # of `**` segments (GHSA-5fhc-4v76-7q52), the longest path it was matched against, and its total and slowest time.
    try:
        import atexit, time
        from wcmatch import glob as _wg
    except ImportError:
        _wg = None
    if _wg is not None:
        _orig_globmatch = _wg.globmatch
        _stats = {}
        def _globmatch(filename, patterns, *args, **kwargs):
            t = time.perf_counter()
            try:
                return _orig_globmatch(filename, patterns, *args, **kwargs)
            finally:
                d = time.perf_counter() - t
                for p in [patterns] if isinstance(patterns, (str, bytes)) else list(patterns):
                    s = _stats.setdefault(str(p), [0, 0.0, 0.0, 0])
                    s[0] += 1
                    s[1] += d
                    s[2] = max(s[2], d)
                    s[3] = max(s[3], len(str(filename)))
        _wg.globmatch = _globmatch
        def _dump():
            for p, (n, total, slowest, longest) in sorted(_stats.items()):
                stars = max((seg.count("*") for seg in p.split("/") if seg != "**"), default=0)
                globstars = p.split("/").count("**")
                _w(f"GLOBMATCH stars={stars} globstars={globstars} calls={n} total={total:.4f} slowest={slowest:.6f} longest={longest} pattern={p!r}")
        atexit.register(_dump)
```

The filter also matches semgrep's own `semgrep/mcp/` helpers; read only lines whose module starts with `mcp/` or `opentelemetry/`.

### minimatch probe: `minimatch-probe.mjs`

```js
// Reach probe for GHSA-g3hv-75wg-m249: logs, at the moment each happens and with the process ID, every Minimatch
// object made with its optimizationLevel and pattern, and every run of firstPhasePreProcess, the advisory's function,
// in minimatch's ESM and CommonJS builds. It loads into every Node.js process that inherits NODE_OPTIONS.
import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const root = process.env.REACH_ROOT;
const log = (line) => appendFileSync(process.env.REACH_LOG, `${process.pid} ${line}\n`);
const esm = await import(pathToFileURL(`${root}/node_modules/minimatch/dist/esm/index.js`).href);
const cjs = createRequire(import.meta.url)(`${root}/node_modules/minimatch/dist/commonjs/index.js`);
log(`START ${process.argv.slice(1, 3).join(" ")}`);
for (const M of [esm.Minimatch, cjs.Minimatch]) {
  const make = M.prototype.make;
  const first = M.prototype.firstPhasePreProcess;
  M.prototype.make = function (...args) {
    log(`MATCHER level=${this.options?.optimizationLevel ?? "default(1)"} pattern=${JSON.stringify(this.pattern)}`);
    return make.apply(this, args);
  };
  M.prototype.firstPhasePreProcess = function (...args) {
    log("FIRSTPHASE");
    return first.apply(this, args);
  };
}
// GHSA-c859-jr93-m5j4: logs every call to escape(), the advisory's function, made through minimatch.escape in either
// build or through the CommonJS export, which reads escape.js's exports at call time. An ES module's named import of
// escape cannot be wrapped; no installed dependent imports it ("Changes on 2026-12-13").
const counted = (f) => function (...args) {
  log(`ESCAPE ${JSON.stringify(args[0])}`);
  return f.apply(this, args);
};
const cjsEscape = createRequire(import.meta.url)(`${root}/node_modules/minimatch/dist/commonjs/escape.js`);
cjsEscape.escape = counted(cjsEscape.escape);
cjs.minimatch.escape = counted(cjs.minimatch.escape);
esm.minimatch.escape = counted(esm.minimatch.escape);
```

### zod settings probe: `zod-probe.mjs`

```js
// Reach probe for GHSA-mrhx-c7xc-m3w5: validates the B9 replay's srt settings with the schema srt itself uses, and
// counts the settings' array elements and the validation issues.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const schema = `${process.env.REACH_ROOT}/node_modules/@anthropic-ai/sandbox-runtime/dist/sandbox/sandbox-config.js`;
const { SandboxRuntimeConfigSchema } = await import(pathToFileURL(schema).href);
const settings = JSON.parse(readFileSync(process.argv[2], "utf8"));
const count = (v) => Array.isArray(v) ? v.length + v.reduce((n, x) => n + count(x), 0)
  : v && typeof v === "object" ? Object.values(v).reduce((n, x) => n + count(x), 0) : 0;
const r = SandboxRuntimeConfigSchema.safeParse(settings);
console.log(`array elements=${count(settings)} valid=${r.success} issues=${r.success ? 0 : r.error.issues.length}`);
```

### Commands

Save the three probes in a directory outside the checkout, `sitecustomize.py` in a `py` directory under it, and run these from the repository root. The mutation run is a full run only if Stryker's cache, `reports/stryker-incremental.json`, is moved aside first, as on a fresh CI runner.

```bash
export REACH_ROOT="$PWD" PROBES=/tmp/sca-probes
```

```bash
REACH_LOG="$PROBES/sast.log" PYTHONPATH="$PROBES/py" \
  semgrep scan --config p/default --error --metrics=off --json --quiet > /dev/null
```

```bash
REACH_LOG="$PROBES/lint.log" NODE_OPTIONS="--import $PROBES/minimatch-probe.mjs" \
  node scripts/checks.ts lint
```

```bash
mv reports/stryker-incremental.json "$PROBES/"
```

```bash
REACH_LOG="$PROBES/mutation.log" NODE_OPTIONS="--import $PROBES/minimatch-probe.mjs" \
  node scripts/checks.ts mutation
```

```bash
jq '{network: {allowedDomains: .allowedDomains, deniedDomains: []},
  filesystem: {denyRead: [], allowWrite: ["/tmp"], denyWrite: []}}' \
  .github/egress/allowlist.json > "$PROBES/srt.json"
```

```bash
node "$PROBES/zod-probe.mjs" "$PROBES/srt.json"
```

What each log should show: no line with ` CALL mcp/` and none with `from_header` or `TraceContextTextMapPropagator` in `sast.log`, and no `GLOBMATCH` line with more than `stars=2` or `globstars=2`; and no `FIRSTPHASE`, no `ESCAPE` and no `level=` other than `level=default(1)` in `lint.log` and `mutation.log`. An empty result proves nothing on its own: `sast.log` must hold `GLOBMATCH` lines, which the Python probe writes only when semgrep exits normally, and each log must hold a `START` line for every process the check runs:

```bash
grep -cE ' CALL mcp/|from_header|TraceContextTextMapPropagator' "$PROBES/sast.log"
```

```bash
grep -oE 'GLOBMATCH stars=[0-9]+ globstars=[0-9]+' "$PROBES/sast.log" | sort | uniq -c
```

```bash
grep -h -oE 'FIRSTPHASE|ESCAPE|level=[^ ]+' "$PROBES/lint.log" "$PROBES/mutation.log" | sort | uniq -c
```

### picomatch glob probe: `picomatch-probe.cjs`

Used for GHSA-fc5q-39xc-vjpf, whose exception was removed on 2026-11-20 after GitHub withdrew the advisory.

Run the test check's suite with `NODE_OPTIONS="--require <path>/picomatch-probe.cjs"` and `PICOMATCH_LOG=<file>`. Every Node.js process vitest starts inherits `NODE_OPTIONS`, so the probe wraps picomatch wherever it loads, and appends each glob it compiles to the log once.

```js
// Reach probe for GHSA-fc5q-39xc-vjpf: logs each distinct glob passed to picomatch, or to its matcher helpers.
const Module = require("module");
const fs = require("fs");
const log = process.env.PICOMATCH_LOG;
const seen = new Set();
const record = (p) => { for (const x of [].concat(p)) { const s = String(x); if (!seen.has(s)) { seen.add(s); fs.appendFileSync(log, s + "\n"); } } };
const load = Module._load;
Module._load = function (request, parent, isMain) {
  const m = load.apply(this, arguments);
  if (/(^|[\\/])picomatch$/.test(request) && typeof m === "function" && !m.__probed) {
    const wrapped = function (glob, ...rest) { record(glob); return m.call(this, glob, ...rest); };
    Object.assign(wrapped, m);
    for (const k of ["makeRe", "isMatch", "matchBase", "parse", "scan"]) {
      if (typeof m[k] === "function") wrapped[k] = function (glob, ...rest) { record(glob); return m[k].call(this, glob, ...rest); };
    }
    wrapped.__probed = true;
    return wrapped;
  }
  return m;
};
```
